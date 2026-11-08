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
import AuditLog from "../models/AuditLog.js";

describe("T5 Venues (Admin CRUD) Test Suite", () => {
  let mongod;
  const originalEnv = { ...process.env };
  const JWT_SECRET = "test_jwt_secret_key_1234567890_min_32_chars";

  let adminUser;
  let adminToken;
  let clubLeadUser;
  let clubLeadToken;
  let studentUser;
  let studentToken;
  let sampleClub;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    const uri = `${mongod.getUri()}cluvent_test`;
    await mongoose.connect(uri);
    await Venue.syncIndexes();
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

    // Ensure collation index exists on clean collection
    await Venue.syncIndexes();

    const passwordHash = await bcrypt.hash("password123", 10);

    sampleClub = await Club.create({
      name: "T5 Robotics Club",
      description: "Robotics testing club",
    });

    // 1. Admin
    adminUser = await User.create({
      name: "Admin User",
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
      name: "Club Lead User",
      email: "lead@bmsce.ac.in",
      passwordHash,
      role: "club_lead",
      accountStatus: "active",
      clubId: sampleClub._id,
    });
    clubLeadToken = jwt.sign(
      { id: clubLeadUser._id.toString(), role: "club_lead", clubId: sampleClub._id.toString() },
      JWT_SECRET,
      { algorithm: "HS256", expiresIn: "7d" }
    );

    // 3. Student
    studentUser = await User.create({
      name: "Student User",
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

  describe("1. POST /api/venues (Create Venue)", () => {
    it("should allow admin to create a venue with valid name and capacity", async () => {
      const res = await request(app)
        .post("/api/venues")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "Main Auditorium",
          capacity: 800,
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.venue).toBeDefined();
      expect(res.body.data.venue.name).toBe("Main Auditorium");
      expect(res.body.data.venue.capacity).toBe(800);
      expect(res.body.data.venue.active).toBe(true); // default true

      // Verify AuditLog entry exists with targetId of the created venue and whitelisted details
      const auditEntry = await AuditLog.findOne({
        action: "CREATE_VENUE",
        targetId: res.body.data.venue._id || res.body.data.venue.id,
      });
      expect(auditEntry).toBeTruthy();
      expect(auditEntry.actorId.toString()).toBe(adminUser._id.toString());
      expect(auditEntry.role).toBe("admin");
      expect(auditEntry.details).toHaveProperty("name", "Main Auditorium");
      expect(auditEntry.details).toHaveProperty("capacity", 800);
    });

    it("should ignore extra body fields and never persist them", async () => {
      const res = await request(app)
        .post("/api/venues")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "Auditorium 2",
          capacity: 400,
          active: false,
          unknownField: "malicious_payload",
          role: "admin",
          __v: 99,
        });

      expect(res.status).toBe(201);
      expect(res.body.data.venue.name).toBe("Auditorium 2");
      expect(res.body.data.venue.active).toBe(false);
      expect(res.body.data.venue).not.toHaveProperty("unknownField");
      expect(res.body.data.venue).not.toHaveProperty("role");

      // Check DB doc directly
      const dbDoc = await Venue.findById(res.body.data.venue._id || res.body.data.venue.id).lean();
      expect(dbDoc.unknownField).toBeUndefined();
      expect(dbDoc.role).toBeUndefined();

      // Check audit details only have whitelisted fields
      const audit = await AuditLog.findOne({ action: "CREATE_VENUE", targetId: dbDoc._id });
      expect(audit.details).not.toHaveProperty("unknownField");
      expect(audit.details).not.toHaveProperty("role");
    });

    it("should reject unauthenticated request with 401", async () => {
      const res = await request(app).post("/api/venues").send({
        name: "Seminar Hall",
        capacity: 100,
      });
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it("should reject club_lead and student requests with 403", async () => {
      const resLead = await request(app)
        .post("/api/venues")
        .set("Authorization", `Bearer ${clubLeadToken}`)
        .send({ name: "Lead Hall", capacity: 50 });
      expect(resLead.status).toBe(403);

      const resStudent = await request(app)
        .post("/api/venues")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({ name: "Student Hall", capacity: 50 });
      expect(resStudent.status).toBe(403);
    });

    it("should reject missing or invalid name (empty, length > 100, non-string) with 400", async () => {
      // 1. Missing name
      let res = await request(app)
        .post("/api/venues")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ capacity: 100 });
      expect(res.status).toBe(400);

      // 2. Whitespace-only name
      res = await request(app)
        .post("/api/venues")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ name: "   ", capacity: 100 });
      expect(res.status).toBe(400);

      // 3. Name > 100 chars
      res = await request(app)
        .post("/api/venues")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ name: "A".repeat(101), capacity: 100 });
      expect(res.status).toBe(400);

      // 4. Non-string name (NoSQL injection guard: e.g. object { $ne: "" })
      res = await request(app)
        .post("/api/venues")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ name: { $ne: "" }, capacity: 100 });
      expect(res.status).toBe(400);
    });

    it("should reject invalid capacity (missing, float, non-number, <= 0, > 100000) with 400", async () => {
      // Missing
      let res = await request(app)
        .post("/api/venues")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ name: "Hall" });
      expect(res.status).toBe(400);

      // Float
      res = await request(app)
        .post("/api/venues")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ name: "Hall", capacity: 50.5 });
      expect(res.status).toBe(400);

      // Zero or Negative
      res = await request(app)
        .post("/api/venues")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ name: "Hall", capacity: 0 });
      expect(res.status).toBe(400);

      res = await request(app)
        .post("/api/venues")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ name: "Hall", capacity: -5 });
      expect(res.status).toBe(400);

      // Exceeds 100,000
      res = await request(app)
        .post("/api/venues")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ name: "Hall", capacity: 100001 });
      expect(res.status).toBe(400);

      // Non-number string
      res = await request(app)
        .post("/api/venues")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ name: "Hall", capacity: "500" });
      expect(res.status).toBe(400);

      // Object
      res = await request(app)
        .post("/api/venues")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ name: "Hall", capacity: { $gt: 0 } });
      expect(res.status).toBe(400);
    });

    it("should reject non-boolean active field with 400", async () => {
      let res = await request(app)
        .post("/api/venues")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ name: "Active Test", capacity: 100, active: "true" });
      expect(res.status).toBe(400);

      res = await request(app)
        .post("/api/venues")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ name: "Active Test 2", capacity: 100, active: 1 });
      expect(res.status).toBe(400);
    });

    it("should reject duplicate venue name case-insensitively with 409", async () => {
      await Venue.create({ name: "Platinum Hall", capacity: 200, active: true });

      const res = await request(app)
        .post("/api/venues")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "platinum hall", // lower case
          capacity: 300,
        });

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/already exists/i);
    });

    it("should handle 5 parallel creates with same name in different case => exactly one 201 and others 409", async () => {
      const names = [
        "Mechanical Seminar Hall",
        "MECHANICAL SEMINAR HALL",
        "mechanical seminar hall",
        "Mechanical Seminar hall",
        "mEchAnicAl sEminAr hAll",
      ];

      const promises = names.map((name) =>
        request(app)
          .post("/api/venues")
          .set("Authorization", `Bearer ${adminToken}`)
          .send({ name, capacity: 150 })
      );

      const results = await Promise.all(promises);
      const successes = results.filter((r) => r.status === 201);
      const conflicts = results.filter((r) => r.status === 409);

      expect(successes).toHaveLength(1);
      expect(conflicts).toHaveLength(4);

      // Verify only 1 document in DB
      const count = await Venue.countDocuments({
        name: { $regex: /^mechanical seminar hall$/i },
      });
      expect(count).toBe(1);
    });
  });

  describe("2. GET /api/venues & GET /api/venues/:id (List and Detail)", () => {
    let vInactive;

    beforeEach(async () => {
      await Venue.create({ name: "Beta Lab", capacity: 50, active: true });
      await Venue.create({ name: "Alpha Auditorium", capacity: 500, active: true });
      vInactive = await Venue.create({ name: "Old Chemistry Hall", capacity: 80, active: false });
    });

    it("should return all venues sorted by name for admin", async () => {
      const res = await request(app)
        .get("/api/venues")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.venues).toHaveLength(3);
      expect(res.body.data.venues[0].name).toBe("Alpha Auditorium");
      expect(res.body.data.venues[1].name).toBe("Beta Lab");
      expect(res.body.data.venues[2].name).toBe("Old Chemistry Hall");
    });

    it("should allow admin to filter by ?active=true and ?active=false", async () => {
      const resActive = await request(app)
        .get("/api/venues?active=true")
        .set("Authorization", `Bearer ${adminToken}`);
      expect(resActive.status).toBe(200);
      expect(resActive.body.data.venues).toHaveLength(2);

      const resInactive = await request(app)
        .get("/api/venues?active=false")
        .set("Authorization", `Bearer ${adminToken}`);
      expect(resInactive.status).toBe(200);
      expect(resInactive.body.data.venues).toHaveLength(1);
      expect(resInactive.body.data.venues[0].name).toBe("Old Chemistry Hall");
    });

    it("should reject invalid ?active query parameter with 400", async () => {
      const res = await request(app)
        .get("/api/venues?active=yes")
        .set("Authorization", `Bearer ${adminToken}`);
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/'active' must be 'true' or 'false'/i);
    });

    it("should return ONLY active venues for students and club leads", async () => {
      const resStudent = await request(app)
        .get("/api/venues")
        .set("Authorization", `Bearer ${studentToken}`);
      expect(resStudent.status).toBe(200);
      expect(resStudent.body.data.venues).toHaveLength(2);
      expect(resStudent.body.data.venues.some((v) => v.active === false)).toBe(false);

      const resLead = await request(app)
        .get("/api/venues")
        .set("Authorization", `Bearer ${clubLeadToken}`);
      expect(resLead.status).toBe(200);
      expect(resLead.body.data.venues).toHaveLength(2);
    });

    it("should return venue detail by ID for admin", async () => {
      const res = await request(app)
        .get(`/api/venues/${vInactive._id}`)
        .set("Authorization", `Bearer ${adminToken}`);
      expect(res.status).toBe(200);
      expect(res.body.data.venue.name).toBe("Old Chemistry Hall");
    });

    it("should return 404 for student requesting inactive venue by ID", async () => {
      const res = await request(app)
        .get(`/api/venues/${vInactive._id}`)
        .set("Authorization", `Bearer ${studentToken}`);
      expect(res.status).toBe(404);
    });

    it("should reject invalid ObjectId with 400", async () => {
      const res = await request(app)
        .get("/api/venues/invalid-id-format")
        .set("Authorization", `Bearer ${adminToken}`);
      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/invalid venue id/i);
    });

    it("should return 404 for non-existent venue ID", async () => {
      const ghostId = new mongoose.Types.ObjectId();
      const res = await request(app)
        .get(`/api/venues/${ghostId}`)
        .set("Authorization", `Bearer ${adminToken}`);
      expect(res.status).toBe(404);
    });
  });

  describe("3. PUT /api/venues/:id & PATCH /api/venues/:id (Update Venue)", () => {
    let venue;

    beforeEach(async () => {
      venue = await Venue.create({ name: "Original Hall", capacity: 200, active: true });
    });

    it("should allow admin to update venue fields and record audit log", async () => {
      const res = await request(app)
        .put(`/api/venues/${venue._id}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "Updated Hall",
          capacity: 350,
          active: false,
        });

      expect(res.status).toBe(200);
      expect(res.body.data.venue.name).toBe("Updated Hall");
      expect(res.body.data.venue.capacity).toBe(350);
      expect(res.body.data.venue.active).toBe(false);

      const audit = await AuditLog.findOne({ action: "UPDATE_VENUE", targetId: venue._id });
      expect(audit).toBeTruthy();
      expect(audit.actorId.toString()).toBe(adminUser._id.toString());
      expect(audit.details).toHaveProperty("name", "Updated Hall");
      expect(audit.details).toHaveProperty("capacity", 350);
    });

    it("should allow PATCH and ignore extra fields", async () => {
      const res = await request(app)
        .patch(`/api/venues/${venue._id}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          capacity: 250,
          injectedKey: "no-no",
        });

      expect(res.status).toBe(200);
      expect(res.body.data.venue.capacity).toBe(250);
      expect(res.body.data.venue.name).toBe("Original Hall"); // untouched
      expect(res.body.data.venue).not.toHaveProperty("injectedKey");
    });

    it("should reject empty update body with 400", async () => {
      const res = await request(app)
        .put(`/api/venues/${venue._id}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({});
      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/cannot be empty/i);
    });

    it("should reject non-admin with 403", async () => {
      const res = await request(app)
        .put(`/api/venues/${venue._id}`)
        .set("Authorization", `Bearer ${clubLeadToken}`)
        .send({ capacity: 300 });
      expect(res.status).toBe(403);
    });

    it("should reject duplicate name conflict with another venue with 409", async () => {
      await Venue.create({ name: "Existing Hall", capacity: 100, active: true });

      const res = await request(app)
        .put(`/api/venues/${venue._id}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ name: "existing hall" }); // duplicate in lower case

      expect(res.status).toBe(409);
      expect(res.body.message).toMatch(/already exists/i);
    });

    it("should allow updating venue while keeping its own existing name", async () => {
      const res = await request(app)
        .put(`/api/venues/${venue._id}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ name: "Original Hall", capacity: 450 });

      expect(res.status).toBe(200);
      expect(res.body.data.venue.capacity).toBe(450);
    });
  });

  describe("4. DELETE /api/venues/:id (Delete and Deactivate)", () => {
    let venue;

    beforeEach(async () => {
      venue = await Venue.create({ name: "Dispensable Hall", capacity: 100, active: true });
    });

    it("should default to soft deactivation (idempotent 200)", async () => {
      // 1. Soft deactivation
      const res1 = await request(app)
        .delete(`/api/venues/${venue._id}`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res1.status).toBe(200);
      expect(res1.body.success).toBe(true);
      expect(res1.body.data.venue.active).toBe(false);

      // Verify still exists in DB as active: false
      const doc = await Venue.findById(venue._id);
      expect(doc).toBeTruthy();
      expect(doc.active).toBe(false);

      // 2. Idempotent call
      const res2 = await request(app)
        .delete(`/api/venues/${venue._id}`)
        .set("Authorization", `Bearer ${adminToken}`);
      expect(res2.status).toBe(200);
      expect(res2.body.data.venue.active).toBe(false);
    });

    it("should hard delete venue when ?hard=true and no events reference it", async () => {
      const res = await request(app)
        .delete(`/api/venues/${venue._id}?hard=true`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      const doc = await Venue.findById(venue._id);
      expect(doc).toBeNull();

      const audit = await AuditLog.findOne({ action: "DELETE_VENUE", targetId: venue._id });
      expect(audit).toBeTruthy();
      expect(audit.details).toHaveProperty("hard", true);
    });

    it("should return 409 when ?hard=true is requested on venue referenced by an active event", async () => {
      // Create active event linked to venue
      await Event.create({
        clubId: sampleClub._id,
        title: "Active Robotics Workshop",
        category: "Technical",
        venueId: venue._id,
        startTime: new Date(Date.now() + 86400000),
        endTime: new Date(Date.now() + 90000000),
        seatLimit: 50,
        registrationDeadline: new Date(Date.now() + 80000000),
        status: "approved",
        createdBy: clubLeadUser._id,
        archived: false,
      });

      const res = await request(app)
        .delete(`/api/venues/${venue._id}?hard=true`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/cannot hard delete venue referenced/i);

      // Verify venue was NOT deleted and was NOT silently modified
      const doc = await Venue.findById(venue._id);
      expect(doc).toBeTruthy();
      expect(doc.active).toBe(true);
    });

    it("should return 409 when ?hard=true is requested on venue referenced ONLY by an archived event", async () => {
      // Create archived event linked to venue
      await Event.create({
        clubId: sampleClub._id,
        title: "Old Archived Workshop",
        category: "Technical",
        venueId: venue._id,
        startTime: new Date(Date.now() - 90000000),
        endTime: new Date(Date.now() - 86400000),
        seatLimit: 50,
        registrationDeadline: new Date(Date.now() - 95000000),
        status: "cancelled",
        createdBy: clubLeadUser._id,
        archived: true, // Archived event!
      });

      // Verify normal Event.find() hides it due to pre-find hook
      const normalFind = await Event.find({ venueId: venue._id });
      expect(normalFind).toHaveLength(0);

      // Attempt hard deletion
      const res = await request(app)
        .delete(`/api/venues/${venue._id}?hard=true`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/cannot hard delete venue referenced/i);

      // Verify venue still exists in DB
      const doc = await Venue.findById(venue._id);
      expect(doc).toBeTruthy();
    });

    it("should reject non-admin with 403", async () => {
      const res = await request(app)
        .delete(`/api/venues/${venue._id}`)
        .set("Authorization", `Bearer ${studentToken}`);
      expect(res.status).toBe(403);
    });
  });

  describe("5. Audit Negative Testing", () => {
    it("should create ZERO AuditLog entries on failed calls (400, 403, 404, 409)", async () => {
      const initialCount = await AuditLog.countDocuments({});

      // 400 Bad Request
      await request(app)
        .post("/api/venues")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ name: "", capacity: -1 });

      // 403 Forbidden
      await request(app)
        .post("/api/venues")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({ name: "Student Hack", capacity: 100 });

      // 404 Not Found
      await request(app)
        .delete(`/api/venues/${new mongoose.Types.ObjectId()}`)
        .set("Authorization", `Bearer ${adminToken}`);

      // 409 Conflict
      await Venue.create({ name: "Conflict Hall", capacity: 100 });
      await request(app)
        .post("/api/venues")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ name: "conflict hall", capacity: 100 });

      const finalCount = await AuditLog.countDocuments({});
      expect(finalCount).toBe(initialCount);
    });
  });
});

