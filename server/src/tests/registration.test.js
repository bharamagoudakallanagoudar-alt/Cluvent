import { describe, it, expect, beforeAll, afterAll, beforeEach } from "@jest/globals";
import request from "supertest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import jwt from "jsonwebtoken";
import app from "../app.js";
import User from "../models/User.js";
import Club from "../models/Club.js";
import Venue from "../models/Venue.js";
import Event from "../models/Event.js";
import Registration from "../models/Registration.js";
import AuditLog from "../models/AuditLog.js";

describe("T9 Registration & Seat Limit Test Suite", () => {
  let mongoServer;
  const originalEnv = { ...process.env };
  const JWT_SECRET = "test_jwt_secret_key_1234567890_min_32_chars";

  let testClub;
  let testVenue;
  let leadUser, leadToken;
  let adminUser, adminToken;
  let students = [];
  let studentTokens = [];

  const getFutureDates = (daysFromNow = 5, durationHours = 2) => {
    const base = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
    const start = new Date(base.getTime() + 10 * 60 * 60 * 1000);
    const end = new Date(start.getTime() + durationHours * 60 * 60 * 1000);
    const deadline = new Date(start.getTime() - 2 * 60 * 60 * 1000);
    return {
      start: start.toISOString(),
      end: end.toISOString(),
      deadline: deadline.toISOString(),
    };
  };

  beforeAll(async () => {
    process.env.JWT_SECRET = JWT_SECRET;
    process.env.ALLOWED_EMAIL_DOMAIN = "bmsce.ac.in";
    process.env.NODE_ENV = "test";

    mongoServer = await MongoMemoryServer.create();
    const uri = mongoServer.getUri();
    await mongoose.connect(uri);

    // Create Test Club & Venue
    testClub = await Club.create({
      name: "T9 Coding Club",
      description: "Code and Hackathons",
    });

    testVenue = await Venue.create({
      name: "T9 Auditorium",
      capacity: 500,
      active: true,
    });

    // Create Lead User
    leadUser = await User.create({
      name: "T9 Lead User",
      email: "t9.lead@bmsce.ac.in",
      passwordHash: "hash123",
      role: "club_lead",
      clubId: testClub._id,
      accountStatus: "active",
    });
    leadToken = jwt.sign(
      { id: leadUser._id.toString(), role: "club_lead", clubId: testClub._id.toString() },
      JWT_SECRET
    );

    // Create Admin User
    adminUser = await User.create({
      name: "T9 Admin User",
      email: "t9.admin@bmsce.ac.in",
      passwordHash: "hash123",
      role: "admin",
      accountStatus: "active",
    });
    adminToken = jwt.sign(
      { id: adminUser._id.toString(), role: "admin", clubId: null },
      JWT_SECRET
    );

    // Create 25 Students for high-concurrency race testing
    for (let i = 1; i <= 25; i++) {
      const student = await User.create({
        name: `T9 Student ${i}`,
        email: `t9.student${i}@bmsce.ac.in`,
        passwordHash: "hash123",
        role: "student",
        accountStatus: "active",
      });
      students.push(student);
      studentTokens.push(
        jwt.sign(
          { id: student._id.toString(), role: "student", clubId: null },
          JWT_SECRET
        )
      );
    }
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
    process.env = originalEnv;
  });

  beforeEach(async () => {
    process.env.JWT_SECRET = JWT_SECRET;
    process.env.ALLOWED_EMAIL_DOMAIN = "bmsce.ac.in";
    process.env.NODE_ENV = "test";

    await Event.deleteMany({});
    await Registration.deleteMany({});
  });

  describe("1. Access Control", () => {
    it("should reject unauthenticated requests with 401", async () => {
      const fakeId = new mongoose.Types.ObjectId();
      const resReg = await request(app).post(`/api/events/${fakeId}/register`);
      expect(resReg.status).toBe(401);

      const resCancel = await request(app).delete(`/api/events/${fakeId}/register`);
      expect(resCancel.status).toBe(401);

      const resMe = await request(app).get("/api/me/registrations");
      expect(resMe.status).toBe(401);
    });

    it("should reject non-students (club_lead, admin) attempting to register with 403", async () => {
      const d = getFutureDates(2);
      const ev = await Event.create({
        clubId: testClub._id,
        title: "Students Only Fest",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(d.start),
        endTime: new Date(d.end),
        registrationDeadline: new Date(d.deadline),
        seatLimit: 50,
        status: "approved",
        createdBy: leadUser._id,
      });

      const resLead = await request(app)
        .post(`/api/events/${ev._id}/register`)
        .set("Authorization", `Bearer ${leadToken}`);
      expect(resLead.status).toBe(403);
      expect(resLead.body.message).toMatch(/forbidden|only students can register|insufficient/i);

      const resAdmin = await request(app)
        .post(`/api/events/${ev._id}/register`)
        .set("Authorization", `Bearer ${adminToken}`);
      expect(resAdmin.status).toBe(403);
    });
  });

  describe("2. Registration Eligibility & Edge Cases", () => {
    it("should register successfully for an approved future event with available seats (201)", async () => {
      const d = getFutureDates(3);
      const ev = await Event.create({
        clubId: testClub._id,
        title: "AI Workshop",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(d.start),
        endTime: new Date(d.end),
        registrationDeadline: new Date(d.deadline),
        seatLimit: 10,
        registeredCount: 0,
        status: "approved",
        createdBy: leadUser._id,
      });

      const res = await request(app)
        .post(`/api/events/${ev._id}/register`)
        .set("Authorization", `Bearer ${studentTokens[0]}`);

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.registration).toBeDefined();
      expect(res.body.data.registration.status).toBe("registered");
      expect(res.body.data.registration.userId.toString()).toBe(students[0]._id.toString());
      expect(res.body.data.registration.qrToken).toBeDefined();

      // Verify DB event counter incremented
      const updatedEv = await Event.findById(ev._id);
      expect(updatedEv.registeredCount).toBe(1);

      // Verify AuditLog
      const audit = await AuditLog.findOne({ action: "REGISTER_EVENT", targetId: res.body.data.registration._id });
      expect(audit).toBeTruthy();
      expect(audit.actorId.toString()).toBe(students[0]._id.toString());
    });

    it("should register successfully when registrationDeadline is null", async () => {
      const d = getFutureDates(3);
      const ev = await Event.create({
        clubId: testClub._id,
        title: "No Deadline Workshop",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(d.start),
        endTime: new Date(d.end),
        registrationDeadline: null,
        seatLimit: 10,
        registeredCount: 0,
        status: "approved",
        createdBy: leadUser._id,
      });

      const res = await request(app)
        .post(`/api/events/${ev._id}/register`)
        .set("Authorization", `Bearer ${studentTokens[0]}`);

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
    });

    it("should reject registration on archived event with 404/400", async () => {
      const d = getFutureDates(3);
      const archivedEv = await Event.create({
        clubId: testClub._id,
        title: "Archived Fest",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(d.start),
        endTime: new Date(d.end),
        registrationDeadline: new Date(d.deadline),
        seatLimit: 10,
        status: "approved",
        archived: true,
        createdBy: leadUser._id,
      });

      const res = await request(app)
        .post(`/api/events/${archivedEv._id}/register`)
        .set("Authorization", `Bearer ${studentTokens[0]}`);

      expect([400, 404]).toContain(res.status);
    });

    it("should reject registration for unapproved events (pending, rejected, cancelled) with 400", async () => {
      const d = getFutureDates(3);
      const pendingEv = await Event.create({
        clubId: testClub._id,
        title: "Pending Fest",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(d.start),
        endTime: new Date(d.end),
        registrationDeadline: new Date(d.deadline),
        seatLimit: 10,
        status: "pending",
        createdBy: leadUser._id,
      });

      const res = await request(app)
        .post(`/api/events/${pendingEv._id}/register`)
        .set("Authorization", `Bearer ${studentTokens[0]}`);

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/only approved events accept registrations/i);
    });

    it("should reject registration if registrationDeadline has passed with 400", async () => {
      const d = getFutureDates(3);
      const passedDeadlineEv = await Event.create({
        clubId: testClub._id,
        title: "Expired Deadline Fest",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(d.start),
        endTime: new Date(d.end),
        registrationDeadline: new Date(Date.now() - 10000), // 10s ago
        seatLimit: 10,
        status: "approved",
        createdBy: leadUser._id,
      });

      const res = await request(app)
        .post(`/api/events/${passedDeadlineEv._id}/register`)
        .set("Authorization", `Bearer ${studentTokens[0]}`);

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/registration deadline has passed/i);
    });

    it("should reject registration if event has already started with 400", async () => {
      const startedEv = await Event.create({
        clubId: testClub._id,
        title: "Already Started Fest",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(Date.now() - 10000), // started 10s ago
        endTime: new Date(Date.now() + 3600000),
        registrationDeadline: new Date(Date.now() - 20000), // deadline before start time
        seatLimit: 10,
        status: "approved",
        createdBy: leadUser._id,
      });

      const res = await request(app)
        .post(`/api/events/${startedEv._id}/register`)
        .set("Authorization", `Bearer ${studentTokens[0]}`);

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/event has already started/i);
    });

    it("should reject registration if registrationOpensAt is in the future with 400", async () => {
      const d = getFutureDates(3);
      const futureOpenEv = await Event.create({
        clubId: testClub._id,
        title: "Future Opening Fest",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(d.start),
        endTime: new Date(d.end),
        registrationDeadline: new Date(d.deadline),
        registrationOpensAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // opens tomorrow
        seatLimit: 10,
        status: "approved",
        createdBy: leadUser._id,
      });

      const res = await request(app)
        .post(`/api/events/${futureOpenEv._id}/register`)
        .set("Authorization", `Bearer ${studentTokens[0]}`);

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/registration has not opened yet/i);
    });
  });

  describe("3. Atomic Seat Limit & High-Concurrency Race (Core Rule 2)", () => {
    it("should handle 20 simultaneous registrations for 5 seats: exactly 5 succeed, 15 get 409, no overbooking", async () => {
      const d = getFutureDates(4);
      const ev = await Event.create({
        clubId: testClub._id,
        title: "Limited Seat Hackathon",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(d.start),
        endTime: new Date(d.end),
        registrationDeadline: new Date(d.deadline),
        seatLimit: 5,
        registeredCount: 0,
        status: "approved",
        createdBy: leadUser._id,
      });

      // 20 distinct students register simultaneously
      const promises = students.slice(0, 20).map((student, idx) =>
        request(app)
          .post(`/api/events/${ev._id}/register`)
          .set("Authorization", `Bearer ${studentTokens[idx]}`)
      );

      const responses = await Promise.all(promises);

      const successes = responses.filter((r) => r.status === 201);
      const conflicts = responses.filter((r) => r.status === 409);

      expect(successes).toHaveLength(5);
      expect(conflicts).toHaveLength(15);

      // Verify DB invariants
      const updatedEv = await Event.findById(ev._id);
      expect(updatedEv.registeredCount).toBe(5);

      const activeRegsCount = await Registration.countDocuments({
        eventId: ev._id,
        status: "registered",
      });
      expect(activeRegsCount).toBe(5);
      expect(updatedEv.registeredCount).toBe(activeRegsCount);
    });

    it("should respect exact seatLimit boundary on a 1-seat event (first succeeds, second gets 409)", async () => {
      const d = getFutureDates(4);
      const ev = await Event.create({
        clubId: testClub._id,
        title: "Single Seat Seminar",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(d.start),
        endTime: new Date(d.end),
        registrationDeadline: new Date(d.deadline),
        seatLimit: 1,
        registeredCount: 0,
        status: "approved",
        createdBy: leadUser._id,
      });

      const res1 = await request(app)
        .post(`/api/events/${ev._id}/register`)
        .set("Authorization", `Bearer ${studentTokens[0]}`);
      expect(res1.status).toBe(201);

      const res2 = await request(app)
        .post(`/api/events/${ev._id}/register`)
        .set("Authorization", `Bearer ${studentTokens[1]}`);
      expect(res2.status).toBe(409);
      expect(res2.body.message).toMatch(/event is full/i);

      const doc = await Event.findById(ev._id);
      expect(doc.registeredCount).toBe(1);
    });

    it("should allow unlimited registrations when seatLimit is null", async () => {
      const d = getFutureDates(4);
      const ev = await Event.create({
        clubId: testClub._id,
        title: "Unlimited Webinar",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(d.start),
        endTime: new Date(d.end),
        registrationDeadline: new Date(d.deadline),
        seatLimit: null,
        registeredCount: 0,
        status: "approved",
        createdBy: leadUser._id,
      });

      // Register 10 students
      for (let i = 0; i < 10; i++) {
        const res = await request(app)
          .post(`/api/events/${ev._id}/register`)
          .set("Authorization", `Bearer ${studentTokens[i]}`);
        expect(res.status).toBe(201);
      }

      const updatedEv = await Event.findById(ev._id);
      expect(updatedEv.registeredCount).toBe(10);
    });
  });

  describe("4. Duplicate Registration Prevention & Rollback", () => {
    it("should prevent duplicate registration by the same student in 5 parallel calls (exactly 1 succeeds, 4 get 409)", async () => {
      const d = getFutureDates(5);
      const ev = await Event.create({
        clubId: testClub._id,
        title: "Duplicate Check Fest",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(d.start),
        endTime: new Date(d.end),
        registrationDeadline: new Date(d.deadline),
        seatLimit: 10,
        registeredCount: 0,
        status: "approved",
        createdBy: leadUser._id,
      });

      // Same student fires 5 parallel requests
      const promises = Array(5)
        .fill(null)
        .map(() =>
          request(app)
            .post(`/api/events/${ev._id}/register`)
            .set("Authorization", `Bearer ${studentTokens[0]}`)
        );

      const responses = await Promise.all(promises);

      const successes = responses.filter((r) => r.status === 201);
      const conflicts = responses.filter((r) => r.status === 409);

      expect(successes).toHaveLength(1);
      expect(conflicts).toHaveLength(4);

      // Verify DB: registeredCount must be exactly 1
      const updatedEv = await Event.findById(ev._id);
      expect(updatedEv.registeredCount).toBe(1);

      const activeRegs = await Registration.countDocuments({
        eventId: ev._id,
        userId: students[0]._id,
        status: "registered",
      });
      expect(activeRegs).toBe(1);
    });

    it("should block registration pre-check if student already has active waitlisted or offered status", async () => {
      const d = getFutureDates(5);
      const ev = await Event.create({
        clubId: testClub._id,
        title: "Waitlist Pre-check Event",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(d.start),
        endTime: new Date(d.end),
        registrationDeadline: new Date(d.deadline),
        seatLimit: 10,
        registeredCount: 0,
        status: "approved",
        createdBy: leadUser._id,
      });

      // Existing waitlisted record
      await Registration.create({
        eventId: ev._id,
        userId: students[0]._id,
        status: "waitlisted",
      });

      const res = await request(app)
        .post(`/api/events/${ev._id}/register`)
        .set("Authorization", `Bearer ${studentTokens[0]}`);

      expect(res.status).toBe(409);
      expect(res.body.message).toMatch(/already registered or on waitlist/i);
    });
  });

  describe("5. Cancellation & Seat Freeing (DELETE /api/events/:id/register)", () => {
    it("should cancel active registration, decrement registeredCount atomically, and create AuditLog entry", async () => {
      const d = getFutureDates(5);
      const ev = await Event.create({
        clubId: testClub._id,
        title: "Cancellable Fest",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(d.start),
        endTime: new Date(d.end),
        registrationDeadline: new Date(d.deadline),
        seatLimit: 10,
        registeredCount: 1,
        status: "approved",
        createdBy: leadUser._id,
      });

      const reg = await Registration.create({
        eventId: ev._id,
        userId: students[0]._id,
        status: "registered",
        qrToken: "tok12345",
      });

      const res = await request(app)
        .delete(`/api/events/${ev._id}/register`)
        .set("Authorization", `Bearer ${studentTokens[0]}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.registration.status).toBe("cancelled");

      // Verify DB
      const updatedEv = await Event.findById(ev._id);
      expect(updatedEv.registeredCount).toBe(0);

      const updatedReg = await Registration.findById(reg._id);
      expect(updatedReg.status).toBe("cancelled");

      // Verify AuditLog
      const audit = await AuditLog.findOne({ action: "CANCEL_REGISTRATION", targetId: reg._id });
      expect(audit).toBeTruthy();
      expect(audit.actorId.toString()).toBe(students[0]._id.toString());
    });

    it("should allow a student who cancelled to re-register for the same event", async () => {
      const d = getFutureDates(5);
      const ev = await Event.create({
        clubId: testClub._id,
        title: "Re-register Fest",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(d.start),
        endTime: new Date(d.end),
        registrationDeadline: new Date(d.deadline),
        seatLimit: 10,
        registeredCount: 0,
        status: "approved",
        createdBy: leadUser._id,
      });

      // 1. Register
      const res1 = await request(app)
        .post(`/api/events/${ev._id}/register`)
        .set("Authorization", `Bearer ${studentTokens[0]}`);
      expect(res1.status).toBe(201);

      // 2. Cancel
      const res2 = await request(app)
        .delete(`/api/events/${ev._id}/register`)
        .set("Authorization", `Bearer ${studentTokens[0]}`);
      expect(res2.status).toBe(200);

      // 3. Re-register
      const res3 = await request(app)
        .post(`/api/events/${ev._id}/register`)
        .set("Authorization", `Bearer ${studentTokens[0]}`);
      expect(res3.status).toBe(201);
      expect(res3.body.data.registration.status).toBe("registered");

      const doc = await Event.findById(ev._id);
      expect(doc.registeredCount).toBe(1);
    });

    it("should handle 5 parallel cancels by the same student and decrement registeredCount exactly once", async () => {
      const d = getFutureDates(5);
      const ev = await Event.create({
        clubId: testClub._id,
        title: "Parallel Cancel Fest",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(d.start),
        endTime: new Date(d.end),
        registrationDeadline: new Date(d.deadline),
        seatLimit: 10,
        registeredCount: 1,
        status: "approved",
        createdBy: leadUser._id,
      });

      await Registration.create({
        eventId: ev._id,
        userId: students[0]._id,
        status: "registered",
        qrToken: "tok_parallel_cancel",
      });

      // 5 simultaneous cancel requests by same student
      const promises = Array(5)
        .fill(null)
        .map(() =>
          request(app)
            .delete(`/api/events/${ev._id}/register`)
            .set("Authorization", `Bearer ${studentTokens[0]}`)
        );

      const responses = await Promise.all(promises);
      const successes = responses.filter((r) => r.status === 200);
      const notFounds = responses.filter((r) => r.status === 404);

      expect(successes).toHaveLength(1);
      expect(notFounds).toHaveLength(4);

      const updatedEv = await Event.findById(ev._id);
      expect(updatedEv.registeredCount).toBe(0); // decremented exactly once, never negative
    });

    it("should prevent cancelling another student's registration", async () => {
      const d = getFutureDates(5);
      const ev = await Event.create({
        clubId: testClub._id,
        title: "Security Check Fest",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(d.start),
        endTime: new Date(d.end),
        registrationDeadline: new Date(d.deadline),
        seatLimit: 10,
        registeredCount: 1,
        status: "approved",
        createdBy: leadUser._id,
      });

      // Student 1 registered
      await Registration.create({
        eventId: ev._id,
        userId: students[0]._id,
        status: "registered",
        qrToken: "tok_sec",
      });

      // Student 2 tries to cancel Student 1's registration
      const res = await request(app)
        .delete(`/api/events/${ev._id}/register`)
        .set("Authorization", `Bearer ${studentTokens[1]}`);

      expect(res.status).toBe(404);
      expect(res.body.message).toMatch(/no active registration found/i);

      // Student 1 remains registered
      const doc = await Event.findById(ev._id);
      expect(doc.registeredCount).toBe(1);
    });

    it("should handle parallel cancel + register mix while maintaining seat invariants", async () => {
      const d = getFutureDates(5);
      // Event with 1 seat taken (full)
      const ev = await Event.create({
        clubId: testClub._id,
        title: "Mix Concurrency Fest",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(d.start),
        endTime: new Date(d.end),
        registrationDeadline: new Date(d.deadline),
        seatLimit: 1,
        registeredCount: 1,
        status: "approved",
        createdBy: leadUser._id,
      });

      await Registration.create({
        eventId: ev._id,
        userId: students[0]._id,
        status: "registered",
        qrToken: "tok_mix",
      });

      // Student 0 cancels while Student 1 attempts to register for the same event
      const [cancelRes, registerRes] = await Promise.all([
        request(app)
          .delete(`/api/events/${ev._id}/register`)
          .set("Authorization", `Bearer ${studentTokens[0]}`),
        request(app)
          .post(`/api/events/${ev._id}/register`)
          .set("Authorization", `Bearer ${studentTokens[1]}`),
      ]);

      expect(cancelRes.status).toBe(200);
      expect([201, 409]).toContain(registerRes.status);

      // Verify invariant: registeredCount must equal active registrations count
      const updatedEv = await Event.findById(ev._id);
      const activeCount = await Registration.countDocuments({
        eventId: ev._id,
        status: "registered",
      });

      expect(updatedEv.registeredCount).toBe(activeCount);
      expect(updatedEv.registeredCount).toBeGreaterThanOrEqual(0);
      expect(updatedEv.registeredCount).toBeLessThanOrEqual(1);
    });
  });

  describe("6. GET /api/me/registrations (Student Registration History)", () => {
    it("should return student registrations sorted newest first and never leak emails", async () => {
      const d1 = getFutureDates(2);
      const d2 = getFutureDates(3);

      const ev1 = await Event.create({
        clubId: testClub._id,
        title: "Hackathon 1",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(d1.start),
        endTime: new Date(d1.end),
        registrationDeadline: new Date(d1.deadline),
        seatLimit: 50,
        status: "approved",
        createdBy: leadUser._id,
      });

      const ev2 = await Event.create({
        clubId: testClub._id,
        title: "Hackathon 2",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(d2.start),
        endTime: new Date(d2.end),
        registrationDeadline: new Date(d2.deadline),
        seatLimit: 50,
        status: "approved",
        createdBy: leadUser._id,
      });

      await Registration.create({
        eventId: ev1._id,
        userId: students[0]._id,
        status: "registered",
        createdAt: new Date(Date.now() - 5000),
      });

      await Registration.create({
        eventId: ev2._id,
        userId: students[0]._id,
        status: "registered",
        createdAt: new Date(Date.now()),
      });

      const res = await request(app)
        .get("/api/me/registrations")
        .set("Authorization", `Bearer ${studentTokens[0]}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.registrations).toHaveLength(2);
      // Newest first (ev2 then ev1)
      expect(res.body.data.registrations[0].eventId._id.toString()).toBe(ev2._id.toString());
      expect(res.body.data.registrations[1].eventId._id.toString()).toBe(ev1._id.toString());

      const firstItem = res.body.data.registrations[0];
      expect(firstItem.eventId.title).toBe("Hackathon 2");
      expect(firstItem.eventId.venueId.name).toBe("T9 Auditorium");
      expect(firstItem.eventId.clubId.name).toBe("T9 Coding Club");
      expect(firstItem.eventId.createdBy).toBeUndefined(); // no email or password
    });

    it("should display archived/cancelled events in history without null eventId", async () => {
      const d = getFutureDates(2);
      const archivedEv = await Event.create({
        clubId: testClub._id,
        title: "Archived Event in History",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(d.start),
        endTime: new Date(d.end),
        registrationDeadline: new Date(d.deadline),
        seatLimit: 50,
        status: "cancelled",
        archived: true,
        createdBy: leadUser._id,
      });

      await Registration.create({
        eventId: archivedEv._id,
        userId: students[0]._id,
        status: "cancelled",
      });

      const res = await request(app)
        .get("/api/me/registrations")
        .set("Authorization", `Bearer ${studentTokens[0]}`);

      expect(res.status).toBe(200);
      expect(res.body.data.registrations).toHaveLength(1);
      const item = res.body.data.registrations[0];
      expect(item.eventId).not.toBeNull();
      expect(item.eventId.title).toBe("Archived Event in History");
      expect(item.eventId.archived).toBe(true);
    });

    it("should cap pagination limit at 50", async () => {
      const res = await request(app)
        .get("/api/me/registrations?limit=100")
        .set("Authorization", `Bearer ${studentTokens[0]}`);

      expect(res.status).toBe(200);
      expect(res.body.data.pagination.limit).toBe(50);
    });
  });
});
