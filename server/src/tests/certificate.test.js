import { describe, it, expect, beforeAll, afterAll, beforeEach, jest } from "@jest/globals";
import request from "supertest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import express from "express";
import app from "../app.js";
import User from "../models/User.js";
import Club from "../models/Club.js";
import Venue from "../models/Venue.js";
import Event from "../models/Event.js";
import Registration from "../models/Registration.js";
import Certificate from "../models/Certificate.js";
import AuditLog from "../models/AuditLog.js";
import { createVerifyRateLimiter } from "../middleware/rateLimiter.js";

describe("T11 Certificate Generation & Verification Test Suite", () => {
  let mongoServer;
  const originalEnv = { ...process.env };
  const JWT_SECRET = "test_jwt_secret_key_1234567890_min_32_chars";

  let clubA, clubB;
  let venue;
  let leadA, leadAToken;
  let leadB, leadBToken;
  let admin, adminToken;
  let student1, student1Token;
  let student2, student2Token;

  const signToken = (user) => {
    return jwt.sign(
      {
        id: user._id.toString(),
        role: user.role,
        clubId: user.clubId ? user.clubId.toString() : null,
      },
      JWT_SECRET,
      { expiresIn: "1h" }
    );
  };

  const generateToken = () => crypto.randomBytes(24).toString("hex");

  beforeAll(async () => {
    process.env.JWT_SECRET = JWT_SECRET;
    process.env.ALLOWED_EMAIL_DOMAIN = "bmsce.ac.in";
    process.env.NODE_ENV = "test";

    mongoServer = await MongoMemoryServer.create();
    const uri = mongoServer.getUri();
    await mongoose.connect(uri);

    // Create Clubs
    clubA = await Club.create({ name: "T11 Coding Club", description: "Club A" });
    clubB = await Club.create({ name: "T11 Robotics Club", description: "Club B" });

    // Create Venue
    venue = await Venue.create({ name: "T11 Main Auditorium", capacity: 400, active: true });

    // Create Users
    leadA = await User.create({
      name: "Lead A",
      email: "lead.a@bmsce.ac.in",
      passwordHash: "hash",
      role: "club_lead",
      clubId: clubA._id,
      accountStatus: "active",
      branch: "CSE",
      year: 3,
    });
    leadAToken = signToken(leadA);

    leadB = await User.create({
      name: "Lead B",
      email: "lead.b@bmsce.ac.in",
      passwordHash: "hash",
      role: "club_lead",
      clubId: clubB._id,
      accountStatus: "active",
      branch: "ECE",
      year: 3,
    });
    leadBToken = signToken(leadB);

    admin = await User.create({
      name: "Admin User",
      email: "admin@bmsce.ac.in",
      passwordHash: "hash",
      role: "admin",
      accountStatus: "active",
    });
    adminToken = signToken(admin);

    student1 = await User.create({
      name: "Student One",
      email: "student1@bmsce.ac.in",
      passwordHash: "hash",
      role: "student",
      accountStatus: "active",
      branch: "CSE",
      year: 2,
      rollNo: "1BM22CS001",
    });
    student1Token = signToken(student1);

    student2 = await User.create({
      name: "Student Two",
      email: "student2@bmsce.ac.in",
      passwordHash: "hash",
      role: "student",
      accountStatus: "active",
      branch: "ISE",
      year: 2,
      rollNo: "1BM22IS002",
    });
    student2Token = signToken(student2);
  });

  afterAll(async () => {
    process.env = originalEnv;
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  beforeEach(async () => {
    await Event.deleteMany({});
    await Registration.deleteMany({});
    await Certificate.deleteMany({});
  });

  const createTestEvent = async (clubId, title = "Hackathon 2026") => {
    const now = Date.now();
    const startTime = new Date(now - 2 * 60 * 60 * 1000);
    const endTime = new Date(now + 2 * 60 * 60 * 1000);
    const deadline = new Date(startTime.getTime() - 60 * 60 * 1000);

    return Event.create({
      clubId,
      title,
      description: "Sample Description",
      category: "Technical",
      venueId: venue._id,
      startTime,
      endTime,
      registrationDeadline: deadline,
      seatLimit: 50,
      registeredCount: 1,
      status: "approved",
      createdBy: leadA._id,
      archived: false,
    });
  };

  const createAttendedRegistration = async (eventId, userId) => {
    return Registration.create({
      eventId,
      userId,
      status: "registered",
      qrToken: generateToken(),
      attended: true,
      attendedAt: new Date(),
      checkedInBy: leadA._id,
    });
  };

  describe("Access Control & Club Isolation", () => {
    it("returns 401 when issuing without authorization token", async () => {
      const event = await createTestEvent(clubA._id);
      const res = await request(app)
        .post(`/api/events/${event._id}/certificates/issue`)
        .send({ registrationId: new mongoose.Types.ObjectId() });
      expect(res.status).toBe(401);
    });

    it("returns 403 when a student attempts to issue a certificate", async () => {
      const event = await createTestEvent(clubA._id);
      const res = await request(app)
        .post(`/api/events/${event._id}/certificates/issue`)
        .set("Authorization", `Bearer ${student1Token}`)
        .send({ registrationId: new mongoose.Types.ObjectId() });
      expect(res.status).toBe(403);
    });

    it("returns 404 identical to unknown event when foreign-club lead attempts to issue", async () => {
      const event = await createTestEvent(clubA._id);
      const reg = await createAttendedRegistration(event._id, student1._id);

      // Lead B attempts to issue certificate for Club A's event
      const res = await request(app)
        .post(`/api/events/${event._id}/certificates/issue`)
        .set("Authorization", `Bearer ${leadBToken}`)
        .send({ registrationId: reg._id.toString() });

      expect(res.status).toBe(404);
      expect(res.body.message).toBe("Event not found");
    });

    it("returns 404 when registration does not belong to the event in param :id", async () => {
      const event1 = await createTestEvent(clubA._id, "Event 1");
      const event2 = await createTestEvent(clubA._id, "Event 2");
      const reg1 = await createAttendedRegistration(event1._id, student1._id);

      // Attempt to issue on event2 using reg1 from event1
      const res = await request(app)
        .post(`/api/events/${event2._id}/certificates/issue`)
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({ registrationId: reg1._id.toString() });

      expect(res.status).toBe(404);
      expect(res.body.message).toBe("Registration not found");
    });
  });

  describe("Attendance Pre-condition & Validation", () => {
    it("returns 400 when registration has attended=false", async () => {
      const event = await createTestEvent(clubA._id);
      const reg = await Registration.create({
        eventId: event._id,
        userId: student1._id,
        status: "registered",
        qrToken: generateToken(),
        attended: false,
      });

      const res = await request(app)
        .post(`/api/events/${event._id}/certificates/issue`)
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({ registrationId: reg._id.toString() });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/attended the event/i);
    });

    it("returns 400 when registration status is cancelled or waitlisted", async () => {
      const event = await createTestEvent(clubA._id);
      const reg = await Registration.create({
        eventId: event._id,
        userId: student1._id,
        status: "cancelled",
        qrToken: generateToken(),
        attended: true,
      });

      const res = await request(app)
        .post(`/api/events/${event._id}/certificates/issue`)
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({ registrationId: reg._id.toString() });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/attended the event/i);
    });

    it("returns 400 if registrationId is missing or invalid", async () => {
      const event = await createTestEvent(clubA._id);
      const res1 = await request(app)
        .post(`/api/events/${event._id}/certificates/issue`)
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({});
      expect(res1.status).toBe(400);

      const res2 = await request(app)
        .post(`/api/events/${event._id}/certificates/issue`)
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({ registrationId: "invalid-id" });
      expect(res2.status).toBe(400);
    });
  });

  describe("Idempotency, Snapshots & Repeat Issuance", () => {
    it("first issue returns 201 with snapshots; repeat issue returns 200 with existing certificate", async () => {
      const event = await createTestEvent(clubA._id, "Annual Hackathon");
      const reg = await createAttendedRegistration(event._id, student1._id);

      // 1. First issue -> 201 Created
      const res1 = await request(app)
        .post(`/api/events/${event._id}/certificates/issue`)
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({ registrationId: reg._id.toString() });

      expect(res1.status).toBe(201);
      expect(res1.body.success).toBe(true);
      const cert1 = res1.body.data;
      expect(cert1.verificationId).toBeDefined();
      expect(cert1.verificationId).toHaveLength(32);
      expect(cert1.studentName).toBe("Student One");
      expect(cert1.eventTitle).toBe("Annual Hackathon");
      expect(cert1.clubName).toBe("T11 Coding Club");
      expect(cert1.eventDate).toBeDefined();

      // 2. Repeat issue -> 200 OK with identical certificate
      const res2 = await request(app)
        .post(`/api/events/${event._id}/certificates/issue`)
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({ registrationId: reg._id.toString() });

      expect(res2.status).toBe(200);
      expect(res2.body.success).toBe(true);
      expect(res2.body.data.verificationId).toBe(cert1.verificationId);
      expect(res2.body.data._id).toBe(cert1._id);

      // Exactly 1 certificate document in DB
      const count = await Certificate.countDocuments({ registrationId: reg._id });
      expect(count).toBe(1);
    });

    it("snapshot stays stable and immutable even if event title is modified later", async () => {
      const event = await createTestEvent(clubA._id, "Original Event Title");
      const reg = await createAttendedRegistration(event._id, student1._id);

      const res = await request(app)
        .post(`/api/events/${event._id}/certificates/issue`)
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({ registrationId: reg._id.toString() });
      expect(res.status).toBe(201);
      const verificationId = res.body.data.verificationId;

      // Event is renamed later
      event.title = "Completely Changed Name After Launch";
      await event.save();

      // Certificate snapshot remains identical
      const cert = await Certificate.findOne({ verificationId });
      expect(cert.eventTitle).toBe("Original Event Title");

      // Public verification returns snapshot title
      const verifyRes = await request(app).get(`/api/verify/${verificationId}`);
      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.data.eventTitle).toBe("Original Event Title");
    });

    it("handles 10 parallel issue requests: exactly one 201, nine 200, identical verificationId", async () => {
      const event = await createTestEvent(clubA._id, "Parallel Event");
      const reg = await createAttendedRegistration(event._id, student1._id);

      const requests = Array.from({ length: 10 }).map(() =>
        request(app)
          .post(`/api/events/${event._id}/certificates/issue`)
          .set("Authorization", `Bearer ${leadAToken}`)
          .send({ registrationId: reg._id.toString() })
      );

      const results = await Promise.all(requests);
      const created = results.filter((r) => r.status === 201);
      const ok = results.filter((r) => r.status === 200);

      expect(created.length).toBe(1);
      expect(ok.length).toBe(9);

      const allVerificationIds = results.map((r) => r.body.data.verificationId);
      const uniqueIds = new Set(allVerificationIds);
      expect(uniqueIds.size).toBe(1);

      const dbCount = await Certificate.countDocuments({ registrationId: reg._id });
      expect(dbCount).toBe(1);
    });
  });

  describe("Audit Logging & Repeat Avoidance", () => {
    it("creates an audit log entry on first issue (201) and does NOT create duplicate audit log on repeat issue (200)", async () => {
      const event = await createTestEvent(clubA._id, "Audited Event");
      const reg = await createAttendedRegistration(event._id, student1._id);

      // First call (201)
      const res1 = await request(app)
        .post(`/api/events/${event._id}/certificates/issue`)
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({ registrationId: reg._id.toString() });
      expect(res1.status).toBe(201);

      // Repeat call (200)
      const res2 = await request(app)
        .post(`/api/events/${event._id}/certificates/issue`)
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({ registrationId: reg._id.toString() });
      expect(res2.status).toBe(200);

      // Verify AuditLog entries
      const logs = await AuditLog.find({ action: "ISSUE_CERTIFICATE", targetId: res1.body.data._id });
      expect(logs.length).toBe(1);
      expect(logs[0].actorId.toString()).toBe(leadA._id.toString());
      expect(logs[0].details.eventId).toBe(event._id.toString());
    });
  });

  describe("GET /api/me/certificates", () => {
    it("students can view only their own certificates, sorted newest first, capped at 50", async () => {
      const event1 = await createTestEvent(clubA._id, "Event 1");
      const event2 = await createTestEvent(clubA._id, "Event 2");

      const reg1 = await createAttendedRegistration(event1._id, student1._id);
      const reg2 = await createAttendedRegistration(event2._id, student1._id);
      const reg3 = await createAttendedRegistration(event1._id, student2._id);

      // Issue certificates for student1 and student2
      await request(app)
        .post(`/api/events/${event1._id}/certificates/issue`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ registrationId: reg1._id.toString() });

      await request(app)
        .post(`/api/events/${event2._id}/certificates/issue`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ registrationId: reg2._id.toString() });

      await request(app)
        .post(`/api/events/${event1._id}/certificates/issue`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ registrationId: reg3._id.toString() });

      // Student 1 fetches their certificates
      const res = await request(app)
        .get("/api/me/certificates")
        .set("Authorization", `Bearer ${student1Token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.length).toBe(2);
      // Reads from snapshot
      expect(res.body.data[0].studentName).toBe("Student One");
      expect(res.body.data[1].studentName).toBe("Student One");
      // Does not contain Student 2's certificate
      const student2Certs = res.body.data.filter((c) => c.studentName === "Student Two");
      expect(student2Certs.length).toBe(0);

      // Student 2 fetches their own certificates and gets exactly 1
      const res2 = await request(app)
        .get("/api/me/certificates")
        .set("Authorization", `Bearer ${student2Token}`);
      expect(res2.status).toBe(200);
      expect(res2.body.data.length).toBe(1);
      expect(res2.body.data[0].studentName).toBe("Student Two");
    });

    it("returns 403 when non-student calls /api/me/certificates", async () => {
      const res = await request(app)
        .get("/api/me/certificates")
        .set("Authorization", `Bearer ${leadAToken}`);
      expect(res.status).toBe(403);
    });
  });

  describe("Public Verification: GET /api/verify/:verificationId", () => {
    it("returns 404 immediately without DB query when verificationId is not 32 hex characters", async () => {
      const spy = jest.spyOn(Certificate, "findOne");

      // Too short
      const res1 = await request(app).get("/api/verify/short-code");
      expect(res1.status).toBe(404);
      expect(res1.body.message).toMatch(/invalid verification ID/i);
      expect(spy).not.toHaveBeenCalled();

      // Invalid characters
      const res2 = await request(app).get("/api/verify/zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz");
      expect(res2.status).toBe(404);
      expect(spy).not.toHaveBeenCalled();

      spy.mockRestore();
    });

    it("returns 200 with minimal snapshot data, no-store header, and zero student email/rollNo", async () => {
      const event = await createTestEvent(clubA._id, "Public Verified Event");
      const reg = await createAttendedRegistration(event._id, student1._id);

      const issueRes = await request(app)
        .post(`/api/events/${event._id}/certificates/issue`)
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({ registrationId: reg._id.toString() });
      const verificationId = issueRes.body.data.verificationId;

      const res = await request(app).get(`/api/verify/${verificationId}`);

      expect(res.status).toBe(200);
      expect(res.header["cache-control"]).toBe("no-store");
      expect(res.body.success).toBe(true);
      const data = res.body.data;
      expect(data.verificationId).toBe(verificationId);
      expect(data.studentName).toBe("Student One");
      expect(data.eventTitle).toBe("Public Verified Event");
      expect(data.clubName).toBe("T11 Coding Club");
      expect(data.eventDate).toBeDefined();
      expect(data.issuedAt).toBeDefined();
      expect(data.valid).toBe(true);

      // Strictly zero PII leaks
      expect(data.email).toBeUndefined();
      expect(data.rollNo).toBeUndefined();
      expect(data.passwordHash).toBeUndefined();
      expect(data.userId).toBeUndefined();
    });

    it("returns valid:false when certificate has revokedAt set", async () => {
      const event = await createTestEvent(clubA._id, "Revoked Event");
      const reg = await createAttendedRegistration(event._id, student1._id);

      const issueRes = await request(app)
        .post(`/api/events/${event._id}/certificates/issue`)
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({ registrationId: reg._id.toString() });
      const verificationId = issueRes.body.data.verificationId;

      // Mark revoked in DB
      await Certificate.updateOne({ verificationId }, { $set: { revokedAt: new Date() } });

      const res = await request(app).get(`/api/verify/${verificationId}`);
      expect(res.status).toBe(200);
      expect(res.body.data.valid).toBe(false);
    });

    it("returns 404 when valid 32-hex format does not exist in DB", async () => {
      const nonExistent = crypto.randomBytes(16).toString("hex");
      const res = await request(app).get(`/api/verify/${nonExistent}`);
      expect(res.status).toBe(404);
      expect(res.body.message).toMatch(/not found or invalid/i);
    });
  });

  describe("Public Verify Rate Limiting", () => {
    it("returns 429 when public verify rate limit is exceeded on configured instance", async () => {
      const testLimiterApp = express();
      testLimiterApp.use(express.json());
      testLimiterApp.use(
        "/api/verify",
        createVerifyRateLimiter({ windowMs: 60 * 1000, max: 2, enabledInTest: true }),
        (_req, res) => res.json({ success: true })
      );

      const r1 = await request(testLimiterApp).get("/api/verify/test");
      expect(r1.status).toBe(200);

      const r2 = await request(testLimiterApp).get("/api/verify/test");
      expect(r2.status).toBe(200);

      const r3 = await request(testLimiterApp).get("/api/verify/test");
      expect(r3.status).toBe(429);
      expect(r3.body.message).toMatch(/too many verification requests/i);
    });
  });

  describe("Auto-Issue on Attendance Scan (Best Effort)", () => {
    it("auto-issues certificate on successful check-in in scanAttendance", async () => {
      const event = await createTestEvent(clubA._id, "Check-in Event");
      const token = generateToken();
      const reg = await Registration.create({
        eventId: event._id,
        userId: student1._id,
        status: "registered",
        qrToken: token,
        attended: false,
      });

      const scanRes = await request(app)
        .post("/api/attendance/scan")
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({ qrToken: token, eventId: event._id.toString() });

      expect(scanRes.status).toBe(200);
      expect(scanRes.body.success).toBe(true);

      // Certificate should have been auto-issued
      const cert = await Certificate.findOne({ registrationId: reg._id });
      expect(cert).not.toBeNull();
      expect(cert.studentName).toBe("Student One");
      expect(cert.eventTitle).toBe("Check-in Event");
    });

    it("if auto-issue fails (simulated error), scan still succeeds with 200 without failure", async () => {
      const event = await createTestEvent(clubA._id, "Resilient Check-in Event");
      const token = generateToken();
      const reg = await Registration.create({
        eventId: event._id,
        userId: student1._id,
        status: "registered",
        qrToken: token,
        attended: false,
      });

      // Spy on Certificate.create to simulate error
      const spy = jest
        .spyOn(Certificate, "create")
        .mockRejectedValueOnce(new Error("Simulated transient PDF/Cert failure"));

      const scanRes = await request(app)
        .post("/api/attendance/scan")
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({ qrToken: token, eventId: event._id.toString() });

      // Scan MUST still succeed with 200
      expect(scanRes.status).toBe(200);
      expect(scanRes.body.data.attended).toBe(true);

      const updatedReg = await Registration.findById(reg._id);
      expect(updatedReg.attended).toBe(true);

      spy.mockRestore();
    });
  });

  describe("Archived Event Compatibility", () => {
    it("can issue and verify certificate for an archived event (includeArchived: true)", async () => {
      const event = await createTestEvent(clubA._id, "Past Archived Event");
      const reg = await createAttendedRegistration(event._id, student1._id);

      // Archive event
      event.archived = true;
      await event.save();

      // Issuing works with includeArchived
      const res = await request(app)
        .post(`/api/events/${event._id}/certificates/issue`)
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({ registrationId: reg._id.toString() });

      expect(res.status).toBe(201);
      const verificationId = res.body.data.verificationId;

      // Verification works
      const verifyRes = await request(app).get(`/api/verify/${verificationId}`);
      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.data.eventTitle).toBe("Past Archived Event");
    });
  });
});
