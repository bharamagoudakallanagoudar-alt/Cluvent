import { describe, it, expect, beforeAll, afterAll } from "@jest/globals";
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
import PointsLedger from "../models/PointsLedger.js";
import ActivityCategory from "../models/ActivityCategory.js";

describe("T24a Concurrency Proof Test Suite", () => {
  let mongoServer;
  const originalEnv = { ...process.env };
  const JWT_SECRET = "test_concurrency_jwt_secret_key_1234567890_min_32_chars";
  const DUMMY_PASSWORD_HASH = "$2b$10$abcdefghijklmnopqrstuvwxyz1234567890abcdefghijklmnopqr";

  let testClub;
  let testVenue;
  let leadUser, leadToken;

  const createFutureEventDates = (daysFromNow = 5, durationHours = 2) => {
    const base = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
    const start = new Date(base.getTime() + 10 * 60 * 60 * 1000);
    const end = new Date(start.getTime() + durationHours * 60 * 60 * 1000);
    const deadline = new Date(start.getTime() - 2 * 60 * 60 * 1000);
    const opensAt = new Date(Date.now() - 24 * 60 * 60 * 1000);
    return {
      startTime: start,
      endTime: end,
      registrationDeadline: deadline,
      registrationOpensAt: opensAt,
    };
  };

  beforeAll(async () => {
    process.env.JWT_SECRET = JWT_SECRET;
    process.env.ALLOWED_EMAIL_DOMAIN = "bmsce.ac.in";
    process.env.NODE_ENV = "test";

    mongoServer = await MongoMemoryServer.create();
    const uri = mongoServer.getUri();
    await mongoose.connect(uri);

    testClub = await Club.create({
      name: "Concurrency Club",
      description: "Testing concurrent operations",
    });

    testVenue = await Venue.create({
      name: "Concurrency Auditorium",
      capacity: 500,
      active: true,
    });

    leadUser = await User.create({
      name: "Concurrency Lead",
      email: "concurrency.lead@bmsce.ac.in",
      passwordHash: DUMMY_PASSWORD_HASH,
      role: "club_lead",
      clubId: testClub._id,
      accountStatus: "active",
    });
    leadToken = jwt.sign(
      { id: leadUser._id.toString(), role: "club_lead", clubId: testClub._id.toString() },
      JWT_SECRET
    );
  }, 30000);

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
    process.env = originalEnv;
  });

  describe("Scenario A: 200 Different Students Register Concurrently for 100 Seats", () => {
    it("should allow exactly 100 to succeed (201) and 100 to fail with 409, with 0 rate-limit (429) errors", async () => {
      const dates = createFutureEventDates(3, 2);
      const event = await Event.create({
        clubId: testClub._id,
        title: "High Concurrency 100 Seats Event",
        description: "Testing 200 parallel claims for 100 seats",
        category: "Technical",
        venueId: testVenue._id,
        seatLimit: 100,
        registeredCount: 0,
        status: "approved",
        ...dates,
        createdBy: leadUser._id,
      });

      // Pre-compute 200 students using insertMany
      const studentDocs = Array.from({ length: 200 }, (_, i) => ({
        name: `Student Concurrency A-${i}`,
        email: `student.concurrency.a.${i}@bmsce.ac.in`,
        passwordHash: DUMMY_PASSWORD_HASH,
        role: "student",
        accountStatus: "active",
      }));
      const insertedStudents = await User.insertMany(studentDocs);
      const studentTokens = insertedStudents.map((s) =>
        jwt.sign({ id: s._id.toString(), role: "student" }, JWT_SECRET)
      );

      // Fire 200 requests in parallel
      const responses = await Promise.all(
        studentTokens.map((token) =>
          request(app)
            .post(`/api/events/${event._id}/register`)
            .set("Authorization", `Bearer ${token}`)
        )
      );

      const status201 = responses.filter((r) => r.status === 201);
      const status409 = responses.filter((r) => r.status === 409);
      const status429 = responses.filter((r) => r.status === 429);

      // Explicit assertion: zero 429 rate limit responses
      expect(status429.length).toBe(0);

      // Capacity invariants
      expect(status201.length).toBe(100);
      expect(status409.length).toBe(100);

      // Stored counter vs actual documents
      const freshEvent = await Event.findById(event._id);
      expect(freshEvent.registeredCount).toBe(100);

      const activeRegDocs = await Registration.countDocuments({
        eventId: event._id,
        status: { $in: ["registered", "offered"] },
      });
      expect(activeRegDocs).toBe(100);
      expect(freshEvent.registeredCount).toBe(activeRegDocs);
    }, 45000);
  });

  describe("Scenario B: Same Student Fires 20 Parallel Register Requests", () => {
    it("should create exactly 1 registration, increment registeredCount by 1, and return 409 for the other 19", async () => {
      const dates = createFutureEventDates(4, 2);
      const event = await Event.create({
        clubId: testClub._id,
        title: "Single Student Parallel Register Event",
        description: "Testing single student 20 parallel registrations",
        category: "Technical",
        venueId: testVenue._id,
        seatLimit: 50,
        registeredCount: 0,
        status: "approved",
        ...dates,
        createdBy: leadUser._id,
      });

      const student = await User.create({
        name: "Student Single B",
        email: "student.single.b@bmsce.ac.in",
        passwordHash: DUMMY_PASSWORD_HASH,
        role: "student",
        accountStatus: "active",
      });
      const token = jwt.sign({ id: student._id.toString(), role: "student" }, JWT_SECRET);

      // Fire 20 concurrent requests for the exact same student
      const responses = await Promise.all(
        Array.from({ length: 20 }, () =>
          request(app)
            .post(`/api/events/${event._id}/register`)
            .set("Authorization", `Bearer ${token}`)
        )
      );

      const status201 = responses.filter((r) => r.status === 201);
      const status409 = responses.filter((r) => r.status === 409);

      expect(status201.length).toBe(1);
      expect(status409.length).toBe(19);

      const freshEvent = await Event.findById(event._id);
      expect(freshEvent.registeredCount).toBe(1);

      const studentRegs = await Registration.countDocuments({
        eventId: event._id,
        userId: student._id,
      });
      expect(studentRegs).toBe(1);
    }, 15000);
  });

  describe("Scenario C: Same QR Ticket Scanned 10 Times in Parallel", () => {
    it("should succeed exactly once (200), return 409 for all others, and set attendedAt once", async () => {
      const now = Date.now();
      const startTime = new Date(now - 30 * 60 * 1000); // started 30 min ago
      const endTime = new Date(now + 90 * 60 * 1000); // ends in 90 min
      const deadline = new Date(startTime.getTime() - 60 * 60 * 1000);

      const event = await Event.create({
        clubId: testClub._id,
        title: "QR Parallel Scan Event",
        description: "Testing 10 simultaneous scans on the same QR token",
        category: "Cultural",
        venueId: testVenue._id,
        seatLimit: 30,
        registeredCount: 1,
        status: "approved",
        startTime,
        endTime,
        registrationDeadline: deadline,
        createdBy: leadUser._id,
      });

      const student = await User.create({
        name: "Student QR Attendee",
        email: "student.qr.attendee@bmsce.ac.in",
        passwordHash: DUMMY_PASSWORD_HASH,
        role: "student",
        accountStatus: "active",
      });

      const qrToken = crypto.randomBytes(24).toString("hex");
      const registration = await Registration.create({
        eventId: event._id,
        userId: student._id,
        status: "registered",
        qrToken,
        attended: false,
      });

      // Fire 10 parallel scan requests with the same QR token
      const responses = await Promise.all(
        Array.from({ length: 10 }, () =>
          request(app)
            .post("/api/attendance/scan")
            .set("Authorization", `Bearer ${leadToken}`)
            .send({ qrToken, eventId: event._id.toString() })
        )
      );

      const status200 = responses.filter((r) => r.status === 200);
      const status409 = responses.filter((r) => r.status === 409);

      expect(status200.length).toBe(1);
      expect(status409.length).toBe(9);

      const freshReg = await Registration.findById(registration._id);
      expect(freshReg.attended).toBe(true);
      expect(freshReg.attendedAt).not.toBeNull();
      expect(freshReg.checkedInBy.toString()).toBe(leadUser._id.toString());
    }, 15000);
  });

  describe("Scenario D: Points Cap Concurrency Near Category Cap (20 pts)", () => {
    it("should cap points at exactly 20 without exceeding, with zero user/ledger drift", async () => {
      const categoryCode = "CONC_TECH";
      await ActivityCategory.create({
        name: "Concurrency Technical Fest",
        categoryCode,
        group: "college_events",
        degreeCap: 20,
        options: [
          {
            optionKey: "PARTICIPANT",
            name: "Participant Role",
            points: 6,
          },
        ],
      });

      // Student has 12 existing points in CONC_TECH (cap is 20, headroom is 8)
      const student = await User.create({
        name: "Student Points Concurrency",
        email: "student.points.conc@bmsce.ac.in",
        passwordHash: DUMMY_PASSWORD_HASH,
        role: "student",
        accountStatus: "active",
        pointsTotal: 12,
        pointsCollegeEvents: 12,
        pointsByCategory: {
          [categoryCode]: 12,
        },
      });

      // Past event 1 (ended, 6 points requested)
      const pastTime1 = new Date(Date.now() - 3 * 3600 * 1000);
      const event1 = await Event.create({
        clubId: testClub._id,
        title: "Points Event 1 (6 pts)",
        description: "Concurrent points crediting event 1",
        category: "Technical",
        venueId: testVenue._id,
        seatLimit: 50,
        registeredCount: 1,
        status: "approved",
        startTime: new Date(pastTime1.getTime() - 2 * 3600 * 1000),
        endTime: pastTime1,
        pointsStatus: "ready_to_credit",
        activityCategorySnapshot: {
          categoryCode,
          group: "college_events",
          categoryMaxPoints: 20,
          defaultPoints: 6,
          defaultOptionKey: "PARTICIPANT",
          options: [{ optionKey: "PARTICIPANT", name: "Participant", points: 6 }],
        },
        createdBy: leadUser._id,
      });

      // Past event 2 (ended, 6 points requested)
      const pastTime2 = new Date(Date.now() - 2 * 3600 * 1000);
      const event2 = await Event.create({
        clubId: testClub._id,
        title: "Points Event 2 (6 pts)",
        description: "Concurrent points crediting event 2",
        category: "Technical",
        venueId: testVenue._id,
        seatLimit: 50,
        registeredCount: 1,
        status: "approved",
        startTime: new Date(pastTime2.getTime() - 2 * 3600 * 1000),
        endTime: pastTime2,
        pointsStatus: "ready_to_credit",
        activityCategorySnapshot: {
          categoryCode,
          group: "college_events",
          categoryMaxPoints: 20,
          defaultPoints: 6,
          defaultOptionKey: "PARTICIPANT",
          options: [{ optionKey: "PARTICIPANT", name: "Participant", points: 6 }],
        },
        createdBy: leadUser._id,
      });

      // Registrations attended by the student
      await Registration.create({
        eventId: event1._id,
        userId: student._id,
        status: "registered",
        attended: true,
        attendedAt: new Date(pastTime1.getTime() - 1000),
        pointsRoleKey: "PARTICIPANT",
      });

      await Registration.create({
        eventId: event2._id,
        userId: student._id,
        status: "registered",
        attended: true,
        attendedAt: new Date(pastTime2.getTime() - 1000),
        pointsRoleKey: "PARTICIPANT",
      });

      // Confirm both rosters in parallel via Express API
      const responses = await Promise.all([
        request(app)
          .post(`/api/events/${event1._id}/points/confirm`)
          .set("Authorization", `Bearer ${leadToken}`),
        request(app)
          .post(`/api/events/${event2._id}/points/confirm`)
          .set("Authorization", `Bearer ${leadToken}`),
      ]);

      expect(responses[0].status).toBe(200);
      expect(responses[1].status).toBe(200);

      // Verify exact capped totals
      const freshUser = await User.findById(student._id);
      const userCatTotal = freshUser.pointsByCategory.get
        ? freshUser.pointsByCategory.get(categoryCode)
        : freshUser.pointsByCategory[categoryCode];

      expect(userCatTotal).toBe(20);
      expect(freshUser.pointsCollegeEvents).toBe(20);
      expect(freshUser.pointsTotal).toBe(20);

      // Verify PointsLedger entries: exactly 2 distinct rows, no duplicates
      const ledgerEntries = await PointsLedger.find({
        userId: student._id,
        status: "credited",
      });
      expect(ledgerEntries.length).toBe(2);

      const eventIds = ledgerEntries.map((l) => l.eventId.toString());
      expect(new Set(eventIds).size).toBe(2);

      // Assert points credited: one event got 6 pts, the other got the remaining 2 pts
      const pointsCreditedList = ledgerEntries.map((l) => l.points).sort((a, b) => a - b);
      expect(pointsCreditedList).toEqual([2, 6]);

      // Assert zero user/ledger drift
      const totalCreditedFromLedger = ledgerEntries.reduce((sum, row) => sum + row.points, 0);
      expect(totalCreditedFromLedger).toBe(8);
      expect(freshUser.pointsTotal).toBe(12 + totalCreditedFromLedger);
    }, 20000);
  });

  describe("Scenario E: Cancel + Register Race at Capacity", () => {
    it("should maintain counter between 0 and seatLimit, match Registration doc count, and allow at most 1 new registration", async () => {
      const dates = createFutureEventDates(5, 3);
      const event = await Event.create({
        clubId: testClub._id,
        title: "Cancel + Register Race Event (5 Seats)",
        description: "Testing cancellation race against 5 new concurrent registrations",
        category: "Technical",
        venueId: testVenue._id,
        seatLimit: 5,
        registeredCount: 5,
        status: "approved",
        ...dates,
        createdBy: leadUser._id,
      });

      // Create 5 existing registered students
      const initialStudentDocs = Array.from({ length: 5 }, (_, i) => ({
        name: `Student Initial E-${i}`,
        email: `student.initial.e.${i}@bmsce.ac.in`,
        passwordHash: DUMMY_PASSWORD_HASH,
        role: "student",
        accountStatus: "active",
      }));
      const initialStudents = await User.insertMany(initialStudentDocs);

      // Insert 5 active registrations
      await Promise.all(
        initialStudents.map((s) =>
          Registration.create({
            eventId: event._id,
            userId: s._id,
            status: "registered",
          })
        )
      );

      // Student 0 will cancel
      const cancellingStudent = initialStudents[0];
      const cancellingToken = jwt.sign(
        { id: cancellingStudent._id.toString(), role: "student" },
        JWT_SECRET
      );

      // 5 candidate students trying to register at the same instant
      const candidateDocs = Array.from({ length: 5 }, (_, i) => ({
        name: `Student Candidate E-${i}`,
        email: `student.candidate.e.${i}@bmsce.ac.in`,
        passwordHash: DUMMY_PASSWORD_HASH,
        role: "student",
        accountStatus: "active",
      }));
      const candidateStudents = await User.insertMany(candidateDocs);
      const candidateTokens = candidateStudents.map((s) =>
        jwt.sign({ id: s._id.toString(), role: "student" }, JWT_SECRET)
      );

      // Fire 1 cancel and 5 register requests concurrently
      const cancelPromise = request(app)
        .delete(`/api/events/${event._id}/register`)
        .set("Authorization", `Bearer ${cancellingToken}`);

      const registerPromises = candidateTokens.map((t) =>
        request(app)
          .post(`/api/events/${event._id}/register`)
          .set("Authorization", `Bearer ${t}`)
      );

      const [cancelRes, ...registerResponses] = await Promise.all([
        cancelPromise,
        ...registerPromises,
      ]);

      // Cancellation must succeed
      expect(cancelRes.status).toBe(200);

      // Verify the cancelled registration doc status
      const cancelledReg = await Registration.findOne({
        eventId: event._id,
        userId: cancellingStudent._id,
      });
      expect(cancelledReg.status).toBe("cancelled");

      // Registrations: exactly 0 or 1 new student can succeed
      const new201s = registerResponses.filter((r) => r.status === 201).length;
      const new409s = registerResponses.filter((r) => r.status === 409).length;

      expect([0, 1]).toContain(new201s);
      expect(new201s + new409s).toBe(5);

      // Final invariants
      const freshEvent = await Event.findById(event._id);
      expect(freshEvent.registeredCount).toBeGreaterThanOrEqual(0);
      expect(freshEvent.registeredCount).toBeLessThanOrEqual(5);

      // Counter must equal 4 + new201s (4 remaining initial + 0 or 1 new)
      expect(freshEvent.registeredCount).toBe(4 + new201s);

      // Stored counter must match active registration document count
      const activeRegDocs = await Registration.countDocuments({
        eventId: event._id,
        status: { $in: ["registered", "offered"] },
      });
      expect(freshEvent.registeredCount).toBe(activeRegDocs);
    }, 20000);
  });
});
