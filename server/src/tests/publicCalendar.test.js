import request from "supertest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../app.js";
import Event from "../models/Event.js";
import Club from "../models/Club.js";
import Venue from "../models/Venue.js";
import User from "../models/User.js";
import {
  clearPublicCalendarCache,
  setPublicCalendarCacheEnabledInTest,
  isMonthInAllowedWindow,
} from "../controllers/public.controller.js";

describe("T18c Public Calendar Endpoint Test Suite (GET /api/public/calendar)", () => {
  let mongod;
  const originalEnv = { ...process.env };
  let testClub;
  let testVenue;
  let testCreator;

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
    process.env.NODE_ENV = "test";
    clearPublicCalendarCache();
    setPublicCalendarCacheEnabledInTest(false);

    const collections = mongoose.connection.collections;
    for (const key in collections) {
      await collections[key].deleteMany({});
    }

    testCreator = await User.create({
      name: "Admin User",
      email: "admin@bmsce.ac.in",
      passwordHash: "hash123",
      role: "admin",
      accountStatus: "active",
    });

    testClub = await Club.create({
      name: "Coding Club",
      description: "BMSCE Official Coding Club",
      leadId: testCreator._id,
    });

    testVenue = await Venue.create({
      name: "Library Seminar Hall",
      capacity: 100,
      active: true,
    });
  });

  describe("Validation & Bounded Window", () => {
    it("should reject missing month parameter with 400", async () => {
      const res = await request(app).get("/api/public/calendar");
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/month.*required/i);
    });

    it("should reject invalid month format with 400", async () => {
      const invalidFormats = ["2026-1", "2026-13", "2026-00", "invalid", "2026/11"];
      for (const fmt of invalidFormats) {
        const res = await request(app).get(`/api/public/calendar?month=${fmt}`);
        expect(res.status).toBe(400);
        expect(res.body.success).toBe(false);
      }
    });

    it("should reject extra query parameters with 400", async () => {
      const res = await request(app).get("/api/public/calendar?month=2026-11&extra=hack");
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/invalid query parameter/i);
    });

    it("should reject out-of-window month (older than 24 months or beyond 12 months)", async () => {
      const resOld = await request(app).get("/api/public/calendar?month=2020-01");
      expect(resOld.status).toBe(400);
      expect(resOld.body.success).toBe(false);
      expect(resOld.body.message).toMatch(/24 months ago and 12 months ahead/i);

      const resFarFuture = await request(app).get("/api/public/calendar?month=2030-01");
      expect(resFarFuture.status).toBe(400);
      expect(resFarFuture.body.success).toBe(false);
      expect(resFarFuture.body.message).toMatch(/24 months ago and 12 months ahead/i);
    });

    it("isMonthInAllowedWindow helper logic correctly handles window boundaries", () => {
      const refDate = new Date("2026-11-15T12:00:00.000Z"); // Nov 2026
      expect(isMonthInAllowedWindow(2026, 11, refDate)).toBe(true);
      expect(isMonthInAllowedWindow(2024, 11, refDate)).toBe(true); // -24 months
      expect(isMonthInAllowedWindow(2024, 10, refDate)).toBe(false); // -25 months
      expect(isMonthInAllowedWindow(2027, 11, refDate)).toBe(true); // +12 months
      expect(isMonthInAllowedWindow(2027, 12, refDate)).toBe(false); // +13 months
    });
  });

  describe("Event Filtering, Overlap, & Exclusions", () => {
    it("should return approved events and exclude pending, rejected, and archived events", async () => {
      // 1. Approved event in target month
      await Event.create({
        clubId: testClub._id,
        venueId: testVenue._id,
        createdBy: testCreator._id,
        title: "Approved Hackathon",
        description: "Great event",
        category: "Technical",
        startTime: new Date("2026-11-20T10:00:00.000Z"),
        endTime: new Date("2026-11-20T14:00:00.000Z"),
        status: "approved",
      });

      // 2. Pending event (should be excluded)
      await Event.create({
        clubId: testClub._id,
        venueId: testVenue._id,
        createdBy: testCreator._id,
        title: "Pending Workshop",
        category: "Workshop",
        startTime: new Date("2026-11-21T10:00:00.000Z"),
        endTime: new Date("2026-11-21T14:00:00.000Z"),
        status: "pending",
      });

      // 3. Rejected event (should be excluded)
      await Event.create({
        clubId: testClub._id,
        venueId: testVenue._id,
        createdBy: testCreator._id,
        title: "Rejected Fest",
        category: "Cultural",
        startTime: new Date("2026-11-22T10:00:00.000Z"),
        endTime: new Date("2026-11-22T14:00:00.000Z"),
        status: "rejected",
      });

      // 4. Cancelled/Archived event (should be excluded)
      await Event.create({
        clubId: testClub._id,
        venueId: testVenue._id,
        createdBy: testCreator._id,
        title: "Archived Event",
        category: "Sports",
        startTime: new Date("2026-11-23T10:00:00.000Z"),
        endTime: new Date("2026-11-23T14:00:00.000Z"),
        status: "approved",
        archived: true,
      });

      const res = await request(app).get("/api/public/calendar?month=2026-11");
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.month).toBe("2026-11");
      expect(res.body.data.events).toHaveLength(1);
      expect(res.body.data.events[0].title).toBe("Approved Hackathon");
    });

    it("should include events overlapping month boundaries", async () => {
      // Event crossing October into November in IST (+05:30)
      // Starts Oct 31 at 22:00 IST (= 16:30Z) and ends Nov 1 at 04:00 IST (= Oct 31 22:30Z)
      await Event.create({
        clubId: testClub._id,
        venueId: testVenue._id,
        createdBy: testCreator._id,
        title: "Overnight Oct-Nov Fest",
        category: "Cultural",
        startTime: new Date("2026-10-31T16:30:00.000Z"),
        endTime: new Date("2026-10-31T22:30:00.000Z"),
        status: "approved",
      });

      // Event completely in October
      await Event.create({
        clubId: testClub._id,
        venueId: testVenue._id,
        createdBy: testCreator._id,
        title: "Strictly October Event",
        category: "Cultural",
        startTime: new Date("2026-10-15T10:00:00.000Z"),
        endTime: new Date("2026-10-15T12:00:00.000Z"),
        status: "approved",
      });

      const res = await request(app).get("/api/public/calendar?month=2026-11");
      expect(res.status).toBe(200);
      expect(res.body.data.events).toHaveLength(1);
      expect(res.body.data.events[0].title).toBe("Overnight Oct-Nov Fest");
    });
  });

  describe("Shape Parity & Leaked Fields Check", () => {
    it("returns expected whitelisted fields and no sensitive fields", async () => {
      const ev = await Event.create({
        clubId: testClub._id,
        venueId: testVenue._id,
        createdBy: testCreator._id,
        title: "Full-Stack Web Dev Bootcamp",
        description: "Hands-on React & Node.js session",
        category: "Technical",
        startTime: new Date("2026-11-25T04:30:00.000Z"),
        endTime: new Date("2026-11-25T07:30:00.000Z"),
        seatLimit: 80,
        registeredCount: 15,
        activityPoints: 5,
        skillsTagged: ["React", "Node.js"],
        posterUrl: "https://example.com/poster.jpg",
        status: "approved",
      });

      const res = await request(app).get("/api/public/calendar?month=2026-11");
      expect(res.status).toBe(200);
      const item = res.body.data.events[0];

      // Exact whitelisted fields
      expect(item.id).toBe(ev._id.toString());
      expect(item.title).toBe("Full-Stack Web Dev Bootcamp");
      expect(item.shortDescription).toBe("Hands-on React & Node.js session");
      expect(item.description).toBe("Hands-on React & Node.js session");
      expect(item.category).toBe("Technical");
      expect(item.clubName).toBe("Coding Club");
      expect(item.venueName).toBe("Library Seminar Hall");
      expect(item.capacity).toBe(80);
      expect(item.seatsLeft).toBe(65);
      expect(item.activityPoints).toBe(5);
      expect(item.skillsTagged).toEqual(["React", "Node.js"]);
      expect(item.posterUrl).toBe("https://example.com/poster.jpg");
      expect(item.type).toBe("event");

      // No sensitive or unwhitelisted internal fields
      expect(item).not.toHaveProperty("__v");
      expect(item).not.toHaveProperty("createdBy");
      expect(item).not.toHaveProperty("approvedBy");
      expect(item).not.toHaveProperty("rejectedBy");
      expect(item).not.toHaveProperty("archived");
    });
  });

  describe("Truncation & Result Cap", () => {
    it("caps at 100 events and sets truncated: true when more than 100 events exist", async () => {
      const eventsToInsert = [];
      for (let i = 0; i < 105; i++) {
        eventsToInsert.push({
          clubId: testClub._id,
          venueId: testVenue._id,
          createdBy: testCreator._id,
          title: `Bulk Event ${i + 1}`,
          category: "General",
          startTime: new Date(`2026-11-15T04:00:00.000Z`),
          endTime: new Date(`2026-11-15T06:00:00.000Z`),
          status: "approved",
        });
      }
      await Event.insertMany(eventsToInsert);

      const res = await request(app).get("/api/public/calendar?month=2026-11");
      expect(res.status).toBe(200);
      expect(res.body.data.events).toHaveLength(100);
      expect(res.body.data.truncated).toBe(true);
    });
  });

  describe("ETag and HTTP Caching", () => {
    it("returns 304 Not Modified when If-None-Match matches ETag", async () => {
      setPublicCalendarCacheEnabledInTest(true);

      await Event.create({
        clubId: testClub._id,
        venueId: testVenue._id,
        createdBy: testCreator._id,
        title: "Cached Calendar Event",
        category: "Technical",
        startTime: new Date("2026-11-20T10:00:00.000Z"),
        endTime: new Date("2026-11-20T12:00:00.000Z"),
        status: "approved",
      });

      const res1 = await request(app).get("/api/public/calendar?month=2026-11");
      expect(res1.status).toBe(200);
      const etag = res1.headers.etag;
      expect(etag).toBeDefined();

      const res2 = await request(app)
        .get("/api/public/calendar?month=2026-11")
        .set("If-None-Match", etag);

      expect(res2.status).toBe(304);
    });
  });
});
