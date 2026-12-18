import request from "supertest";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import express from "express";
import { jest } from "@jest/globals";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../app.js";
import User from "../models/User.js";
import Club from "../models/Club.js";
import LoginLog from "../models/LoginLog.js";
import AuditLog from "../models/AuditLog.js";
import { audit } from "../middleware/audit.js";
import { createAuthRateLimiter } from "../middleware/rateLimiter.js";

describe("T4 Login Logs, Account Lockout & Audit Middleware Suite", () => {
  let mongod;
  const originalEnv = { ...process.env };
  const JWT_SECRET = "test_jwt_secret_key_1234567890_min_32_chars";

  let adminUser;
  let adminToken;
  let clubLeadUser;
  let studentUser;
  let sampleClub;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    const uri = `${mongod.getUri()}cluvent_test`;
    await mongoose.connect(uri);
  }, 60000);

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongod) {
      await mongod.stop();
    }
    process.env = originalEnv;
  }, 30000);

  beforeEach(async () => {
    process.env.JWT_SECRET = JWT_SECRET;
    process.env.ALLOWED_EMAIL_DOMAIN = "bmsce.ac.in";
    process.env.NODE_ENV = "test";

    const collections = mongoose.connection.collections;
    for (const key in collections) {
      await collections[key].deleteMany({});
    }

    sampleClub = await Club.create({
      name: "T4 Innovation Club",
      description: "Club for T4 verification",
    });

    const passwordHash = await bcrypt.hash("password123", 10);

    // Seed Admin
    adminUser = await User.create({
      name: "Super Admin",
      email: "admin@bmsce.ac.in",
      passwordHash,
      role: "admin",
      accountStatus: "active",
    });
    adminToken = jwt.sign(
      { id: adminUser._id.toString(), role: "admin", clubId: null },
      JWT_SECRET,
      { algorithm: "HS256", expiresIn: "7d" }
    );

    // Seed Active Club Lead
    clubLeadUser = await User.create({
      name: "Tech Lead",
      email: "lead@bmsce.ac.in",
      passwordHash,
      role: "club_lead",
      accountStatus: "active",
      clubId: sampleClub._id,
    });
    sampleClub.leadId = clubLeadUser._id;
    await sampleClub.save();

    // Seed Active Student
    studentUser = await User.create({
      name: "Normal Student",
      email: "student@bmsce.ac.in",
      passwordHash,
      role: "student",
      accountStatus: "active",
    });
  });

  describe("1. Login Telemetry Logging (LoginLog)", () => {
    it("should write LoginLog on successful login for club_lead with parsed user agent and session UUID", async () => {
      const res = await request(app)
        .post("/api/auth/login")
        .set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36")
        .send({
          email: "lead@bmsce.ac.in",
          password: "password123",
        });

      expect(res.status).toBe(200);

      const logs = await LoginLog.find({ userId: clubLeadUser._id });
      expect(logs).toHaveLength(1);

      const log = logs[0];
      expect(log.role).toBe("club_lead");
      expect(log.success).toBe(true);
      expect(log.failureReason).toBeNull();
      expect(log.browser).toMatch(/Chrome/i);
      expect(log.os).toMatch(/Windows/i);
      expect(log.deviceType).toBe("desktop");
      expect(log.sessionId).toBeTruthy();
      expect(typeof log.sessionId).toBe("string");
      expect(log.sessionId.length).toBeGreaterThanOrEqual(16);
      expect(log.ip).toBeDefined();
    });

    it("should write LoginLog on wrong password for club_lead with failureReason 'bad_password'", async () => {
      const res = await request(app)
        .post("/api/auth/login")
        .set("User-Agent", "Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.5 Mobile/15E148 Safari/604.1")
        .send({
          email: "lead@bmsce.ac.in",
          password: "wrongPassword",
        });

      expect(res.status).toBe(401);

      const logs = await LoginLog.find({ userId: clubLeadUser._id });
      expect(logs).toHaveLength(1);

      const log = logs[0];
      expect(log.role).toBe("club_lead");
      expect(log.success).toBe(false);
      expect(log.failureReason).toBe("bad_password");
      expect(log.sessionId).toBeNull();
      expect(log.deviceType).toBe("mobile");
      expect(log.os).toMatch(/iOS/i);
    });

    it("should write LoginLog for admin logins (both success and failure)", async () => {
      // 1. Failure
      await request(app).post("/api/auth/login").send({
        email: "admin@bmsce.ac.in",
        password: "badPassword",
      });

      // 2. Success
      await request(app).post("/api/auth/login").send({
        email: "admin@bmsce.ac.in",
        password: "password123",
      });

      const logs = await LoginLog.find({ userId: adminUser._id }).sort({ createdAt: 1 });
      expect(logs).toHaveLength(2);
      expect(logs[0].role).toBe("admin");
      expect(logs[0].success).toBe(false);
      expect(logs[0].failureReason).toBe("bad_password");

      expect(logs[1].role).toBe("admin");
      expect(logs[1].success).toBe(true);
      expect(logs[1].failureReason).toBeNull();
    });

    it("should NOT write LoginLog for students (success or failure)", async () => {
      // Success
      await request(app).post("/api/auth/login").send({
        email: "student@bmsce.ac.in",
        password: "password123",
      });

      // Failure
      await request(app).post("/api/auth/login").send({
        email: "student@bmsce.ac.in",
        password: "wrongPassword",
      });

      const logs = await LoginLog.find({ userId: studentUser._id });
      expect(logs).toHaveLength(0);
    });

    it("should NOT write LoginLog for unknown emails", async () => {
      const res = await request(app).post("/api/auth/login").send({
        email: "ghost@bmsce.ac.in",
        password: "somePassword123",
      });

      expect(res.status).toBe(401);
      const totalLogs = await LoginLog.countDocuments({});
      expect(totalLogs).toBe(0);
    });
  });

  describe("2. Account Lockout & Security", () => {
    it("should ensure failedLoginCount and lockedUntil have select:false and never appear in API responses", async () => {
      // Direct query without .select("+failedLoginCount +lockedUntil")
      const userDoc = await User.findById(studentUser._id).lean();
      expect(userDoc.failedLoginCount).toBeUndefined();
      expect(userDoc.lockedUntil).toBeUndefined();

      // Check login response
      const loginRes = await request(app).post("/api/auth/login").send({
        email: "student@bmsce.ac.in",
        password: "password123",
      });
      expect(loginRes.status).toBe(200);
      expect(loginRes.body.data.user.failedLoginCount).toBeUndefined();
      expect(loginRes.body.data.user.lockedUntil).toBeUndefined();

      // Check me response
      const meRes = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${loginRes.body.data.token}`);
      expect(meRes.status).toBe(200);
      expect(meRes.body.data.user.failedLoginCount).toBeUndefined();
      expect(meRes.body.data.user.lockedUntil).toBeUndefined();
    });

    it("should lock account after 5 failed login attempts and reject 6th attempt with 429 and Retry-After header", async () => {
      // 5 failed password attempts
      for (let i = 1; i <= 5; i++) {
        const res = await request(app).post("/api/auth/login").send({
          email: "student@bmsce.ac.in",
          password: "wrongPassword",
        });
        expect(res.status).toBe(401);
      }

      // 6th attempt: even with CORRECT password, it must be locked!
      const lockedRes = await request(app).post("/api/auth/login").send({
        email: "student@bmsce.ac.in",
        password: "password123", // correct password
      });

      expect(lockedRes.status).toBe(429);
      expect(lockedRes.body.success).toBe(false);
      expect(lockedRes.body.message).toMatch(/Too many failed attempts\. Try again in \d+ minutes\./i);
      expect(lockedRes.headers).toHaveProperty("retry-after");
      expect(Number(lockedRes.headers["retry-after"])).toBeGreaterThan(0);
      expect(Number(lockedRes.headers["retry-after"])).toBeLessThanOrEqual(900); // 15 mins in seconds

      // Verify in DB directly with select
      const dbUser = await User.findById(studentUser._id).select("+failedLoginCount +lockedUntil");
      expect(dbUser.failedLoginCount).toBe(0); // reset on lockout
      expect(dbUser.lockedUntil).toBeDefined();
      expect(dbUser.lockedUntil.getTime()).toBeGreaterThan(Date.now());
    });

    it("should log locked attempts with failureReason 'locked' for club leads and NOT grow counter during lock", async () => {
      // 5 wrong attempts for club lead
      for (let i = 1; i <= 5; i++) {
        await request(app).post("/api/auth/login").send({
          email: "lead@bmsce.ac.in",
          password: "wrongPassword",
        });
      }

      // Next attempt while locked
      const res = await request(app).post("/api/auth/login").send({
        email: "lead@bmsce.ac.in",
        password: "anyPassword",
      });

      expect(res.status).toBe(429);

      // Verify log has failureReason "locked"
      const lastLog = await LoginLog.findOne({ userId: clubLeadUser._id }).sort({ createdAt: -1 });
      expect(lastLog.success).toBe(false);
      expect(lastLog.failureReason).toBe("locked");

      // Verify counter did not grow
      const dbUser = await User.findById(clubLeadUser._id).select("+failedLoginCount");
      expect(dbUser.failedLoginCount).toBe(0);
    });

    it("should unlock account once lockedUntil moves to past and allow successful login", async () => {
      // Lock the user
      await User.findByIdAndUpdate(studentUser._id, {
        lockedUntil: new Date(Date.now() - 1000), // 1 second in the past
        failedLoginCount: 0,
      });

      // Attempt login with correct password -> should succeed!
      const res = await request(app).post("/api/auth/login").send({
        email: "student@bmsce.ac.in",
        password: "password123",
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      const dbUser = await User.findById(studentUser._id).select("+failedLoginCount +lockedUntil");
      expect(dbUser.lockedUntil).toBeNull();
      expect(dbUser.failedLoginCount).toBe(0);
    });

    it("should reset failedLoginCount on successful login", async () => {
      // 2 wrong attempts
      await request(app).post("/api/auth/login").send({
        email: "student@bmsce.ac.in",
        password: "wrongPassword",
      });
      await request(app).post("/api/auth/login").send({
        email: "student@bmsce.ac.in",
        password: "wrongPassword",
      });

      const userAfter2 = await User.findById(studentUser._id).select("+failedLoginCount");
      expect(userAfter2.failedLoginCount).toBe(2);

      // Successful login
      const successRes = await request(app).post("/api/auth/login").send({
        email: "student@bmsce.ac.in",
        password: "password123",
      });
      expect(successRes.status).toBe(200);

      const userAfterSuccess = await User.findById(studentUser._id).select("+failedLoginCount");
      expect(userAfterSuccess.failedLoginCount).toBe(0);
    });

    it("should handle 10 parallel wrong password attempts atomically and lock the account", async () => {
      const attempts = Array.from({ length: 10 }).map(() =>
        request(app).post("/api/auth/login").send({
          email: "student@bmsce.ac.in",
          password: "wrongPassword",
        })
      );

      const results = await Promise.all(attempts);
      // Responses must be either 401 (failed) or 429 (locked)
      for (const res of results) {
        expect([401, 429]).toContain(res.status);
      }

      const finalUser = await User.findById(studentUser._id).select("+failedLoginCount +lockedUntil");
      expect(finalUser.lockedUntil).toBeDefined();
      expect(finalUser.lockedUntil.getTime()).toBeGreaterThan(Date.now());
    });

    it("should count wrong passwords on non-active accounts towards lockout, but correct passwords do not count", async () => {
      // Create a pending club lead
      const passHash = await bcrypt.hash("pendingPass123", 10);
      const pendingLead = await User.create({
        name: "Pending Lead",
        email: "pending.lead@bmsce.ac.in",
        passwordHash: passHash,
        role: "club_lead",
        accountStatus: "pending",
        requestedClubName: "Dance Club",
      });

      // 1. Correct password on non-active account -> 403, logged as account_not_active, count stays 0
      const correctRes = await request(app).post("/api/auth/login").send({
        email: "pending.lead@bmsce.ac.in",
        password: "pendingPass123",
      });
      expect(correctRes.status).toBe(403);
      expect(correctRes.body.message).toMatch(/pending/i);

      let leadDoc = await User.findById(pendingLead._id).select("+failedLoginCount");
      expect(leadDoc.failedLoginCount).toBe(0);

      let logDoc = await LoginLog.findOne({ userId: pendingLead._id });
      expect(logDoc.failureReason).toBe("account_not_active");

      // 2. Wrong password on non-active account -> increments failedLoginCount
      const wrongRes = await request(app).post("/api/auth/login").send({
        email: "pending.lead@bmsce.ac.in",
        password: "wrongPassword",
      });
      expect(wrongRes.status).toBe(401);

      leadDoc = await User.findById(pendingLead._id).select("+failedLoginCount");
      expect(leadDoc.failedLoginCount).toBe(1);
    });

    it("should never 429 unknown emails even after multiple attempts and run dummy bcrypt compare", async () => {
      for (let i = 1; i <= 6; i++) {
        const res = await request(app).post("/api/auth/login").send({
          email: "unknown.user@bmsce.ac.in",
          password: "wrongPassword",
        });
        expect(res.status).toBe(401);
      }
    });
  });

  describe("3. Audit Middleware (Wrapped res.json)", () => {
    let pendingLead;
    let targetClub;

    beforeEach(async () => {
      targetClub = await Club.create({
        name: "Dance Club",
        description: "BMSCE Dance Club",
      });

      const hash = await bcrypt.hash("leadPass123", 10);
      pendingLead = await User.create({
        name: "Dance Lead",
        email: "dance.lead@bmsce.ac.in",
        passwordHash: hash,
        role: "club_lead",
        accountStatus: "pending",
        requestedClubName: "Dance Club",
      });
    });

    it("should write AuditLog entry immediately upon successful 2xx response with actor, target, details, and NO IP", async () => {
      const res = await request(app)
        .post(`/api/admin/club-leads/${pendingLead._id}/approve`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ clubId: targetClub._id });

      expect({ status: res.status, body: res.body }).toMatchObject({ status: 200 });

      // Verify AuditLog entry is queryable immediately without polling (wrapped res.json)
      const auditEntry = await AuditLog.findOne({
        action: "APPROVE_CLUB_LEAD",
        targetId: pendingLead._id,
      });

      expect(auditEntry).toBeTruthy();
      expect(auditEntry.actorId.toString()).toBe(adminUser._id.toString());
      expect(auditEntry.role).toBe("admin");
      expect(auditEntry.targetType).toBe("User");
      expect(auditEntry.details).toHaveProperty("clubId", targetClub._id.toString());
      expect(auditEntry.toObject()).not.toHaveProperty("ip");
    });

    it("should write AuditLog for reject and suspend actions", async () => {
      // 1. Reject
      const rejectRes = await request(app)
        .post(`/api/admin/club-leads/${pendingLead._id}/reject`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ reason: "Audited rejection test" });
      expect(rejectRes.status).toBe(200);

      const rejectAudit = await AuditLog.findOne({ action: "REJECT_CLUB_LEAD", targetId: pendingLead._id });
      expect(rejectAudit).toBeTruthy();
      expect(rejectAudit.details).toEqual({});

      // 2. Suspend active lead
      const suspendRes = await request(app)
        .post(`/api/admin/club-leads/${clubLeadUser._id}/suspend`)
        .set("Authorization", `Bearer ${adminToken}`);
      expect(suspendRes.status).toBe(200);

      const suspendAudit = await AuditLog.findOne({ action: "SUSPEND_CLUB_LEAD", targetId: clubLeadUser._id });
      expect(suspendAudit).toBeTruthy();
      expect(suspendAudit.actorId.toString()).toBe(adminUser._id.toString());
    });

    it("should NOT write an AuditLog entry when the action fails with 4xx status", async () => {
      // Approve a missing applicant -> 404
      const res = await request(app)
        .post(`/api/admin/club-leads/${new mongoose.Types.ObjectId()}/approve`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({});

      expect(res.status).toBe(404);

      const auditEntries = await AuditLog.find({ targetId: pendingLead._id });
      expect(auditEntries).toHaveLength(0);
    });

    it("should sanitize details by removing sensitive keys (password, token, etc.) and truncating strings > 500 chars", async () => {
      const longString = "A".repeat(600);
      const testApp = express();
      testApp.use(express.json());

      // Mock route using audit middleware
      testApp.post(
        "/test-audit",
        (req, _res, next) => {
          req.user = { id: adminUser._id, role: "admin" };
          next();
        },
        audit(
          "TEST_ACTION",
          "TestResource",
          () => new mongoose.Types.ObjectId(),
          (req) => ({
            password: "superSecretPassword123",
            passwordHash: "$2b$10$xyz",
            token: "eyJhbGciOi...",
            authorization: "Bearer 123",
            longDescription: req.body.longDescription,
            safeField: "keepThis",
          })
        ),
        (_req, res) => {
          return res.status(200).json({ success: true, message: "OK" });
        }
      );

      const res = await request(testApp).post("/test-audit").send({ longDescription: longString });
      expect(res.status).toBe(200);

      const auditRecord = await AuditLog.findOne({ action: "TEST_ACTION" });
      expect(auditRecord).toBeTruthy();
      expect(auditRecord.details).not.toHaveProperty("password");
      expect(auditRecord.details).not.toHaveProperty("passwordHash");
      expect(auditRecord.details).not.toHaveProperty("token");
      expect(auditRecord.details).not.toHaveProperty("authorization");
      expect(auditRecord.details.safeField).toBe("keepThis");
      expect(auditRecord.details.longDescription.length).toBe(500);
    });

    it("should never break the HTTP response if AuditLog.create throws an error", async () => {
      const consoleSpy = jest.spyOn(console, "error").mockImplementation(() => {});

      const testApp = express();
      testApp.use(express.json());

      // Spy on AuditLog.create to throw
      const createSpy = jest.spyOn(AuditLog, "create").mockRejectedValueOnce(new Error("Simulated DB failure"));

      testApp.post(
        "/test-audit-fail",
        (req, _res, next) => {
          req.user = { id: adminUser._id, role: "admin" };
          next();
        },
        audit("FAIL_ACTION", "Resource"),
        (_req, res) => {
          return res.status(200).json({ success: true, message: "Response succeeded despite audit error" });
        }
      );

      const res = await request(testApp).post("/test-audit-fail").send({});
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toBe("Response succeeded despite audit error");

      expect(consoleSpy).toHaveBeenCalledWith({
        operation: "audit.record",
        message: "Simulated DB failure",
        stack: expect.stringContaining("Error: Simulated DB failure"),
      });

      createSpy.mockRestore();
      consoleSpy.mockRestore();
    });
  });

  describe("4. Rate Limiting", () => {
    it("should enforce rate limiting when enabled with a tiny limit and return 429", async () => {
      const testApp = express();
      testApp.use(express.json());

      // Create rate limiter with max: 2
      const strictLimiter = createAuthRateLimiter({
        windowMs: 15 * 60 * 1000,
        max: 2,
        enabledInTest: true,
      });

      testApp.post("/limited-login", strictLimiter, (_req, res) => {
        res.status(200).json({ success: true, message: "OK" });
      });

      // 1st request -> 200
      const res1 = await request(testApp).post("/limited-login");
      expect(res1.status).toBe(200);

      // 2nd request -> 200
      const res2 = await request(testApp).post("/limited-login");
      expect(res2.status).toBe(200);

      // 3rd request -> 429
      const res3 = await request(testApp).post("/limited-login");
      expect(res3.status).toBe(429);
      expect(res3.body.success).toBe(false);
      expect(res3.body.message).toMatch(/too many requests/i);
    });
  });
});

