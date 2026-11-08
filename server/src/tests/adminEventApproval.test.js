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
import AuditLog from "../models/AuditLog.js";

describe("T8 Admin Event Approval Queue Test Suite", () => {
  let mongoServer;
  const originalEnv = { ...process.env };
  const JWT_SECRET = "dev-secret-key-change-in-prod-bmsce-jwt-token";
  process.env.JWT_SECRET = JWT_SECRET;
  process.env.ALLOWED_EMAIL_DOMAIN = "bmsce.ac.in";
  process.env.NODE_ENV = "test";

  let adminUser, leadUser, studentUser;
  let adminToken, leadToken, studentToken;
  let testClub, activeVenue, inactiveVenue;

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
    mongoServer = await MongoMemoryServer.create();
    const uri = mongoServer.getUri();
    await mongoose.connect(uri);

    // Create Test Club
    testClub = await Club.create({
      name: "T8 Robotics Club",
      description: "Robotics and AI Club",
    });

    // Create Venues
    activeVenue = await Venue.create({
      name: "T8 Main Hall",
      capacity: 300,
      active: true,
    });

    inactiveVenue = await Venue.create({
      name: "T8 Inactive Hall",
      capacity: 100,
      active: false,
    });

    // Create Users
    adminUser = await User.create({
      name: "T8 Admin User",
      email: "t8.admin@bmsce.ac.in",
      passwordHash: "hash123",
      role: "admin",
      accountStatus: "active",
    });

    leadUser = await User.create({
      name: "T8 Lead User",
      email: "t8.lead@bmsce.ac.in",
      passwordHash: "hash123",
      role: "club_lead",
      clubId: testClub._id,
      accountStatus: "active",
    });

    studentUser = await User.create({
      name: "T8 Student User",
      email: "t8.student@bmsce.ac.in",
      passwordHash: "hash123",
      role: "student",
      accountStatus: "active",
    });

    // Sign JWT tokens
    adminToken = jwt.sign(
      { id: adminUser._id.toString(), role: "admin", clubId: null },
      JWT_SECRET
    );
    leadToken = jwt.sign(
      { id: leadUser._id.toString(), role: "club_lead", clubId: testClub._id.toString() },
      JWT_SECRET
    );
    studentToken = jwt.sign(
      { id: studentUser._id.toString(), role: "student", clubId: null },
      JWT_SECRET
    );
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
  });

  describe("1. Access Control", () => {
    it("should reject unauthenticated requests with 401", async () => {
      const res = await request(app).get("/api/admin/pending");
      expect(res.status).toBe(401);
    });

    it("should reject student requests with 403", async () => {
      const resQueue = await request(app)
        .get("/api/admin/pending")
        .set("Authorization", `Bearer ${studentToken}`);
      expect(resQueue.status).toBe(403);

      const fakeId = new mongoose.Types.ObjectId();
      const resApprove = await request(app)
        .post(`/api/admin/events/${fakeId}/approve`)
        .set("Authorization", `Bearer ${studentToken}`);
      expect(resApprove.status).toBe(403);

      const resReject = await request(app)
        .post(`/api/admin/events/${fakeId}/reject`)
        .set("Authorization", `Bearer ${studentToken}`)
        .send({ reason: "Unauthorized attempt" });
      expect(resReject.status).toBe(403);
    });

    it("should reject club lead requests with 403", async () => {
      const resQueue = await request(app)
        .get("/api/admin/pending")
        .set("Authorization", `Bearer ${leadToken}`);
      expect(resQueue.status).toBe(403);

      const fakeId = new mongoose.Types.ObjectId();
      const resApprove = await request(app)
        .post(`/api/admin/events/${fakeId}/approve`)
        .set("Authorization", `Bearer ${leadToken}`);
      expect(resApprove.status).toBe(403);

      const resReject = await request(app)
        .post(`/api/admin/events/${fakeId}/reject`)
        .set("Authorization", `Bearer ${leadToken}`)
        .send({ reason: "Lead cannot approve" });
      expect(resReject.status).toBe(403);
    });
  });

  describe("2. GET /api/admin/pending & GET /api/admin/events (Queue)", () => {
    it("should return pending events sorted oldest first (createdAt: 1, _id: 1) with pagination metadata", async () => {
      const d1 = getFutureDates(2);
      const d2 = getFutureDates(3);

      // Create two events with slightly different createdAt
      const ev1 = await Event.create({
        clubId: testClub._id,
        title: "Older Pending Proposal",
        category: "Technical",
        venueId: activeVenue._id,
        startTime: new Date(d1.start),
        endTime: new Date(d1.end),
        registrationDeadline: new Date(d1.deadline),
        seatLimit: 100,
        status: "pending",
        createdBy: leadUser._id,
      });

      const ev2 = await Event.create({
        clubId: testClub._id,
        title: "Newer Pending Proposal",
        category: "Technical",
        venueId: activeVenue._id,
        startTime: new Date(d2.start),
        endTime: new Date(d2.end),
        registrationDeadline: new Date(d2.deadline),
        seatLimit: 100,
        status: "pending",
        createdBy: leadUser._id,
      });

      const res = await request(app)
        .get("/api/admin/pending")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.events).toHaveLength(2);
      expect(res.body.data.events[0]._id.toString()).toBe(ev1._id.toString());
      expect(res.body.data.events[1]._id.toString()).toBe(ev2._id.toString());
      expect(res.body.data.pagination).toEqual({
        total: 2,
        page: 1,
        limit: 10,
        pages: 1,
      });
    });

    it("should cap pagination limit at 50", async () => {
      const res = await request(app)
        .get("/api/admin/events?limit=100")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.pagination.limit).toBe(50);
    });

    it("should include computed venueConflict and extensible cie stub beside each event", async () => {
      const d1 = getFutureDates(4);
      // Approved event
      await Event.create({
        clubId: testClub._id,
        title: "Approved Existing Fest",
        category: "Technical",
        venueId: activeVenue._id,
        startTime: new Date(d1.start),
        endTime: new Date(d1.end),
        registrationDeadline: new Date(d1.deadline),
        seatLimit: 100,
        status: "approved",
        createdBy: leadUser._id,
      });

      // Pending event with exact same times (has conflict)
      const pendingConflicting = await Event.create({
        clubId: testClub._id,
        title: "Pending Clashing Event",
        category: "Technical",
        venueId: activeVenue._id,
        startTime: new Date(d1.start),
        endTime: new Date(d1.end),
        registrationDeadline: new Date(d1.deadline),
        seatLimit: 100,
        status: "pending",
        createdBy: leadUser._id,
      });

      const res = await request(app)
        .get("/api/admin/pending")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      const item = res.body.data.events.find((e) => e._id.toString() === pendingConflicting._id.toString());
      expect(item).toBeDefined();
      expect(item.venueConflict).toBeDefined();
      expect(item.venueConflict.conflict).toBe(true);
      expect(item.venueConflict.conflictingEvent).toBeDefined();
      expect(item.cie).toEqual({ overlaps: false, windows: [] });
    });

    it("should minimally populate createdBy and NEVER leak email or passwordHash", async () => {
      const d = getFutureDates(2);
      await Event.create({
        clubId: testClub._id,
        title: "Privacy Check Event",
        category: "Technical",
        venueId: activeVenue._id,
        startTime: new Date(d.start),
        endTime: new Date(d.end),
        registrationDeadline: new Date(d.deadline),
        seatLimit: 100,
        status: "pending",
        createdBy: leadUser._id,
      });

      const res = await request(app)
        .get("/api/admin/pending")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      const ev = res.body.data.events[0];
      expect(ev.createdBy.name).toBe("T8 Lead User");
      expect(ev.createdBy.role).toBe("club_lead");
      expect(ev.createdBy.email).toBeUndefined();
      expect(ev.createdBy.passwordHash).toBeUndefined();
    });

    it("should support status=approved&upcoming=true for 'Events waiting for arrival'", async () => {
      const pastDates = {
        start: new Date(Date.now() - 48 * 60 * 60 * 1000),
        end: new Date(Date.now() - 46 * 60 * 60 * 1000),
        deadline: new Date(Date.now() - 50 * 60 * 60 * 1000),
      };
      const futureDatesFar = getFutureDates(10);
      const futureDatesNear = getFutureDates(2);

      // Past approved event
      await Event.create({
        clubId: testClub._id,
        title: "Past Approved Event",
        category: "Technical",
        venueId: activeVenue._id,
        startTime: pastDates.start,
        endTime: pastDates.end,
        registrationDeadline: pastDates.deadline,
        seatLimit: 100,
        status: "approved",
        createdBy: leadUser._id,
      });

      // Future approved event 2 (10 days)
      const evFar = await Event.create({
        clubId: testClub._id,
        title: "Far Future Event",
        category: "Technical",
        venueId: activeVenue._id,
        startTime: new Date(futureDatesFar.start),
        endTime: new Date(futureDatesFar.end),
        registrationDeadline: new Date(futureDatesFar.deadline),
        seatLimit: 100,
        status: "approved",
        createdBy: leadUser._id,
      });

      // Future approved event 1 (2 days)
      const evNear = await Event.create({
        clubId: testClub._id,
        title: "Near Future Event",
        category: "Technical",
        venueId: activeVenue._id,
        startTime: new Date(futureDatesNear.start),
        endTime: new Date(futureDatesNear.end),
        registrationDeadline: new Date(futureDatesNear.deadline),
        seatLimit: 100,
        status: "approved",
        createdBy: leadUser._id,
      });

      const res = await request(app)
        .get("/api/admin/events?status=approved&upcoming=true")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.events).toHaveLength(2);
      // Sorted startTime ascending (near first, far second)
      expect(res.body.data.events[0]._id.toString()).toBe(evNear._id.toString());
      expect(res.body.data.events[1]._id.toString()).toBe(evFar._id.toString());
    });
  });

  describe("3. POST /api/admin/events/:id/approve", () => {
    it("should successfully approve a pending event and create an AuditLog entry", async () => {
      const d = getFutureDates(3);
      const pendingEv = await Event.create({
        clubId: testClub._id,
        title: "Pending Hackathon",
        category: "Technical",
        venueId: activeVenue._id,
        startTime: new Date(d.start),
        endTime: new Date(d.end),
        registrationDeadline: new Date(d.deadline),
        seatLimit: 100,
        status: "pending",
        createdBy: leadUser._id,
      });

      const res = await request(app)
        .post(`/api/admin/events/${pendingEv._id}/approve`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.event.status).toBe("approved");
      expect(res.body.data.event.approvedBy.toString()).toBe(adminUser._id.toString());
      expect(res.body.data.event.approvedAt).toBeDefined();

      // Check DB
      const dbEvent = await Event.findById(pendingEv._id);
      expect(dbEvent.status).toBe("approved");
      expect(dbEvent.approvedBy.toString()).toBe(adminUser._id.toString());

      // Check AuditLog
      const audit = await AuditLog.findOne({ action: "APPROVE_EVENT", targetId: pendingEv._id });
      expect(audit).toBeTruthy();
      expect(audit.actorId.toString()).toBe(adminUser._id.toString());
    });

    it("should reject approval if event start time is in the past with 400", async () => {
      const pastDates = {
        start: new Date(Date.now() - 10 * 60 * 1000),
        end: new Date(Date.now() + 60 * 60 * 1000),
        deadline: new Date(Date.now() - 20 * 60 * 1000),
      };

      const pastEvent = await Event.create({
        clubId: testClub._id,
        title: "Past Time Proposal",
        category: "Technical",
        venueId: activeVenue._id,
        startTime: pastDates.start,
        endTime: pastDates.end,
        registrationDeadline: pastDates.deadline,
        seatLimit: 50,
        status: "pending",
        createdBy: leadUser._id,
      });

      const res = await request(app)
        .post(`/api/admin/events/${pastEvent._id}/approve`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/past start time/i);
    });

    it("should reject approval if venue is inactive with 409", async () => {
      const d = getFutureDates(3);
      const inactiveVenueEvent = await Event.create({
        clubId: testClub._id,
        title: "Inactive Venue Proposal",
        category: "Technical",
        venueId: inactiveVenue._id,
        startTime: new Date(d.start),
        endTime: new Date(d.end),
        registrationDeadline: new Date(d.deadline),
        seatLimit: 50,
        status: "pending",
        createdBy: leadUser._id,
      });

      const res = await request(app)
        .post(`/api/admin/events/${inactiveVenueEvent._id}/approve`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(409);
      expect(res.body.message).toMatch(/inactive/i);
    });

    it("should re-check venue conflict and return 409 if venue was already approved for another event", async () => {
      const d = getFutureDates(5);
      // Already approved event
      await Event.create({
        clubId: testClub._id,
        title: "Already Approved Booking",
        category: "Technical",
        venueId: activeVenue._id,
        startTime: new Date(d.start),
        endTime: new Date(d.end),
        registrationDeadline: new Date(d.deadline),
        seatLimit: 50,
        status: "approved",
        createdBy: leadUser._id,
      });

      // Conflicting pending event
      const conflictingPending = await Event.create({
        clubId: testClub._id,
        title: "Clashing Proposal",
        category: "Technical",
        venueId: activeVenue._id,
        startTime: new Date(d.start),
        endTime: new Date(d.end),
        registrationDeadline: new Date(d.deadline),
        seatLimit: 50,
        status: "pending",
        createdBy: leadUser._id,
      });

      const res = await request(app)
        .post(`/api/admin/events/${conflictingPending._id}/approve`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(409);
      expect(res.body.message).toMatch(/already booked/i);
    });

    it("should return 409 when approving an already decided (approved/rejected) event", async () => {
      const d = getFutureDates(6);
      const approvedEv = await Event.create({
        clubId: testClub._id,
        title: "Decided Fest",
        category: "Technical",
        venueId: activeVenue._id,
        startTime: new Date(d.start),
        endTime: new Date(d.end),
        registrationDeadline: new Date(d.deadline),
        seatLimit: 50,
        status: "approved",
        createdBy: leadUser._id,
      });

      const res = await request(app)
        .post(`/api/admin/events/${approvedEv._id}/approve`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(409);
      expect(res.body.message).toMatch(/already been decided/i);
    });
  });

  describe("4. POST /api/admin/events/:id/reject", () => {
    it("should successfully reject a pending event with a reason and create an AuditLog entry", async () => {
      const d = getFutureDates(4);
      const pendingEv = await Event.create({
        clubId: testClub._id,
        title: "Weak Proposal",
        category: "Technical",
        venueId: activeVenue._id,
        startTime: new Date(d.start),
        endTime: new Date(d.end),
        registrationDeadline: new Date(d.deadline),
        seatLimit: 50,
        status: "pending",
        createdBy: leadUser._id,
      });

      const res = await request(app)
        .post(`/api/admin/events/${pendingEv._id}/reject`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ reason: "Incomplete budget sheet and faculty signature missing." });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.event.status).toBe("rejected");
      expect(res.body.data.event.rejectionReason).toBe("Incomplete budget sheet and faculty signature missing.");
      expect(res.body.data.event.rejectedBy.toString()).toBe(adminUser._id.toString());
      expect(res.body.data.event.rejectedAt).toBeDefined();

      // Check AuditLog
      const audit = await AuditLog.findOne({ action: "REJECT_EVENT", targetId: pendingEv._id });
      expect(audit).toBeTruthy();
      expect(audit.details.reason).toBe("Incomplete budget sheet and faculty signature missing.");
    });

    it("should reject rejection request with missing or non-string reason with 400", async () => {
      const d = getFutureDates(4);
      const pendingEv = await Event.create({
        clubId: testClub._id,
        title: "Test Reject Proposal",
        category: "Technical",
        venueId: activeVenue._id,
        startTime: new Date(d.start),
        endTime: new Date(d.end),
        registrationDeadline: new Date(d.deadline),
        seatLimit: 50,
        status: "pending",
        createdBy: leadUser._id,
      });

      // Empty string
      const res1 = await request(app)
        .post(`/api/admin/events/${pendingEv._id}/reject`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ reason: "   " });
      expect(res1.status).toBe(400);

      // Object (NoSQL injection guard)
      const res2 = await request(app)
        .post(`/api/admin/events/${pendingEv._id}/reject`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ reason: { $ne: null } });
      expect(res2.status).toBe(400);
    });

    it("should return 409 when rejecting an already decided event", async () => {
      const d = getFutureDates(4);
      const rejectedEv = await Event.create({
        clubId: testClub._id,
        title: "Already Rejected Event",
        category: "Technical",
        venueId: activeVenue._id,
        startTime: new Date(d.start),
        endTime: new Date(d.end),
        registrationDeadline: new Date(d.deadline),
        seatLimit: 50,
        status: "rejected",
        rejectionReason: "Previous reason",
        createdBy: leadUser._id,
      });

      const res = await request(app)
        .post(`/api/admin/events/${rejectedEv._id}/reject`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ reason: "New reason" });

      expect(res.status).toBe(409);
    });
  });

  describe("5. Concurrency & Race Conditions", () => {
    it("should resolve parallel approve + reject on the same event so exactly one wins (one 200, one 409)", async () => {
      const d = getFutureDates(7);
      const pendingEv = await Event.create({
        clubId: testClub._id,
        title: "Contested Proposal",
        category: "Technical",
        venueId: activeVenue._id,
        startTime: new Date(d.start),
        endTime: new Date(d.end),
        registrationDeadline: new Date(d.deadline),
        seatLimit: 50,
        status: "pending",
        createdBy: leadUser._id,
      });

      const [approveRes, rejectRes] = await Promise.all([
        request(app)
          .post(`/api/admin/events/${pendingEv._id}/approve`)
          .set("Authorization", `Bearer ${adminToken}`),
        request(app)
          .post(`/api/admin/events/${pendingEv._id}/reject`)
          .set("Authorization", `Bearer ${adminToken}`)
          .send({ reason: "Late submission" }),
      ]);

      const statuses = [approveRes.status, rejectRes.status];
      expect(statuses).toContain(200);
      expect(statuses).toContain(409);

      // DB has decided status
      const finalDoc = await Event.findById(pendingEv._id);
      expect(["approved", "rejected"]).toContain(finalDoc.status);
    });

    it("should resolve parallel approvals of two conflicting pending events (direct DB insert) so exactly one wins and the other gets 409 and rolls back", async () => {
      const d = getFutureDates(8);

      // Insert Event 1 and Event 2 directly via Event model (overlapping same venue & time)
      const ev1 = await Event.create({
        clubId: testClub._id,
        title: "Conflicting Event 1",
        category: "Technical",
        venueId: activeVenue._id,
        startTime: new Date(d.start),
        endTime: new Date(d.end),
        registrationDeadline: new Date(d.deadline),
        seatLimit: 100,
        status: "pending",
        createdBy: leadUser._id,
      });

      const ev2 = await Event.create({
        clubId: testClub._id,
        title: "Conflicting Event 2",
        category: "Technical",
        venueId: activeVenue._id,
        startTime: new Date(d.start),
        endTime: new Date(d.end),
        registrationDeadline: new Date(d.deadline),
        seatLimit: 100,
        status: "pending",
        createdBy: leadUser._id,
      });

      // Run parallel approvals
      const [res1, res2] = await Promise.all([
        request(app)
          .post(`/api/admin/events/${ev1._id}/approve`)
          .set("Authorization", `Bearer ${adminToken}`),
        request(app)
          .post(`/api/admin/events/${ev2._id}/approve`)
          .set("Authorization", `Bearer ${adminToken}`),
      ]);

      const resStatuses = [res1.status, res2.status];
      expect(resStatuses).toContain(200);
      expect(resStatuses).toContain(409);

      // Verify DB state: exactly one is approved, and the loser is rolled back to pending!
      const doc1 = await Event.findById(ev1._id);
      const doc2 = await Event.findById(ev2._id);

      const dbStatuses = [doc1.status, doc2.status];
      expect(dbStatuses).toContain("approved");
      expect(dbStatuses).toContain("pending");

      // Verify tiebreaker: the one with smaller _id won!
      const smallerId = ev1._id.toString() < ev2._id.toString() ? ev1._id : ev2._id;
      const winnerDoc = await Event.findById(smallerId);
      expect(winnerDoc.status).toBe("approved");
    });
  });
});
