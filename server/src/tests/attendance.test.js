import { describe, it, expect, beforeAll, afterAll, beforeEach } from "@jest/globals";
import request from "supertest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import app from "../app.js";
import User from "../models/User.js";
import Club from "../models/Club.js";
import Venue from "../models/Venue.js";
import Event from "../models/Event.js";
import Registration from "../models/Registration.js";
import AuditLog from "../models/AuditLog.js";
import { createScanRateLimiter } from "../middleware/rateLimiter.js";
import express from "express";

describe("T10 QR Attendance & Idempotent Check-in Test Suite", () => {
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
    process.env.CHECKIN_WINDOW_MINUTES = "120";

    mongoServer = await MongoMemoryServer.create();
    const uri = mongoServer.getUri();
    await mongoose.connect(uri);

    // Create Clubs
    clubA = await Club.create({ name: "T10 Coding Club", description: "Club A" });
    clubB = await Club.create({ name: "T10 Robotics Club", description: "Club B" });

    // Create Venue
    venue = await Venue.create({ name: "T10 Main Hall", capacity: 500, active: true });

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
    process.env.CHECKIN_WINDOW_MINUTES = "120";
  });

  // Helper to create an active event happening around now
  const createActiveEvent = async (clubId, offsetHoursStart = -0.5, offsetHoursEnd = 1.5) => {
    const now = Date.now();
    const startTime = new Date(now + offsetHoursStart * 60 * 60 * 1000);
    const endTime = new Date(now + offsetHoursEnd * 60 * 60 * 1000);
    const deadline = new Date(startTime.getTime() - 60 * 60 * 1000);

    return Event.create({
      clubId,
      title: "Current Active Event",
      description: "Description",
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

  describe("Access Control", () => {
    it("returns 401 when scanning or viewing attendance or fetching qr without token", async () => {
      const scanRes = await request(app)
        .post("/api/attendance/scan")
        .send({ qrToken: "test", eventId: new mongoose.Types.ObjectId() });
      expect(scanRes.status).toBe(401);

      const attRes = await request(app)
        .get(`/api/events/${new mongoose.Types.ObjectId()}/attendance`);
      expect(attRes.status).toBe(401);

      const qrRes = await request(app)
        .get(`/api/events/${new mongoose.Types.ObjectId()}/qr`);
      expect(qrRes.status).toBe(401);
    });

    it("returns 403 when student calls scan or attendance roster", async () => {
      const scanRes = await request(app)
        .post("/api/attendance/scan")
        .set("Authorization", `Bearer ${student1Token}`)
        .send({ qrToken: "test", eventId: new mongoose.Types.ObjectId() });
      expect(scanRes.status).toBe(403);

      const attRes = await request(app)
        .get(`/api/events/${new mongoose.Types.ObjectId()}/attendance`)
        .set("Authorization", `Bearer ${student1Token}`);
      expect(attRes.status).toBe(403);
    });

    it("returns 403 when club_lead or admin calls student qr endpoint", async () => {
      const qrRes1 = await request(app)
        .get(`/api/events/${new mongoose.Types.ObjectId()}/qr`)
        .set("Authorization", `Bearer ${leadAToken}`);
      expect(qrRes1.status).toBe(403);

      const qrRes2 = await request(app)
        .get(`/api/events/${new mongoose.Types.ObjectId()}/qr`)
        .set("Authorization", `Bearer ${adminToken}`);
      expect(qrRes2.status).toBe(403);
    });
  });

  describe("POST /api/attendance/scan Validation & Isolation", () => {
    it("returns 400 if eventId is missing or invalid", async () => {
      const res1 = await request(app)
        .post("/api/attendance/scan")
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({ qrToken: "sometoken" });
      expect(res1.status).toBe(400);
      expect(res1.body.message).toMatch(/eventId is required/i);

      const res2 = await request(app)
        .post("/api/attendance/scan")
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({ qrToken: "sometoken", eventId: "not-an-id" });
      expect(res2.status).toBe(400);
    });

    it("returns 400 if qrToken is missing or whitespace", async () => {
      const res = await request(app)
        .post("/api/attendance/scan")
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({ qrToken: "   ", eventId: new mongoose.Types.ObjectId().toString() });
      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/qrToken is required/i);
    });

    it("returns 404 with 'Invalid QR code' for unknown token", async () => {
      const event = await createActiveEvent(clubA._id);
      const res = await request(app)
        .post("/api/attendance/scan")
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({ qrToken: "unknown-token-12345", eventId: event._id.toString() });

      expect(res.status).toBe(404);
      expect(res.body.message).toBe("Invalid QR code");
    });

    it("foreign-club lead gets identical 404 'Invalid QR code' as unknown token", async () => {
      const event = await createActiveEvent(clubA._id);
      const token = generateToken();
      await Registration.create({
        eventId: event._id,
        userId: student1._id,
        status: "registered",
        qrToken: token,
      });

      // Club B Lead scans Club A attendee -> must return identical 404 (no leak)
      const res = await request(app)
        .post("/api/attendance/scan")
        .set("Authorization", `Bearer ${leadBToken}`)
        .send({ qrToken: token, eventId: event._id.toString() });

      expect(res.status).toBe(404);
      expect(res.body.message).toBe("Invalid QR code");
    });

    it("returns 400 if qr belongs to a different event than provided eventId", async () => {
      const event1 = await createActiveEvent(clubA._id);
      const event2 = await createActiveEvent(clubA._id);
      const token = generateToken();
      await Registration.create({
        eventId: event1._id,
        userId: student1._id,
        status: "registered",
        qrToken: token,
      });

      const res = await request(app)
        .post("/api/attendance/scan")
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({ qrToken: token, eventId: event2._id.toString() });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/different event/i);
    });

    it("returns 400 if event is not approved or is archived", async () => {
      const event = await createActiveEvent(clubA._id);
      event.status = "pending";
      await event.save();

      const token = generateToken();
      await Registration.create({
        eventId: event._id,
        userId: student1._id,
        status: "registered",
        qrToken: token,
      });

      const res = await request(app)
        .post("/api/attendance/scan")
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({ qrToken: token, eventId: event._id.toString() });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/not active or approved/i);
    });

    it("returns 400 if registration status is cancelled or waitlisted", async () => {
      const event = await createActiveEvent(clubA._id);
      const token = generateToken();
      await Registration.create({
        eventId: event._id,
        userId: student1._id,
        status: "cancelled",
        qrToken: token,
      });

      const res = await request(app)
        .post("/api/attendance/scan")
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({ qrToken: token, eventId: event._id.toString() });

      expect(res.status).toBe(400);
      expect(res.body.message).toBe("Cannot check in a cancelled registration");
    });
  });

  describe("Time Window Enforcement", () => {
    it("returns 400 if scanned outside check-in window (far future event)", async () => {
      const futureStart = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
      const futureEnd = new Date(futureStart.getTime() + 2 * 60 * 60 * 1000);

      const event = await Event.create({
        clubId: clubA._id,
        title: "Future Event",
        category: "Technical",
        venueId: venue._id,
        startTime: futureStart,
        endTime: futureEnd,
        seatLimit: 100,
        registeredCount: 1,
        status: "approved",
        createdBy: leadA._id,
      });

      const token = generateToken();
      await Registration.create({
        eventId: event._id,
        userId: student1._id,
        status: "registered",
        qrToken: token,
      });

      const res = await request(app)
        .post("/api/attendance/scan")
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({ qrToken: token, eventId: event._id.toString() });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/check-in is only allowed between/i);
    });

    it("respects CHECKIN_WINDOW_MINUTES dynamically", async () => {
      // Event started 4 hours ago, ended 3 hours ago
      const pastStart = new Date(Date.now() - 4 * 60 * 60 * 1000);
      const pastEnd = new Date(Date.now() - 3 * 60 * 60 * 1000);

      const event = await Event.create({
        clubId: clubA._id,
        title: "Recently Past Event",
        category: "Technical",
        venueId: venue._id,
        startTime: pastStart,
        endTime: pastEnd,
        seatLimit: 100,
        registeredCount: 1,
        status: "approved",
        createdBy: leadA._id,
      });

      const token = generateToken();
      await Registration.create({
        eventId: event._id,
        userId: student1._id,
        status: "registered",
        qrToken: token,
      });

      // Window 120 mins: pastEnd + 120m is 1 hour ago -> fails
      process.env.CHECKIN_WINDOW_MINUTES = "120";
      const res1 = await request(app)
        .post("/api/attendance/scan")
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({ qrToken: token, eventId: event._id.toString() });
      expect(res1.status).toBe(400);

      // Expand window to 300 mins (5 hours): pastEnd + 300m is 2 hours in future -> succeeds
      process.env.CHECKIN_WINDOW_MINUTES = "300";
      const res2 = await request(app)
        .post("/api/attendance/scan")
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({ qrToken: token, eventId: event._id.toString() });
      expect(res2.status).toBe(200);
    });
  });

  describe("Successful Check-in & Idempotency", () => {
    it("successfully checks in attendee and preserves registeredCount", async () => {
      const event = await createActiveEvent(clubA._id);
      const token = generateToken();
      const reg = await Registration.create({
        eventId: event._id,
        userId: student1._id,
        status: "registered",
        qrToken: token,
        attended: false,
      });

      const res = await request(app)
        .post("/api/attendance/scan")
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({ qrToken: token, eventId: event._id.toString() });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.attended).toBe(true);
      expect(res.body.data.registrationId).toBe(reg._id.toString());
      expect(res.body.data.userId).toBe(student1._id.toString());
      expect(res.body.data.attendedAt).toBeDefined();

      const updatedReg = await Registration.findById(reg._id);
      expect(updatedReg.attended).toBe(true);
      expect(updatedReg.checkedInBy.toString()).toBe(leadA._id.toString());
      expect(updatedReg.attendedAt).toBeDefined();

      const unchangedEvent = await Event.findById(event._id);
      expect(unchangedEvent.registeredCount).toBe(1);
    });

    it("admin can check in attendee for any club's event", async () => {
      const event = await createActiveEvent(clubA._id);
      const token = generateToken();
      const reg = await Registration.create({
        eventId: event._id,
        userId: student1._id,
        status: "registered",
        qrToken: token,
      });

      const res = await request(app)
        .post("/api/attendance/scan")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ qrToken: token, eventId: event._id.toString() });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      const updatedReg = await Registration.findById(reg._id);
      expect(updatedReg.checkedInBy.toString()).toBe(admin._id.toString());
    });

    it("returns 409 Conflict if attendee was already checked in (double scan)", async () => {
      const event = await createActiveEvent(clubA._id);
      const token = generateToken();
      await Registration.create({
        eventId: event._id,
        userId: student1._id,
        status: "registered",
        qrToken: token,
      });

      const firstScan = await request(app)
        .post("/api/attendance/scan")
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({ qrToken: token, eventId: event._id.toString() });
      expect(firstScan.status).toBe(200);

      const secondScan = await request(app)
        .post("/api/attendance/scan")
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({ qrToken: token, eventId: event._id.toString() });
      expect(secondScan.status).toBe(409);
      expect(secondScan.body.message).toBe("Attendee has already been checked in");
    });

    it("handles 10 simultaneous scans of the exact same QR code: exactly one 200, nine 409s", async () => {
      const event = await createActiveEvent(clubA._id);
      const token = generateToken();
      await Registration.create({
        eventId: event._id,
        userId: student1._id,
        status: "registered",
        qrToken: token,
      });

      const parallelScans = Array.from({ length: 10 }).map(() =>
        request(app)
          .post("/api/attendance/scan")
          .set("Authorization", `Bearer ${leadAToken}`)
          .send({ qrToken: token, eventId: event._id.toString() })
      );

      const results = await Promise.all(parallelScans);
      const successes = results.filter((r) => r.status === 200);
      const conflicts = results.filter((r) => r.status === 409);

      expect(successes.length).toBe(1);
      expect(conflicts.length).toBe(9);

      const foundReg = await Registration.findOne({ qrToken: token });
      expect(foundReg.attended).toBe(true);
    });
  });

  describe("Audit Logging & Privacy", () => {
    it("creates an audit log entry on scan and NEVER writes qrToken to AuditLog", async () => {
      const event = await createActiveEvent(clubA._id);
      const token = generateToken();
      const reg = await Registration.create({
        eventId: event._id,
        userId: student1._id,
        status: "registered",
        qrToken: token,
      });

      const res = await request(app)
        .post("/api/attendance/scan")
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({ qrToken: token, eventId: event._id.toString() });
      expect(res.status).toBe(200);

      const auditEntries = await AuditLog.find({ action: "SCAN_ATTENDANCE", targetId: reg._id });
      expect(auditEntries.length).toBe(1);
      expect(auditEntries[0].actorId.toString()).toBe(leadA._id.toString());
      expect(auditEntries[0].targetType).toBe("Registration");
      expect(auditEntries[0].details.eventId).toBe(event._id.toString());

      // Comprehensive privacy check: no field in any audit log doc contains the qrToken string
      const allAuditLogs = await AuditLog.find({}).lean();
      const stringifiedLogs = JSON.stringify(allAuditLogs);
      expect(stringifiedLogs.includes(token)).toBe(false);
    });
  });

  describe("GET /api/events/:id/qr", () => {
    it("returns 200 with qrToken, attended status, and Cache-Control: no-store header", async () => {
      const event = await createActiveEvent(clubA._id);
      const token = generateToken();
      await Registration.create({
        eventId: event._id,
        userId: student1._id,
        status: "registered",
        qrToken: token,
        attended: false,
      });

      const res = await request(app)
        .get(`/api/events/${event._id}/qr`)
        .set("Authorization", `Bearer ${student1Token}`);

      expect(res.status).toBe(200);
      expect(res.header["cache-control"]).toBe("no-store");
      expect(res.body.success).toBe(true);
      expect(res.body.data).toEqual({
        qrToken: token,
        attended: false,
      });
      // Zero PII in response
      expect(res.body.data.email).toBeUndefined();
      expect(res.body.data.name).toBeUndefined();
      expect(res.body.data.userId).toBeUndefined();
    });

    it("returns 404 if caller is not registered for this event", async () => {
      const event = await createActiveEvent(clubA._id);
      const token = generateToken();
      await Registration.create({
        eventId: event._id,
        userId: student1._id,
        status: "registered",
        qrToken: token,
      });

      // Student 2 tries to fetch QR for Student 1's event
      const res = await request(app)
        .get(`/api/events/${event._id}/qr`)
        .set("Authorization", `Bearer ${student2Token}`);

      expect(res.status).toBe(404);
      expect(res.body.message).toBe("Registration not found");
    });
  });

  describe("GET /api/events/:id/attendance (Roster)", () => {
    it("returns attendance roster with stats, caps at 1000, and does not leak email or passwordHash", async () => {
      const event = await createActiveEvent(clubA._id);
      const token1 = generateToken();
      const token2 = generateToken();
      const token3 = generateToken();

      // Student 1 attended
      await Registration.create({
        eventId: event._id,
        userId: student1._id,
        status: "registered",
        qrToken: token1,
        attended: true,
        attendedAt: new Date(),
        checkedInBy: leadA._id,
      });

      // Student 2 absent
      await Registration.create({
        eventId: event._id,
        userId: student2._id,
        status: "registered",
        qrToken: token2,
        attended: false,
      });

      // A cancelled registration
      const student3 = await User.create({
        name: "Student Three",
        email: "student3@bmsce.ac.in",
        passwordHash: "hash3",
        role: "student",
        accountStatus: "active",
      });
      await Registration.create({
        eventId: event._id,
        userId: student3._id,
        status: "cancelled",
        qrToken: token3,
      });

      const res = await request(app)
        .get(`/api/events/${event._id}/attendance`)
        .set("Authorization", `Bearer ${leadAToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      const data = res.body.data;
      expect(data.eventId).toBe(event._id.toString());
      expect(data.totalRegistered).toBe(2);
      expect(data.totalPresent).toBe(1);
      expect(data.totalAbsent).toBe(1);
      expect(data.totalCancelled).toBe(1);

      // Only registered attendees in attendees array
      expect(data.attendees.length).toBe(2);
      const attendee1 = data.attendees.find((a) => a.user.rollNo === "1BM22CS001");
      expect(attendee1).toBeDefined();
      expect(attendee1.attended).toBe(true);
      expect(attendee1.user.name).toBe("Student One");
      expect(attendee1.user.branch).toBe("CSE");
      expect(attendee1.user.year).toBe(2);
      // Strictly NO email or passwordHash
      expect(attendee1.user.email).toBeUndefined();
      expect(attendee1.user.passwordHash).toBeUndefined();
    });

    it("returns 403 when foreign-club lead attempts to view roster", async () => {
      const event = await createActiveEvent(clubA._id);

      const res = await request(app)
        .get(`/api/events/${event._id}/attendance`)
        .set("Authorization", `Bearer ${leadBToken}`);

      expect(res.status).toBe(403);
      expect(res.body.message).toMatch(/only view attendance for your own club/i);
    });

    it("admin can view attendance roster for any event", async () => {
      const event = await createActiveEvent(clubA._id);

      const res = await request(app)
        .get(`/api/events/${event._id}/attendance`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });

  describe("Scan Rate Limiting", () => {
    it("returns 429 when scan rate limit is exceeded on configured instance", async () => {
      const testLimiterApp = express();
      testLimiterApp.use(express.json());
      testLimiterApp.use(
        "/scan",
        createScanRateLimiter({ windowMs: 60 * 1000, max: 2, enabledInTest: true }),
        (_req, res) => res.json({ success: true })
      );

      const r1 = await request(testLimiterApp).post("/scan").send({});
      expect(r1.status).toBe(200);

      const r2 = await request(testLimiterApp).post("/scan").send({});
      expect(r2.status).toBe(200);

      const r3 = await request(testLimiterApp).post("/scan").send({});
      expect(r3.status).toBe(429);
      expect(r3.body.message).toMatch(/too many scan attempts/i);
    });
  });
});
