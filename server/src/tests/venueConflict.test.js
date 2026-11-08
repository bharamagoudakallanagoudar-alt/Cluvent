import request from "supertest";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../app.js";
import User from "../models/User.js";
import Venue from "../models/Venue.js";
import Event from "../models/Event.js";
import Club from "../models/Club.js";
import { checkVenueConflict } from "../services/venueConflict.js";

describe("T6 Venue Conflict Service & Route Test Suite", () => {
  let mongod;
  const originalEnv = { ...process.env };
  const JWT_SECRET = "test_jwt_secret_key_1234567890_min_32_chars";

  let adminUser;
  let adminToken;
  let clubLeadUser;
  let clubLeadToken;
  let studentUser;
  let studentToken;
  let testClub;
  let testVenue;
  let otherVenue;
  let inactiveVenue;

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

    const passwordHash = await bcrypt.hash("password123", 10);

    testClub = await Club.create({
      name: "Aerospace Club",
      description: "BMSCE Aerospace Engineering Club",
    });

    testVenue = await Venue.create({
      name: "Main Auditorium",
      capacity: 500,
      active: true,
    });

    otherVenue = await Venue.create({
      name: "Mini Seminar Hall",
      capacity: 100,
      active: true,
    });

    inactiveVenue = await Venue.create({
      name: "Old Workshop Lab",
      capacity: 80,
      active: false,
    });

    // 1. Admin
    adminUser = await User.create({
      name: "Coordinator Admin",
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

    // 2. Club Lead
    clubLeadUser = await User.create({
      name: "Aero Lead",
      email: "lead@bmsce.ac.in",
      passwordHash,
      role: "club_lead",
      accountStatus: "active",
      clubId: testClub._id,
    });
    clubLeadToken = jwt.sign(
      { id: clubLeadUser._id.toString(), role: "club_lead", clubId: testClub._id.toString() },
      JWT_SECRET,
      { algorithm: "HS256", expiresIn: "7d" }
    );

    // 3. Student
    studentUser = await User.create({
      name: "Normal Student",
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
  });

  // Base helper to create an event
  const createBaseEvent = async (overrides = {}) => {
    return Event.create({
      clubId: testClub._id,
      title: "Drone Workshop",
      category: "Technical",
      venueId: testVenue._id,
      startTime: new Date("2026-11-15T10:00:00.000Z"),
      endTime: new Date("2026-11-15T12:00:00.000Z"),
      seatLimit: 100,
      registrationDeadline: new Date("2026-11-14T23:59:59.000Z"),
      status: "approved",
      createdBy: clubLeadUser._id,
      archived: false,
      ...overrides,
    });
  };

  describe("1. Core Overlap Logic (checkVenueConflict service)", () => {
    it("should detect exact overlap (same venue, same 10:00 - 12:00)", async () => {
      const existing = await createBaseEvent();

      const result = await checkVenueConflict({
        venueId: testVenue._id,
        startTime: "2026-11-15T10:00:00.000Z",
        endTime: "2026-11-15T12:00:00.000Z",
      });

      expect(result.conflict).toBe(true);
      expect(result.conflictingEvent).toBeTruthy();
      expect(result.conflictingEvent._id.toString()).toBe(existing._id.toString());
      expect(result.conflictingEvent.title).toBe("Drone Workshop");
    });

    it("should detect partial overlap on start side (new: 09:00 - 11:00)", async () => {
      await createBaseEvent();

      const result = await checkVenueConflict({
        venueId: testVenue._id,
        startTime: "2026-11-15T09:00:00.000Z",
        endTime: "2026-11-15T11:00:00.000Z",
      });

      expect(result.conflict).toBe(true);
      expect(result.conflictingEvent).toBeTruthy();
    });

    it("should detect partial overlap on end side (new: 11:00 - 13:00)", async () => {
      await createBaseEvent();

      const result = await checkVenueConflict({
        venueId: testVenue._id,
        startTime: "2026-11-15T11:00:00.000Z",
        endTime: "2026-11-15T13:00:00.000Z",
      });

      expect(result.conflict).toBe(true);
      expect(result.conflictingEvent).toBeTruthy();
    });

    it("should detect conflict when new event is completely inside existing (10:30 - 11:30)", async () => {
      await createBaseEvent();

      const result = await checkVenueConflict({
        venueId: testVenue._id,
        startTime: "2026-11-15T10:30:00.000Z",
        endTime: "2026-11-15T11:30:00.000Z",
      });

      expect(result.conflict).toBe(true);
    });

    it("should detect conflict when new event completely envelops existing (09:00 - 13:00)", async () => {
      await createBaseEvent();

      const result = await checkVenueConflict({
        venueId: testVenue._id,
        startTime: "2026-11-15T09:00:00.000Z",
        endTime: "2026-11-15T13:00:00.000Z",
      });

      expect(result.conflict).toBe(true);
    });

    it("should allow back-to-back events (new starts exactly when existing ends: 12:00 - 14:00)", async () => {
      await createBaseEvent();

      const result = await checkVenueConflict({
        venueId: testVenue._id,
        startTime: "2026-11-15T12:00:00.000Z",
        endTime: "2026-11-15T14:00:00.000Z",
      });

      expect(result.conflict).toBe(false);
      expect(result.conflictingEvent).toBeNull();
    });

    it("should allow back-to-back events (new ends exactly when existing starts: 08:00 - 10:00)", async () => {
      await createBaseEvent();

      const result = await checkVenueConflict({
        venueId: testVenue._id,
        startTime: "2026-11-15T08:00:00.000Z",
        endTime: "2026-11-15T10:00:00.000Z",
      });

      expect(result.conflict).toBe(false);
      expect(result.conflictingEvent).toBeNull();
    });

    it("should correctly handle 1 ms boundary conditions", async () => {
      await createBaseEvent(); // 10:00:00.000Z to 12:00:00.000Z

      // 1 ms after existing ends -> No conflict
      const resAfter = await checkVenueConflict({
        venueId: testVenue._id,
        startTime: "2026-11-15T12:00:00.001Z",
        endTime: "2026-11-15T13:00:00.000Z",
      });
      expect(resAfter.conflict).toBe(false);

      // 1 ms before existing ends -> Conflict!
      const resBefore = await checkVenueConflict({
        venueId: testVenue._id,
        startTime: "2026-11-15T11:59:59.999Z",
        endTime: "2026-11-15T13:00:00.000Z",
      });
      expect(resBefore.conflict).toBe(true);
    });

    it("should allow same time at a different venue", async () => {
      await createBaseEvent();

      const result = await checkVenueConflict({
        venueId: otherVenue._id, // different venue
        startTime: "2026-11-15T10:00:00.000Z",
        endTime: "2026-11-15T12:00:00.000Z",
      });

      expect(result.conflict).toBe(false);
      expect(result.conflictingEvent).toBeNull();
    });

    it("should accept pre-parsed Date objects in service input", async () => {
      await createBaseEvent();

      const result = await checkVenueConflict({
        venueId: testVenue._id,
        startTime: new Date("2026-11-15T10:00:00.000Z"),
        endTime: new Date("2026-11-15T12:00:00.000Z"),
      });

      expect(result.conflict).toBe(true);
    });
  });

  describe("2. Status & Archive Filtering", () => {
    it("should conflict with pending and approved events", async () => {
      // 1. Pending event
      const pendingEvent = await createBaseEvent({ status: "pending" });
      let result = await checkVenueConflict({
        venueId: testVenue._id,
        startTime: "2026-11-15T10:00:00.000Z",
        endTime: "2026-11-15T12:00:00.000Z",
      });
      expect(result.conflict).toBe(true);
      expect(result.conflictingEvent._id.toString()).toBe(pendingEvent._id.toString());

      await Event.deleteMany({});

      // 2. Approved event
      const approvedEvent = await createBaseEvent({ status: "approved" });
      result = await checkVenueConflict({
        venueId: testVenue._id,
        startTime: "2026-11-15T10:00:00.000Z",
        endTime: "2026-11-15T12:00:00.000Z",
      });
      expect(result.conflict).toBe(true);
      expect(result.conflictingEvent._id.toString()).toBe(approvedEvent._id.toString());
    });

    it("should NOT conflict with rejected, cancelled, completed, or draft events", async () => {
      const nonConflictingStatuses = ["draft", "rejected", "cancelled", "completed"];

      for (const status of nonConflictingStatuses) {
        await Event.deleteMany({});
        await createBaseEvent({ status });

        const result = await checkVenueConflict({
          venueId: testVenue._id,
          startTime: "2026-11-15T10:00:00.000Z",
          endTime: "2026-11-15T12:00:00.000Z",
        });

        expect(result.conflict).toBe(false);
        expect(result.conflictingEvent).toBeNull();
      }
    });

    it("should NOT conflict with archived events even if status was approved", async () => {
      await createBaseEvent({
        status: "approved",
        archived: true,
      });

      const result = await checkVenueConflict({
        venueId: testVenue._id,
        startTime: "2026-11-15T10:00:00.000Z",
        endTime: "2026-11-15T12:00:00.000Z",
      });

      expect(result.conflict).toBe(false);
      expect(result.conflictingEvent).toBeNull();
    });
  });

  describe("3. Self-Exclusion (Editing Own Event)", () => {
    it("should exclude own event when excludeEventId matches", async () => {
      const existing = await createBaseEvent();

      // Updating own event: same times, same venue, exclude self
      const result = await checkVenueConflict({
        venueId: testVenue._id,
        startTime: "2026-11-15T10:00:00.000Z",
        endTime: "2026-11-15T12:00:00.000Z",
        excludeEventId: existing._id,
      });

      expect(result.conflict).toBe(false);
      expect(result.conflictingEvent).toBeNull();
    });

    it("should still conflict if excludeEventId belongs to a DIFFERENT event", async () => {
      const event1 = await createBaseEvent({ title: "Event 1" });
      const ghostId = new mongoose.Types.ObjectId();

      const result = await checkVenueConflict({
        venueId: testVenue._id,
        startTime: "2026-11-15T10:00:00.000Z",
        endTime: "2026-11-15T12:00:00.000Z",
        excludeEventId: ghostId, // irrelevant event
      });

      expect(result.conflict).toBe(true);
      expect(result.conflictingEvent._id.toString()).toBe(event1._id.toString());
    });
  });

  describe("4. HTTP Endpoint POST /api/events/check-conflict", () => {
    it("should allow admin to check conflict and receive full conflicting event details", async () => {
      const existing = await createBaseEvent();

      const res = await request(app)
        .post("/api/events/check-conflict")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          venueId: testVenue._id.toString(),
          startTime: "2026-11-15T10:00:00.000Z",
          endTime: "2026-11-15T12:00:00.000Z",
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.conflict).toBe(true);

      const conflictInfo = res.body.data.conflictingEvent;
      expect(conflictInfo).toBeDefined();
      expect(conflictInfo._id).toBe(existing._id.toString());
      expect(conflictInfo.title).toBe("Drone Workshop");
      expect(conflictInfo.status).toBe("approved");
      expect(conflictInfo.clubId.name).toBe("Aerospace Club");
      expect(conflictInfo.venueId.name).toBe("Main Auditorium");
      expect(conflictInfo.clubId.logo).toBeUndefined(); // no logo
    });

    it("should allow club_lead to check conflict and receive REDACTED conflicting event (no title, no club name)", async () => {
      await createBaseEvent();

      const res = await request(app)
        .post("/api/events/check-conflict")
        .set("Authorization", `Bearer ${clubLeadToken}`)
        .send({
          venueId: testVenue._id.toString(),
          startTime: "2026-11-15T10:00:00.000Z",
          endTime: "2026-11-15T12:00:00.000Z",
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.conflict).toBe(true);

      const conflictInfo = res.body.data.conflictingEvent;
      expect(conflictInfo).toBeDefined();
      // Club lead must NOT see title or club
      expect(conflictInfo.title).toBeUndefined();
      expect(conflictInfo.clubId).toBeUndefined();
      expect(conflictInfo.status).toBeUndefined();

      // Must see timings and venue name
      expect(conflictInfo.startTime).toBeDefined();
      expect(conflictInfo.endTime).toBeDefined();
      expect(conflictInfo.venueId.name).toBe("Main Auditorium");
    });

    it("should return conflict: false when there is no conflict", async () => {
      const res = await request(app)
        .post("/api/events/check-conflict")
        .set("Authorization", `Bearer ${clubLeadToken}`)
        .send({
          venueId: testVenue._id.toString(),
          startTime: "2026-11-16T10:00:00.000Z",
          endTime: "2026-11-16T12:00:00.000Z",
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.conflict).toBe(false);
      expect(res.body.data.conflictingEvent).toBeNull();
    });

    it("should reject student caller with 403 Forbidden", async () => {
      const res = await request(app)
        .post("/api/events/check-conflict")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({
          venueId: testVenue._id.toString(),
          startTime: "2026-11-15T10:00:00.000Z",
          endTime: "2026-11-15T12:00:00.000Z",
        });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });

    it("should reject unauthenticated caller with 401 Unauthorized", async () => {
      const res = await request(app)
        .post("/api/events/check-conflict")
        .send({
          venueId: testVenue._id.toString(),
          startTime: "2026-11-15T10:00:00.000Z",
          endTime: "2026-11-15T12:00:00.000Z",
        });

      expect(res.status).toBe(401);
    });

    it("should return 404 for unknown venue ID", async () => {
      const ghostVenueId = new mongoose.Types.ObjectId();

      const res = await request(app)
        .post("/api/events/check-conflict")
        .set("Authorization", `Bearer ${clubLeadToken}`)
        .send({
          venueId: ghostVenueId.toString(),
          startTime: "2026-11-15T10:00:00.000Z",
          endTime: "2026-11-15T12:00:00.000Z",
        });

      expect(res.status).toBe(404);
      expect(res.body.message).toMatch(/venue not found/i);
    });

    it("should return 400 for inactive venue with clear message", async () => {
      const res = await request(app)
        .post("/api/events/check-conflict")
        .set("Authorization", `Bearer ${clubLeadToken}`)
        .send({
          venueId: inactiveVenue._id.toString(),
          startTime: "2026-11-15T10:00:00.000Z",
          endTime: "2026-11-15T12:00:00.000Z",
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/venue is inactive/i);
    });

    it("should reject Unix timestamps (numbers or numeric strings) with 400", async () => {
      const res1 = await request(app)
        .post("/api/events/check-conflict")
        .set("Authorization", `Bearer ${clubLeadToken}`)
        .send({
          venueId: testVenue._id.toString(),
          startTime: 1763200800000,
          endTime: 1763208000000,
        });
      expect(res1.status).toBe(400);

      const res2 = await request(app)
        .post("/api/events/check-conflict")
        .set("Authorization", `Bearer ${clubLeadToken}`)
        .send({
          venueId: testVenue._id.toString(),
          startTime: "1763200800000",
          endTime: "1763208000000",
        });
      expect(res2.status).toBe(400);
    });

    it("should reject ISO strings without timezone with 400", async () => {
      const res = await request(app)
        .post("/api/events/check-conflict")
        .set("Authorization", `Bearer ${clubLeadToken}`)
        .send({
          venueId: testVenue._id.toString(),
          startTime: "2026-11-15T10:00:00", // missing Z or offset
          endTime: "2026-11-15T12:00:00",
        });
      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/ISO 8601.*timezone/i);
    });

    it("should reject endTime <= startTime with 400", async () => {
      const res = await request(app)
        .post("/api/events/check-conflict")
        .set("Authorization", `Bearer ${clubLeadToken}`)
        .send({
          venueId: testVenue._id.toString(),
          startTime: "2026-11-15T12:00:00.000Z",
          endTime: "2026-11-15T10:00:00.000Z", // end before start
        });
      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/endTime must be strictly after startTime/i);
    });

    it("should reject duration over 7 days with 400", async () => {
      const res = await request(app)
        .post("/api/events/check-conflict")
        .set("Authorization", `Bearer ${clubLeadToken}`)
        .send({
          venueId: testVenue._id.toString(),
          startTime: "2026-11-15T10:00:00.000Z",
          endTime: "2026-11-23T10:00:00.000Z", // 8 days
        });
      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/duration cannot exceed 7 days/i);
    });

    it("should reject NoSQL injection objects with 400", async () => {
      const res = await request(app)
        .post("/api/events/check-conflict")
        .set("Authorization", `Bearer ${clubLeadToken}`)
        .send({
          venueId: { $ne: null },
          startTime: "2026-11-15T10:00:00.000Z",
          endTime: "2026-11-15T12:00:00.000Z",
        });
      expect(res.status).toBe(400);
    });

    it("should ignore extra body fields", async () => {
      const res = await request(app)
        .post("/api/events/check-conflict")
        .set("Authorization", `Bearer ${clubLeadToken}`)
        .send({
          venueId: testVenue._id.toString(),
          startTime: "2026-11-16T10:00:00.000Z",
          endTime: "2026-11-16T12:00:00.000Z",
          extraField: "ignored",
          role: "admin",
        });

      expect(res.status).toBe(200);
      expect(res.body.data.conflict).toBe(false);
    });
  });
});

