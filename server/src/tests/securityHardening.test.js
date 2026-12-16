import request from "supertest";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../app.js";
import User from "../models/User.js";
import Club from "../models/Club.js";
import Venue from "../models/Venue.js";
import Event from "../models/Event.js";
import Registration from "../models/Registration.js";
import AuditLog from "../models/AuditLog.js";
import { runDemoEventsSeed } from "../scripts/seedDemoEvents.js";

describe("SEC-A Security Hardening Test Suite", () => {
  let mongod;
  const originalEnv = { ...process.env };
  const JWT_SECRET = "test_jwt_secret_key_1234567890_min_32_chars";

  const signToken = (payload) => jwt.sign(payload, JWT_SECRET, { expiresIn: "1h" });

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    const uri = `${mongod.getUri()}cluvent_test_sec_a`;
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
  });

  // --------------------------------------------------------------------------
  // Item 1: includeArchived Scoping for Club Leads
  // --------------------------------------------------------------------------
  describe("Item 1: includeArchived scoping in getEvents", () => {
    it("club lead A cannot see club B's archived/cancelled events with ?includeArchived=true", async () => {
      const clubA = await Club.create({ name: "Club Alpha", description: "Alpha club" });
      const clubB = await Club.create({ name: "Club Beta", description: "Beta club" });
      const venue = await Venue.create({ name: "Audi 1", capacity: 100, active: true });

      const leadA = await User.create({
        name: "Lead Alpha",
        email: "lead.alpha@bmsce.ac.in",
        passwordHash: "hash123",
        role: "club_lead",
        clubId: clubA._id,
        accountStatus: "active",
      });

      const tokenLeadA = signToken({ id: leadA._id.toString(), role: "club_lead", clubId: clubA._id.toString() });

      const admin = await User.create({
        name: "Admin User",
        email: "admin@bmsce.ac.in",
        passwordHash: "hash123",
        role: "admin",
        accountStatus: "active",
      });
      const tokenAdmin = signToken({ id: admin._id.toString(), role: "admin" });

      const now = new Date();
      // Club A active event
      const eventAActive = await Event.create({
        clubId: clubA._id,
        createdBy: leadA._id,
        title: "Club A Active",
        category: "Technical",
        venueId: venue._id,
        startTime: new Date(now.getTime() + 86400000),
        endTime: new Date(now.getTime() + 90000000),
        status: "approved",
        archived: false,
      });

      // Club A archived event
      const eventAArchived = await Event.create({
        clubId: clubA._id,
        createdBy: leadA._id,
        title: "Club A Archived",
        category: "Technical",
        venueId: venue._id,
        startTime: new Date(now.getTime() + 172800000),
        endTime: new Date(now.getTime() + 176400000),
        status: "cancelled",
        archived: true,
      });

      // Club B active approved event
      const eventBActive = await Event.create({
        clubId: clubB._id,
        createdBy: admin._id,
        title: "Club B Active",
        category: "Cultural",
        venueId: venue._id,
        startTime: new Date(now.getTime() + 259200000),
        endTime: new Date(now.getTime() + 262800000),
        status: "approved",
        archived: false,
      });

      // Club B archived / cancelled event
      const eventBArchived = await Event.create({
        clubId: clubB._id,
        createdBy: admin._id,
        title: "Club B Archived",
        category: "Cultural",
        venueId: venue._id,
        startTime: new Date(now.getTime() + 345600000),
        endTime: new Date(now.getTime() + 349200000),
        status: "cancelled",
        archived: true,
      });

      // 1. Club lead A queries with ?includeArchived=true
      const resLeadA = await request(app)
        .get("/api/events?includeArchived=true")
        .set("Authorization", `Bearer ${tokenLeadA}`);

      expect(resLeadA.status).toBe(200);
      const returnedIdsA = resLeadA.body.data.events.map((e) => e._id.toString());

      // Club Lead A sees own active & archived events
      expect(returnedIdsA).toContain(eventAActive._id.toString());
      expect(returnedIdsA).toContain(eventAArchived._id.toString());

      // Club Lead A sees other club's ACTIVE event
      expect(returnedIdsA).toContain(eventBActive._id.toString());

      // CRITICAL ASSERTION: Club Lead A CANNOT see Club B's archived event!
      expect(returnedIdsA).not.toContain(eventBArchived._id.toString());

      // 2. Admin queries with ?includeArchived=true -> Admin sees ALL events
      const resAdmin = await request(app)
        .get("/api/events?includeArchived=true")
        .set("Authorization", `Bearer ${tokenAdmin}`);

      expect(resAdmin.status).toBe(200);
      const returnedIdsAdmin = resAdmin.body.data.events.map((e) => e._id.toString());
      expect(returnedIdsAdmin).toContain(eventAActive._id.toString());
      expect(returnedIdsAdmin).toContain(eventAArchived._id.toString());
      expect(returnedIdsAdmin).toContain(eventBActive._id.toString());
      expect(returnedIdsAdmin).toContain(eventBArchived._id.toString());
    });
  });

  // --------------------------------------------------------------------------
  // Item 2: Query Parameter NoSQL Injection Protection
  // --------------------------------------------------------------------------
  describe("Item 2: Mongo Query Parameter Validation (NoSQL Injection Defense)", () => {
    it("rejects operator objects in /api/activity-categories with 400", async () => {
      const res = await request(app).get("/api/activity-categories?group[$ne]=college_events");
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/Invalid query parameter format/i);
    });

    it("rejects operator objects in /api/events with 400", async () => {
      const student = await User.create({
        name: "Student Viewer",
        email: "student.viewer@bmsce.ac.in",
        passwordHash: "hash123",
        role: "student",
        accountStatus: "active",
      });
      const token = signToken({ id: student._id.toString(), role: "student" });

      const res = await request(app)
        .get("/api/events?status[$gt]=a")
        .set("Authorization", `Bearer ${token}`);
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/Invalid query parameter format/i);
    });

    it("rejects operator objects in /api/admin/pending with 400", async () => {
      const admin = await User.create({
        name: "Admin User",
        email: "admin2@bmsce.ac.in",
        passwordHash: "hash123",
        role: "admin",
        accountStatus: "active",
      });
      const token = signToken({ id: admin._id.toString(), role: "admin" });

      const res = await request(app)
        .get("/api/admin/pending?status[$ne]=pending")
        .set("Authorization", `Bearer ${token}`);
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/Invalid query parameter format/i);
    });

    it("rejects operator objects in /api/me/registrations with 400", async () => {
      const student = await User.create({
        name: "Student User",
        email: "student@bmsce.ac.in",
        passwordHash: "hash123",
        role: "student",
        accountStatus: "active",
      });
      const token = signToken({ id: student._id.toString(), role: "student" });

      const res = await request(app)
        .get("/api/me/registrations?status[$ne]=registered")
        .set("Authorization", `Bearer ${token}`);
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/Invalid query parameter format/i);
    });
  });

  // --------------------------------------------------------------------------
  // Item 3: Audit Logging for PUT /api/events/:id/points-roster
  // --------------------------------------------------------------------------
  describe("Item 3: Audit Logging for updateEventPointsRoster", () => {
    it("creates an AuditLog document with UPDATE_POINTS_ROSTER when roster is updated", async () => {
      const club = await Club.create({ name: "Coding Club", description: "Code club" });
      const venue = await Venue.create({ name: "Lab 1", capacity: 50, active: true });
      const lead = await User.create({
        name: "Club Lead",
        email: "lead.code@bmsce.ac.in",
        passwordHash: "hash123",
        role: "club_lead",
        clubId: club._id,
        accountStatus: "active",
      });
      const token = signToken({ id: lead._id.toString(), role: "club_lead", clubId: club._id.toString() });

      const student = await User.create({
        name: "Student Attendee",
        email: "attendee@bmsce.ac.in",
        passwordHash: "hash123",
        role: "student",
        accountStatus: "active",
      });

      const now = new Date();
      const event = await Event.create({
        clubId: club._id,
        createdBy: lead._id,
        title: "Workshop with Points",
        category: "Technical",
        venueId: venue._id,
        startTime: new Date(now.getTime() - 7200000),
        endTime: new Date(now.getTime() - 3600000),
        status: "approved",
        activityCategorySnapshot: {
          categoryCode: "TEST_CAT",
          name: "Test Cat",
          options: [
            { optionKey: "PARTICIPANT", name: "Participant", points: 5 },
            { optionKey: "ORGANIZER", name: "Organizer", points: 10 },
          ],
        },
        pointsStatus: "pending_event_end",
      });

      const reg = await Registration.create({
        eventId: event._id,
        userId: student._id,
        status: "registered",
        attended: true,
        qrToken: "test_qr_token_123",
      });

      const res = await request(app)
        .put(`/api/events/${event._id}/points-roster`)
        .set("Authorization", `Bearer ${token}`)
        .send({
          roster: [
            {
              registrationId: reg._id.toString(),
              role: "ORGANIZER",
            },
          ],
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      // Verify AuditLog record exists
      const auditEntry = await AuditLog.findOne({
        action: "UPDATE_POINTS_ROSTER",
        targetId: event._id,
      });

      expect(auditEntry).not.toBeNull();
      expect(auditEntry.actorId.toString()).toBe(lead._id.toString());
      expect(auditEntry.role).toBe("club_lead");
      expect(auditEntry.details.updatedAttendeesCount).toBe(1);
      expect(auditEntry.details.rolesAssigned).toContain("ORGANIZER");
    });
  });

  // --------------------------------------------------------------------------
  // Item 4: posterUrl Validation (createEvent & updateEvent)
  // --------------------------------------------------------------------------
  describe("Item 4: Server-Side posterUrl Validation", () => {
    let club, venue, tokenLead, leadUser;

    beforeEach(async () => {
      club = await Club.create({ name: "Media Club", description: "Design" });
      venue = await Venue.create({ name: "Hall A", capacity: 100, active: true });
      leadUser = await User.create({
        name: "Media Lead",
        email: "media.lead@bmsce.ac.in",
        passwordHash: "hash123",
        role: "club_lead",
        clubId: club._id,
        accountStatus: "active",
      });
      tokenLead = signToken({ id: leadUser._id.toString(), role: "club_lead", clubId: club._id.toString() });
    });

    it("rejects invalid, insecure, and script posterUrl schemes on createEvent", async () => {
      const basePayload = {
        title: "Poster Test Event",
        category: "Technical",
        venueId: venue._id.toString(),
        startTime: new Date(Date.now() + 86400000).toISOString(),
        endTime: new Date(Date.now() + 90000000).toISOString(),
        registrationDeadline: new Date(Date.now() + 86400000).toISOString(),
        seatLimit: 50,
      };

      // 1. javascript: URI
      const resJs = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${tokenLead}`)
        .send({ ...basePayload, posterUrl: "javascript:alert(1)" });
      expect(resJs.status).toBe(400);
      expect(resJs.body.success).toBe(false);

      // 2. data: URI
      const resData = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${tokenLead}`)
        .send({ ...basePayload, posterUrl: "data:text/html,<script>evil()</script>" });
      expect(resData.status).toBe(400);
      expect(resData.body.success).toBe(false);

      // 3. Insecure http:// URL
      const resHttp = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${tokenLead}`)
        .send({ ...basePayload, posterUrl: "http://insecure-cdn.com/poster.jpg" });
      expect(resHttp.status).toBe(400);
      expect(resHttp.body.message).toMatch(/https:/i);

      // 4. Overly long URL (> 2048 chars)
      const longUrl = "https://example.com/" + "a".repeat(2050);
      const resLong = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${tokenLead}`)
        .send({ ...basePayload, posterUrl: longUrl });
      expect(resLong.status).toBe(400);

      // 5. Valid https:// URL succeeds
      const resValid = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${tokenLead}`)
        .send({ ...basePayload, posterUrl: "https://images.unsplash.com/sample-poster.jpg" });
      expect(resValid.status).toBe(201);
      expect(resValid.body.data.event.posterUrl).toBe("https://images.unsplash.com/sample-poster.jpg");
    });

    it("rejects invalid posterUrl on updateEvent", async () => {
      const event = await Event.create({
        clubId: club._id,
        createdBy: leadUser._id,
        title: "Updatable Event",
        category: "Technical",
        venueId: venue._id,
        startTime: new Date(Date.now() + 86400000),
        endTime: new Date(Date.now() + 90000000),
        status: "pending",
        posterUrl: "",
      });

      // Bad URL
      const resBad = await request(app)
        .patch(`/api/events/${event._id}`)
        .set("Authorization", `Bearer ${tokenLead}`)
        .send({ posterUrl: "javascript:evil()" });
      expect(resBad.status).toBe(400);

      // Valid URL
      const resGood = await request(app)
        .patch(`/api/events/${event._id}`)
        .set("Authorization", `Bearer ${tokenLead}`)
        .send({ posterUrl: "https://cdn.bmsce.ac.in/event-flyer.png" });
      expect(resGood.status).toBe(200);
      expect(resGood.body.data.event.posterUrl).toBe("https://cdn.bmsce.ac.in/event-flyer.png");
    });
  });

  // --------------------------------------------------------------------------
  // Item 5: Production Guard for seedDemoEvents.js
  // --------------------------------------------------------------------------
  describe("Item 5: Production Guard for seedDemoEvents.js", () => {
    it("throws when NODE_ENV is production", async () => {
      process.env.NODE_ENV = "production";
      await expect(runDemoEventsSeed({ log: false })).rejects.toThrow(
        /Refusing to run demo events seed script in production environment/i
      );
    });
  });

  // --------------------------------------------------------------------------
  // Item 6: Signup Plus-Addressing Rejection
  // --------------------------------------------------------------------------
  describe("Item 6: Signup Plus-Addressing Rejection", () => {
    it("rejects registration with plus-addressing with 400 and required message", async () => {
      const res = await request(app).post("/api/auth/register").send({
        name: "Plus User",
        email: "student+extra@bmsce.ac.in",
        password: "securePassword123",
        role: "student",
        consentAccepted: true,
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe("Please use your plain college email without +");
    });

    it("accepts registration with plain college email", async () => {
      const res = await request(app).post("/api/auth/register").send({
        name: "Plain User",
        email: "student.plain@bmsce.ac.in",
        password: "securePassword123",
        role: "student",
        consentAccepted: true,
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.email).toBe("student.plain@bmsce.ac.in");
    });
  });
});
