import request from "supertest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import express from "express";
import app from "../app.js";
import Event from "../models/Event.js";
import Club from "../models/Club.js";
import Venue from "../models/Venue.js";
import User from "../models/User.js";
import {
  clearPublicEventsCache,
  setPublicEventsCacheEnabledInTest,
} from "../controllers/public.controller.js";
import { createPublicEventsRateLimiter } from "../middleware/rateLimiter.js";
import { getPublicEvents } from "../controllers/public.controller.js";

describe("T13 Public Events List for Home Page (`GET /api/public/events`)", () => {
  let mongod;
  const originalEnv = { ...process.env };

  let testVenue;
  let testClub;
  let leadUser;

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
    clearPublicEventsCache();
    setPublicEventsCacheEnabledInTest(false);

    const collections = mongoose.connection.collections;
    for (const key in collections) {
      await collections[key].deleteMany({});
    }

    testVenue = await Venue.create({
      name: "Dr. D.G. Narayan Memorial Hall",
      capacity: 250,
      active: true,
    });

    leadUser = await User.create({
      name: "Club Lead",
      email: "lead.public@bmsce.ac.in",
      passwordHash: "dummyHash123",
      role: "club_lead",
      accountStatus: "active",
      branch: "CSE",
      year: 3,
    });

    testClub = await Club.create({
      name: "Coding Club",
      description: "Official Coding Club of BMSCE",
      leadId: leadUser._id,
    });
  });

  describe("1. Happy Path & Whitelist Projection", () => {
    it("returns 200 with approved upcoming events and strictly whitelisted presentation fields", async () => {
      const now = Date.now();
      await Event.create({
        clubId: testClub._id,
        title: "Web3 Hackathon 2026",
        description: "Join us for a 24-hour building marathon on campus.",
        category: "Hackathon",
        venueId: testVenue._id,
        startTime: new Date(now + 24 * 3600 * 1000),
        endTime: new Date(now + 48 * 3600 * 1000),
        seatLimit: 100,
        registeredCount: 25,
        status: "approved",
        activityPoints: 20,
        skillsTagged: ["Solidity", "React", "Rust"],
        posterUrl: "https://example.com/poster.jpg",
        createdBy: leadUser._id,
      });

      const res = await request(app).get("/api/public/events");

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.events).toHaveLength(1);

      const ev = res.body.data.events[0];
      expect(ev.title).toBe("Web3 Hackathon 2026");
      expect(ev.shortDescription).toBe("Join us for a 24-hour building marathon on campus.");
      expect(ev.description).toBe("Join us for a 24-hour building marathon on campus.");
      expect(ev.category).toBe("Hackathon");
      expect(ev.clubName).toBe("Coding Club");
      expect(ev.venueName).toBe("Dr. D.G. Narayan Memorial Hall");
      expect(ev.capacity).toBe(100);
      expect(ev.seatsLeft).toBe(75);
      expect(ev.activityPoints).toBe(20);
      expect(ev.skillsTagged).toEqual(["Solidity", "React", "Rust"]);
      expect(ev.posterUrl).toBe("https://example.com/poster.jpg");

      // Strictly assert forbidden/internal fields are absent
      expect(ev.status).toBeUndefined();
      expect(ev.createdBy).toBeUndefined();
      expect(ev.approvedBy).toBeUndefined();
      expect(ev.approvedAt).toBeUndefined();
      expect(ev.rejectedBy).toBeUndefined();
      expect(ev.rejectedAt).toBeUndefined();
      expect(ev.rejectionReason).toBeUndefined();
      expect(ev.archived).toBeUndefined();
      expect(ev.waitlistCounter).toBeUndefined();
      expect(ev.offerWindowHours).toBeUndefined();
      expect(ev.waitlistEnabled).toBeUndefined();
      expect(ev.volunteerRecruitment).toEqual({ enabled: false, slotsAvailable: 0, roles: [], deadline: null });
      expect(ev.__v).toBeUndefined();
    });

    it("requires no authentication header and returns 200", async () => {
      const res = await request(app).get("/api/public/events");
      expect(res.status).toBe(200);
    });

    it("confirms authenticated /api/events still requires auth token", async () => {
      const res = await request(app).get("/api/events");
      expect(res.status).toBe(401);
    });
  });

  describe("2. Filtering (Upcoming, Status, and Archived Count Bug)", () => {
    it("excludes past events where endTime is in the past", async () => {
      const now = Date.now();
      // Past event
      await Event.create({
        clubId: testClub._id,
        title: "Past Event",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(now - 48 * 3600 * 1000),
        endTime: new Date(now - 24 * 3600 * 1000),
        status: "approved",
        createdBy: leadUser._id,
      });

      // Upcoming event
      await Event.create({
        clubId: testClub._id,
        title: "Future Event",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(now + 24 * 3600 * 1000),
        endTime: new Date(now + 48 * 3600 * 1000),
        status: "approved",
        createdBy: leadUser._id,
      });

      const res = await request(app).get("/api/public/events");
      expect(res.status).toBe(200);
      expect(res.body.data.events).toHaveLength(1);
      expect(res.body.data.events[0].title).toBe("Future Event");
    });

    it("only returns approved events (excludes draft, pending, rejected, cancelled, completed)", async () => {
      const now = Date.now();
      const statuses = ["draft", "pending", "rejected", "cancelled", "completed"];

      for (const status of statuses) {
        await Event.create({
          clubId: testClub._id,
          title: `Event ${status}`,
          category: "Technical",
          venueId: testVenue._id,
          startTime: new Date(now + 24 * 3600 * 1000),
          endTime: new Date(now + 48 * 3600 * 1000),
          status,
          createdBy: leadUser._id,
        });
      }

      // One approved event
      await Event.create({
        clubId: testClub._id,
        title: "Approved Event",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(now + 24 * 3600 * 1000),
        endTime: new Date(now + 48 * 3600 * 1000),
        status: "approved",
        createdBy: leadUser._id,
      });

      const res = await request(app).get("/api/public/events");
      expect(res.status).toBe(200);
      expect(res.body.data.events).toHaveLength(1);
      expect(res.body.data.events[0].title).toBe("Approved Event");
      expect(res.body.data.pagination.total).toBe(1);
    });

    it("excludes archived events from results AND from pagination.total (count bug fix)", async () => {
      const now = Date.now();

      // Active approved event
      await Event.create({
        clubId: testClub._id,
        title: "Active Event 1",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(now + 24 * 3600 * 1000),
        endTime: new Date(now + 48 * 3600 * 1000),
        status: "approved",
        archived: false,
        createdBy: leadUser._id,
      });

      // Archived approved event
      await Event.create({
        clubId: testClub._id,
        title: "Archived Event 2",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(now + 24 * 3600 * 1000),
        endTime: new Date(now + 48 * 3600 * 1000),
        status: "approved",
        archived: true,
        createdBy: leadUser._id,
      });

      const res = await request(app).get("/api/public/events");
      expect(res.status).toBe(200);
      expect(res.body.data.events).toHaveLength(1);
      expect(res.body.data.events[0].title).toBe("Active Event 1");
      // Critical check: pagination.total MUST be exactly 1, NOT 2!
      expect(res.body.data.pagination.total).toBe(1);
    });
  });

  describe("3. Category Filtering & Enum Derivation", () => {
    beforeEach(async () => {
      const now = Date.now();
      await Event.create({
        clubId: testClub._id,
        title: "AI Workshop",
        category: "Workshop",
        venueId: testVenue._id,
        startTime: new Date(now + 24 * 3600 * 1000),
        endTime: new Date(now + 48 * 3600 * 1000),
        status: "approved",
        createdBy: leadUser._id,
      });

      await Event.create({
        clubId: testClub._id,
        title: "Cultural Night",
        category: "Cultural",
        venueId: testVenue._id,
        startTime: new Date(now + 24 * 3600 * 1000),
        endTime: new Date(now + 48 * 3600 * 1000),
        status: "approved",
        createdBy: leadUser._id,
      });
    });

    it("filters events by canonical category case-insensitively using exact match", async () => {
      const res = await request(app).get("/api/public/events?category=workshop");
      expect(res.status).toBe(200);
      expect(res.body.data.events).toHaveLength(1);
      expect(res.body.data.events[0].title).toBe("AI Workshop");
      expect(res.body.data.events[0].category).toBe("Workshop");
    });

    it("matches and returns canonical category for legacy lowercase category stored in DB", async () => {
      const now = Date.now();
      // Insert directly into collection to simulate legacy document inserted before enum/setter
      await mongoose.connection.collection("events").insertOne({
        clubId: testClub._id,
        title: "Legacy Lowercase Event",
        category: "cultural", // strictly lowercase
        venueId: testVenue._id,
        startTime: new Date(now + 24 * 3600 * 1000),
        endTime: new Date(now + 48 * 3600 * 1000),
        status: "approved",
        archived: false,
        createdBy: leadUser._id,
      });

      const res = await request(app).get("/api/public/events?category=Cultural");
      expect(res.status).toBe(200);
      const found = res.body.data.events.find((e) => e.title === "Legacy Lowercase Event");
      expect(found).toBeDefined();
      expect(found.category).toBe("Cultural"); // Canonicalized in output
    });

    it("rejects empty category (?category=) with 400", async () => {
      const res = await request(app).get("/api/public/events?category=");
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/non-empty string/i);
    });

    it("rejects unknown category with 400 and lists allowed categories from enum", async () => {
      const res = await request(app).get("/api/public/events?category=NonExistentCategory");
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/Invalid category. Allowed categories:/i);
      expect(res.body.message).toMatch(/Technical/);
      expect(res.body.message).toMatch(/Cultural/);
    });
  });

  describe("4. Graceful Fallbacks for Missing Relations", () => {
    it("uses 'Club' and 'Venue TBA' fallback strings when relations are missing", async () => {
      const now = Date.now();
      const nonExistentClubId = new mongoose.Types.ObjectId();
      const nonExistentVenueId = new mongoose.Types.ObjectId();

      await Event.create({
        clubId: nonExistentClubId,
        title: "Solo Event Without Links",
        category: "General",
        venueId: nonExistentVenueId,
        startTime: new Date(now + 24 * 3600 * 1000),
        endTime: new Date(now + 48 * 3600 * 1000),
        status: "approved",
        createdBy: leadUser._id,
      });

      const res = await request(app).get("/api/public/events");
      expect(res.status).toBe(200);
      expect(res.body.data.events).toHaveLength(1);
      expect(res.body.data.events[0].clubName).toBe("Club");
      expect(res.body.data.events[0].venueName).toBe("Venue TBA");
    });
  });

  describe("5. Query Validation & Rejection", () => {
    it("rejects duplicate query parameter (?page=1&page=2) with 400", async () => {
      const res = await request(app).get("/api/public/events?page=1&page=2");
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/single string/i);
    });

    it("rejects non-integer page (?page=1.5) with 400", async () => {
      const res = await request(app).get("/api/public/events?page=1.5");
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/positive integer/i);
    });

    it("rejects zero page (?page=0) with 400", async () => {
      const res = await request(app).get("/api/public/events?page=0");
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/positive integer/i);
    });

    it("rejects zero limit (?limit=0) with 400", async () => {
      const res = await request(app).get("/api/public/events?limit=0");
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/between 1 and 20/i);
    });

    it("rejects limit above 20 (?limit=25) with 400", async () => {
      const res = await request(app).get("/api/public/events?limit=25");
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/between 1 and 20/i);
    });

    it("rejects unknown query parameter (?hack=true) with 400", async () => {
      const res = await request(app).get("/api/public/events?hack=true");
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/Invalid query parameter/i);
    });

    it("rejects NoSQL injection query (?category[$ne]=x) with 400", async () => {
      const res = await request(app).get("/api/public/events?category[$ne]=x");
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/single string/i);
    });
  });

  describe("6. Pagination Details", () => {
    it("respects page and limit and returns correct totalPages", async () => {
      const now = Date.now();
      for (let i = 1; i <= 15; i++) {
        await Event.create({
          clubId: testClub._id,
          title: `Upcoming Event ${String(i).padStart(2, "0")}`,
          category: "Technical",
          venueId: testVenue._id,
          startTime: new Date(now + i * 3600 * 1000),
          endTime: new Date(now + (i + 2) * 3600 * 1000),
          status: "approved",
          createdBy: leadUser._id,
        });
      }

      const res = await request(app).get("/api/public/events?page=2&limit=5");
      expect(res.status).toBe(200);
      expect(res.body.data.events).toHaveLength(5);
      expect(res.body.data.pagination).toEqual({
        total: 15,
        page: 2,
        limit: 5,
        totalPages: 3,
      });
      expect(res.body.data.events[0].title).toBe("Upcoming Event 06");
    });
  });

  describe("7. HTTP Caching, ETag & In-Memory Cache", () => {
    it("sends Cache-Control and ETag headers, and supports 304 Not Modified", async () => {
      const now = Date.now();
      await Event.create({
        clubId: testClub._id,
        title: "Cacheable Event",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(now + 24 * 3600 * 1000),
        endTime: new Date(now + 48 * 3600 * 1000),
        status: "approved",
        createdBy: leadUser._id,
      });

      const res = await request(app).get("/api/public/events");
      expect(res.status).toBe(200);
      expect(res.headers["cache-control"]).toBe("public, max-age=30, s-maxage=60");
      expect(res.headers["etag"]).toBeDefined();

      const etag = res.headers["etag"];
      const notModifiedRes = await request(app)
        .get("/api/public/events")
        .set("If-None-Match", etag);
      expect(notModifiedRes.status).toBe(304);
    });

    it("uses in-memory cache when enabled and avoids redundant DB reads", async () => {
      setPublicEventsCacheEnabledInTest(true);
      const now = Date.now();
      const ev = await Event.create({
        clubId: testClub._id,
        title: "Initial Title",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(now + 24 * 3600 * 1000),
        endTime: new Date(now + 48 * 3600 * 1000),
        status: "approved",
        createdBy: leadUser._id,
      });

      // 1. Initial request populates cache
      const res1 = await request(app).get("/api/public/events");
      expect(res1.body.data.events[0].title).toBe("Initial Title");

      // 2. Direct DB change without clearing cache
      await Event.findByIdAndUpdate(ev._id, { title: "Directly Mutated Title" });

      // 3. Second request should return cached response
      const res2 = await request(app).get("/api/public/events");
      expect(res2.body.data.events[0].title).toBe("Initial Title");

      // 4. Clearing cache returns updated DB data
      clearPublicEventsCache();
      const res3 = await request(app).get("/api/public/events");
      expect(res3.body.data.events[0].title).toBe("Directly Mutated Title");
    });
  });

  describe("8. Rate Limiting", () => {
    it("returns 429 when public rate limiter threshold is exceeded", async () => {
      const testApp = express();
      testApp.use(
        "/test-rate-limit",
        createPublicEventsRateLimiter({
          enabledInTest: true,
          windowMs: 60 * 1000,
          max: 2,
        }),
        getPublicEvents
      );

      const res1 = await request(testApp).get("/test-rate-limit");
      expect(res1.status).toBe(200);

      const res2 = await request(testApp).get("/test-rate-limit");
      expect(res2.status).toBe(200);

      const res3 = await request(testApp).get("/test-rate-limit");
      expect(res3.status).toBe(429);
      expect(res3.body.success).toBe(false);
      expect(res3.body.message).toMatch(/Too many requests for public events/i);
    });
  });
});

