import crypto from "crypto";
import { jest } from "@jest/globals";
import request from "supertest";
import express from "express";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import { MongoMemoryServer } from "mongodb-memory-server";
import { OAuth2Client } from "google-auth-library";
import app from "../app.js";
import User from "../models/User.js";
import AuditLog from "../models/AuditLog.js";
import { authenticate } from "../middleware/auth.js";
import { setMailerTransportForTests } from "../services/mailer.service.js";
import { forgotPassword } from "../controllers/auth.controller.js";
import {
  createForgotPasswordIpLimiter,
  createForgotPasswordEmailLimiter,
  hashEmailForRateLimit,
} from "../middleware/rateLimiter.js";

const JWT_SECRET = "test_forgot_password_jwt_secret_1234567890_min32";

describe("Forgot Password & Reset Password Suite", () => {
  let mongod;
  const originalEnv = { ...process.env };
  let sentEmails;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(`${mongod.getUri()}cluvent_forgot_test`);
  }, 60000);

  afterAll(async () => {
    setMailerTransportForTests(null);
    await mongoose.disconnect();
    if (mongod) await mongod.stop();
    process.env = originalEnv;
  }, 30000);

  beforeEach(async () => {
    process.env.NODE_ENV = "test";
    process.env.JWT_SECRET = JWT_SECRET;
    process.env.ALLOWED_EMAIL_DOMAIN = "bmsce.ac.in";
    process.env.CLIENT_URL = "https://cluvent.bmsce.ac.in";
    process.env.PASSWORD_RESET_TTL_MINUTES = "30";

    sentEmails = [];
    setMailerTransportForTests({
      sendMail: async (msg) => {
        sentEmails.push(msg);
      },
    });

    const collections = mongoose.connection.collections;
    for (const key in collections) {
      await collections[key].deleteMany({});
    }
  });

  function extractTokenFromEmail(msg) {
    const match = msg?.text?.match(/https?:\/\/\S+\/reset-password#token=([A-Za-z0-9_-]+)/);
    return match ? match[1] : null;
  }

  describe("1. POST /api/auth/forgot-password enumeration safety & eligibility", () => {
    it("always returns neutral 200 and sends email only for active student/club_lead with passwordHash", async () => {
      const pwHash = await bcrypt.hash("Pass1234", 10);

      await User.create([
        {
          name: "Active Student",
          email: "student.active@bmsce.ac.in",
          passwordHash: pwHash,
          role: "student",
          accountStatus: "active",
        },
        {
          name: "Active Club Lead",
          email: "lead.active@bmsce.ac.in",
          passwordHash: pwHash,
          role: "club_lead",
          accountStatus: "active",
        },
        {
          name: "Faculty Admin",
          email: "admin@bmsce.ac.in",
          passwordHash: pwHash,
          role: "admin",
          accountStatus: "active",
        },
        {
          name: "Faculty Proctor",
          email: "proctor@bmsce.ac.in",
          passwordHash: null,
          role: "proctor",
          accountStatus: "active",
        },
        {
          name: "Suspended Student",
          email: "student.suspended@bmsce.ac.in",
          passwordHash: pwHash,
          role: "student",
          accountStatus: "suspended",
        },
        {
          name: "Google Only Student",
          email: "student.google@bmsce.ac.in",
          passwordHash: null,
          googleSub: "google-sub-123",
          role: "student",
          accountStatus: "active",
        },
      ]);

      const ineligibleEmails = [
        "nobody@bmsce.ac.in",
        "outsider@gmail.com",
        "admin@bmsce.ac.in",
        "proctor@bmsce.ac.in",
        "student.suspended@bmsce.ac.in",
        "student.google@bmsce.ac.in",
      ];

      for (const email of ineligibleEmails) {
        const res = await request(app)
          .post("/api/auth/forgot-password")
          .set("Host", "evil.attacker.example")
          .set("Origin", "https://evil.attacker.example")
          .send({ email });
        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.token).toBeUndefined();
      }
      expect(sentEmails).toHaveLength(0);

      // Active password student -> email dispatched with fragment link from CLIENT_URL only
      const stuRes = await request(app)
        .post("/api/auth/forgot-password")
        .set("Host", "evil.attacker.example")
        .send({ email: "STUDENT.ACTIVE@bmsce.ac.in" });
      expect(stuRes.status).toBe(200);
      expect(stuRes.body.message).toMatch(/If an eligible account/i);
      expect(sentEmails).toHaveLength(1);
      expect(sentEmails[0].to).toBe("student.active@bmsce.ac.in");
      expect(sentEmails[0].text).toContain("https://cluvent.bmsce.ac.in/reset-password#token=");
      expect(sentEmails[0].text).not.toContain("evil.attacker.example");
      expect(sentEmails[0].text).not.toContain("?token=");
      expect(sentEmails[0].text).toContain("30 minutes");
      expect(sentEmails[0].text).toContain("If this was not you, ignore this email.");

      // Active password club_lead -> email dispatched too
      const leadRes = await request(app)
        .post("/api/auth/forgot-password")
        .send({ email: "lead.active@bmsce.ac.in" });
      expect(leadRes.status).toBe(200);
      expect(sentEmails).toHaveLength(2);
      expect(sentEmails[1].to).toBe("lead.active@bmsce.ac.in");
    });

    it("stores only SHA-256 hash on user (hidden by default) and replaces older tokens cleanly", async () => {
      const pwHash = await bcrypt.hash("Pass1234", 10);
      await User.create({
        name: "Student One",
        email: "one@bmsce.ac.in",
        passwordHash: pwHash,
        role: "student",
        accountStatus: "active",
      });

      await request(app).post("/api/auth/forgot-password").send({ email: "one@bmsce.ac.in" });
      const token1 = extractTokenFromEmail(sentEmails[0]);
      expect(token1).toBeTruthy();

      const publicProjection = await User.findOne({ email: "one@bmsce.ac.in" }).lean();
      expect(publicProjection.passwordResetTokenHash).toBeUndefined();
      expect(publicProjection.passwordResetExpiresAt).toBeUndefined();

      const secretDoc = await User.findOne({ email: "one@bmsce.ac.in" }).select(
        "+passwordResetTokenHash +passwordResetExpiresAt"
      );
      const expectedHash1 = crypto.createHash("sha256").update(token1).digest("hex");
      expect(secretDoc.passwordResetTokenHash).toBe(expectedHash1);
      expect(secretDoc.passwordResetTokenHash).not.toBe(token1);

      // Second request overwrites first token
      await request(app).post("/api/auth/forgot-password").send({ email: "one@bmsce.ac.in" });
      const token2 = extractTokenFromEmail(sentEmails[1]);
      expect(token2).toBeTruthy();
      expect(token2).not.toBe(token1);

      // Old token1 no longer works
      const failOld = await request(app)
        .post("/api/auth/reset-password")
        .send({ token: token1, password: "NewPassword123" });
      expect(failOld.status).toBe(400);
      expect(failOld.body.message).toBe("Invalid or expired password reset token.");

      // Latest token2 works once
      const okNew = await request(app)
        .post("/api/auth/reset-password")
        .send({ token: token2, password: "NewPassword123" });
      expect(okNew.status).toBe(200);
    });
  });

  describe("2. Mailer safety, CLIENT_URL enforcement, and Referrer-Policy header", () => {
    it("refuses to send reset email in production when CLIENT_URL is not https and never logs tokens", async () => {
      const pwHash = await bcrypt.hash("Pass1234", 10);
      await User.create({
        name: "Prod Student",
        email: "prod.student@bmsce.ac.in",
        passwordHash: pwHash,
        role: "student",
        accountStatus: "active",
      });

      const logSpy = jest.spyOn(console, "log").mockImplementation(() => {});
      const infoSpy = jest.spyOn(console, "info").mockImplementation(() => {});
      const errSpy = jest.spyOn(console, "error").mockImplementation(() => {});

      try {
        process.env.NODE_ENV = "production";
        process.env.CLIENT_URL = "http://insecure.example.com";

        const badUrlRes = await request(app)
          .post("/api/auth/forgot-password")
          .send({ email: "prod.student@bmsce.ac.in" });
        expect(badUrlRes.status).toBe(200);
        expect(sentEmails).toHaveLength(0);

        // Even with valid https URL, if transport throws in production, zero tokens are logged
        process.env.CLIENT_URL = "https://cluvent.bmsce.ac.in";
        setMailerTransportForTests({
          sendMail: async () => {
            throw new Error("SMTP connection refused");
          },
        });

        const failMailRes = await request(app)
          .post("/api/auth/forgot-password")
          .send({ email: "prod.student@bmsce.ac.in" });
        expect(failMailRes.status).toBe(200);

        const allLogs = [
          ...logSpy.mock.calls.flat(),
          ...infoSpy.mock.calls.flat(),
          ...errSpy.mock.calls.flat(),
        ].join("\n");
        expect(allLogs).not.toContain("#token=");
      } finally {
        logSpy.mockRestore();
        infoSpy.mockRestore();
        errSpy.mockRestore();
      }
    });

    it("never logs a password reset link or email when mailer fails outside production", async () => {
      const pwHash = await bcrypt.hash("Pass1234", 10);
      await User.create({
        name: "Dev Student",
        email: "dev.student@bmsce.ac.in",
        passwordHash: pwHash,
        role: "student",
        accountStatus: "active",
      });

      process.env.NODE_ENV = "development";
      process.env.CLIENT_URL = "http://localhost:5173";
      setMailerTransportForTests({
        sendMail: async () => {
          throw new Error("Offline");
        },
      });

      const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
      const infoSpy = jest.spyOn(console, "info").mockImplementation(() => {});
      try {
        const res = await request(app)
          .post("/api/auth/forgot-password")
          .send({ email: "dev.student@bmsce.ac.in" });
        expect(res.status).toBe(200);
        const logged = JSON.stringify([...errorSpy.mock.calls, ...infoSpy.mock.calls]);
        expect(logged).not.toContain("dev.student@bmsce.ac.in");
        expect(logged).not.toContain("#token=");
        expect(logged).not.toContain("reset-password");
      } finally {
        errorSpy.mockRestore();
        infoSpy.mockRestore();
      }
    });

    it("sets Referrer-Policy: no-referrer on server responses", async () => {
      const res = await request(app).get("/api/health");
      expect(res.headers["referrer-policy"]).toBe("no-referrer");
    });
  });

  describe("3. Rate limiting on unknown and known emails", () => {
    it("applies per-email and per-IP rate limits identically without storing raw email", async () => {
      const testApp = express();
      testApp.use(express.json());
      const ipLimiter = createForgotPasswordIpLimiter({ enabledInTest: true, max: 10 });
      const emailLimiter = createForgotPasswordEmailLimiter({ enabledInTest: true, max: 3 });
      testApp.post("/api/auth/forgot-password", ipLimiter, emailLimiter, forgotPassword);

      // Unknown email hits 429 on 4th request identically to a known email
      for (let i = 0; i < 3; i++) {
        const res = await request(testApp)
          .post("/api/auth/forgot-password")
          .send({ email: "unknown.enum@bmsce.ac.in" });
        expect(res.status).toBe(200);
      }
      const blocked = await request(testApp)
        .post("/api/auth/forgot-password")
        .send({ email: "unknown.enum@bmsce.ac.in" });
      expect(blocked.status).toBe(429);
      expect(blocked.body.message).toMatch(/Too many password reset requests/i);

      // Hashes normalize case and whitespace identically
      expect(hashEmailForRateLimit("  User@BMSCE.ac.in ")).toBe(
        hashEmailForRateLimit("user@bmsce.ac.in")
      );

      // Per-IP limiter triggers across distinct emails
      for (let i = 0; i < 6; i++) {
        const res = await request(testApp)
          .post("/api/auth/forgot-password")
          .send({ email: `distinct${i}@bmsce.ac.in` });
        expect(res.status).toBe(200);
      }
      const ipBlocked = await request(testApp)
        .post("/api/auth/forgot-password")
        .send({ email: "distinct99@bmsce.ac.in" });
      expect(ipBlocked.status).toBe(429);
    });
  });

  describe("4. POST /api/auth/reset-password validation, single-use, lockout reset & JWT tv revocation", () => {
    it("enforces password policy, expiry, single-use, audit log without secrets, and role safety", async () => {
      const pwHash = await bcrypt.hash("OldPass123", 10);
      const user = await User.create({
        name: "Reset Target",
        email: "reset.target@bmsce.ac.in",
        passwordHash: pwHash,
        role: "student",
        accountStatus: "active",
        failedLoginCount: 4,
        lockedUntil: new Date(Date.now() + 10 * 60 * 1000),
      });

      await request(app)
        .post("/api/auth/forgot-password")
        .send({ email: "reset.target@bmsce.ac.in" });
      const token = extractTokenFromEmail(sentEmails[0]);

      // Short password fails policy without consuming token
      const shortRes = await request(app)
        .post("/api/auth/reset-password")
        .send({ token, password: "short" });
      expect(shortRes.status).toBe(400);
      expect(shortRes.body.message).toMatch(/at least 8 characters/i);

      // > 72 char password fails policy without consuming token
      const longRes = await request(app)
        .post("/api/auth/reset-password")
        .send({ token, password: "A".repeat(73) });
      expect(longRes.status).toBe(400);
      expect(longRes.body.message).toMatch(/72 characters/i);

      // Attempt to escalate role via body is ignored; resets lockout; writes AuditLog without secrets
      const resetRes = await request(app).post("/api/auth/reset-password").send({
        token,
        password: "BrandNewPassword1!",
        role: "admin",
        accountStatus: "suspended",
      });
      expect(resetRes.status).toBe(200);
      expect(resetRes.body.data?.token).toBeUndefined();

      const updated = await User.findById(user._id).select(
        "+passwordHash +passwordResetTokenHash +failedLoginCount +lockedUntil +tokenVersion"
      );
      expect(updated.role).toBe("student");
      expect(updated.accountStatus).toBe("active");
      expect(updated.passwordResetTokenHash).toBeNull();
      expect(updated.failedLoginCount).toBe(0);
      expect(updated.lockedUntil).toBeNull();
      expect(updated.tokenVersion).toBe(1);

      // Audit log exists without secret or token
      const logs = await AuditLog.find({ actorId: user._id, action: "PASSWORD_RESET" }).lean();
      expect(logs).toHaveLength(1);
      expect(JSON.stringify(logs[0])).not.toContain(token);
      expect(JSON.stringify(logs[0])).not.toContain("BrandNewPassword1!");

      // Confirmation email sent
      expect(sentEmails).toHaveLength(2);
      expect(sentEmails[1].subject).toMatch(/password was changed/i);

      // Reusing consumed token fails with generic 400
      const reuseRes = await request(app)
        .post("/api/auth/reset-password")
        .send({ token, password: "AnotherPassword1!" });
      expect(reuseRes.status).toBe(400);
      expect(reuseRes.body.message).toBe("Invalid or expired password reset token.");

      // Expired token fails cleanly
      await User.findByIdAndUpdate(user._id, {
        passwordResetTokenHash: crypto.createHash("sha256").update("expired-raw").digest("hex"),
        passwordResetExpiresAt: new Date(Date.now() - 1000),
      });
      const expiredRes = await request(app)
        .post("/api/auth/reset-password")
        .send({ token: "expired-raw", password: "AnotherPassword1!" });
      expect(expiredRes.status).toBe(400);
      expect(expiredRes.body.message).toBe("Invalid or expired password reset token.");
    });

    it("rejects prior JWTs from register, student login, club_lead login, and legacy tokens without tv after reset", async () => {
      // 1. Student registered via /register -> captures register JWT
      const regRes = await request(app).post("/api/auth/register").send({
        name: "Stu MultiDoor",
        email: "multidoor.stu@bmsce.ac.in",
        password: "InitialPass123",
        role: "student",
        consentAccepted: true,
      });
      expect(regRes.status).toBe(201);
      const registerJwt = regRes.body.data.token;
      expect(jwt.decode(registerJwt).tv).toBe(0);

      // 2. Student signs in via /login -> captures login JWT
      const stuLoginRes = await request(app).post("/api/auth/login").send({
        email: "multidoor.stu@bmsce.ac.in",
        password: "InitialPass123",
      });
      expect(stuLoginRes.status).toBe(200);
      const stuLoginJwt = stuLoginRes.body.data.token;

      // 3. Legacy token without tv claim works BEFORE reset
      const legacyNoTv = jwt.sign(
        { id: regRes.body.data.user.id, role: "student", clubId: null },
        JWT_SECRET,
        { algorithm: "HS256", expiresIn: "1h" }
      );
      const beforeLegacyMe = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${legacyNoTv}`);
      expect(beforeLegacyMe.status).toBe(200);

      // 4. Club lead active account signs in via /login
      const leadHash = await bcrypt.hash("LeadPass123", 10);
      const clubLead = await User.create({
        name: "Lead MultiDoor",
        email: "multidoor.lead@bmsce.ac.in",
        passwordHash: leadHash,
        role: "club_lead",
        accountStatus: "active",
      });
      const leadLoginRes = await request(app).post("/api/auth/login").send({
        email: "multidoor.lead@bmsce.ac.in",
        password: "LeadPass123",
      });
      expect(leadLoginRes.status).toBe(200);
      const leadLoginJwt = leadLoginRes.body.data.token;
      expect(jwt.decode(leadLoginJwt).tv).toBe(0);

      // Reset BOTH student & club lead passwords
      await request(app)
        .post("/api/auth/forgot-password")
        .send({ email: "multidoor.stu@bmsce.ac.in" });
      await request(app)
        .post("/api/auth/forgot-password")
        .send({ email: "multidoor.lead@bmsce.ac.in" });

      const stuToken = extractTokenFromEmail(sentEmails[0]);
      const leadToken = extractTokenFromEmail(sentEmails[1]);

      await request(app)
        .post("/api/auth/reset-password")
        .send({ token: stuToken, password: "UpdatedStuPass123" });
      await request(app)
        .post("/api/auth/reset-password")
        .send({ token: leadToken, password: "UpdatedLeadPass123" });

      // All old JWTs (register, login, club_lead login, legacy no-tv) must return 401
      for (const oldJwt of [registerJwt, stuLoginJwt, legacyNoTv, leadLoginJwt]) {
        const res = await request(app)
          .get("/api/auth/me")
          .set("Authorization", `Bearer ${oldJwt}`);
        expect(res.status).toBe(401);
      }

      // Direct authenticate middleware also rejects stale token cleanly
      const middlewareApp = express();
      middlewareApp.get("/check", authenticate, (req, res) => res.json({ user: req.user }));
      const mwRes = await request(middlewareApp)
        .get("/check")
        .set("Authorization", `Bearer ${legacyNoTv}`);
      expect(mwRes.status).toBe(401);

      // New logins succeed with bumped tv = 1
      const newStuLogin = await request(app).post("/api/auth/login").send({
        email: "multidoor.stu@bmsce.ac.in",
        password: "UpdatedStuPass123",
      });
      expect(newStuLogin.status).toBe(200);
      expect(jwt.decode(newStuLogin.body.data.token).tv).toBe(1);

      const newLeadLogin = await request(app).post("/api/auth/login").send({
        email: "multidoor.lead@bmsce.ac.in",
        password: "UpdatedLeadPass123",
      });
      expect(newLeadLogin.status).toBe(200);
      expect(jwt.decode(newLeadLogin.body.data.token).tv).toBe(1);

      // Admin login also embeds tv and rejects older tv once bumped
      const adminHash = await bcrypt.hash("AdminPass123", 10);
      const adminUser = await User.create({
        name: "Admin Check",
        email: "admin.tv@bmsce.ac.in",
        passwordHash: adminHash,
        role: "admin",
        accountStatus: "active",
      });
      const adminLogin = await request(app).post("/api/auth/login").send({
        email: "admin.tv@bmsce.ac.in",
        password: "AdminPass123",
      });
      expect(adminLogin.status).toBe(200);
      expect(jwt.decode(adminLogin.body.data.token).tv).toBe(0);
      await User.findByIdAndUpdate(adminUser._id, { $inc: { tokenVersion: 1 } });
      const adminStaleRes = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${adminLogin.body.data.token}`);
      expect(adminStaleRes.status).toBe(401);

      // Google sign-in also embeds tv and rejects older tv once bumped
      process.env.GOOGLE_CLIENT_ID = "mock-google-client-id";
      const spy = jest.spyOn(OAuth2Client.prototype, "verifyIdToken").mockResolvedValue({
        getPayload: () => ({
          sub: "g-sub-tv-1",
          email: "google.tv@bmsce.ac.in",
          email_verified: true,
          name: "Google TV Student",
          hd: "bmsce.ac.in",
        }),
      });
      try {
        const googleRes = await request(app).post("/api/auth/google").send({ idToken: "id-tok", consentAccepted: true });
        expect(googleRes.status).toBe(200);
        expect(jwt.decode(googleRes.body.data.token).tv).toBe(0);
        await User.findByIdAndUpdate(googleRes.body.data.user.id, { $inc: { tokenVersion: 1 } });
        const googleStaleRes = await request(app)
          .get("/api/auth/me")
          .set("Authorization", `Bearer ${googleRes.body.data.token}`);
        expect(googleStaleRes.status).toBe(401);
      } finally {
        spy.mockRestore();
      }

      // Clean up
      expect(clubLead._id).toBeDefined();
    });
  });
});
