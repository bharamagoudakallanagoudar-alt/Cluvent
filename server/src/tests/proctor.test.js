import { describe, it, expect, beforeAll, afterAll, beforeEach, jest } from "@jest/globals";
import request from "supertest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import jwt from "jsonwebtoken";
import { OAuth2Client } from "google-auth-library";
import app from "../app.js";
import User from "../models/User.js";
import ProctorAssignment from "../models/ProctorAssignment.js";
import PointsLedger from "../models/PointsLedger.js";
import Registration from "../models/Registration.js";
import Event from "../models/Event.js";
import Venue from "../models/Venue.js";
import Club from "../models/Club.js";
import AuditLog from "../models/AuditLog.js";
import { runCreateProctor } from "../scripts/createProctor.js";

// Mock google-auth-library setup
// Removed unstable_mockModule in favor of jest.spyOn(OAuth2Client.prototype, "verifyIdToken")

describe("Task T22a - Proctor Role (Server-Side)", () => {
  let mongoServer;
  let adminToken;
  let adminUser;
  let proctorUser;
  let proctorToken;
  let otherProctorUser;
  let student1;
  let student3;
  let studentToken;
  let clubLeadToken;
  let testEvent;

  const JWT_SECRET = "test-jwt-secret-key-1234567890";
  const ALLOWED_DOMAIN = "bmsce.ac.in";

  beforeAll(async () => {
    process.env.JWT_SECRET = JWT_SECRET;
    process.env.ALLOWED_EMAIL_DOMAIN = ALLOWED_DOMAIN;
    process.env.GOOGLE_CLIENT_ID = "mock-google-client-id.apps.googleusercontent.com";
    process.env.NODE_ENV = "test";

    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    const collections = mongoose.connection.collections;
    for (const key in collections) {
      await collections[key].deleteMany({});
    }
    jest.restoreAllMocks();

    // Ensure models have indexes built
    await ProctorAssignment.syncIndexes();
    await User.syncIndexes();
    await PointsLedger.syncIndexes();

    // Create Admin
    adminUser = await User.create({
      name: "Admin User",
      email: "admin@bmsce.ac.in",
      role: "admin",
      accountStatus: "active",
      passwordHash: "hash123",
    });
    adminToken = jwt.sign(
      { id: adminUser._id.toString(), role: "admin", clubId: null },
      JWT_SECRET,
      { algorithm: "HS256", expiresIn: "7d" }
    );

    // Create Club Lead
    const club = await Club.create({ name: "Code Club", description: "Coding" });
    const clubLead = await User.create({
      name: "Club Lead",
      email: "lead@bmsce.ac.in",
      role: "club_lead",
      accountStatus: "active",
      clubId: club._id,
      passwordHash: "hash123",
    });
    clubLeadToken = jwt.sign(
      { id: clubLead._id.toString(), role: "club_lead", clubId: club._id.toString() },
      JWT_SECRET,
      { algorithm: "HS256", expiresIn: "7d" }
    );

    // Create Proctor 1 (CSE Batch 23 Sections A, B)
    proctorUser = await User.create({
      name: "Dr. Turing",
      email: "turing@bmsce.ac.in",
      role: "proctor",
      accountStatus: "active",
      passwordHash: null,
      googleSub: "google-sub-turing",
    });
    proctorToken = jwt.sign(
      { id: proctorUser._id.toString(), role: "proctor", clubId: null },
      JWT_SECRET,
      { algorithm: "HS256", expiresIn: "7d" }
    );

    await ProctorAssignment.create({
      proctorId: proctorUser._id,
      branch: "CSE",
      batch: "23",
      sections: ["A", "B"],
      active: true,
      createdBy: adminUser._id,
    });

    // Create Proctor 2 (AIML Batch 24 Section C)
    otherProctorUser = await User.create({
      name: "Dr. Lovelace",
      email: "lovelace@bmsce.ac.in",
      role: "proctor",
      accountStatus: "active",
      passwordHash: null,
      googleSub: "google-sub-lovelace",
    });
    await ProctorAssignment.create({
      proctorId: otherProctorUser._id,
      branch: "AIML",
      batch: "24",
      sections: ["C"],
      active: true,
      createdBy: adminUser._id,
    });

    // Student 1 (CSE 23 Sec A) -> Assigned to Proctor 1
    student1 = await User.create({
      name: "Alice Smith",
      email: "alice.cs23@bmsce.ac.in",
      role: "student",
      accountStatus: "active",
      passwordHash: "hash123",
      rollNo: "1BM23CS001",
      branch: "CSE",
      year: 2,
      section: "A",
      pointsTotal: 25,
      pointsCollegeEvents: 25,
      pointsByCategory: { TECHNICAL_HACKATHON: 25 },
      profileVerification: { status: "unverified" },
    });
    studentToken = jwt.sign(
      { id: student1._id.toString(), role: "student", clubId: null },
      JWT_SECRET,
      { algorithm: "HS256", expiresIn: "7d" }
    );

    // Student 2 (CSE 23 Sec B) -> Assigned to Proctor 1 (below points threshold)
    await User.create({
      name: "Bob Jones",
      email: "bob.cs23@bmsce.ac.in",
      role: "student",
      accountStatus: "active",
      passwordHash: "hash123",
      rollNo: "1BM23CS002",
      branch: "CSE",
      year: 2,
      section: "B",
      pointsTotal: 10,
      pointsCollegeEvents: 10,
      pointsByCategory: { TECHNICAL_WORKSHOP: 10 },
      profileVerification: { status: "verified" },
    });

    // Student 3 (AIML 24 Sec C) -> Assigned to Proctor 2
    student3 = await User.create({
      name: "Charlie Brown",
      email: "charlie.ai24@bmsce.ac.in",
      role: "student",
      accountStatus: "active",
      passwordHash: "hash123",
      rollNo: "1BM24AI001",
      branch: "AIML",
      year: 1,
      section: "C",
      pointsTotal: 30,
      pointsCollegeEvents: 30,
      pointsByCategory: { TECHNICAL_TALK: 30 },
      profileVerification: { status: "unverified" },
    });

    const venue = await Venue.create({ name: "Seminar Hall 1", capacity: 100, active: true });
    testEvent = await Event.create({
      clubId: club._id,
      createdBy: clubLead._id,
      title: "Hackathon 2026",
      description: "Codeathon",
      category: "Technical",
      venueId: venue._id,
      startTime: new Date(Date.now() - 86400000),
      endTime: new Date(Date.now() - 3600000),
      seatLimit: 50,
      registeredCount: 1,
      status: "completed",
      pointsStatus: "credited",
      activityCategorySnapshot: {
        categoryCode: "TECHNICAL_HACKATHON",
        group: "college_events",
        defaultPoints: 10,
      },
    });
  });

  describe("Google Sign-In & Auth Integration for Proctors", () => {
    it("allows existing active proctor to log in with Google and links googleSub on first login", async () => {
      // Create proctor without googleSub
      const newProctor = await User.create({
        name: "Dr. Shannon",
        email: "shannon@bmsce.ac.in",
        role: "proctor",
        accountStatus: "active",
        passwordHash: null,
        googleSub: null,
      });

      jest.spyOn(OAuth2Client.prototype, "verifyIdToken").mockResolvedValue({
        getPayload: () => ({
          sub: "google-sub-shannon-12345",
          email: "shannon@bmsce.ac.in",
          email_verified: true,
          hd: ALLOWED_DOMAIN,
          name: "Dr. Claude Shannon",
        }),
      });

      const res = await request(app)
        .post("/api/auth/google")
        .send({ idToken: "valid-token-shannon" });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.role).toBe("proctor");
      expect(res.body.data.user.googleSub).toBe("google-sub-shannon-12345");

      const updatedProctor = await User.findById(newProctor._id);
      expect(updatedProctor.googleSub).toBe("google-sub-shannon-12345");
      expect(updatedProctor.passwordHash).toBeNull();
    });

    it("Google sign in with unknown email creates student, never proctor", async () => {
      jest.spyOn(OAuth2Client.prototype, "verifyIdToken").mockResolvedValue({
        getPayload: () => ({
          sub: "google-sub-new-student",
          email: "newstudent@bmsce.ac.in",
          email_verified: true,
          hd: ALLOWED_DOMAIN,
          name: "New Student",
        }),
      });

      const res = await request(app)
        .post("/api/auth/google")
        .send({ idToken: "valid-token-newstudent", consentAccepted: true });

      expect(res.status).toBe(200);
      expect(res.body.data.user.role).toBe("student");
    });

    it("a Google-created student whose profile matches an assignment appears in that proctor's list", async () => {
      // 1. Google sign in creates new student
      jest.spyOn(OAuth2Client.prototype, "verifyIdToken").mockResolvedValue({
        getPayload: () => ({
          sub: "google-sub-student-assigned",
          email: "dave.cs23@bmsce.ac.in",
          email_verified: true,
          hd: ALLOWED_DOMAIN,
          name: "Dave Student",
        }),
      });

      const loginRes = await request(app)
        .post("/api/auth/google")
        .send({ idToken: "valid-token-dave", consentAccepted: true });
      expect(loginRes.status).toBe(200);
      const studentJwt = loginRes.body.data.token;

      // 2. Student completes profile matching Proctor 1's assignment (CSE, 2023 batch USN, Sec A)
      const profileRes = await request(app)
        .post("/api/auth/complete-profile")
        .set("Authorization", `Bearer ${studentJwt}`)
        .send({
          usn: "1BM23CS099",
          branch: "CSE",
          year: 2,
          section: "A",
        });
      expect(profileRes.status).toBe(200);

      // 3. Proctor 1 fetches students: Dave must appear in the list
      const proctorRes = await request(app)
        .get("/api/proctor/students")
        .set("Authorization", `Bearer ${proctorToken}`);
      expect(proctorRes.status).toBe(200);
      const found = proctorRes.body.data.students.find((s) => s.email === "dave.cs23@bmsce.ac.in");
      expect(found).toBeDefined();
      expect(found.rollNo).toBe("1BM23CS099");
      expect(found.section).toBe("A");
    });

    it("blocks student, club lead and admin from accessing /api/proctor/* with 403", async () => {
      // Student
      const resStudent = await request(app)
        .get("/api/proctor/summary")
        .set("Authorization", `Bearer ${studentToken}`);
      expect(resStudent.status).toBe(403);

      // Club Lead
      const resLead = await request(app)
        .get("/api/proctor/summary")
        .set("Authorization", `Bearer ${clubLeadToken}`);
      expect(resLead.status).toBe(403);

      // Admin
      const resAdmin = await request(app)
        .get("/api/proctor/summary")
        .set("Authorization", `Bearer ${adminToken}`);
      expect(resAdmin.status).toBe(403);

      // Unauthenticated
      const resUnauth = await request(app).get("/api/proctor/summary");
      expect(resUnauth.status).toBe(401);
    });
  });

  describe("Admin Proctor Management APIs", () => {
    it("creates a new proctor with assignments and checks domain and plus-addressing", async () => {
      // Plus-addressing rejected
      const resPlus = await request(app)
        .post("/api/admin/proctors")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "Dr. Knuth",
          email: "knuth+alias@bmsce.ac.in",
          assignments: [{ branch: "CSE", batch: "24", sections: ["A"] }],
        });
      expect(resPlus.status).toBe(400);
      expect(resPlus.body.message).toContain("Plus-addressing is not permitted");

      // Wrong domain rejected
      const resDomain = await request(app)
        .post("/api/admin/proctors")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "Dr. Knuth",
          email: "knuth@gmail.com",
          assignments: [{ branch: "CSE", batch: "24", sections: ["A"] }],
        });
      expect(resDomain.status).toBe(400);

      // Valid creation
      const resCreate = await request(app)
        .post("/api/admin/proctors")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "Dr. Donald Knuth",
          email: "knuth@bmsce.ac.in",
          assignments: [{ branch: "CSE", batch: "24", sections: ["A", "B"] }],
        });

      expect(resCreate.status).toBe(201);
      expect(resCreate.body.success).toBe(true);
      expect(resCreate.body.data.proctor.role).toBe("proctor");
      expect(resCreate.body.data.assignments.length).toBe(1);

      // Duplicate email rejected
      const resDup = await request(app)
        .post("/api/admin/proctors")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "Dr. Donald Knuth",
          email: "knuth@bmsce.ac.in",
          assignments: [{ branch: "CSE", batch: "24", sections: ["C"] }],
        });
      expect(resDup.status).toBe(409);
    });

    it("detects app-level overlap with existing proctor assignment and returns 409", async () => {
      // Proctor 1 already has CSE 23 Section A & B
      const res = await request(app)
        .post("/api/admin/proctors")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "Dr. Hopper",
          email: "hopper@bmsce.ac.in",
          assignments: [{ branch: "CSE", batch: "23", sections: ["A"] }],
        });
      expect(res.status).toBe(409);
      expect(res.body.message).toContain("Assignment overlap");
    });

    it("enforces database multikey unique index race condition: parallel creates for same section exactly one wins", async () => {
      // Two requests trying to assign ECE 23 Section A
      const req1 = request(app)
        .post("/api/admin/proctors")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "Dr. Hertz",
          email: "hertz@bmsce.ac.in",
          assignments: [{ branch: "ECE", batch: "23", sections: ["A"] }],
        });

      const req2 = request(app)
        .post("/api/admin/proctors")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "Dr. Maxwell",
          email: "maxwell@bmsce.ac.in",
          assignments: [{ branch: "ECE", batch: "23", sections: ["A"] }],
        });

      const [res1, res2] = await Promise.all([req1, req2]);
      const statuses = [res1.status, res2.status].sort();
      expect(statuses).toEqual([201, 409]);

      // Exactly one proctor user for ECE 23 section A should exist in DB
      const activeECE = await ProctorAssignment.find({ branch: "ECE", batch: "23", active: true });
      expect(activeECE.length).toBe(1);
    });

    it("lists proctors with active assignment summary and student counts", async () => {
      const res = await request(app)
        .get("/api/admin/proctors")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      const proctors = res.body.data.proctors;
      expect(proctors.length).toBeGreaterThanOrEqual(2);

      const turing = proctors.find((p) => p.email === "turing@bmsce.ac.in");
      expect(turing).toBeDefined();
      expect(turing.assignments.length).toBe(1);
      expect(turing.studentCount).toBe(2); // student1 (Sec A) + student2 (Sec B)
    });

    it("replaces proctor assignments with PUT /api/admin/proctors/:id/assignments without sessions", async () => {
      const res = await request(app)
        .put(`/api/admin/proctors/${proctorUser._id}/assignments`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          assignments: [{ branch: "CSE", batch: "23", sections: ["A", "B", "C"] }],
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      const active = await ProctorAssignment.find({ proctorId: proctorUser._id, active: true });
      expect(active.length).toBe(1);
      expect(active[0].sections).toEqual(["A", "B", "C"]);

      const inactive = await ProctorAssignment.find({ proctorId: proctorUser._id, active: false });
      expect(inactive.length).toBe(1);
    });

    it("suspending a proctor does NOT deactivate assignments; blocks access via accountStatus and restores on reactivate", async () => {
      // Suspend proctor
      const resSuspend = await request(app)
        .patch(`/api/admin/proctors/${proctorUser._id}/status`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ status: "suspended" });

      expect(resSuspend.status).toBe(200);
      expect(resSuspend.body.data.proctor.accountStatus).toBe("suspended");

      // Requirement 4: Assignments MUST remain active
      const activeAssignments = await ProctorAssignment.find({ proctorId: proctorUser._id, active: true });
      expect(activeAssignments.length).toBeGreaterThan(0);

      // Suspended proctor access is blocked with 403
      const resAccess = await request(app)
        .get("/api/proctor/summary")
        .set("Authorization", `Bearer ${proctorToken}`);
      expect(resAccess.status).toBe(403);
      expect(resAccess.body.message).toContain("suspended");

      // Reactivate proctor
      const resActivate = await request(app)
        .patch(`/api/admin/proctors/${proctorUser._id}/status`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ status: "active" });
      expect(resActivate.status).toBe(200);
      expect(resActivate.body.data.proctor.accountStatus).toBe("active");

      // Access restored with same scope
      const resRestored = await request(app)
        .get("/api/proctor/summary")
        .set("Authorization", `Bearer ${proctorToken}`);
      expect(resRestored.status).toBe(200);
      expect(resRestored.body.data.totalAssigned).toBe(2);
    });
  });

  describe("Proctor Endpoints & Scoping", () => {
    it("proctor with zero assignments sees zero students and 0 metrics", async () => {
      const zeroProctor = await User.create({
        name: "Dr. Empty",
        email: "empty@bmsce.ac.in",
        role: "proctor",
        accountStatus: "active",
      });
      const zeroToken = jwt.sign(
        { id: zeroProctor._id.toString(), role: "proctor", clubId: null },
        JWT_SECRET,
        { algorithm: "HS256", expiresIn: "7d" }
      );

      const resSummary = await request(app)
        .get("/api/proctor/summary")
        .set("Authorization", `Bearer ${zeroToken}`);
      expect(resSummary.status).toBe(200);
      expect(resSummary.body.data.totalAssigned).toBe(0);

      const resStudents = await request(app)
        .get("/api/proctor/students")
        .set("Authorization", `Bearer ${zeroToken}`);
      expect(resStudents.status).toBe(200);
      expect(resStudents.body.data.students).toEqual([]);
      expect(resStudents.body.data.pagination.total).toBe(0);
    });

    it("returns summary with verification counts, average points, below threshold count", async () => {
      // Create a pending PointsLedger row for Student 1
      await PointsLedger.create({
        userId: student1._id,
        eventId: testEvent._id,
        role: "participant",
        categoryCode: "TECHNICAL_HACKATHON",
        categoryGroup: "college_events",
        nominalPoints: 10,
        points: 10,
        status: "credited",
        verification: { status: "pending" },
      });

      const res = await request(app)
        .get("/api/proctor/summary?threshold=20")
        .set("Authorization", `Bearer ${proctorToken}`);

      expect(res.status).toBe(200);
      const { data } = res.body;
      expect(data.totalAssigned).toBe(2);
      expect(data.profiles.verified).toBe(1); // student2
      expect(data.profiles.unverified).toBe(1); // student1
      expect(data.points.belowThresholdCount).toBe(1); // student2 has 10 pts (< 20)
      expect(data.points.pendingPointsVerifications).toBe(1);
    });

    it("paginates students list, clamps limit to 50, and handles page beyond end", async () => {
      // Clamped limit test
      const resLimit = await request(app)
        .get("/api/proctor/students?limit=100")
        .set("Authorization", `Bearer ${proctorToken}`);
      expect(resLimit.status).toBe(200);
      expect(resLimit.body.data.pagination.limit).toBe(50);

      // Page beyond end test
      const resBeyond = await request(app)
        .get("/api/proctor/students?page=999")
        .set("Authorization", `Bearer ${proctorToken}`);
      expect(resBeyond.status).toBe(200);
      expect(resBeyond.body.data.students).toEqual([]);
      expect(resBeyond.body.data.pagination.page).toBe(999);
      expect(resBeyond.body.data.pagination.total).toBe(2);
    });

    it("serializes proctor student through whitelist: never leaks googleSub, passwordHash, internal fields", async () => {
      const res = await request(app)
        .get("/api/proctor/students")
        .set("Authorization", `Bearer ${proctorToken}`);

      expect(res.status).toBe(200);
      const student = res.body.data.students[0];
      expect(student).toBeDefined();
      expect(student.passwordHash).toBeUndefined();
      expect(student.googleSub).toBeUndefined();
      expect(student.lockedUntil).toBeUndefined();
      expect(student.failedLoginCount).toBeUndefined();
      expect(student.__v).toBeUndefined();
      expect(student.name).toBeDefined();
      expect(student.rollNo).toBeDefined();
    });

    it("returns pendingPointsCount per student using one page-scoped aggregate", async () => {
      const bob = await User.findOne({ email: "bob.cs23@bmsce.ac.in" });

      await PointsLedger.create([
        {
          userId: student1._id,
          eventId: new mongoose.Types.ObjectId(),
          role: "participant",
          categoryCode: "TECHNICAL_HACKATHON",
          categoryGroup: "college_events",
          nominalPoints: 5,
          points: 5,
          status: "credited",
          verification: { status: "pending" },
        },
        {
          userId: student1._id,
          eventId: new mongoose.Types.ObjectId(),
          role: "participant",
          categoryCode: "TECHNICAL_HACKATHON",
          categoryGroup: "college_events",
          nominalPoints: 5,
          points: 5,
          status: "adjusted",
          verification: { status: "pending" },
        },
        {
          userId: student1._id,
          eventId: new mongoose.Types.ObjectId(),
          role: "participant",
          categoryCode: "TECHNICAL_HACKATHON",
          categoryGroup: "college_events",
          nominalPoints: 5,
          points: 5,
          status: "revoked",
          verification: { status: "pending" },
        },
        {
          userId: bob._id,
          eventId: new mongoose.Types.ObjectId(),
          role: "participant",
          categoryCode: "TECHNICAL_WORKSHOP",
          categoryGroup: "college_events",
          nominalPoints: 5,
          points: 5,
          status: "credited",
          verification: { status: "verified" },
        },
        {
          userId: student3._id,
          eventId: new mongoose.Types.ObjectId(),
          role: "participant",
          categoryCode: "TECHNICAL_TALK",
          categoryGroup: "college_events",
          nominalPoints: 5,
          points: 5,
          status: "credited",
          verification: { status: "pending" },
        },
      ]);

      const res = await request(app)
        .get("/api/proctor/students")
        .set("Authorization", `Bearer ${proctorToken}`);

      expect(res.status).toBe(200);
      const alice = res.body.data.students.find((s) => s.email === student1.email);
      const bobRow = res.body.data.students.find((s) => s.email === bob.email);
      expect(alice.pendingPointsCount).toBe(2);
      expect(bobRow.pendingPointsCount).toBe(0);
      expect(res.body.data.students.some((s) => s.email === student3.email)).toBe(false);
    });

    it("returns 404 for invalid ObjectId and out-of-scope student (IDOR protection)", async () => {
      // Invalid ObjectId returns 404 (never 500)
      const resInvalid = await request(app)
        .get("/api/proctor/students/invalid-id")
        .set("Authorization", `Bearer ${proctorToken}`);
      expect(resInvalid.status).toBe(404);
      expect(resInvalid.body.message).toContain("not found");

      // Student 3 belongs to AIML 24 (Proctor 2), not Proctor 1
      const resOutOfScope = await request(app)
        .get(`/api/proctor/students/${student3._id}`)
        .set("Authorization", `Bearer ${proctorToken}`);
      expect(resOutOfScope.status).toBe(404);
    });

    it("populates attendance trail venue name instead of a raw venue id", async () => {
      await Registration.create({
        eventId: testEvent._id,
        userId: student1._id,
        status: "registered",
        attended: true,
        attendedAt: new Date(),
      });

      const res = await request(app)
        .get(`/api/proctor/students/${student1._id}`)
        .set("Authorization", `Bearer ${proctorToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.registrations).toHaveLength(1);
      expect(res.body.data.registrations[0].eventId.venueId.name).toBe("Seminar Hall 1");
    });

    it("allows proctor to verify student profile with note", async () => {
      const res = await request(app)
        .patch(`/api/proctor/students/${student1._id}/profile-verification`)
        .set("Authorization", `Bearer ${proctorToken}`)
        .send({ status: "verified", note: "USN and certificates verified" });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.student.profileVerification.status).toBe("verified");
      expect(res.body.data.student.profileVerification.note).toBe("USN and certificates verified");

      // Verify AuditLog
      const audit = await AuditLog.findOne({
        targetId: student1._id,
        action: "VERIFY_STUDENT_PROFILE",
      });
      expect(audit).toBeDefined();
    });

    it("allows proctor to verify points ledger entry and prevents duplicate verification", async () => {
      const ledger = await PointsLedger.create({
        userId: student1._id,
        eventId: testEvent._id,
        role: "participant",
        categoryCode: "TECHNICAL_HACKATHON",
        categoryGroup: "college_events",
        nominalPoints: 10,
        points: 10,
        status: "credited",
        verification: { status: "pending" },
      });

      const resVerify = await request(app)
        .patch(`/api/proctor/points/${ledger._id}/verification`)
        .set("Authorization", `Bearer ${proctorToken}`)
        .send({ status: "verified", note: "Verified code submission" });

      expect(resVerify.status).toBe(200);
      expect(resVerify.body.data.ledgerEntry.verification.status).toBe("verified");

      // Second verification call on same ledger row fails with 409
      const resDuplicate = await request(app)
        .patch(`/api/proctor/points/${ledger._id}/verification`)
        .set("Authorization", `Bearer ${proctorToken}`)
        .send({ status: "verified" });
      expect(resDuplicate.status).toBe(409);
    });

    it("exposes volunteer source and hour evidence on the scoped student detail ledger", async () => {
      await PointsLedger.create({
        userId: student1._id,
        eventId: testEvent._id,
        sourceType: "volunteer",
        volunteerApplicationId: new mongoose.Types.ObjectId(),
        hoursWorkedSnapshot: 3.5,
        role: "Event setup",
        categoryCode: "EVENT_VOLUNTEER",
        categoryGroup: "college_events",
        nominalPoints: 5,
        points: 5,
        status: "credited",
        verification: { status: "pending" },
      });

      const res = await request(app)
        .get(`/api/proctor/students/${student1._id}`)
        .set("Authorization", `Bearer ${proctorToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.ledger).toHaveLength(1);
      expect(res.body.data.ledger[0]).toMatchObject({
        sourceType: "volunteer",
        hoursWorkedSnapshot: 3.5,
        verification: { status: "pending" },
      });
    });

    it("uses the normal verify and reject flow for volunteer points and revokes rejected points", async () => {
      await User.findByIdAndUpdate(student1._id, {
        $inc: {
          pointsTotal: 9,
          pointsCollegeEvents: 9,
          pointsNgoVolunteering: 9,
          "pointsByCategory.EVENT_VOLUNTEER": 9,
        },
      });
      const verifyLedger = await PointsLedger.create({
        userId: student1._id,
        eventId: testEvent._id,
        sourceType: "volunteer",
        hoursWorkedSnapshot: 2,
        role: "Event setup",
        categoryCode: "EVENT_VOLUNTEER",
        categoryGroup: "college_events",
        nominalPoints: 5,
        points: 5,
        status: "credited",
        verification: { status: "pending" },
      });
      const rejectLedger = await PointsLedger.create({
        userId: student1._id,
        eventId: new mongoose.Types.ObjectId(),
        sourceType: "volunteer",
        hoursWorkedSnapshot: 4,
        role: "Event teardown",
        categoryCode: "EVENT_VOLUNTEER",
        categoryGroup: "college_events",
        nominalPoints: 4,
        points: 4,
        status: "credited",
        verification: { status: "pending" },
      });

      const beforeReject = await User.findById(student1._id);
      const verified = await request(app)
        .patch(`/api/proctor/points/${verifyLedger._id}/verification`)
        .set("Authorization", `Bearer ${proctorToken}`)
        .send({ status: "verified" });
      expect(verified.status).toBe(200);
      expect(verified.body.data.ledgerEntry.verification.status).toBe("verified");

      const rejected = await request(app)
        .patch(`/api/proctor/points/${rejectLedger._id}/verification`)
        .set("Authorization", `Bearer ${proctorToken}`)
        .send({ status: "rejected", note: "Volunteer attendance could not be confirmed" });
      expect(rejected.status).toBe(200);
      expect(rejected.body.data.ledgerEntry.status).toBe("revoked");
      expect(rejected.body.data.ledgerEntry.verification.status).toBe("rejected");

      const afterReject = await User.findById(student1._id);
      expect(afterReject.pointsTotal).toBe(beforeReject.pointsTotal - 4);
    });

    it("points rejection: claims atomically, calls revokePointsAtomically, reduces pointsTotal/buckets, and race test", async () => {
      const ledger = await PointsLedger.create({
        userId: student1._id,
        eventId: testEvent._id,
        role: "participant",
        categoryCode: "TECHNICAL_HACKATHON",
        categoryGroup: "college_events",
        nominalPoints: 10,
        points: 10,
        status: "credited",
        verification: { status: "pending" },
      });

      const initialPoints = student1.pointsTotal;

      // Parallel reject test: two concurrent calls
      const [res1, res2] = await Promise.all([
        request(app)
          .patch(`/api/proctor/points/${ledger._id}/verification`)
          .set("Authorization", `Bearer ${proctorToken}`)
          .send({ status: "rejected", note: "Did not attend presentation" }),
        request(app)
          .patch(`/api/proctor/points/${ledger._id}/verification`)
          .set("Authorization", `Bearer ${proctorToken}`)
          .send({ status: "rejected", note: "Duplicate reject attempt" }),
      ]);

      const statuses = [res1.status, res2.status].sort();
      expect(statuses).toEqual([200, 409]);

      // Check student points reduced exactly once
      const updatedStudent = await User.findById(student1._id);
      expect(updatedStudent.pointsTotal).toBe(initialPoints - 10);
      expect(updatedStudent.pointsCollegeEvents).toBe(25 - 10);
      expect(updatedStudent.pointsByCategory.TECHNICAL_HACKATHON).toBe(25 - 10);

      // Ledger row is revoked
      const updatedLedger = await PointsLedger.findById(ledger._id);
      expect(updatedLedger.status).toBe("revoked");
      expect(updatedLedger.verification.status).toBe("rejected");
    });

    it("reverts verification to pending if atomic revocation fails (mocked failure)", async () => {
      // Force user points to 0 so revoke fails due to zero-floor check
      const studentZero = await User.create({
        name: "Zero Points",
        email: "zero.cs23@bmsce.ac.in",
        role: "student",
        accountStatus: "active",
        passwordHash: "hash123",
        rollNo: "1BM23CS099",
        branch: "CSE",
        section: "A",
        pointsTotal: 0,
        pointsCollegeEvents: 0,
      });

      const ledger = await PointsLedger.create({
        userId: studentZero._id,
        eventId: testEvent._id,
        role: "participant",
        categoryCode: "TECHNICAL_HACKATHON",
        categoryGroup: "college_events",
        nominalPoints: 10,
        points: 10, // points to revoke > user's current points (0)
        status: "credited",
        verification: { status: "pending" },
      });

      const res = await request(app)
        .patch(`/api/proctor/points/${ledger._id}/verification`)
        .set("Authorization", `Bearer ${proctorToken}`)
        .send({ status: "rejected", note: "Should fail revoke" });

      expect(res.status).toBe(400);

      // Check verification was rolled back to pending
      const checkLedger = await PointsLedger.findById(ledger._id);
      expect(checkLedger.verification.status).toBe("pending");
      expect(checkLedger.status).toBe("credited");
    });
  });

  describe("Student /api/me/points verification exposure", () => {
    it("exposes verified and pending points breakdown on student /api/me/points", async () => {
      await PointsLedger.create({
        userId: student1._id,
        eventId: testEvent._id,
        role: "participant",
        categoryCode: "TECHNICAL_HACKATHON",
        categoryGroup: "college_events",
        nominalPoints: 10,
        points: 10,
        status: "credited",
        verification: { status: "verified" },
      });

      const res = await request(app)
        .get("/api/me/points")
        .set("Authorization", `Bearer ${studentToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.pointsVerified).toBeDefined();
      expect(res.body.data.pointsPendingVerification).toBeDefined();
      expect(res.body.data.profileVerification).toBeDefined();
    });

    it("shows rejected revoked rows with note, hides other revoked rows, keeps totals, and never leaks verifier id", async () => {
      const verifiedEventId = new mongoose.Types.ObjectId();
      const pendingEventId = new mongoose.Types.ObjectId();
      const rejectedEventId = new mongoose.Types.ObjectId();
      const hiddenRevokedEventId = new mongoose.Types.ObjectId();
      const verifiedAt = new Date();

      await PointsLedger.create([
        {
          userId: student1._id,
          eventId: verifiedEventId,
          role: "participant",
          categoryCode: "TECHNICAL_HACKATHON",
          categoryGroup: "college_events",
          nominalPoints: 5,
          points: 5,
          status: "credited",
          verification: { status: "verified", by: proctorUser._id, at: verifiedAt, note: null },
        },
        {
          userId: student1._id,
          eventId: pendingEventId,
          role: "participant",
          categoryCode: "TECHNICAL_HACKATHON",
          categoryGroup: "college_events",
          nominalPoints: 3,
          points: 3,
          status: "credited",
          verification: { status: "pending" },
        },
        {
          userId: student1._id,
          eventId: rejectedEventId,
          role: "participant",
          categoryCode: "TECHNICAL_HACKATHON",
          categoryGroup: "college_events",
          nominalPoints: 10,
          points: 10,
          status: "revoked",
          verification: {
            status: "rejected",
            by: proctorUser._id,
            at: verifiedAt,
            note: "Certificate does not match event",
          },
        },
        {
          userId: student1._id,
          eventId: hiddenRevokedEventId,
          role: "participant",
          categoryCode: "TECHNICAL_HACKATHON",
          categoryGroup: "college_events",
          nominalPoints: 7,
          points: 7,
          status: "revoked",
          verification: { status: "verified", by: proctorUser._id, at: verifiedAt, note: null },
        },
      ]);

      const res = await request(app)
        .get("/api/me/points")
        .set("Authorization", `Bearer ${studentToken}`);

      expect(res.status).toBe(200);
      const { data } = res.body;
      expect(data.pointsTotal).toBe(25);
      expect(data.pointsVerified).toBe(5);
      expect(data.pointsPendingVerification).toBe(3);
      expect(data.currentAcademicYear.pointsEarned).toBe(8);

      expect(data.ledger).toHaveLength(3);
      const rejectedRow = data.ledger.find((row) => row.verification.status === "rejected");
      expect(rejectedRow).toBeDefined();
      expect(rejectedRow.status).toBe("revoked");
      expect(rejectedRow.eventId).toBeNull();
      expect(rejectedRow.verification.note).toBe("Certificate does not match event");
      expect(rejectedRow.verification.at).toBeDefined();
      expect(rejectedRow.verification.by).toBeUndefined();
      expect(data.ledger.some((row) => row.verification.by !== undefined)).toBe(false);
      expect(data.ledger.some((row) => row.points === 7)).toBe(false);
    });
  });

  describe("CLI Script create-proctor", () => {
    it("runs dry-run by default without creating user or assignment", async () => {
      const res = await runCreateProctor({
        name: "Dr. Dijkstra",
        email: "dijkstra@bmsce.ac.in",
        branch: "CSE",
        batch: "23",
        sections: "C,D",
        apply: false,
        log: false,
      });

      expect(res.isDryRun).toBe(true);
      const userExists = await User.findOne({ email: "dijkstra@bmsce.ac.in" });
      expect(userExists).toBeNull();
    });

    it("applies creation with --apply --db matching connected db", async () => {
      const dbName = mongoose.connection.name || mongoose.connection.db?.databaseName;
      const res = await runCreateProctor({
        name: "Dr. Dijkstra",
        email: "dijkstra@bmsce.ac.in",
        branch: "CSE",
        batch: "23",
        sections: "C,D",
        apply: true,
        db: dbName,
        log: false,
      });

      expect(res.isDryRun).toBe(false);
      const user = await User.findOne({ email: "dijkstra@bmsce.ac.in" });
      expect(user).toBeDefined();
      expect(user.role).toBe("proctor");

      const assignment = await ProctorAssignment.findOne({ proctorId: user._id, active: true });
      expect(assignment).toBeDefined();
      expect(assignment.sections).toEqual(["C", "D"]);
    });

    it("refuses to create a proctor without an existing admin and writes nothing", async () => {
      await User.findByIdAndDelete(adminUser._id);

      const createOptions = {
        name: "Dr. No Admin",
        email: "no.admin@bmsce.ac.in",
        branch: "CSE",
        batch: "23",
        sections: "C,D",
        apply: true,
        db: mongoose.connection.name || mongoose.connection.db?.databaseName,
        log: false,
      };

      await expect(runCreateProctor(createOptions)).rejects.toThrow(
        "Cannot create a proctor without an existing admin account."
      );
      expect(await User.findOne({ email: createOptions.email })).toBeNull();
      expect(await ProctorAssignment.countDocuments({ proctorId: { $exists: true } })).toBe(2);
      expect(await AuditLog.countDocuments({ action: "CREATE_PROCTOR" })).toBe(0);
    });
  });
});
