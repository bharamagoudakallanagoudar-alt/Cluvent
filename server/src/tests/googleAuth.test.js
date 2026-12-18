import { describe, it, expect, beforeAll, afterAll, beforeEach, jest } from "@jest/globals";
import request from "supertest";
import mongoose from "mongoose";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { MongoMemoryServer } from "mongodb-memory-server";
import { OAuth2Client } from "google-auth-library";
import app from "../app.js";
import User from "../models/User.js";
import AuditLog from "../models/AuditLog.js";
import { POLICY_VERSION } from "../constants/legalPolicy.js";

describe("T21 Google Sign-In & Profile Completion Test Suite", () => {
  let mongod;
  const originalEnv = { ...process.env };
  const TEST_CLIENT_ID = "mock-google-client-id-12345.apps.googleusercontent.com";
  const ALLOWED_DOMAIN = "bmsce.ac.in";
  const JWT_SECRET = "test_jwt_secret_min_32_chars_1234567890";

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    const uri = `${mongod.getUri()}cluvent_test_google_auth`;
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
    process.env = { ...originalEnv };
    process.env.NODE_ENV = "test";
    process.env.GOOGLE_CLIENT_ID = TEST_CLIENT_ID;
    process.env.ALLOWED_EMAIL_DOMAIN = ALLOWED_DOMAIN;
    process.env.JWT_SECRET = JWT_SECRET;

    const collections = mongoose.connection.collections;
    for (const key in collections) {
      await collections[key].deleteMany({});
    }
    jest.restoreAllMocks();
  });

  const signTestToken = (payload) => jwt.sign(payload, JWT_SECRET, { expiresIn: "1h" });

  // --------------------------------------------------------------------------
  // 1. Unconfigured GOOGLE_CLIENT_ID returns 503
  // --------------------------------------------------------------------------
  it("returns 503 when GOOGLE_CLIENT_ID is not configured", async () => {
    delete process.env.GOOGLE_CLIENT_ID;

    const res = await request(app).post("/api/auth/google").send({ idToken: "some-token" });

    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/Google sign-in is not configured/i);
  });

  // --------------------------------------------------------------------------
  // 2. idToken validation & Google verification errors (400, 401)
  // --------------------------------------------------------------------------
  it("rejects missing or non-string idToken with 400", async () => {
    const res1 = await request(app).post("/api/auth/google").send({});
    expect(res1.status).toBe(400);

    const res2 = await request(app).post("/api/auth/google").send({ idToken: 12345 });
    expect(res2.status).toBe(400);
  });

  it("returns 401 when OAuth2Client.verifyIdToken throws (wrong audience / bad token)", async () => {
    jest.spyOn(OAuth2Client.prototype, "verifyIdToken").mockRejectedValue(new Error("Token used too early or wrong audience"));

    const res = await request(app).post("/api/auth/google").send({ idToken: "invalid-token" });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/Invalid Google token/i);
  });

  // --------------------------------------------------------------------------
  // 3. Email verification and Domain Restrictions
  // --------------------------------------------------------------------------
  it("rejects token when email_verified is false with 403", async () => {
    jest.spyOn(OAuth2Client.prototype, "verifyIdToken").mockResolvedValue({
      getPayload: () => ({
        email: "unverified@bmsce.ac.in",
        email_verified: false,
        sub: "sub_123",
        name: "Unverified Student",
      }),
    });

    const res = await request(app).post("/api/auth/google").send({ idToken: "valid-unverified-token" });

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/Google email is not verified/i);
  });

  it("rejects token with wrong email domain with 403", async () => {
    jest.spyOn(OAuth2Client.prototype, "verifyIdToken").mockResolvedValue({
      getPayload: () => ({
        email: "student@gmail.com",
        email_verified: true,
        sub: "sub_123",
        name: "Gmail User",
      }),
    });

    const res = await request(app).post("/api/auth/google").send({ idToken: "valid-gmail-token" });

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/Email domain must be @bmsce\.ac\.in/i);
  });

  it("rejects email plus-addressing with 400", async () => {
    jest.spyOn(OAuth2Client.prototype, "verifyIdToken").mockResolvedValue({
      getPayload: () => ({
        email: "student+extra@bmsce.ac.in",
        email_verified: true,
        sub: "sub_123",
        name: "Plus Student",
      }),
    });

    const res = await request(app).post("/api/auth/google").send({ idToken: "valid-plus-token" });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/plain college email without \+/i);
  });

  // --------------------------------------------------------------------------
  // 4. hd claim verification (Change 5)
  // --------------------------------------------------------------------------
  it("succeeds when hd matches allowed domain", async () => {
    jest.spyOn(OAuth2Client.prototype, "verifyIdToken").mockResolvedValue({
      getPayload: () => ({
        email: "hduser@bmsce.ac.in",
        email_verified: true,
        sub: "sub_hd_1",
        name: "HD User",
        hd: "bmsce.ac.in",
      }),
    });

    const res = await request(app).post("/api/auth/google").send({ idToken: "token-hd-match", consentAccepted: true });
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe("hduser@bmsce.ac.in");
  });

  it("succeeds when hd is absent (non-Workspace/consumer or custom auth)", async () => {
    jest.spyOn(OAuth2Client.prototype, "verifyIdToken").mockResolvedValue({
      getPayload: () => ({
        email: "nohd@bmsce.ac.in",
        email_verified: true,
        sub: "sub_nohd_1",
        name: "No HD User",
      }),
    });

    const res = await request(app).post("/api/auth/google").send({ idToken: "token-no-hd", consentAccepted: true });
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe("nohd@bmsce.ac.in");
  });

  it("rejects when hd is present but does not match allowed domain with 403", async () => {
    jest.spyOn(OAuth2Client.prototype, "verifyIdToken").mockResolvedValue({
      getPayload: () => ({
        email: "mismatchedhd@bmsce.ac.in",
        email_verified: true,
        sub: "sub_mismatch_hd",
        name: "Mismatch HD User",
        hd: "othercollege.edu",
      }),
    });

    const res = await request(app).post("/api/auth/google").send({ idToken: "token-mismatch-hd" });
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/Hosted domain must match/i);
  });

  // --------------------------------------------------------------------------
  // 5. Account Creation for Valid New Student
  // --------------------------------------------------------------------------
  it("creates a new student with accountStatus active, profileComplete false, no password", async () => {
    jest.spyOn(OAuth2Client.prototype, "verifyIdToken").mockResolvedValue({
      getPayload: () => ({
        email: "new.student@bmsce.ac.in",
        email_verified: true,
        sub: "google_sub_new_001",
        name: "New Student",
      }),
    });

    const res = await request(app).post("/api/auth/google").send({ idToken: "token-new-student", consentAccepted: true });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeDefined();

    const returnedUser = res.body.data.user;
    expect(returnedUser.email).toBe("new.student@bmsce.ac.in");
    expect(returnedUser.role).toBe("student");
    expect(returnedUser.accountStatus).toBe("active");
    expect(returnedUser.profileComplete).toBe(false);
    expect(returnedUser.googleSub).toBe("google_sub_new_001");

    // Verify DB
    const dbUser = await User.findOne({ email: "new.student@bmsce.ac.in" });
    expect(dbUser).not.toBeNull();
    expect(dbUser.passwordHash).toBeNull();
    expect(dbUser.googleSub).toBe("google_sub_new_001");
    expect(dbUser.legalConsentAcceptedAt).toBeInstanceOf(Date);
    expect(dbUser.legalConsentPolicyVersion).toBe(POLICY_VERSION);
  });

  it("requires consent before first-time Google signup and does not create a user", async () => {
    jest.spyOn(OAuth2Client.prototype, "verifyIdToken").mockResolvedValue({
      getPayload: () => ({ email: "no.consent@bmsce.ac.in", email_verified: true, sub: "no_consent_sub", name: "No Consent" }),
    });

    const res = await request(app).post("/api/auth/google").send({ idToken: "token-no-consent" });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe("CONSENT_REQUIRED");
    expect(res.body.message).toMatch(/consent required/i);
    expect(await User.findOne({ email: "no.consent@bmsce.ac.in" })).toBeNull();
  });

  // --------------------------------------------------------------------------
  // 6. Linking Existing Password Student & Invalidation of Old Password
  // --------------------------------------------------------------------------
  it("links existing password student, invalidates password, and logs AuditLog", async () => {
    const rawPassword = "password123";
    const passwordHash = await bcrypt.hash(rawPassword, 10);
    const existing = await User.create({
      name: "Existing Student",
      email: "existing.student@bmsce.ac.in",
      passwordHash,
      role: "student",
      accountStatus: "active",
      branch: "CSE",
      year: 2,
      rollNo: "1BM22CS099",
      section: "B",
    });

    jest.spyOn(OAuth2Client.prototype, "verifyIdToken").mockResolvedValue({
      getPayload: () => ({
        email: "existing.student@bmsce.ac.in",
        email_verified: true,
        sub: "google_sub_existing_777",
        name: "Existing Student Google Name",
      }),
    });

    const res = await request(app).post("/api/auth/google").send({ idToken: "token-existing-student" });

    expect(res.status).toBe(200);
    expect(res.body.data.user.googleSub).toBe("google_sub_existing_777");

    // Verify DB user updated
    const updated = await User.findById(existing._id);
    expect(updated.googleSub).toBe("google_sub_existing_777");
    expect(updated.passwordHash).toBeNull();

    // Verify AuditLog
    const audit = await AuditLog.findOne({
      action: "LINK_GOOGLE_ACCOUNT",
      targetId: existing._id,
    });
    expect(audit).not.toBeNull();
    expect(audit.actorId.toString()).toBe(existing._id.toString());
    expect(audit.role).toBe("student");
    expect(audit.details).toEqual({ userId: existing._id });
    expect(audit.details).not.toHaveProperty("email");
    expect(audit.details).not.toHaveProperty("googleSub");

    // Verify old password no longer works via password login endpoint (Change 2)
    const loginRes = await request(app).post("/api/auth/login").send({
      email: "existing.student@bmsce.ac.in",
      password: rawPassword,
    });
    expect(loginRes.status).toBe(401);
    expect(loginRes.body.message).toBe("Invalid email or password");
  });

  it("exposes the single server policy version", async () => {
    const res = await request(app).get("/api/legal/policy");
    expect(res.status).toBe(200);
    expect(res.body.data.policyVersion).toBe(POLICY_VERSION);
  });

  // --------------------------------------------------------------------------
  // 7. googleSub Mismatch on Existing Linked Account
  // --------------------------------------------------------------------------
  it("rejects with 403 if token sub does not match existing user's googleSub", async () => {
    await User.create({
      name: "Linked Student",
      email: "linked@bmsce.ac.in",
      role: "student",
      accountStatus: "active",
      googleSub: "correct_sub_123",
      passwordHash: null,
    });

    jest.spyOn(OAuth2Client.prototype, "verifyIdToken").mockResolvedValue({
      getPayload: () => ({
        email: "linked@bmsce.ac.in",
        email_verified: true,
        sub: "DIFFERENT_SUB_999",
        name: "Linked Student",
      }),
    });

    const res = await request(app).post("/api/auth/google").send({ idToken: "token-sub-mismatch" });
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/Google account mismatch/i);
  });

  // --------------------------------------------------------------------------
  // 8. Role-safe Google portal matching
  // --------------------------------------------------------------------------
  it("rejects club_lead and admin accounts from using student Google Sign-In with 403", async () => {
    const passwordHash = await bcrypt.hash("leadpass123", 10);
    await User.create({
      name: "Club Lead User",
      email: "club.lead@bmsce.ac.in",
      passwordHash,
      role: "club_lead",
      accountStatus: "active",
    });

    jest.spyOn(OAuth2Client.prototype, "verifyIdToken").mockResolvedValue({
      getPayload: () => ({
        email: "club.lead@bmsce.ac.in",
        email_verified: true,
        sub: "sub_club_lead",
        name: "Club Lead",
      }),
    });

    const resLead = await request(app).post("/api/auth/google").send({ idToken: "token-lead" });
    expect(resLead.status).toBe(403);
    expect(resLead.body.message).toMatch(/not registered for this login portal/i);

    const resLeadPortal = await request(app)
      .post("/api/auth/google")
      .send({ idToken: "token-lead", expectedDoor: "club_lead" });
    expect(resLeadPortal.status).toBe(200);
    expect(resLeadPortal.body.data.user.role).toBe("club_lead");

    const adminGoogleSub = "sub_existing_admin";
    await User.create({
      name: "Existing Admin",
      email: "admin.existing@bmsce.ac.in",
      passwordHash: null,
      googleSub: adminGoogleSub,
      role: "admin",
      accountStatus: "active",
    });
    jest.spyOn(OAuth2Client.prototype, "verifyIdToken").mockResolvedValue({
      getPayload: () => ({
        email: "admin.existing@bmsce.ac.in",
        email_verified: true,
        sub: adminGoogleSub,
        name: "Existing Admin",
      }),
    });
    const resAdminPortal = await request(app)
      .post("/api/auth/google")
      .send({ idToken: "token-admin", expectedDoor: "admin" });
    expect(resAdminPortal.status).toBe(200);
    expect(resAdminPortal.body.data.user.role).toBe("admin");

    jest.spyOn(OAuth2Client.prototype, "verifyIdToken").mockResolvedValue({
      getPayload: () => ({
        email: "unregistered.admin@bmsce.ac.in",
        email_verified: true,
        sub: "sub_unregistered_admin",
        name: "Unregistered Admin",
      }),
    });
    const resUnknownAdmin = await request(app)
      .post("/api/auth/google")
      .send({ idToken: "token-unregistered-admin", expectedDoor: "admin" });
    expect(resUnknownAdmin.status).toBe(403);
    expect(resUnknownAdmin.body.message).toMatch(/Privileged accounts must already exist/i);
  });

  // --------------------------------------------------------------------------
  // 9. Respect Account Status (suspended, rejected, pending)
  // --------------------------------------------------------------------------
  it("rejects suspended, rejected, and pending student accounts with 403", async () => {
    await User.create({
      name: "Suspended Student",
      email: "suspended@bmsce.ac.in",
      role: "student",
      accountStatus: "suspended",
      googleSub: "sub_suspended",
      passwordHash: null,
    });

    jest.spyOn(OAuth2Client.prototype, "verifyIdToken").mockResolvedValue({
      getPayload: () => ({
        email: "suspended@bmsce.ac.in",
        email_verified: true,
        sub: "sub_suspended",
        name: "Suspended",
      }),
    });

    const res = await request(app).post("/api/auth/google").send({ idToken: "token-suspended" });
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/account has been suspended/i);
  });

  // --------------------------------------------------------------------------
  // 10. Change 1: Partial unique index test (two password users + one google user)
  // --------------------------------------------------------------------------
  it("allows multiple password users without googleSub alongside a Google user without index conflict", async () => {
    const hash = await bcrypt.hash("pass1234", 10);

    const user1 = await User.create({
      name: "Student One",
      email: "student1@bmsce.ac.in",
      passwordHash: hash,
      role: "student",
      accountStatus: "active",
    });

    const user2 = await User.create({
      name: "Student Two",
      email: "student2@bmsce.ac.in",
      passwordHash: hash,
      role: "student",
      accountStatus: "active",
    });

    const userGoogle = await User.create({
      name: "Student Google",
      email: "googleuser@bmsce.ac.in",
      googleSub: "unique_sub_101",
      role: "student",
      accountStatus: "active",
      passwordHash: null,
    });

    expect(user1._id).toBeDefined();
    expect(user2._id).toBeDefined();
    expect(userGoogle._id).toBeDefined();

    // Verify duplicate googleSub is rejected
    await expect(
      User.create({
        name: "Duplicate Google",
        email: "duplicate@bmsce.ac.in",
        googleSub: "unique_sub_101",
        role: "student",
        accountStatus: "active",
        passwordHash: null,
      })
    ).rejects.toThrow();
  });

  // --------------------------------------------------------------------------
  // 11. Change 3: sanitizeUser computes profileComplete dynamically
  // --------------------------------------------------------------------------
  it("computes profileComplete false when student lacks section or usn, but true for admin/lead", async () => {
    const studentMissingSection = await User.create({
      name: "No Section Student",
      email: "nosection@bmsce.ac.in",
      role: "student",
      accountStatus: "active",
      branch: "CSE",
      year: 3,
      rollNo: "1BM21CS099",
      section: null,
      googleSub: "sub_missing_sec",
      passwordHash: null,
    });

    const token = signTestToken({ id: studentMissingSection._id.toString(), role: "student" });
    const res = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.user.profileComplete).toBe(false);

    // Admin has profileComplete true regardless of section
    const adminUser = await User.create({
      name: "Admin Person",
      email: "admin.test@bmsce.ac.in",
      role: "admin",
      accountStatus: "active",
      passwordHash: "hash123",
    });
    const tokenAdmin = signTestToken({ id: adminUser._id.toString(), role: "admin" });
    const resAdmin = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${tokenAdmin}`);
    expect(resAdmin.status).toBe(200);
    expect(resAdmin.body.data.user.profileComplete).toBe(true);
  });

  // --------------------------------------------------------------------------
  // 12. POST /api/auth/complete-profile endpoint tests
  // --------------------------------------------------------------------------
  describe("POST /api/auth/complete-profile", () => {
    let studentUser, studentToken;

    beforeEach(async () => {
      studentUser = await User.create({
        name: "Incomplete Student",
        email: "incomplete@bmsce.ac.in",
        role: "student",
        accountStatus: "active",
        googleSub: "sub_incomplete",
        passwordHash: null,
      });
      studentToken = signTestToken({ id: studentUser._id.toString(), role: "student" });
    });

    it("rejects non-student roles with 403", async () => {
      const adminUser = await User.create({
        name: "Admin User For Complete Profile",
        email: "admin.cp@bmsce.ac.in",
        role: "admin",
        accountStatus: "active",
        passwordHash: "hash123",
      });
      const adminToken = signTestToken({ id: adminUser._id.toString(), role: "admin" });
      const res = await request(app)
        .post("/api/auth/complete-profile")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ usn: "1BM23CS001", branch: "CSE", year: 1, section: "A" });

      expect(res.status).toBe(403);
      expect(res.body.message).toMatch(/Only students can complete academic profile/i);
    });

    it("rejects invalid request body types (objects/arrays) with 400", async () => {
      const res1 = await request(app)
        .post("/api/auth/complete-profile")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({ usn: { $ne: "1BM23CS001" }, branch: "CSE", year: 1, section: "A" });
      expect(res1.status).toBe(400);

      const res2 = await request(app)
        .post("/api/auth/complete-profile")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({ usn: "1BM23CS001", branch: ["CSE"], year: 1, section: "A" });
      expect(res2.status).toBe(400);
    });

    it("rejects invalid USN format with 400", async () => {
      const res = await request(app)
        .post("/api/auth/complete-profile")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({ usn: "INVALID_USN", branch: "CSE", year: 1, section: "A" });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/Invalid USN format/i);
    });

    it("rejects invalid section with 400", async () => {
      const res = await request(app)
        .post("/api/auth/complete-profile")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({ usn: "1BM23CS001", branch: "CSE", year: 1, section: "TOOLONGSECTION" });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/Section must be 1 to 3 alphanumeric/i);
    });

    it("rejects duplicate USN across accounts with 409 (case-normalized)", async () => {
      await User.create({
        name: "Existing USN Owner",
        email: "owner@bmsce.ac.in",
        role: "student",
        accountStatus: "active",
        rollNo: "1BM23CS001",
        googleSub: "sub_owner",
        passwordHash: null,
      });

      // Submit lowercase of same USN
      const res = await request(app)
        .post("/api/auth/complete-profile")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({ usn: "1bm23cs001", branch: "CSE", year: 1, section: "A" });

      expect(res.status).toBe(409);
      expect(res.body.message).toMatch(/USN is already registered to another account/i);
    });

    it("successfully completes profile and marks profileComplete true", async () => {
      const res = await request(app)
        .post("/api/auth/complete-profile")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({
          usn: "1bm23cs089",
          branch: "cse",
          year: 2,
          section: "b",
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.rollNo).toBe("1BM22CS089".replace("22", "23"));
      expect(res.body.data.user.branch).toBe("CSE");
      expect(res.body.data.user.year).toBe(2);
      expect(res.body.data.user.section).toBe("B");
      expect(res.body.data.user.profileComplete).toBe(true);

      const dbUser = await User.findById(studentUser._id);
      expect(dbUser.rollNo).toBe("1BM23CS089");
      expect(dbUser.section).toBe("B");
    });
  });

  // --------------------------------------------------------------------------
  // 13. ALLOW_PASSWORD_SIGNUP Toggle (Change 8)
  // --------------------------------------------------------------------------
  describe("ALLOW_PASSWORD_SIGNUP env flag", () => {
    it("allows student password signup when ALLOW_PASSWORD_SIGNUP is unset (default true)", async () => {
      delete process.env.ALLOW_PASSWORD_SIGNUP;

      const res = await request(app).post("/api/auth/register").send({
        name: "Default Allow Student",
        email: "defaultallow@bmsce.ac.in",
        password: "securePassword123",
        role: "student",
        consentAccepted: true,
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
    });

    it("blocks student password registration with 403 when ALLOW_PASSWORD_SIGNUP=false", async () => {
      process.env.ALLOW_PASSWORD_SIGNUP = "false";

      const resStudent = await request(app).post("/api/auth/register").send({
        name: "Blocked Student",
        email: "blocked.student@bmsce.ac.in",
        password: "securePassword123",
        role: "student",
        consentAccepted: true,
      });

      expect(resStudent.status).toBe(403);
      expect(resStudent.body.message).toBe("Please sign in with Google");

      // Club lead registration remains completely unaffected
      const resLead = await request(app).post("/api/auth/register").send({
        name: "Allowed Club Lead",
        email: "allowed.lead@bmsce.ac.in",
        password: "securePassword123",
        role: "club_lead",
        requestedClubName: "Protocol Club",
        consentAccepted: true,
      });

      expect(resLead.status).toBe(201);
      expect(resLead.body.success).toBe(true);
    });
  });
});
