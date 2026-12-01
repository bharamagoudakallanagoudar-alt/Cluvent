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
import ActivityCategory from "../models/ActivityCategory.js";

describe("T7 Event CRUD & Status Lifecycle Test Suite", () => {
  let mongod;
  const originalEnv = { ...process.env };
  const JWT_SECRET = "test_jwt_secret_key_1234567890_min_32_chars";

  let adminUser;
  let adminToken;
  let club1;
  let club2;
  let lead1User;
  let lead1Token;
  let lead2User;
  let lead2Token;
  let unassignedLeadUser;
  let unassignedLeadToken;
  let studentUser;
  let studentToken;
  let testVenue;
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

    // 1. Seed Venues
    testVenue = await Venue.create({
      name: "Main Auditorium",
      capacity: 300,
      active: true,
    });

    inactiveVenue = await Venue.create({
      name: "Old Mechanical Lab",
      capacity: 50,
      active: false,
    });

    // 2. Seed Clubs
    club1 = await Club.create({
      name: "Coding Club",
      description: "Official Coding Club",
    });

    club2 = await Club.create({
      name: "Robotics Club",
      description: "Official Robotics Club",
    });

    // 3. Seed Users
    adminUser = await User.create({
      name: "Admin Coordinator",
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

    lead1User = await User.create({
      name: "Coding Lead",
      email: "coding.lead@bmsce.ac.in",
      passwordHash,
      role: "club_lead",
      accountStatus: "active",
      clubId: club1._id,
    });
    lead1Token = jwt.sign(
      { id: lead1User._id.toString(), role: "club_lead", clubId: club1._id.toString() },
      JWT_SECRET,
      { algorithm: "HS256", expiresIn: "7d" }
    );

    lead2User = await User.create({
      name: "Robo Lead",
      email: "robo.lead@bmsce.ac.in",
      passwordHash,
      role: "club_lead",
      accountStatus: "active",
      clubId: club2._id,
    });
    lead2Token = jwt.sign(
      { id: lead2User._id.toString(), role: "club_lead", clubId: club2._id.toString() },
      JWT_SECRET,
      { algorithm: "HS256", expiresIn: "7d" }
    );

    unassignedLeadUser = await User.create({
      name: "Unassigned Lead",
      email: "unassigned.lead@bmsce.ac.in",
      passwordHash,
      role: "club_lead",
      accountStatus: "active",
      clubId: null,
    });
    unassignedLeadToken = jwt.sign(
      { id: unassignedLeadUser._id.toString(), role: "club_lead", clubId: null },
      JWT_SECRET,
      { algorithm: "HS256", expiresIn: "7d" }
    );

    studentUser = await User.create({
      name: "Aarav Student",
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

  const getFutureDates = (dayOffset = 5) => {
    const base = new Date(Date.now() + dayOffset * 24 * 60 * 60 * 1000);
    const deadline = new Date(base.getTime() - 2 * 60 * 60 * 1000).toISOString();
    const start = base.toISOString();
    const end = new Date(base.getTime() + 2 * 60 * 60 * 1000).toISOString();
    return { deadline, start, end };
  };

  describe("1. POST /api/events (Create Event)", () => {
    it("should allow club lead to create pending event with clubId/createdBy from req.user", async () => {
      const { deadline, start, end } = getFutureDates(2);

      const res = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${lead1Token}`)
        .send({
          title: "HackNight 2026",
          description: "Overnight coding competition",
          category: "Technical",
          venueId: testVenue._id.toString(),
          startTime: start,
          endTime: end,
          registrationDeadline: deadline,
          seatLimit: 150,
          skillsTagged: ["Node.js", "MongoDB"],
          activityPoints: 20,
          posterUrl: "https://example.com/poster.jpg",
          clubId: club2._id.toString(), // MUST BE IGNORED for club lead!
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.event).toBeDefined();

      const ev = res.body.data.event;
      expect(ev.title).toBe("HackNight 2026");
      expect(ev.status).toBe("pending"); // always starts pending
      expect(ev.clubId.toString()).toBe(club1._id.toString()); // forced to lead1's club
      expect(ev.createdBy.toString()).toBe(lead1User._id.toString());

      // Check AuditLog
      const audit = await AuditLog.findOne({ action: "CREATE_EVENT", targetId: ev._id });
      expect(audit).toBeTruthy();
      expect(audit.actorId.toString()).toBe(lead1User._id.toString());
    });

    it("should reject club lead without assigned club with 403", async () => {
      const { deadline, start, end } = getFutureDates(2);

      const res = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${unassignedLeadToken}`)
        .send({
          title: "Unassigned Event",
          category: "Technical",
          venueId: testVenue._id.toString(),
          startTime: start,
          endTime: end,
          registrationDeadline: deadline,
          seatLimit: 50,
        });

      expect(res.status).toBe(403);
      expect(res.body.message).toMatch(/not assigned to any club/i);
    });

    it("should allow admin to specify clubId and reject invalid or non-existent clubId with 400", async () => {
      const { deadline, start, end } = getFutureDates(2);

      // Non-existent clubId
      const ghostClubId = new mongoose.Types.ObjectId();
      const resBad = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          title: "Admin Event",
          category: "Cultural",
          clubId: ghostClubId.toString(),
          venueId: testVenue._id.toString(),
          startTime: start,
          endTime: end,
          registrationDeadline: deadline,
          seatLimit: 100,
        });
      expect(resBad.status).toBe(400);
      expect(resBad.body.message).toMatch(/invalid or non-existent clubid/i);

      // Valid clubId
      const resGood = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          title: "Admin Event",
          category: "Cultural",
          clubId: club2._id.toString(),
          venueId: testVenue._id.toString(),
          startTime: start,
          endTime: end,
          registrationDeadline: deadline,
          seatLimit: 100,
        });
      expect(resGood.status).toBe(201);
      expect(resGood.body.data.event.clubId.toString()).toBe(club2._id.toString());
    });

    it("should reject seatLimit exceeding venue capacity with 400", async () => {
      const { deadline, start, end } = getFutureDates(2);

      const res = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${lead1Token}`)
        .send({
          title: "Oversized Event",
          category: "Technical",
          venueId: testVenue._id.toString(), // capacity is 300
          startTime: start,
          endTime: end,
          registrationDeadline: deadline,
          seatLimit: 301, // exceeds 300
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/cannot exceed venue capacity/i);
    });

    it("should reject booking inactive venue with 400", async () => {
      const { deadline, start, end } = getFutureDates(2);

      const res = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${lead1Token}`)
        .send({
          title: "Inactive Venue Event",
          category: "Technical",
          venueId: inactiveVenue._id.toString(),
          startTime: start,
          endTime: end,
          registrationDeadline: deadline,
          seatLimit: 30,
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/venue is inactive/i);
    });

    it("should reject past start time with 400", async () => {
      const pastStart = new Date(Date.now() - 3600000).toISOString();
      const pastEnd = new Date(Date.now() + 3600000).toISOString();
      const pastDeadline = new Date(Date.now() - 7200000).toISOString();

      const res = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${lead1Token}`)
        .send({
          title: "Past Event",
          category: "Technical",
          venueId: testVenue._id.toString(),
          startTime: pastStart,
          endTime: pastEnd,
          registrationDeadline: pastDeadline,
          seatLimit: 50,
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/start time cannot be in the past/i);
    });

    it("should ignore server-managed future fields (waitlistCounter, volunteerPoints, archived, status) in body", async () => {
      const { deadline, start, end } = getFutureDates(2);

      const res = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${lead1Token}`)
        .send({
          title: "Security Test Event",
          category: "Technical",
          venueId: testVenue._id.toString(),
          startTime: start,
          endTime: end,
          registrationDeadline: deadline,
          seatLimit: 50,
          status: "approved", // malicious self-approval attempt!
          archived: true,
          waitlistCounter: 99,
          volunteerPoints: 50,
          registeredCount: 45,
        });

      expect(res.status).toBe(201);
      const ev = res.body.data.event;
      expect(ev.status).toBe("pending"); // MUST be pending
      expect(ev.archived).toBe(false);
      expect(ev.registeredCount).toBe(0);
      expect(ev.waitlistCounter).toBe(0);
      expect(ev.volunteerPoints).toBe(0);
    });

    it("should reject POST with unknown category with 400 and clear error message", async () => {
      const { deadline, start, end } = getFutureDates(2);

      const res = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${lead1Token}`)
        .send({
          title: "Unknown Category Event",
          category: "NonExistentCategory",
          venueId: testVenue._id.toString(),
          startTime: start,
          endTime: end,
          registrationDeadline: deadline,
          seatLimit: 50,
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/Invalid category. Allowed categories:/i);
    });

    it("should accept valid mixed-case category in POST and save as canonical ('tEcHnIcAl' -> 'Technical')", async () => {
      const { deadline, start, end } = getFutureDates(2);

      const res = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${lead1Token}`)
        .send({
          title: "Mixed Case Event",
          category: "tEcHnIcAl",
          venueId: testVenue._id.toString(),
          startTime: start,
          endTime: end,
          registrationDeadline: deadline,
          seatLimit: 50,
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.event.category).toBe("Technical");
    });

    it("should handle 3-way simultaneous parallel creates at same venue & time: exactly 1 succeeds (smallest _id) and 2 get 409", async () => {
      const { deadline, start, end } = getFutureDates(3);

      const payload = {
        category: "Technical",
        venueId: testVenue._id.toString(),
        startTime: start,
        endTime: end,
        registrationDeadline: deadline,
        seatLimit: 50,
      };

      const requests = [
        request(app).post("/api/events").set("Authorization", `Bearer ${lead1Token}`).send({ ...payload, title: "Event A" }),
        request(app).post("/api/events").set("Authorization", `Bearer ${lead1Token}`).send({ ...payload, title: "Event B" }),
        request(app).post("/api/events").set("Authorization", `Bearer ${lead2Token}`).send({ ...payload, title: "Event C" }),
      ];

      const responses = await Promise.all(requests);
      const successes = responses.filter((r) => r.status === 201);
      const conflicts = responses.filter((r) => r.status === 409);

      expect(successes).toHaveLength(1);
      expect(conflicts).toHaveLength(2);

      // Verify only 1 event exists in DB for this venue and time slot
      const savedEvents = await Event.find({ venueId: testVenue._id });
      expect(savedEvents).toHaveLength(1);
      expect(savedEvents[0]._id.toString()).toBe(successes[0].body.data.event._id.toString());
    });
  });

  describe("2. PUT/PATCH /api/events/:id (Update Event)", () => {
    let pendingEvent;
    let approvedEvent;

    beforeEach(async () => {
      const { deadline, start, end } = getFutureDates(4);
      pendingEvent = await Event.create({
        clubId: club1._id,
        title: "Initial Pending Event",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(start),
        endTime: new Date(end),
        registrationDeadline: new Date(deadline),
        seatLimit: 100,
        status: "pending",
        createdBy: lead1User._id,
      });

      const datesApp = getFutureDates(6);
      approvedEvent = await Event.create({
        clubId: club1._id,
        title: "Approved Festival",
        category: "Cultural",
        venueId: testVenue._id,
        startTime: new Date(datesApp.start),
        endTime: new Date(datesApp.end),
        registrationDeadline: new Date(datesApp.deadline),
        seatLimit: 200,
        status: "approved",
        createdBy: lead1User._id,
      });
    });

    it("should allow club lead to update their own pending event", async () => {
      const res = await request(app)
        .patch(`/api/events/${pendingEvent._id}`)
        .set("Authorization", `Bearer ${lead1Token}`)
        .send({
          title: "Updated Pending Title",
          description: "New description",
        });

      expect(res.status).toBe(200);
      expect(res.body.data.event.title).toBe("Updated Pending Title");
      expect(res.body.data.event.description).toBe("New description");
    });

    it("should reject club lead updating another club's event with 403", async () => {
      const res = await request(app)
        .patch(`/api/events/${pendingEvent._id}`)
        .set("Authorization", `Bearer ${lead2Token}`) // Lead 2 belongs to club2!
        .send({ title: "Hack Title" });

      expect(res.status).toBe(403);
      expect(res.body.message).toMatch(/not authorized to modify this event/i);
    });

    it("should reject club lead self-approval (status: 'approved') with 403 or keep status pending", async () => {
      const res = await request(app)
        .patch(`/api/events/${pendingEvent._id}`)
        .set("Authorization", `Bearer ${lead1Token}`)
        .send({ status: "approved" });

      expect(res.status).toBe(403);
      expect(res.body.message).toMatch(/only admin can approve events/i);

      const dbDoc = await Event.findById(pendingEvent._id);
      expect(dbDoc.status).toBe("pending");
    });

    it("should reject changing venueId or times of an ALREADY APPROVED event with 400", async () => {
      const newDates = getFutureDates(10);

      const res = await request(app)
        .patch(`/api/events/${approvedEvent._id}`)
        .set("Authorization", `Bearer ${lead1Token}`)
        .send({
          startTime: newDates.start,
          endTime: newDates.end,
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/cannot change venue or time of an approved event/i);
    });

    it("should allow updating minor fields (description, skillsTagged) on an approved event", async () => {
      const res = await request(app)
        .patch(`/api/events/${approvedEvent._id}`)
        .set("Authorization", `Bearer ${lead1Token}`)
        .send({
          description: "New fest guidelines",
          skillsTagged: ["Leadership"],
        });

      expect(res.status).toBe(200);
      expect(res.body.data.event.description).toBe("New fest guidelines");
    });

    it("should reject updating category to an unknown category with 400", async () => {
      const res = await request(app)
        .patch(`/api/events/${pendingEvent._id}`)
        .set("Authorization", `Bearer ${lead1Token}`)
        .send({
          category: "AstronomyAndSpace",
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/Invalid category. Allowed categories:/i);
    });

    it("should normalize valid mixed-case category update and save as canonical ('wOrKsHoP' -> 'Workshop')", async () => {
      const res = await request(app)
        .patch(`/api/events/${pendingEvent._id}`)
        .set("Authorization", `Bearer ${lead1Token}`)
        .send({
          category: "wOrKsHoP",
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.event.category).toBe("Workshop");
    });

    it("should update and clear activityCategoryId on a pending event without ReferenceError", async () => {
      const actCat = await ActivityCategory.create({
        name: "Technical Workshops",
        categoryCode: "TECH_WORKSHOP",
        group: "college_events",
        maxPointsPerCategory: 20,
        options: [
          { optionKey: "PARTICIPANT", name: "Participant", points: 10 },
          { optionKey: "VOLUNTEER", name: "Volunteer", points: 15 },
        ],
        active: true,
        createdBy: adminUser._id,
      });

      const resSet = await request(app)
        .put(`/api/events/${pendingEvent._id}`)
        .set("Authorization", `Bearer ${lead1Token}`)
        .send({
          activityCategoryId: actCat._id.toString(),
          activityOptionKey: "VOLUNTEER",
        });

      expect(resSet.status).toBe(200);
      expect(resSet.body.success).toBe(true);
      expect(resSet.body.data.event.activityPoints).toBe(15);
      expect(resSet.body.data.event.pointsStatus).toBe("pending_event_end");
      expect(resSet.body.data.event.activityCategorySnapshot.categoryCode).toBe("TECH_WORKSHOP");
      expect(resSet.body.data.event.activityCategorySnapshot.defaultOptionKey).toBe("VOLUNTEER");

      const resClear = await request(app)
        .put(`/api/events/${pendingEvent._id}`)
        .set("Authorization", `Bearer ${lead1Token}`)
        .send({
          activityCategoryId: null,
        });

      expect(resClear.status).toBe(200);
      expect(resClear.body.data.event.activityPoints).toBe(0);
      expect(resClear.body.data.event.pointsStatus).toBe("not_applicable");
      expect(resClear.body.data.event.activityCategorySnapshot).toBeNull();
    });

    it("should handle parallel update race and roll back loser to previous times with 409", async () => {
      // Event 1 at Day 10
      const dates1 = getFutureDates(10);
      const ev1 = await Event.create({
        clubId: club1._id,
        title: "Event One",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(dates1.start),
        endTime: new Date(dates1.end),
        registrationDeadline: new Date(dates1.deadline),
        seatLimit: 50,
        status: "pending",
        createdBy: lead1User._id,
      });

      // Event 2 at Day 12
      const dates2 = getFutureDates(12);
      const ev2 = await Event.create({
        clubId: club2._id,
        title: "Event Two",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(dates2.start),
        endTime: new Date(dates2.end),
        registrationDeadline: new Date(dates2.deadline),
        seatLimit: 50,
        status: "pending",
        createdBy: lead2User._id,
      });

      // Target colliding timeslot at Day 15
      const targetSlot = getFutureDates(15);
      const updatePayload = {
        startTime: targetSlot.start,
        endTime: targetSlot.end,
        registrationDeadline: targetSlot.deadline,
      };

      // Both try to move into the exact same slot concurrently
      const [res1, res2] = await Promise.all([
        request(app).patch(`/api/events/${ev1._id}`).set("Authorization", `Bearer ${lead1Token}`).send(updatePayload),
        request(app).patch(`/api/events/${ev2._id}`).set("Authorization", `Bearer ${lead2Token}`).send(updatePayload),
      ]);

      const statuses = [res1.status, res2.status];
      expect(statuses).toContain(200);
      expect(statuses).toContain(409);

      // Verify the loser rolled back to original times
      const loserRes = res1.status === 409 ? res1 : res2;
      const loserId = res1.status === 409 ? ev1._id : ev2._id;
      const originalDates = res1.status === 409 ? dates1 : dates2;

      expect(loserRes.body.success).toBe(false);
      const loserInDb = await Event.findById(loserId);
      expect(loserInDb.startTime.toISOString()).toBe(new Date(originalDates.start).toISOString());
    });
  });

  describe("3. GET /api/events & GET /api/events/:id (Read & Filter)", () => {
    let app1;
    let pend1;

    beforeEach(async () => {
      const d1 = getFutureDates(2);
      app1 = await Event.create({
        clubId: club1._id,
        title: "Approved Hackathon",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(d1.start),
        endTime: new Date(d1.end),
        registrationDeadline: new Date(d1.deadline),
        seatLimit: 100,
        status: "approved",
        createdBy: lead1User._id,
      });

      const d2 = getFutureDates(3);
      pend1 = await Event.create({
        clubId: club1._id,
        title: "Pending Workshop",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(d2.start),
        endTime: new Date(d2.end),
        registrationDeadline: new Date(d2.deadline),
        seatLimit: 50,
        status: "pending",
        createdBy: lead1User._id,
      });

      const d3 = getFutureDates(4);
      await Event.create({
        clubId: club1._id,
        title: "Rejected Proposal",
        category: "Cultural",
        venueId: testVenue._id,
        startTime: new Date(d3.start),
        endTime: new Date(d3.end),
        registrationDeadline: new Date(d3.deadline),
        seatLimit: 50,
        status: "rejected",
        createdBy: lead1User._id,
      });

      const d4 = getFutureDates(5);
      await Event.create({
        clubId: club1._id,
        title: "Cancelled Old Fest",
        category: "Cultural",
        venueId: testVenue._id,
        startTime: new Date(d4.start),
        endTime: new Date(d4.end),
        registrationDeadline: new Date(d4.deadline),
        seatLimit: 50,
        status: "cancelled",
        archived: true,
        createdBy: lead1User._id,
      });
    });

    it("should return ONLY approved events for students, ignoring ?status=pending", async () => {
      const res = await request(app)
        .get("/api/events?status=pending")
        .set("Authorization", `Bearer ${studentToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.events).toHaveLength(1);
      expect(res.body.data.events[0].title).toBe("Approved Hackathon");
      expect(res.body.data.events[0].status).toBe("approved");
    });

    it("should return 404 for student requesting pending event by ID", async () => {
      const res = await request(app)
        .get(`/api/events/${pend1._id}`)
        .set("Authorization", `Bearer ${studentToken}`);

      expect(res.status).toBe(404);
      expect(res.body.message).toMatch(/event not found/i);
    });

    it("should allow club lead to see own club's pending events", async () => {
      const res = await request(app)
        .get("/api/events")
        .set("Authorization", `Bearer ${lead1Token}`);

      expect(res.status).toBe(200);
      const titles = res.body.data.events.map((e) => e.title);
      expect(titles).toContain("Approved Hackathon");
      expect(titles).toContain("Pending Workshop");
      expect(titles).toContain("Rejected Proposal");
      expect(titles).not.toContain("Cancelled Old Fest"); // archived hidden
    });

    it("should hide archived events from normal queries and allow admin ?includeArchived=true", async () => {
      // Normal admin query
      const resNormal = await request(app)
        .get("/api/events")
        .set("Authorization", `Bearer ${adminToken}`);
      expect(resNormal.body.data.events.some((e) => e.archived)).toBe(false);

      // Admin with includeArchived=true
      const resArchived = await request(app)
        .get("/api/events?includeArchived=true")
        .set("Authorization", `Bearer ${adminToken}`);
      expect(resArchived.body.data.events.some((e) => e.title === "Cancelled Old Fest")).toBe(true);
    });

    it("should cap pagination limit at 50", async () => {
      const res = await request(app)
        .get("/api/events?limit=100")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.pagination.limit).toBe(50);
    });

    it("should populate club and venue minimal fields and NOT expose createdBy email", async () => {
      const res = await request(app)
        .get(`/api/events/${app1._id}`)
        .set("Authorization", `Bearer ${studentToken}`);

      expect(res.status).toBe(200);
      const ev = res.body.data.event;
      expect(ev.clubId.name).toBe("Coding Club");
      expect(ev.venueId.name).toBe("Main Auditorium");
      if (ev.createdBy) {
        expect(ev.createdBy.email).toBeUndefined();
        expect(ev.createdBy.passwordHash).toBeUndefined();
      }
    });

    it("should reject NoSQL injection and ReDoS strings on category filter with 400 safely and quickly", async () => {
      // 1. NoSQL injection attempt: ?category[$ne]=x
      const resNoSql = await request(app)
        .get("/api/events?category[$ne]=x")
        .set("Authorization", `Bearer ${studentToken}`);
      expect(resNoSql.status).toBe(400);
      expect(resNoSql.body.success).toBe(false);
      expect(resNoSql.body.message).toMatch(/Category must be a non-empty string/i);

      // 2. ReDoS attempt: ?category=(a+)+$
      const startMs = Date.now();
      const resReDoS = await request(app)
        .get("/api/events?category=(a%2B)%2B%24")
        .set("Authorization", `Bearer ${studentToken}`);
      const durationMs = Date.now() - startMs;

      expect(resReDoS.status).toBe(400);
      expect(resReDoS.body.success).toBe(false);
      expect(resReDoS.body.message).toMatch(/Invalid category. Allowed categories:/i);
      expect(durationMs).toBeLessThan(100); // Handled safely and immediately
    });
  });

  describe("4. DELETE /api/events/:id (Cancel / Archive Event)", () => {
    let pendingEvent;

    beforeEach(async () => {
      const { deadline, start, end } = getFutureDates(3);
      pendingEvent = await Event.create({
        clubId: club1._id,
        title: "Cancel Me",
        category: "Technical",
        venueId: testVenue._id,
        startTime: new Date(start),
        endTime: new Date(end),
        registrationDeadline: new Date(deadline),
        seatLimit: 50,
        status: "pending",
        createdBy: lead1User._id,
      });
    });

    it("should allow club lead to cancel own event, setting status cancelled and archived true", async () => {
      const res = await request(app)
        .delete(`/api/events/${pendingEvent._id}`)
        .set("Authorization", `Bearer ${lead1Token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.event.status).toBe("cancelled");
      expect(res.body.data.event.archived).toBe(true);

      // Verify in DB directly with includeArchived
      const doc = await Event.findById(pendingEvent._id).setOptions({ includeArchived: true });
      expect(doc.status).toBe("cancelled");
      expect(doc.archived).toBe(true);

      // Verify AuditLog
      const audit = await AuditLog.findOne({ action: "CANCEL_EVENT", targetId: pendingEvent._id });
      expect(audit).toBeTruthy();
    });

    it("should reject club lead cancelling another club's event with 403", async () => {
      const res = await request(app)
        .delete(`/api/events/${pendingEvent._id}`)
        .set("Authorization", `Bearer ${lead2Token}`);

      expect(res.status).toBe(403);
    });

    it("should reject student cancelling event with 403", async () => {
      const res = await request(app)
        .delete(`/api/events/${pendingEvent._id}`)
        .set("Authorization", `Bearer ${studentToken}`);

      expect(res.status).toBe(403);
    });
  });
});

