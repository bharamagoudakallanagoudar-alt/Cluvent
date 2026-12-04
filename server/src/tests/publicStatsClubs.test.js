import request from "supertest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import express from "express";
import app from "../app.js";
import Event from "../models/Event.js";
import Club from "../models/Club.js";
import Venue from "../models/Venue.js";
import User from "../models/User.js";
import Registration from "../models/Registration.js";
import Certificate from "../models/Certificate.js";
import {
  clearPublicStatsCache,
  clearPublicClubsCache,
  setPublicStatsClubsCacheEnabledInTest,
  getPublicStats,
  getPublicClubs,
} from "../controllers/public.controller.js";
import { createPublicEventsRateLimiter } from "../middleware/rateLimiter.js";

describe("Public Stats & Clubs Endpoints (`GET /api/public/stats`, `GET /api/public/clubs`)", () => {
  let mongod;
  const originalEnv = { ...process.env };

  let testVenue;
  let leadUser;
  let studentOne;
  let studentTwo;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    const uri = `${mongod.getUri()}cluvent_public_stats_clubs_test`;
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
    clearPublicStatsCache();
    clearPublicClubsCache();
    setPublicStatsClubsCacheEnabledInTest(false);

    const collections = mongoose.connection.collections;
    for (const key in collections) {
      await collections[key].deleteMany({});
    }

    testVenue = await Venue.create({
      name: "BMSCE Main Auditorium",
      capacity: 300,
      active: true,
    });

    leadUser = await User.create({
      name: "Aarav SecretLeadName",
      email: "aarav.secretlead@bmsce.ac.in",
      passwordHash: "dummyHash123",
      role: "club_lead",
      accountStatus: "active",
      branch: "CSE",
      year: 3,
    });

    studentOne = await User.create({
      name: "Student One",
      email: "student1.stats@bmsce.ac.in",
      passwordHash: "dummyHash123",
      role: "student",
      accountStatus: "active",
      branch: "ISE",
      year: 2,
    });

    studentTwo = await User.create({
      name: "Student Two",
      email: "student2.stats@bmsce.ac.in",
      passwordHash: "dummyHash123",
      role: "student",
      accountStatus: "active",
      branch: "ECE",
      year: 2,
    });
  });

  describe("GET /api/public/stats", () => {
    it("returns accurate aggregate counts and excludes past, non-approved, archived, cancelled, and revoked records", async () => {
      const now = Date.now();
      const clubA = await Club.create({
        name: "Robotics Society",
        description: "Autonomous bots and hardware",
        leadId: leadUser._id,
      });
      await Club.create({
        name: "Design Guild",
        description: "Product design and typography",
        leadId: leadUser._id,
      });

      const approvedFuture = await Event.create({
        clubId: clubA._id,
        title: "Upcoming Robotics Build",
        description: "Hands-on robotics build event.",
        category: "Workshop",
        venueId: testVenue._id,
        startTime: new Date(now + 12 * 3600 * 1000),
        endTime: new Date(now + 16 * 3600 * 1000),
        seatLimit: 50,
        registeredCount: 2,
        status: "approved",
        createdBy: leadUser._id,
      });

      // Should NOT count in upcomingEvents:
      await Event.create([
        {
          clubId: clubA._id,
          title: "Pending Approval Event",
          category: "Technical",
          venueId: testVenue._id,
          startTime: new Date(now + 24 * 3600 * 1000),
          endTime: new Date(now + 26 * 3600 * 1000),
          seatLimit: 50,
          status: "pending",
          createdBy: leadUser._id,
        },
        {
          clubId: clubA._id,
          title: "Archived Approved Event",
          category: "Technical",
          venueId: testVenue._id,
          startTime: new Date(now + 36 * 3600 * 1000),
          endTime: new Date(now + 38 * 3600 * 1000),
          seatLimit: 50,
          status: "approved",
          archived: true,
          createdBy: leadUser._id,
        },
        {
          clubId: clubA._id,
          title: "Past Approved Event",
          category: "Technical",
          venueId: testVenue._id,
          startTime: new Date(now - 48 * 3600 * 1000),
          endTime: new Date(now - 44 * 3600 * 1000),
          seatLimit: 50,
          status: "approved",
          createdBy: leadUser._id,
        },
      ]);

      const activeReg = await Registration.create({
        eventId: approvedFuture._id,
        userId: studentOne._id,
        status: "registered",
        qrToken: "qr-token-active-1",
      });
      const revokedReg = await Registration.create({
        eventId: approvedFuture._id,
        userId: studentTwo._id,
        status: "waitlisted",
        qrToken: "qr-token-waitlisted-2",
      });
      // Cancelled registration (must NOT count in registrations)
      const pastEvent = await Event.findOne({ title: "Past Approved Event" });
      await Registration.create({
        eventId: pastEvent._id,
        userId: studentOne._id,
        status: "cancelled",
        qrToken: "qr-token-cancelled-3",
      });

      // Valid certificate (must count) + Revoked certificate (must NOT count)
      await Certificate.create({
        registrationId: activeReg._id,
        eventId: approvedFuture._id,
        userId: studentOne._id,
        verificationId: "CERT-VALID-001",
        issuedBy: leadUser._id,
        studentName: studentOne.name,
        eventTitle: approvedFuture.title,
        clubName: clubA.name,
        eventDate: approvedFuture.startTime,
        revokedAt: null,
      });
      await Certificate.create({
        registrationId: revokedReg._id,
        eventId: approvedFuture._id,
        userId: studentTwo._id,
        verificationId: "CERT-REVOKED-002",
        issuedBy: leadUser._id,
        studentName: studentTwo.name,
        eventTitle: approvedFuture.title,
        clubName: clubA.name,
        eventDate: approvedFuture.startTime,
        revokedAt: new Date(),
      });

      const res = await request(app).get("/api/public/stats").expect(200);
      expect(res.body).toEqual({
        success: true,
        data: {
          upcomingEvents: 1,
          clubs: 2,
          registrations: 2,
          certificatesIssued: 1,
        },
      });
    });

    it("caches stats for 60s and returns 304 when ETag matches", async () => {
      setPublicStatsClubsCacheEnabledInTest(true);

      await Club.create({
        name: "Initial Club",
        leadId: leadUser._id,
      });

      const firstRes = await request(app).get("/api/public/stats").expect(200);
      expect(firstRes.body.data.clubs).toBe(1);
      expect(firstRes.headers["cache-control"]).toContain("max-age=60");
      expect(firstRes.headers.etag).toBeTruthy();

      // Create another club; cached response must still return 1 within 60s
      await Club.create({
        name: "Second Club",
        leadId: leadUser._id,
      });

      const secondRes = await request(app).get("/api/public/stats").expect(200);
      expect(secondRes.body.data.clubs).toBe(1);

      await request(app)
        .get("/api/public/stats")
        .set("If-None-Match", firstRes.headers.etag)
        .expect(304);
    });
  });

  describe("GET /api/public/clubs", () => {
    it("returns clubs sorted by name, capped at 50, with strictly zero personal or lead data", async () => {
      const bulkClubs = [];
      for (let i = 1; i <= 55; i += 1) {
        const padded = String(i).padStart(2, "0");
        bulkClubs.push({
          name: `Club-${padded}`,
          description: `Public summary for club ${padded}`,
          logo: `https://example.com/logo-${padded}.png`,
          leadId: leadUser._id,
        });
      }
      // Insert in reverse order to prove sorting happens in DB
      await Club.insertMany([...bulkClubs].reverse());

      const res = await request(app).get("/api/public/clubs").expect(200);
      expect(res.body.success).toBe(true);
      const { clubs } = res.body.data;
      expect(Array.isArray(clubs)).toBe(true);
      expect(clubs).toHaveLength(50);
      expect(clubs[0].name).toBe("Club-01");
      expect(clubs[49].name).toBe("Club-50");

      for (const club of clubs) {
        expect(Object.keys(club).sort()).toEqual(["description", "id", "logo", "name"]);
        expect(club.leadId).toBeUndefined();
      }

      const rawJson = JSON.stringify(res.body);
      expect(rawJson).not.toContain(leadUser.name);
      expect(rawJson).not.toContain(leadUser.email);
      expect(rawJson).not.toContain(String(leadUser._id));
      expect(rawJson).not.toContain("leadId");
      expect(rawJson).not.toContain("leadName");
    });

    it("caches clubs response for 60s and honors If-None-Match ETag", async () => {
      setPublicStatsClubsCacheEnabledInTest(true);
      await Club.create({
        name: "Alpha Club",
        description: "First club",
        leadId: leadUser._id,
      });

      const firstRes = await request(app).get("/api/public/clubs").expect(200);
      expect(firstRes.body.data.clubs).toHaveLength(1);
      expect(firstRes.headers["cache-control"]).toContain("max-age=60");
      expect(firstRes.headers.etag).toBeTruthy();

      await Club.create({
        name: "Beta Club",
        description: "Second club",
        leadId: leadUser._id,
      });

      const cachedRes = await request(app).get("/api/public/clubs").expect(200);
      expect(cachedRes.body.data.clubs).toHaveLength(1);

      await request(app)
        .get("/api/public/clubs")
        .set("If-None-Match", firstRes.headers.etag)
        .expect(304);
    });
  });

  describe("Rate limiting", () => {
    it("enforces rate limiting on /stats and /clubs with the public events limiter", async () => {
      const testApp = express();
      testApp.get(
        "/api/public/stats",
        createPublicEventsRateLimiter({ enabledInTest: true, windowMs: 60 * 1000, max: 2 }),
        getPublicStats
      );
      testApp.get(
        "/api/public/clubs",
        createPublicEventsRateLimiter({ enabledInTest: true, windowMs: 60 * 1000, max: 2 }),
        getPublicClubs
      );

      await request(testApp).get("/api/public/stats").expect(200);
      await request(testApp).get("/api/public/stats").expect(200);
      await request(testApp).get("/api/public/stats").expect(429);

      await request(testApp).get("/api/public/clubs").expect(200);
      await request(testApp).get("/api/public/clubs").expect(200);
      await request(testApp).get("/api/public/clubs").expect(429);
    });
  });
});
