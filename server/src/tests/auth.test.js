import request from "supertest";
import express from "express";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../app.js";
import User from "../models/User.js";
import { POLICY_VERSION } from "../constants/legalPolicy.js";
import { authenticate, requireRole } from "../middleware/auth.js";

describe("T2 Auth & Roles Suite", () => {
  let mongod;
  const originalEnv = { ...process.env };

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
    process.env.JWT_SECRET = "test_jwt_secret_key_1234567890_min_32_chars";
    process.env.ALLOWED_EMAIL_DOMAIN = "bmsce.ac.in";

    const collections = mongoose.connection.collections;
    for (const key in collections) {
      await collections[key].deleteMany({});
    }
  });

  describe("1. Configuration and Startup Checks", () => {
    it("should fail registration if ALLOWED_EMAIL_DOMAIN is missing", async () => {
      delete process.env.ALLOWED_EMAIL_DOMAIN;

      const res = await request(app).post("/api/auth/register").send({
        name: "Test Student",
        email: "test@bmsce.ac.in",
        password: "password123",
        role: "student",
        consentAccepted: true,
      });

      expect(res.status).toBe(500);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/ALLOWED_EMAIL_DOMAIN.*missing/i);
    });

    it("should throw error directly from getJwtSecret when JWT_SECRET is missing", async () => {
      delete process.env.JWT_SECRET;
      const { getJwtSecret } = await import("../middleware/auth.js");
      expect(() => getJwtSecret()).toThrow(/JWT_SECRET.*missing/i);
    });

    it("should throw error directly from getAllowedEmailDomain when ALLOWED_EMAIL_DOMAIN is missing", async () => {
      delete process.env.ALLOWED_EMAIL_DOMAIN;
      const { getAllowedEmailDomain } = await import("../controllers/auth.controller.js");
      expect(() => getAllowedEmailDomain()).toThrow(/ALLOWED_EMAIL_DOMAIN.*missing/i);
    });

    it("should strip leading '@' from ALLOWED_EMAIL_DOMAIN", async () => {
      process.env.ALLOWED_EMAIL_DOMAIN = "@bmsce.ac.in";

      const res = await request(app).post("/api/auth/register").send({
        name: "Test Student",
        email: "student1@bmsce.ac.in",
        password: "password123",
        role: "student",
        consentAccepted: true,
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.email).toBe("student1@bmsce.ac.in");
    });
  });

  describe("2. POST /api/auth/register", () => {
    it("rejects registration without consent and does not create an account", async () => {
      const res = await request(app).post("/api/auth/register").send({
        name: "No Consent",
        email: "no.consent@bmsce.ac.in",
        password: "securePassword123",
        role: "student",
      });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe("CONSENT_REQUIRED");
      expect(res.body.message).toMatch(/accept the Privacy Policy and Terms/i);
      expect(await User.findOne({ email: "no.consent@bmsce.ac.in" })).toBeNull();
    });

    it("should reject emails outside the allowed domain", async () => {
      const res = await request(app).post("/api/auth/register").send({
        name: "External User",
        email: "user@gmail.com",
        password: "password123",
        role: "student",
        consentAccepted: true,
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/domain/i);
    });

    it("should reject password length less than 8 characters", async () => {
      const res = await request(app).post("/api/auth/register").send({
        name: "Short Pass",
        email: "short@bmsce.ac.in",
        password: "pass12", // 6 chars
        role: "student",
        consentAccepted: true,
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/8 characters/i);
    });

    it("should reject public registration for admin role", async () => {
      const res = await request(app).post("/api/auth/register").send({
        name: "Hacker Admin",
        email: "admin@bmsce.ac.in",
        password: "password123",
        role: "admin",
        consentAccepted: true,
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/admin/i);
    });

    it("should return 409 for duplicate email registration", async () => {
      await request(app).post("/api/auth/register").send({
        name: "First Student",
        email: "duplicate@bmsce.ac.in",
        password: "password123",
        role: "student",
        consentAccepted: true,
      });

      const res = await request(app).post("/api/auth/register").send({
        name: "Second Student",
        email: "duplicate@bmsce.ac.in",
        password: "password456",
        role: "student",
        consentAccepted: true,
      });

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/already registered/i);
    });

    it("should register student as 'active' and return token and sanitized profile", async () => {
      const res = await request(app).post("/api/auth/register").send({
        name: "Aarav Sharma",
        email: "AARAV.CS21@BMSCE.AC.IN", // test case insensitivity & trim
        password: "securePassword123",
        role: "student",
        branch: "CSE",
        year: 3,
        rollNo: "1BM21CS001",
        consentAccepted: true,
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty("token");
      expect(res.body.data.user.email).toBe("aarav.cs21@bmsce.ac.in");
      expect(res.body.data.user.role).toBe("student");
      expect(res.body.data.user.accountStatus).toBe("active");
      expect(res.body.data.user.branch).toBe("CSE");
      expect(res.body.data.user.year).toBe(3);
      expect(res.body.data.user.rollNo).toBe("1BM21CS001");
      expect(res.body.data.user).not.toHaveProperty("passwordHash");
      const savedUser = await User.findOne({ email: "aarav.cs21@bmsce.ac.in" });
      expect(savedUser.legalConsentAcceptedAt).toBeInstanceOf(Date);
      expect(savedUser.legalConsentPolicyVersion).toBe(POLICY_VERSION);
    });

    it("should register club_lead as 'pending' without returning a token", async () => {
      const res = await request(app).post("/api/auth/register").send({
        name: "Club Lead User",
        email: "lead@bmsce.ac.in",
        password: "leadPassword123",
        role: "club_lead",
        requestedClubName: "Robotics Club",
        consentAccepted: true,
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.accountStatus).toBe("pending");
      expect(res.body.data.user.role).toBe("club_lead");
      expect(res.body.data).not.toHaveProperty("token");
      expect(res.body.data.user).not.toHaveProperty("passwordHash");
      const savedLead = await User.findOne({ email: "lead@bmsce.ac.in" });
      expect(savedLead.requestedClubName).toBe("Robotics Club");
    });

    it("should whitelist fields and force 'pending' when club_lead attempts accountStatus: 'active'", async () => {
      const res = await request(app).post("/api/auth/register").send({
        name: "Sneaky Lead",
        email: "sneaky@bmsce.ac.in",
        password: "password123",
        role: "club_lead",
        requestedClubName: "Student Developers",
        consentAccepted: true,
        accountStatus: "active", // Attacker trying privilege escalation
        pointsTotal: 9999,
        skillsEarned: { React: 50 },
        approvedBy: new mongoose.Types.ObjectId(),
      });

      expect(res.status).toBe(201);
      expect(res.body.data.user.accountStatus).toBe("pending");
      expect(res.body.data.user.pointsTotal).toBe(0);

      // Verify in DB directly
      const dbUser = await User.findOne({ email: "sneaky@bmsce.ac.in" });
      expect(dbUser.accountStatus).toBe("pending");
      expect(dbUser.pointsTotal).toBe(0);
      expect(dbUser.approvedBy).toBeNull();
    });

    it("rejects HTML-like or overlong requested club names", async () => {
      const response = await request(app).post("/api/auth/register").send({
        name: "HTML Lead", email: "html.lead@bmsce.ac.in", password: "leadPassword123",
        role: "club_lead", consentAccepted: true, requestedClubName: "<b>Robotics</b>",
      });
      expect(response.status).toBe(400);
      expect(response.body.message).toMatch(/club name/i);
    });
  });

  describe("3. POST /api/auth/login", () => {
    beforeEach(async () => {
      // Seed an active student
      const passwordHash = await bcrypt.hash("studentPass123", 10);
      await User.create({
        name: "Active Student",
        email: "student@bmsce.ac.in",
        passwordHash,
        role: "student",
        accountStatus: "active",
      });

      // Seed a pending club lead
      const leadHash = await bcrypt.hash("leadPass123", 10);
      await User.create({
        name: "Pending Lead",
        email: "lead@bmsce.ac.in",
        passwordHash: leadHash,
        role: "club_lead",
        accountStatus: "pending",
      });

      // Seed a suspended student
      const suspendedHash = await bcrypt.hash("suspendedPass123", 10);
      await User.create({
        name: "Suspended Student",
        email: "suspended@bmsce.ac.in",
        passwordHash: suspendedHash,
        role: "student",
        accountStatus: "suspended",
      });
    });

    it("should log in active student and return token and profile without passwordHash", async () => {
      const res = await request(app).post("/api/auth/login").send({
        email: "student@bmsce.ac.in",
        password: "studentPass123",
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty("token");
      expect(res.body.data.user.email).toBe("student@bmsce.ac.in");
      expect(res.body.data.user).not.toHaveProperty("passwordHash");

      // Verify token payload
      const decoded = jwt.verify(res.body.data.token, process.env.JWT_SECRET);
      expect(decoded.role).toBe("student");
      expect(decoded).toHaveProperty("id");
      expect(decoded).toHaveProperty("clubId");
    });

    it("should reject wrong password with generic 401 error message", async () => {
      const res = await request(app).post("/api/auth/login").send({
        email: "student@bmsce.ac.in",
        password: "wrongPassword123",
      });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe("Invalid email or password");
    });

    it("should reject non-existent user with generic 401 error message", async () => {
      const res = await request(app).post("/api/auth/login").send({
        email: "nonexistent@bmsce.ac.in",
        password: "somePassword123",
      });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe("Invalid email or password");
    });

    it("should reject wrong domain on login with the same generic 401 error message", async () => {
      const res = await request(app).post("/api/auth/login").send({
        email: "student@gmail.com",
        password: "studentPass123",
      });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe("Invalid email or password");
    });

    it("should reject pending club lead login with 403 and clear message", async () => {
      const res = await request(app).post("/api/auth/login").send({
        email: "lead@bmsce.ac.in",
        password: "leadPass123",
      });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/pending admin approval/i);
    });

    it("should reject suspended user login with 403 and clear message", async () => {
      const res = await request(app).post("/api/auth/login").send({
        email: "suspended@bmsce.ac.in",
        password: "suspendedPass123",
      });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/suspended/i);
    });
  });

  describe("4. GET /api/auth/me", () => {
    let studentToken;
    let studentUser;

    beforeEach(async () => {
      const passwordHash = await bcrypt.hash("pass123456", 10);
      studentUser = await User.create({
        name: "Test Me Student",
        email: "me@bmsce.ac.in",
        passwordHash,
        role: "student",
        accountStatus: "active",
        branch: "ISE",
        year: 2,
      });

      studentToken = jwt.sign(
        { id: studentUser._id.toString(), role: studentUser.role, clubId: null },
        process.env.JWT_SECRET,
        { algorithm: "HS256", expiresIn: "7d" }
      );
    });

    it("should return current user profile for valid Bearer token", async () => {
      const res = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${studentToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.email).toBe("me@bmsce.ac.in");
      expect(res.body.data.user.branch).toBe("ISE");
      expect(res.body.data.user).not.toHaveProperty("passwordHash");
    });

    it("should reject request without Authorization header", async () => {
      const res = await request(app).get("/api/auth/me");

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it("should reject invalid/tampered token", async () => {
      const res = await request(app)
        .get("/api/auth/me")
        .set("Authorization", "Bearer invalid.token.payload");

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it("should reject old token if user status was changed to suspended in DB (DB-driven auth)", async () => {
      // Suspend the user in DB
      studentUser.accountStatus = "suspended";
      await studentUser.save();

      const res = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${studentToken}`);

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/suspended/i);
    });
  });

  describe("5. NoSQL Injection Guards", () => {
    it("should reject register when email is an object (NoSQL injection)", async () => {
      const res = await request(app).post("/api/auth/register").send({
        name: "Injector",
        email: { $gt: "" },
        password: "password123",
        role: "student",
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/string/i);
    });

    it("should reject register when password is an object (NoSQL injection)", async () => {
      const res = await request(app).post("/api/auth/register").send({
        name: "Injector",
        email: "inject@bmsce.ac.in",
        password: { $gt: "" },
        role: "student",
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/string/i);
    });

    it("should reject login when email is an object (NoSQL injection)", async () => {
      const res = await request(app).post("/api/auth/login").send({
        email: { $gt: "" },
        password: "x",
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it("should reject login when password is an object (NoSQL injection)", async () => {
      const res = await request(app).post("/api/auth/login").send({
        email: "test@bmsce.ac.in",
        password: { $gt: "" },
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });

  describe("6. Password Max Length", () => {
    it("should reject registration with password exceeding 72 characters", async () => {
      const longPassword = "a".repeat(73);
      const res = await request(app).post("/api/auth/register").send({
        name: "Long Pass User",
        email: "longpass@bmsce.ac.in",
        password: longPassword,
        role: "student",
        consentAccepted: true,
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/72/);
    });

    it("should allow registration with password exactly 72 characters", async () => {
      const exactPassword = "a".repeat(72);
      const res = await request(app).post("/api/auth/register").send({
        name: "Exact Pass User",
        email: "exactpass@bmsce.ac.in",
        password: exactPassword,
        role: "student",
        consentAccepted: true,
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
    });
  });

  describe("7. Duplicate Key Race Condition (E11000 → 409)", () => {
    it("should return 409 when duplicate key error hits on User.create (race condition)", async () => {
      // Fire two parallel register requests with the same email
      const payload = {
        name: "Race User",
        email: "race@bmsce.ac.in",
        password: "racePassword123",
        role: "student",
        consentAccepted: true,
      };

      const [res1, res2] = await Promise.all([
        request(app).post("/api/auth/register").send(payload),
        request(app).post("/api/auth/register").send(payload),
      ]);

      const statuses = [res1.status, res2.status].sort();
      // One must be 201 (created), the other 409 (duplicate)
      expect(statuses).toEqual([201, 409]);

      // The 409 response should have the correct error message
      const failedRes = res1.status === 409 ? res1 : res2;
      expect(failedRes.body.success).toBe(false);
      expect(failedRes.body.message).toMatch(/already registered/i);
    });
  });

  describe("8. Role Middleware (requireRole)", () => {
    let testApp;

    beforeAll(() => {
      testApp = express();
      testApp.use(express.json());
      testApp.get("/admin-only", authenticate, requireRole("admin"), (_req, res) => {
        res.status(200).json({ success: true, message: "Welcome Admin" });
      });
      testApp.get(
        "/student-or-lead",
        authenticate,
        requireRole("student", "club_lead"),
        (_req, res) => {
          res.status(200).json({ success: true, message: "Welcome Student or Lead" });
        }
      );
    });

    it("should block student from admin-only route with 403 Forbidden", async () => {
      const passwordHash = await bcrypt.hash("pass123456", 10);
      const student = await User.create({
        name: "Standard Student",
        email: "std@bmsce.ac.in",
        passwordHash,
        role: "student",
        accountStatus: "active",
      });

      const token = jwt.sign(
        { id: student._id.toString(), role: "student", clubId: null },
        process.env.JWT_SECRET,
        { algorithm: "HS256", expiresIn: "7d" }
      );

      const res = await request(testApp)
        .get("/admin-only")
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/insufficient|forbidden/i);
    });

    it("should allow admin access to admin-only route with 200 OK", async () => {
      const passwordHash = await bcrypt.hash("pass123456", 10);
      const admin = await User.create({
        name: "Super Admin",
        email: "admin@bmsce.ac.in",
        passwordHash,
        role: "admin",
        accountStatus: "active",
      });

      const token = jwt.sign(
        { id: admin._id.toString(), role: "admin", clubId: null },
        process.env.JWT_SECRET,
        { algorithm: "HS256", expiresIn: "7d" }
      );

      const res = await request(testApp)
        .get("/admin-only")
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toBe("Welcome Admin");
    });
  });
});
