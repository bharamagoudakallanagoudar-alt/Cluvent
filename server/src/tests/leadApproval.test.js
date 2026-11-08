import request from "supertest";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../app.js";
import User from "../models/User.js";
import Club from "../models/Club.js";

describe("T3 Club Lead Approval Suite", () => {
  let mongod;
  const originalEnv = { ...process.env };
  const JWT_SECRET = "test_jwt_secret_key_1234567890_min_32_chars";

  let adminUser;
  let adminToken;
  let studentUser;
  let studentToken;
  let clubLeadUser;
  let clubLeadToken;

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

    const collections = mongoose.connection.collections;
    for (const key in collections) {
      await collections[key].deleteMany({});
    }

    const passwordHash = await bcrypt.hash("password123", 10);

    // Seed Admin
    adminUser = await User.create({
      name: "Admin User",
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

    // Seed Active Student
    studentUser = await User.create({
      name: "Student User",
      email: "student@bmsce.ac.in",
      passwordHash,
      role: "student",
      accountStatus: "active",
    });
    studentToken = jwt.sign(
      { id: studentUser._id.toString(), role: "student", clubId: null },
      JWT_SECRET,
      { algorithm: "HS256", expiresIn: "7d" }
    );

    // Seed Active Club Lead
    clubLeadUser = await User.create({
      name: "Lead User",
      email: "lead@bmsce.ac.in",
      passwordHash,
      role: "club_lead",
      accountStatus: "active",
    });
    clubLeadToken = jwt.sign(
      { id: clubLeadUser._id.toString(), role: "club_lead", clubId: null },
      JWT_SECRET,
      { algorithm: "HS256", expiresIn: "7d" }
    );
  });

  describe("1. Access Control & Authorization", () => {
    it("should reject unauthenticated requests with 401", async () => {
      const res = await request(app).get("/api/admin/club-leads/pending");
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it("should reject student role from accessing admin endpoints with 403", async () => {
      const res = await request(app)
        .get("/api/admin/club-leads/pending")
        .set("Authorization", `Bearer ${studentToken}`);
      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });

    it("should reject club_lead role from accessing admin endpoints with 403", async () => {
      const res = await request(app)
        .get("/api/admin/club-leads/pending")
        .set("Authorization", `Bearer ${clubLeadToken}`);
      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });

    it("should allow admin role to access admin endpoints", async () => {
      const res = await request(app)
        .get("/api/admin/club-leads/pending")
        .set("Authorization", `Bearer ${adminToken}`);
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });

  describe("2. GET /api/admin/club-leads/pending", () => {
    it("should list only pending club leads and omit passwordHash", async () => {
      const passwordHash = await bcrypt.hash("secretPass123", 10);

      // Create a club
      const club = await Club.create({
        name: "Coding Club",
        description: "BMSCE Coding Club",
      });

      // Create 2 pending club leads
      await User.create({
        name: "Pending Lead 1",
        email: "pending1@bmsce.ac.in",
        passwordHash,
        role: "club_lead",
        accountStatus: "pending",
        branch: "CSE",
        year: 3,
        rollNo: "1BM21CS001",
        clubId: club._id,
      });

      await User.create({
        name: "Pending Lead 2",
        email: "pending2@bmsce.ac.in",
        passwordHash,
        role: "club_lead",
        accountStatus: "pending",
        branch: "ISE",
        year: 2,
        rollNo: "1BM22IS002",
      });

      // Create rejected and suspended leads (should NOT appear)
      await User.create({
        name: "Rejected Lead",
        email: "rejected@bmsce.ac.in",
        passwordHash,
        role: "club_lead",
        accountStatus: "rejected",
      });

      await User.create({
        name: "Suspended Lead",
        email: "suspended@bmsce.ac.in",
        passwordHash,
        role: "club_lead",
        accountStatus: "suspended",
      });

      const res = await request(app)
        .get("/api/admin/club-leads/pending")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      const list = Array.isArray(res.body.data) ? res.body.data : res.body.data.leads;
      expect(list).toHaveLength(2);

      // Verify returned fields and strictly verify passwordHash is absent
      for (const item of list) {
        expect(item).toHaveProperty("id");
        expect(item).toHaveProperty("name");
        expect(item).toHaveProperty("email");
        expect(item).toHaveProperty("createdAt");
        expect(item).not.toHaveProperty("passwordHash");
        expect(item).not.toHaveProperty("__v");
      }

      expect(list.map((u) => u.email).sort()).toEqual([
        "pending1@bmsce.ac.in",
        "pending2@bmsce.ac.in",
      ]);
    });

    it("should limit pending leads to at most 50", async () => {
      const passwordHash = await bcrypt.hash("pass", 10);
      const docs = [];
      for (let i = 1; i <= 55; i++) {
        docs.push({
          name: `Pending ${i}`,
          email: `lead${i}@bmsce.ac.in`,
          passwordHash,
          role: "club_lead",
          accountStatus: "pending",
        });
      }
      await User.insertMany(docs);

      const res = await request(app)
        .get("/api/admin/club-leads/pending")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      const list = Array.isArray(res.body.data) ? res.body.data : res.body.data.leads;
      expect(list.length).toBeLessThanOrEqual(50);
    });
  });

  describe("3. PUT /api/admin/club-leads/:id/approve", () => {
    let club;
    let pendingLead;

    beforeEach(async () => {
      club = await Club.create({
        name: "Robotics Club",
        description: "Robotics and Automation Club",
      });

      const passwordHash = await bcrypt.hash("pass123", 10);
      pendingLead = await User.create({
        name: "Robotics Lead",
        email: "robotics.lead@bmsce.ac.in",
        passwordHash,
        role: "club_lead",
        accountStatus: "pending",
        clubId: club._id,
      });
    });

    it("should approve pending club lead, activate user, and set club leadId atomically", async () => {
      const res = await request(app)
        .put(`/api/admin/club-leads/${pendingLead._id}/approve`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      // Verify in DB
      const updatedUser = await User.findById(pendingLead._id);
      expect(updatedUser.accountStatus).toBe("active");
      expect(updatedUser.approvedBy.toString()).toBe(adminUser._id.toString());
      expect(updatedUser.approvedAt).toBeDefined();

      const updatedClub = await Club.findById(club._id);
      expect(updatedClub.leadId.toString()).toBe(pendingLead._id.toString());
    });

    it("should also work via POST /api/admin/club-leads/:id/approve", async () => {
      const res = await request(app)
        .post(`/api/admin/club-leads/${pendingLead._id}/approve`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it("should return 409 if club already has an assigned lead", async () => {
      // Assign another user as lead to the club
      const otherLead = await User.create({
        name: "Existing Lead",
        email: "existing.lead@bmsce.ac.in",
        passwordHash: "hash",
        role: "club_lead",
        accountStatus: "active",
        clubId: club._id,
      });
      club.leadId = otherLead._id;
      await club.save();

      const res = await request(app)
        .put(`/api/admin/club-leads/${pendingLead._id}/approve`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/already/i);

      // Verify pending lead was NOT activated
      const unchangedUser = await User.findById(pendingLead._id);
      expect(unchangedUser.accountStatus).toBe("pending");
    });

    it("should handle parallel approval race condition: exactly one succeeds, the other gets 409", async () => {
      // Create a second pending lead for the SAME club
      const secondPendingLead = await User.create({
        name: "Second Robotics Lead",
        email: "second.robotics@bmsce.ac.in",
        passwordHash: "hash",
        role: "club_lead",
        accountStatus: "pending",
        clubId: club._id,
      });

      // Fire both approvals in parallel
      const [res1, res2] = await Promise.all([
        request(app)
          .put(`/api/admin/club-leads/${pendingLead._id}/approve`)
          .set("Authorization", `Bearer ${adminToken}`),
        request(app)
          .put(`/api/admin/club-leads/${secondPendingLead._id}/approve`)
          .set("Authorization", `Bearer ${adminToken}`),
      ]);

      const statuses = [res1.status, res2.status].sort();
      expect(statuses).toEqual([200, 409]);

      // Verify the club leadId in DB matches the one that succeeded
      const finalClub = await Club.findById(club._id);
      const successfulUserId = res1.status === 200 ? pendingLead._id : secondPendingLead._id;
      const failedUserId = res1.status === 409 ? pendingLead._id : secondPendingLead._id;

      expect(finalClub.leadId.toString()).toBe(successfulUserId.toString());

      const successfulUser = await User.findById(successfulUserId);
      expect(successfulUser.accountStatus).toBe("active");

      const failedUser = await User.findById(failedUserId);
      expect(failedUser.accountStatus).toBe("pending");
    });

    it("should return 404 if user to approve does not exist", async () => {
      const nonExistentId = new mongoose.Types.ObjectId();
      const res = await request(app)
        .put(`/api/admin/club-leads/${nonExistentId}/approve`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });

    it("should return 400 for invalid ObjectId format", async () => {
      const res = await request(app)
        .put("/api/admin/club-leads/invalid-id-123/approve")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });

  describe("4. PUT /api/admin/club-leads/:id/reject", () => {
    let pendingLead;

    beforeEach(async () => {
      const passwordHash = await bcrypt.hash("pass123", 10);
      pendingLead = await User.create({
        name: "Pending Lead To Reject",
        email: "reject.me@bmsce.ac.in",
        passwordHash,
        role: "club_lead",
        accountStatus: "pending",
      });
    });

    it("should reject pending club lead with a valid reason (1-500 chars)", async () => {
      const reason = "Incomplete application details and invalid credentials.";
      const res = await request(app)
        .put(`/api/admin/club-leads/${pendingLead._id}/reject`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ reason });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      const updatedUser = await User.findById(pendingLead._id);
      expect(updatedUser.accountStatus).toBe("rejected");
      expect(updatedUser.rejectionReason).toBe(reason);
      expect(updatedUser.approvedBy.toString()).toBe(adminUser._id.toString());
      expect(updatedUser.approvedAt).toBeDefined();
    });

    it("should reject if reason is missing or empty string", async () => {
      const res = await request(app)
        .put(`/api/admin/club-leads/${pendingLead._id}/reject`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ reason: "   " });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/reason/i);
    });

    it("should reject if reason exceeds 500 characters", async () => {
      const longReason = "a".repeat(501);
      const res = await request(app)
        .put(`/api/admin/club-leads/${pendingLead._id}/reject`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ reason: longReason });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/500/);
    });

    it("should return 404 if target user is not a club_lead", async () => {
      // Try to reject a student
      const res = await request(app)
        .put(`/api/admin/club-leads/${studentUser._id}/reject`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ reason: "Valid rejection reason" });

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });
  });

  describe("5. PUT /api/admin/club-leads/:id/suspend", () => {
    let club;
    let activeLead;

    beforeEach(async () => {
      club = await Club.create({
        name: "Music Club",
        description: "BMSCE Music Club",
      });

      const passwordHash = await bcrypt.hash("pass123", 10);
      activeLead = await User.create({
        name: "Active Music Lead",
        email: "music.lead@bmsce.ac.in",
        passwordHash,
        role: "club_lead",
        accountStatus: "active",
        clubId: club._id,
      });

      club.leadId = activeLead._id;
      await club.save();
    });

    it("should suspend active club lead and reset Club.leadId to null while keeping user.clubId", async () => {
      const res = await request(app)
        .put(`/api/admin/club-leads/${activeLead._id}/suspend`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      // Verify user is suspended but retains clubId for history
      const updatedUser = await User.findById(activeLead._id);
      expect(updatedUser.accountStatus).toBe("suspended");
      expect(updatedUser.clubId.toString()).toBe(club._id.toString());

      // Verify club leadId is cleared
      const updatedClub = await Club.findById(club._id);
      expect(updatedClub.leadId).toBeNull();
    });

    it("should allow assigning a new club lead to the same club after suspension", async () => {
      // 1. Suspend the current lead
      await request(app)
        .put(`/api/admin/club-leads/${activeLead._id}/suspend`)
        .set("Authorization", `Bearer ${adminToken}`);

      // 2. Create a new pending lead for the same club
      const newLead = await User.create({
        name: "New Music Lead",
        email: "new.music@bmsce.ac.in",
        passwordHash: "hash",
        role: "club_lead",
        accountStatus: "pending",
        clubId: club._id,
      });

      // 3. Approve the new lead - should succeed now that club.leadId is null
      const approveRes = await request(app)
        .put(`/api/admin/club-leads/${newLead._id}/approve`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(approveRes.status).toBe(200);
      expect(approveRes.body.success).toBe(true);

      const finalClub = await Club.findById(club._id);
      expect(finalClub.leadId.toString()).toBe(newLead._id.toString());
    });

    it("should return 404 if user to suspend is not found or not a club_lead", async () => {
      const res = await request(app)
        .put(`/api/admin/club-leads/${studentUser._id}/suspend`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });
  });
});
