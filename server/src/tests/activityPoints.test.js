import { describe, it, expect, beforeAll, afterAll, beforeEach, jest } from "@jest/globals";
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
import AuditLog from "../models/AuditLog.js";
import { creditPointsAtomically, summarizePointsBySource } from "../services/points.service.js";
import { seedActivityCategories } from "../scripts/seedActivityCategories.js";
import { backfillUserPointFields } from "../scripts/backfillUserPointFields.js";
import { reconcilePointsTotals } from "../scripts/reconcilePointsTotals.js";

describe("T15 Activity Points Decoupling & Atomic Caps Test Suite", () => {
  let mongoServer;
  const originalEnv = { ...process.env };
  const JWT_SECRET = "test_jwt_secret_t15_activity_points_suite_32chars";

  let clubA, clubB;
  let venue;
  let leadA, leadAToken;
  let leadB, leadBToken;
  let admin, adminToken;
  let student1, student1Token;
  let student2;
  let lateralStudent, lateralStudentToken;
  let festCategory;

  const signToken = (user) => {
    return jwt.sign(
      {
        id: user._id.toString(),
        role: user.role,
        clubId: user.clubId ? user.clubId.toString() : null,
      },
      JWT_SECRET,
      { expiresIn: "1h" }
    );
  };

  beforeAll(async () => {
    process.env.JWT_SECRET = JWT_SECRET;
    process.env.ALLOWED_EMAIL_DOMAIN = "bmsce.ac.in";
    process.env.NODE_ENV = "test";

    mongoServer = await MongoMemoryServer.create();
    const uri = mongoServer.getUri();
    await mongoose.connect(uri);

    // Seed master categories in-memory using the seed script
    await seedActivityCategories({ apply: true });

    festCategory = await ActivityCategory.findOne({ categoryCode: "COLLEGE_FESTS" });

    // Create clubs
    clubA = await Club.create({ name: "Coding Club T15", description: "Tech club" });
    clubB = await Club.create({ name: "Social Club T15", description: "Social club" });

    // Create venue
    venue = await Venue.create({ name: "T15 Seminar Hall", capacity: 200, active: true });

    // Create users
    leadA = await User.create({
      name: "Lead Alpha",
      email: "lead.alpha@bmsce.ac.in",
      passwordHash: "hash",
      role: "club_lead",
      clubId: clubA._id,
      accountStatus: "active",
      branch: "CSE",
      year: 3,
    });
    leadAToken = signToken(leadA);

    leadB = await User.create({
      name: "Lead Beta",
      email: "lead.beta@bmsce.ac.in",
      passwordHash: "hash",
      role: "club_lead",
      clubId: clubB._id,
      accountStatus: "active",
      branch: "ISE",
      year: 3,
    });
    leadBToken = signToken(leadB);

    admin = await User.create({
      name: "Admin User",
      email: "admin.t15@bmsce.ac.in",
      passwordHash: "hash",
      role: "admin",
      accountStatus: "active",
      branch: "CSE",
      year: 4,
    });
    adminToken = signToken(admin);

    student1 = await User.create({
      name: "Student Regular",
      email: "student.reg@bmsce.ac.in",
      passwordHash: "hash",
      role: "student",
      accountStatus: "active",
      branch: "CSE",
      year: 2,
      rollNo: "1BM22CS001",
      isLateralEntry: false,
    });
    student1Token = signToken(student1);

    student2 = await User.create({
      name: "Student Two",
      email: "student.two@bmsce.ac.in",
      passwordHash: "hash",
      role: "student",
      accountStatus: "active",
      branch: "ECE",
      year: 2,
      rollNo: "1BM22EC002",
      isLateralEntry: false,
    });

    lateralStudent = await User.create({
      name: "Student Lateral",
      email: "student.lat@bmsce.ac.in",
      passwordHash: "hash",
      role: "student",
      accountStatus: "active",
      branch: "ME",
      year: 3,
      rollNo: "1BM23ME401",
      isLateralEntry: true,
    });
    lateralStudentToken = signToken(lateralStudent);
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
    process.env = originalEnv;
  });

  beforeEach(async () => {
    // Reset points on users
    await User.updateMany(
      { _id: { $in: [student1._id, student2._id, lateralStudent._id] } },
      {
        $set: {
          pointsTotal: 0,
          pointsCollegeEvents: 0,
          pointsNgoVolunteering: 0,
          pointsByCategory: {},
        },
      }
    );
    await PointsLedger.deleteMany({});
  });

  describe("1. Category Master & Snapshot Freezing", () => {
    it("GET /api/activity-categories returns active categories", async () => {
      const res = await request(app).get("/api/activity-categories");
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data.categories)).toBe(true);
      expect(res.body.data.categories.length).toBe(6);
      const cat = res.body.data.categories.find((c) => c.categoryCode === "COLLEGE_FESTS");
      expect(cat).toBeDefined();
      expect(cat.active).toBe(true);
    });

    it("GET /api/admin/activity-categories returns all categories including inactive (Admin only)", async () => {
      const resNonAdmin = await request(app)
        .get("/api/admin/activity-categories")
        .set("Authorization", `Bearer ${student1Token}`);
      expect(resNonAdmin.status).toBe(403);

      const res = await request(app)
        .get("/api/admin/activity-categories")
        .set("Authorization", `Bearer ${adminToken}`);
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.categories.length).toBeGreaterThan(0);
    });

    it("POST /api/admin/activity-categories creates new category with audit log", async () => {
      const payload = {
        name: "Test Hackathon Category",
        categoryCode: "TEST_HACKATHON",
        group: "college_events",
        maxPointsPerCategory: 20,
        options: [
          { optionKey: "FIRST_PRIZE", name: "First Prize Winner", points: 20 },
          { optionKey: "PARTICIPATION", name: "Participant", points: 8 },
        ],
      };

      const res = await request(app)
        .post("/api/admin/activity-categories")
        .set("Authorization", `Bearer ${adminToken}`)
        .send(payload);

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.category.categoryCode).toBe("TEST_HACKATHON");

      const audit = await AuditLog.findOne({
        action: "create_activity_category",
        targetId: res.body.data.category._id,
      });
      expect(audit).toBeDefined();
      expect(audit.actorId.toString()).toBe(admin._id.toString());
    });

    it("Freezes snapshot onto event at creation and mirrors activityPoints number", async () => {
      const eventPayload = {
        title: "T15 Annual Tech & Cultural Fest",
        description: "PHASESHIFT main fest",
        category: "Technical",
        venueId: venue._id.toString(),
        startTime: new Date(Date.now() + 86400000).toISOString(),
        endTime: new Date(Date.now() + 90000000).toISOString(),
        seatLimit: 50,
        registrationDeadline: new Date(Date.now() + 80000000).toISOString(),
        activityCategoryId: festCategory._id.toString(),
        activityOptionKey: "EVENT_VOLUNTEER",
      };

      const res = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${leadAToken}`)
        .send(eventPayload);

      expect(res.status).toBe(201);
      const ev = res.body.data.event;
      expect(ev.activityPoints).toBe(10); // EVENT_VOLUNTEER is 10 points
      expect(ev.activityCategorySnapshot).toBeDefined();
      expect(ev.activityCategorySnapshot.categoryCode).toBe("COLLEGE_FESTS");
      expect(ev.activityCategorySnapshot.defaultOptionKey).toBe("EVENT_VOLUNTEER");
      expect(ev.activityCategorySnapshot.defaultPoints).toBe(10);
      expect(ev.activityCategorySnapshot.categoryMaxPoints).toBe(20);
      expect(ev.activityCategorySnapshot.options.length).toBe(5);
      expect(ev.pointsStatus).toBe("pending_event_end");
    });
  });

  describe("2. Check-in Isolation (Attendance marks 0 points)", () => {
    it("Marking attendance sets attended: true but does NOT credit points to user or ledger", async () => {
      // Create past approved event
      const ev = await Event.create({
        clubId: clubA._id,
        title: "Event With Checkin",
        description: "Checking attendance separation",
        category: "Technical",
        venueId: venue._id,
        startTime: new Date(Date.now() - 7200000),
        endTime: new Date(Date.now() - 3600000),
        seatLimit: 50,
        registeredCount: 1,
        registrationDeadline: new Date(Date.now() - 8000000),
        status: "approved",
        activityCategorySnapshot: {
          categoryId: festCategory._id,
          categoryCode: "COLLEGE_FESTS",
          categoryName: festCategory.name,
          group: "college_events",
          categoryMaxPoints: 20,
          defaultOptionKey: "EVENT_VOLUNTEER",
          defaultPoints: 10,
          options: festCategory.options,
        },
        activityPoints: 10,
        pointsStatus: "ready_to_credit",
        createdBy: leadA._id,
      });

      const qrToken = crypto.randomBytes(24).toString("hex");
      await Registration.create({
        eventId: ev._id,
        userId: student1._id,
        status: "registered",
        qrToken,
        attended: false,
      });

      // Mark attendance via scan endpoint
      const scanRes = await request(app)
        .post("/api/attendance/scan")
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({ qrToken, eventId: ev._id.toString() });

      expect(scanRes.status).toBe(200);
      expect(scanRes.body.success).toBe(true);
      expect(scanRes.body.data.attended).toBe(true);

      // Verify student's points are STILL 0
      const student = await User.findById(student1._id);
      expect(student.pointsTotal).toBe(0);
      expect(student.pointsCollegeEvents).toBe(0);

      // Verify NO points ledger record was created
      const ledgerEntry = await PointsLedger.findOne({ userId: student1._id, eventId: ev._id });
      expect(ledgerEntry).toBeNull();
    });
  });

  describe("3. Roster Management (Isolation & Validation)", () => {
    let pastEvent, reg1;

    beforeEach(async () => {
      pastEvent = await Event.create({
        clubId: clubA._id,
        title: "Roster Testing Event",
        description: "Checking roster endpoint",
        category: "Technical",
        venueId: venue._id,
        startTime: new Date(Date.now() - 10000000),
        endTime: new Date(Date.now() - 5000000),
        seatLimit: 50,
        registeredCount: 2,
        registrationDeadline: new Date(Date.now() - 12000000),
        status: "approved",
        activityCategorySnapshot: {
          categoryId: festCategory._id,
          categoryCode: "COLLEGE_FESTS",
          categoryName: festCategory.name,
          group: "college_events",
          categoryMaxPoints: 20,
          defaultOptionKey: "EVENT_VOLUNTEER",
          defaultPoints: 10,
          options: [
            { optionKey: "EVENT_VOLUNTEER", name: "Volunteers / Event volunteers", points: 10 },
            { optionKey: "CORE_COMMITTEE", name: "Core committee", points: 20 },
          ],
        },
        activityPoints: 10,
        pointsStatus: "ready_to_credit",
        createdBy: leadA._id,
      });

      reg1 = await Registration.create({
        eventId: pastEvent._id,
        userId: student1._id,
        status: "registered",
        qrToken: crypto.randomBytes(24).toString("hex"),
        attended: true,
      });

      await Registration.create({
        eventId: pastEvent._id,
        userId: student2._id,
        status: "registered",
        qrToken: crypto.randomBytes(24).toString("hex"),
        attended: false, // NOT attended
      });
    });

    it("Foreign club lead gets identical 404 on points roster", async () => {
      const res = await request(app)
        .get(`/api/events/${pastEvent._id}/points-roster`)
        .set("Authorization", `Bearer ${leadBToken}`);
      expect(res.status).toBe(404);
      expect(res.body.message).toBe("Event not found");
    });

    it("Roster returns only attended students and does NOT leak email", async () => {
      const res = await request(app)
        .get(`/api/events/${pastEvent._id}/points-roster`)
        .set("Authorization", `Bearer ${leadAToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.roster.length).toBe(1); // Only reg1 attended

      const attendee = res.body.data.roster[0];
      expect(attendee.userId.toString()).toBe(student1._id.toString());
      expect(attendee.name).toBe("Student Regular");
      expect(attendee.rollNo).toBe("1BM22CS001");
      expect(attendee.email).toBeUndefined(); // Crucial: email not leaked
    });

    it("PUT /api/events/:id/points-roster validates role against snapshot options only", async () => {
      // Invalid role rejected
      const invalidRes = await request(app)
        .put(`/api/events/${pastEvent._id}/points-roster`)
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({
          roster: [{ registrationId: reg1._id.toString(), role: "INVALID_ROLE_KEY" }],
        });
      expect(invalidRes.status).toBe(400);
      expect(invalidRes.body.message).toMatch(/Invalid role option/);

      // Valid snapshot role accepted
      const validRes = await request(app)
        .put(`/api/events/${pastEvent._id}/points-roster`)
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({
          roster: [{ registrationId: reg1._id.toString(), role: "CORE_COMMITTEE" }],
        });
      expect(validRes.status).toBe(200);
      expect(validRes.body.success).toBe(true);

      const updatedReg = await Registration.findById(reg1._id);
      expect(updatedReg.pointsRoleKey).toBe("CORE_COMMITTEE");
    });

    it("roster PUT with non-string registrationId or role returns 400 and changes nothing", async () => {
      // Non-string registrationId (object)
      const res1 = await request(app)
        .put(`/api/events/${pastEvent._id}/points-roster`)
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({
          roster: [{ registrationId: { $ne: "1" }, role: "CORE_COMMITTEE" }],
        });
      expect(res1.status).toBe(400);
      expect(res1.body.message).toMatch(/registrationId must be a non-empty string/);

      // Non-string role (object)
      const res2 = await request(app)
        .put(`/api/events/${pastEvent._id}/points-roster`)
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({
          roster: [{ registrationId: reg1._id.toString(), role: { hack: 1 } }],
        });
      expect(res2.status).toBe(400);
      expect(res2.body.message).toMatch(/Role key.*must be a non-empty string/);

      // Duplicate registrationId in single request returns 400
      const res3 = await request(app)
        .put(`/api/events/${pastEvent._id}/points-roster`)
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({
          roster: [
            { registrationId: reg1._id.toString(), role: "CORE_COMMITTEE" },
            { registrationId: reg1._id.toString(), role: "EVENT_VOLUNTEER" },
          ],
        });
      expect(res3.status).toBe(400);
      expect(res3.body.message).toMatch(/Duplicate registration ID/);

      // Verify nothing changed in DB
      const unchangedReg = await Registration.findById(reg1._id);
      expect(unchangedReg.pointsRoleKey).toBeNull();
    });

    it("roster edit after event points credited is rejected with 400", async () => {
      await Event.updateOne({ _id: pastEvent._id }, { $set: { pointsStatus: "credited" } });

      const res = await request(app)
        .put(`/api/events/${pastEvent._id}/points-roster`)
        .set("Authorization", `Bearer ${leadAToken}`)
        .send({
          roster: [{ registrationId: reg1._id.toString(), role: "CORE_COMMITTEE" }],
        });
      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/cannot be modified after confirmation/);
    });
  });

  describe("4. Post-Event Confirm & Atomic Crediting", () => {
    let pastEvent, reg1;

    beforeEach(async () => {
      pastEvent = await Event.create({
        clubId: clubA._id,
        title: "Finished Fest Event",
        description: "Ready to award points",
        category: "Technical",
        venueId: venue._id,
        startTime: new Date(Date.now() - 10000000),
        endTime: new Date(Date.now() - 5000000), // Ended in past
        seatLimit: 50,
        registeredCount: 2,
        registrationDeadline: new Date(Date.now() - 12000000),
        status: "approved",
        activityCategorySnapshot: {
          categoryId: festCategory._id,
          categoryCode: "COLLEGE_FESTS",
          categoryName: festCategory.name,
          group: "college_events",
          categoryMaxPoints: 20,
          defaultOptionKey: "EVENT_VOLUNTEER",
          defaultPoints: 10,
          options: [
            { optionKey: "EVENT_VOLUNTEER", name: "Volunteers / Event volunteers", points: 10 },
            { optionKey: "CORE_COMMITTEE", name: "Core committee", points: 20 },
          ],
        },
        activityPoints: 10,
        pointsStatus: "ready_to_credit",
        createdBy: leadA._id,
      });

      reg1 = await Registration.create({
        eventId: pastEvent._id,
        userId: student1._id,
        status: "registered",
        qrToken: crypto.randomBytes(24).toString("hex"),
        attended: true,
        pointsRoleKey: "EVENT_VOLUNTEER",
      });

      await Registration.create({
        eventId: pastEvent._id,
        userId: student2._id,
        status: "registered",
        qrToken: crypto.randomBytes(24).toString("hex"),
        attended: true,
        pointsRoleKey: "CORE_COMMITTEE",
      });
    });

    it("Fails if event has not ended yet", async () => {
      const futureEvent = await Event.create({
        clubId: clubA._id,
        title: "Future Event",
        description: "Still running",
        category: "Technical",
        venueId: venue._id,
        startTime: new Date(Date.now() - 1000),
        endTime: new Date(Date.now() + 1000000), // Future
        seatLimit: 50,
        registeredCount: 1,
        registrationDeadline: new Date(Date.now() - 5000),
        status: "approved",
        activityCategorySnapshot: pastEvent.activityCategorySnapshot,
        activityPoints: 10,
        pointsStatus: "pending_event_end",
        createdBy: leadA._id,
      });

      const res = await request(app)
        .post(`/api/events/${futureEvent._id}/points/confirm`)
        .set("Authorization", `Bearer ${leadAToken}`);

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/after the event has ended/);
    });

    it("Credits points atomically on first-ever credit (robust to missing User fields)", async () => {
      // Ensure user document has NO points fields initially
      await User.updateOne(
        { _id: student1._id },
        { $unset: { pointsTotal: "", pointsCollegeEvents: "", pointsByCategory: "" } }
      );

      const res = await request(app)
        .post(`/api/events/${pastEvent._id}/points/confirm`)
        .set("Authorization", `Bearer ${leadAToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      const updatedUser1 = await User.findById(student1._id);
      expect(updatedUser1.pointsTotal).toBe(10);
      expect(updatedUser1.pointsCollegeEvents).toBe(10);
      expect(updatedUser1.pointsByCategory?.COLLEGE_FESTS).toBe(10);

      const ledger1 = await PointsLedger.findOne({ userId: student1._id, eventId: pastEvent._id });
      expect(ledger1).toBeDefined();
      expect(ledger1.points).toBe(10);
      expect(ledger1.status).toBe("credited");
      expect(ledger1.isCapped).toBe(false);

      const updatedUser2 = await User.findById(student2._id);
      expect(updatedUser2.pointsTotal).toBe(20);
      expect(updatedUser2.pointsCollegeEvents).toBe(20);
      expect(updatedUser2.pointsByCategory?.COLLEGE_FESTS).toBe(20);

      // Event status should now be 'credited'
      const updatedEvent = await Event.findById(pastEvent._id);
      expect(updatedEvent.pointsStatus).toBe("credited");
      expect(updatedEvent.pointsCreditedAt).toBeDefined();
    });

    it("Idempotent re-run skips already credited students", async () => {
      // Run first time
      await request(app)
        .post(`/api/events/${pastEvent._id}/points/confirm`)
        .set("Authorization", `Bearer ${leadAToken}`);

      // Set event back to ready_to_credit to simulate re-running
      await Event.updateOne({ _id: pastEvent._id }, { $set: { pointsStatus: "ready_to_credit" } });

      const res2 = await request(app)
        .post(`/api/events/${pastEvent._id}/points/confirm`)
        .set("Authorization", `Bearer ${leadAToken}`);

      expect(res2.status).toBe(200);
      expect(res2.body.data.creditedCount).toBe(0);
      expect(res2.body.data.skippedCount).toBe(2);

      // Verify user totals did NOT double
      const user1 = await User.findById(student1._id);
      expect(user1.pointsTotal).toBe(10);
    });

    it("two concurrent confirm requests fired simultaneously via Promise.all results in exactly one succeeding and one receiving 409", async () => {
      const [res1, res2] = await Promise.all([
        request(app)
          .post(`/api/events/${pastEvent._id}/points/confirm`)
          .set("Authorization", `Bearer ${leadAToken}`),
        request(app)
          .post(`/api/events/${pastEvent._id}/points/confirm`)
          .set("Authorization", `Bearer ${leadAToken}`),
      ]);

      const statuses = [res1.status, res2.status].sort();
      expect(statuses).toEqual([200, 409]);

      const conflictRes = res1.status === 409 ? res1 : res2;
      expect(conflictRes.body.message).toMatch(/in progress/);

      const u1 = await User.findById(student1._id);
      expect(u1.pointsTotal).toBe(10);
      const u2 = await User.findById(student2._id);
      expect(u2.pointsTotal).toBe(20);
    });

    it("a pending row left from a simulated crash is resumed and the student ends up credited", async () => {
      // Simulate crash: pre-insert PointsLedger row in 'pending' status with points: 0
      const pendingRow = await PointsLedger.create({
        userId: student1._id,
        eventId: pastEvent._id,
        registrationId: reg1._id,
        role: "EVENT_VOLUNTEER",
        categoryCode: "COLLEGE_FESTS",
        categoryGroup: "college_events",
        nominalPoints: 10,
        points: 0,
        status: "pending",
        creditedBy: leadA._id,
      });

      // Run confirm: picks up pending row, credits user +10, and finalizes row to 'credited'
      const res = await request(app)
        .post(`/api/events/${pastEvent._id}/points/confirm`)
        .set("Authorization", `Bearer ${leadAToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      const updatedLedger = await PointsLedger.findById(pendingRow._id);
      expect(updatedLedger.status).toBe("credited");
      expect(updatedLedger.points).toBe(10);

      const u1 = await User.findById(student1._id);
      expect(u1.pointsTotal).toBe(10);
    });

    it("a forced failure for one student leaves the event in 'crediting' with failedCount 1 and a re-run completes it", async () => {
      // Spy on User.findById to simulate failure for student2 only
      const originalFindById = User.findById.bind(User);
      const userSpy = jest.spyOn(User, "findById").mockImplementation(async (id) => {
        if (id.toString() === student2._id.toString()) {
          return null; // Force student2 lookup to fail
        }
        return originalFindById(id);
      });

      const partialRes = await request(app)
        .post(`/api/events/${pastEvent._id}/points/confirm`)
        .set("Authorization", `Bearer ${leadAToken}`);

      userSpy.mockRestore();

      expect(partialRes.status).toBe(200);
      expect(partialRes.body.success).toBe(false);
      expect(partialRes.body.data.failedCount).toBe(1);
      expect(partialRes.body.data.failedStudents.map((s) => s.userId.toString())).toContain(student2._id.toString());

      // Check event remained in 'crediting' state
      const evMid = await Event.findById(pastEvent._id);
      expect(evMid.pointsStatus).toBe("crediting");

      // Fast-forward lease past 5 minutes to simulate resuming a failed batch
      await Event.updateOne(
        { _id: pastEvent._id },
        { $set: { "pointsCrediting.startedAt": new Date(Date.now() - 6 * 60 * 1000) } }
      );

      // Re-run: student1 was already credited and gets skipped, student2 is now credited successfully
      const rerunRes = await request(app)
        .post(`/api/events/${pastEvent._id}/points/confirm`)
        .set("Authorization", `Bearer ${leadAToken}`);

      expect(rerunRes.status).toBe(200);
      expect(rerunRes.body.success).toBe(true);
      expect(rerunRes.body.data.failedCount).toBe(0);

      const evFinal = await Event.findById(pastEvent._id);
      expect(evFinal.pointsStatus).toBe("credited");
      expect(evFinal.pointsCrediting?.startedAt).toBeNull();
    });

    it("Confirm lease: fresh lease (< 5 min) rejects with 409, stale lease (> 5 min) can be resumed", async () => {
      // Set active fresh lease (2 minutes ago)
      await Event.updateOne(
        { _id: pastEvent._id },
        {
          $set: {
            pointsStatus: "crediting",
            pointsCrediting: {
              startedAt: new Date(Date.now() - 120000), // 2 min ago (fresh)
              by: leadA._id,
            },
          },
        }
      );

      // Another confirm call should receive 409
      const freshRes = await request(app)
        .post(`/api/events/${pastEvent._id}/points/confirm`)
        .set("Authorization", `Bearer ${leadAToken}`);

      expect(freshRes.status).toBe(409);
      expect(freshRes.body.message).toMatch(/in progress/);

      // Set stale lease (6 minutes ago, > 5 min threshold)
      await Event.updateOne(
        { _id: pastEvent._id },
        {
          $set: {
            "pointsCrediting.startedAt": new Date(Date.now() - 360000), // 6 min ago (stale)
          },
        }
      );

      // Should be allowed to resume
      const staleRes = await request(app)
        .post(`/api/events/${pastEvent._id}/points/confirm`)
        .set("Authorization", `Bearer ${leadAToken}`);

      expect(staleRes.status).toBe(200);
      expect(staleRes.body.success).toBe(true);

      const eventAfter = await Event.findById(pastEvent._id);
      expect(eventAfter.pointsStatus).toBe("credited");
      expect(eventAfter.pointsCrediting?.startedAt).toBeNull();
    });
  });

  describe("5. Atomic Caps & Headroom Calculation", () => {
    it("Category cap (20): partial credit awarded when nominal points exceed headroom", async () => {
      // Pre-credit student with 15 points in COLLEGE_FESTS
      await User.updateOne(
        { _id: student1._id },
        {
          $set: {
            pointsTotal: 15,
            pointsCollegeEvents: 15,
            "pointsByCategory.COLLEGE_FESTS": 15,
          },
        }
      );

      const fakeEventId = new mongoose.Types.ObjectId();
      const fakeRegId = new mongoose.Types.ObjectId();

      // Nominal credit of 10 points (headroom is 20 - 15 = 5)
      const res = await creditPointsAtomically({
        userId: student1._id,
        eventId: fakeEventId,
        registrationId: fakeRegId,
        role: "EVENT_VOLUNTEER",
        categoryCode: "COLLEGE_FESTS",
        categoryGroup: "college_events",
        categoryMaxPoints: 20,
        nominalPoints: 10,
      });

      expect(res.pointsCredited).toBe(5);
      expect(res.ledgerEntry.points).toBe(5);
      expect(res.isCapped).toBe(true);
      expect(res.cappedReason).toMatch(/Category cap/);

      const user = await User.findById(student1._id);
      expect(user.pointsTotal).toBe(20);
      expect(user.pointsCollegeEvents).toBe(20);
      expect(user.pointsByCategory?.COLLEGE_FESTS).toBe(20);
    });

    it("Zero-credit case: records credited row with points 0 and isCapped true", async () => {
      // User is already at category cap 20
      await User.updateOne(
        { _id: student1._id },
        {
          $set: {
            pointsTotal: 20,
            pointsCollegeEvents: 20,
            "pointsByCategory.COLLEGE_FESTS": 20,
          },
        }
      );

      const fakeEventId = new mongoose.Types.ObjectId();
      const fakeRegId = new mongoose.Types.ObjectId();

      const res = await creditPointsAtomically({
        userId: student1._id,
        eventId: fakeEventId,
        registrationId: fakeRegId,
        role: "EVENT_VOLUNTEER",
        categoryCode: "COLLEGE_FESTS",
        categoryGroup: "college_events",
        categoryMaxPoints: 20,
        nominalPoints: 10,
      });

      expect(res.pointsCredited).toBe(0);
      expect(res.ledgerEntry.points).toBe(0);
      expect(res.ledgerEntry.status).toBe("credited");
      expect(res.isCapped).toBe(true);
      expect(res.cappedReason).toMatch(/Category cap/);

      const user = await User.findById(student1._id);
      expect(user.pointsTotal).toBe(20); // No change
    });

    it("Lateral entry degree target cap (75 pts)", async () => {
      // Lateral student with 70 points
      await User.updateOne(
        { _id: lateralStudent._id },
        {
          $set: {
            pointsTotal: 70,
            pointsCollegeEvents: 50,
            "pointsByCategory.COLLEGE_FESTS": 0,
          },
        }
      );

      const fakeEventId = new mongoose.Types.ObjectId();
      const fakeRegId = new mongoose.Types.ObjectId();

      const res = await creditPointsAtomically({
        userId: lateralStudent._id,
        eventId: fakeEventId,
        registrationId: fakeRegId,
        role: "EVENT_VOLUNTEER",
        categoryCode: "COLLEGE_FESTS",
        categoryGroup: "college_events",
        categoryMaxPoints: 20,
        nominalPoints: 10,
      });

      expect(res.pointsCredited).toBe(5); // Headroom: 75 - 70 = 5
      expect(res.ledgerEntry.points).toBe(5);
      expect(res.isCapped).toBe(true);
      expect(res.cappedReason).toMatch(/Degree cap/);

      const user = await User.findById(lateralStudent._id);
      expect(user.pointsTotal).toBe(75);
    });

    it("Retries and calculates reduced headroom if concurrent write intervenes between calculation and update", async () => {
      // User starts at 10 points in COLLEGE_FESTS
      await User.updateOne(
        { _id: student1._id },
        {
          $set: {
            pointsTotal: 10,
            pointsCollegeEvents: 10,
            "pointsByCategory.COLLEGE_FESTS": 10,
          },
        }
      );

      const fakeEventId = new mongoose.Types.ObjectId();
      const fakeRegId = new mongoose.Types.ObjectId();

      // Spy on User.findOneAndUpdate to simulate race:
      // On the first attempt, another transaction slips in and adds 5 points to the user before findOneAndUpdate finishes,
      // making findOneAndUpdate fail (return null).
      const originalFindOneAndUpdate = User.findOneAndUpdate.bind(User);
      let intercepted = false;

      const spy = jest.spyOn(User, "findOneAndUpdate").mockImplementation(async function (...args) {
        if (!intercepted) {
          intercepted = true;
          // Concurrent write slips in: increments user by 5 points
          await User.updateOne(
            { _id: student1._id },
            {
              $inc: {
                pointsTotal: 5,
                pointsCollegeEvents: 5,
                "pointsByCategory.COLLEGE_FESTS": 5,
              },
            }
          );
          // First attempt fails due to stale condition
          return null;
        }
        // Subsequent attempt succeeds with real implementation
        return originalFindOneAndUpdate(...args);
      });

      // Nominal points: 8.
      // Attempt 0: Sees 10 pts (headroom 10). Tries to add 8. Race condition causes failure (user now has 15 pts).
      // Attempt 1: Re-reads user (now 15 pts). Headroom is now 20 - 15 = 5. Adds 5 pts.
      const res = await creditPointsAtomically({
        userId: student1._id,
        eventId: fakeEventId,
        registrationId: fakeRegId,
        role: "EVENT_VOLUNTEER",
        categoryCode: "COLLEGE_FESTS",
        categoryGroup: "college_events",
        categoryMaxPoints: 20,
        nominalPoints: 8,
      });

      spy.mockRestore();

      expect(res.pointsCredited).toBe(5);
      expect(res.ledgerEntry.points).toBe(5);
      expect(res.isCapped).toBe(true);

      const finalUser = await User.findById(student1._id);
      // Initial 10 + concurrent 5 + retry 5 = 20 exactly!
      expect(finalUser.pointsTotal).toBe(20);
      expect(finalUser.pointsCollegeEvents).toBe(20);
      expect(finalUser.pointsByCategory?.COLLEGE_FESTS).toBe(20);
    });
  });

  describe("6. Admin Adjust & Revoke (Audited & Safe Bounds)", () => {
    let ledgerRow;

    beforeEach(async () => {
      const fakeEventId = new mongoose.Types.ObjectId();
      const fakeRegId = new mongoose.Types.ObjectId();

      const res = await creditPointsAtomically({
        userId: student1._id,
        eventId: fakeEventId,
        registrationId: fakeRegId,
        role: "EVENT_VOLUNTEER",
        categoryCode: "COLLEGE_FESTS",
        categoryGroup: "college_events",
        categoryMaxPoints: 20,
        nominalPoints: 10,
      });
      ledgerRow = res.ledgerEntry;
    });

    it("Adjusting points upward respects caps and generates audit log", async () => {
      // Adjust from 10 to 18 (valid, headroom is 10 more to reach 20)
      const res = await request(app)
        .post(`/api/admin/points/${ledgerRow._id}/adjust`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ newPoints: 18, reason: "Correction: student placed runner up" });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.ledgerEntry.points).toBe(18);
      expect(res.body.data.ledgerEntry.status).toBe("adjusted");

      const user = await User.findById(student1._id);
      expect(user.pointsTotal).toBe(18);

      const audit = await AuditLog.findOne({
        action: "adjust_points_ledger",
        targetId: ledgerRow._id.toString(),
      });
      expect(audit).toBeDefined();
    });

    it("Adjusting points upward exceeding cap is rejected", async () => {
      // Pre-set user at 15 points in COLLEGE_FESTS so an upward delta of +10 exceeds the 20 cap
      await User.updateOne(
        { _id: student1._id },
        {
          $set: {
            pointsTotal: 15,
            pointsCollegeEvents: 15,
            "pointsByCategory.COLLEGE_FESTS": 15,
          },
        }
      );

      // ledgerRow currently has 10 points. Adjusting to 20 requests +10 delta -> 15 + 10 = 25 > 20
      const res = await request(app)
        .post(`/api/admin/points/${ledgerRow._id}/adjust`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ newPoints: 20, reason: "Exceeding cap attempt" });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/exceed student's degree, group, or category cap/);
    });

    it("Revoking points sets points to 0, decrements user totals safely without negative floor", async () => {
      const res = await request(app)
        .post(`/api/admin/points/${ledgerRow._id}/revoke`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ reason: "Disqualified after audit" });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.ledgerEntry.points).toBe(0);
      expect(res.body.data.ledgerEntry.status).toBe("revoked");

      const user = await User.findById(student1._id);
      expect(user.pointsTotal).toBe(0);
      expect(user.pointsCollegeEvents).toBe(0);
      expect(user.pointsByCategory?.COLLEGE_FESTS).toBe(0);

      const audit = await AuditLog.findOne({
        action: "revoke_points_ledger",
        targetId: ledgerRow._id.toString(),
      });
      expect(audit).toBeDefined();
    });
  });

  describe("7. Student GET /api/me/points", () => {
    it("Returns degreeTarget, groupTallies, categoryBreakdown, academicYear and ledger history", async () => {
      // Credit some points
      const fakeEvent = await Event.create({
        clubId: clubA._id,
        title: "Fest Event 2026",
        description: "UTSAV main event",
        category: "Cultural",
        venueId: venue._id,
        startTime: new Date(Date.now() - 5000000),
        endTime: new Date(Date.now() - 2000000),
        seatLimit: 100,
        registeredCount: 1,
        registrationDeadline: new Date(Date.now() - 6000000),
        status: "approved",
        activityCategorySnapshot: {
          categoryId: festCategory._id,
          categoryCode: "COLLEGE_FESTS",
          categoryName: festCategory.name,
          group: "college_events",
          categoryMaxPoints: 20,
          defaultOptionKey: "EVENT_VOLUNTEER",
          defaultPoints: 10,
          options: [{ optionKey: "EVENT_VOLUNTEER", name: "Volunteers / Event volunteers", points: 10 }],
        },
        activityPoints: 10,
        pointsStatus: "credited",
        createdBy: leadA._id,
      });

      await creditPointsAtomically({
        userId: student1._id,
        eventId: fakeEvent._id,
        registrationId: new mongoose.Types.ObjectId(),
        role: "EVENT_VOLUNTEER",
        categoryCode: "COLLEGE_FESTS",
        categoryGroup: "college_events",
        categoryMaxPoints: 20,
        nominalPoints: 10,
      });

      const res = await request(app)
        .get("/api/me/points")
        .set("Authorization", `Bearer ${student1Token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      const data = res.body.data;
      expect(data.pointsTotal).toBe(10);
      expect(data.degreeTarget).toBe(100);
      expect(data.isLateralEntry).toBe(false);
      expect(data.groupTallies.collegeEvents.points).toBe(10);
      expect(data.groupTallies.collegeEvents.cap).toBe(60);
      expect(data.groupTallies.ngoVolunteering.cap).toBe(40);
      expect(data.currentAcademicYear.annualBenchmark).toBe(30);
      expect(data.currentAcademicYear.pointsEarned).toBe(10);
      expect(Array.isArray(data.ledger)).toBe(true);
      expect(data.ledger.length).toBe(1);
    });

    it("Lateral entry student has degreeTarget 75", async () => {
      const res = await request(app)
        .get("/api/me/points")
        .set("Authorization", `Bearer ${lateralStudentToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.degreeTarget).toBe(75);
      expect(res.body.data.isLateralEntry).toBe(true);
    });

    it("allows attendee and volunteer ledgers for one event and summarizes each source", async () => {
      const eventId = new mongoose.Types.ObjectId();
      const common = {
        userId: student1._id,
        eventId,
        role: "EVENT_VOLUNTEER",
        categoryCode: "COLLEGE_FESTS",
        categoryGroup: "college_events",
        categoryMaxPoints: 20,
        nominalPoints: 10,
      };

      const attendee = await creditPointsAtomically(common);
      const volunteer = await creditPointsAtomically({
        ...common,
        sourceType: "volunteer",
        volunteerApplicationId: new mongoose.Types.ObjectId(),
        hoursWorkedSnapshot: 2.5,
      });
      await PointsLedger.updateOne(
        { _id: attendee.ledgerEntry._id },
        { $set: { "verification.status": "verified" } }
      );

      const res = await request(app)
        .get("/api/me/points")
        .set("Authorization", `Bearer ${student1Token}`);

      expect(res.status).toBe(200);
      expect(res.body.data.pointsTotal).toBe(20);
      expect(res.body.data.sourceTallies).toEqual({
        attendee: { total: 10, verified: 10, pending: 0 },
        volunteer: { total: 10, verified: 0, pending: 10 },
      });
      expect(volunteer.ledgerEntry.sourceType).toBe("volunteer");
      expect(volunteer.ledgerEntry.hoursWorkedSnapshot).toBe(2.5);
      expect(await PointsLedger.countDocuments({ userId: student1._id, eventId })).toBe(2);

      const repeatedVolunteer = await creditPointsAtomically({
        ...common,
        sourceType: "volunteer",
        volunteerApplicationId: new mongoose.Types.ObjectId(),
        hoursWorkedSnapshot: 2.5,
      });
      expect(repeatedVolunteer.isDuplicate).toBe(true);
      expect(await PointsLedger.countDocuments({ userId: student1._id, eventId })).toBe(2);
    });

    it("source summary treats old rows without a source as attendee points", () => {
      expect(summarizePointsBySource([
        { status: "credited", points: 4, verification: { status: "pending" } },
        { status: "adjusted", points: 3, sourceType: "volunteer", verification: { status: "verified" } },
        { status: "revoked", points: 9, sourceType: "volunteer", verification: { status: "verified" } },
      ])).toEqual({
        attendee: { total: 4, verified: 0, pending: 4 },
        volunteer: { total: 3, verified: 3, pending: 0 },
      });
    });
  });

  describe("8. Scripts In-Memory Verification", () => {
    it("seedActivityCategories seeds exactly the 6 approved categories from BMSCE guidelines with exact options and points", async () => {
      // Clean slate for testing
      await ActivityCategory.deleteMany({});

      const dryRunRes = await seedActivityCategories({ apply: false });
      expect(dryRunRes.applied).toBe(false);
      expect(dryRunRes.categories.length).toBe(6);

      // Verify nothing written in dry-run
      const inDbBefore = await ActivityCategory.countDocuments();
      expect(inDbBefore).toBe(0);

      // Apply seed
      const applyRes = await seedActivityCategories({ apply: true });
      expect(applyRes.applied).toBe(true);
      expect(applyRes.count).toBe(6);

      const inDbAfter = await ActivityCategory.find().sort({ categoryCode: 1 });
      expect(inDbAfter.length).toBe(6);

      const codes = inDbAfter.map((c) => c.categoryCode).sort();
      expect(codes).toEqual([
        "CLUB_COORDINATOR",
        "COLLEGE_FESTS",
        "HEALTH_WELLBEING",
        "NSS_AND_CLUBS",
        "PROFESSIONAL_BODIES",
        "WORKSHOPS_VAC",
      ]);

      // Category 1: COLLEGE_FESTS (college_events, max 20)
      const collegeFests = inDbAfter.find((c) => c.categoryCode === "COLLEGE_FESTS");
      expect(collegeFests.group).toBe("college_events");
      expect(collegeFests.maxPointsPerCategory).toBe(20);
      expect(collegeFests.options.map((o) => ({ key: o.optionKey, pts: o.points }))).toEqual([
        { key: "CORE_COMMITTEE", pts: 20 },
        { key: "SENIOR_COORDINATOR", pts: 18 },
        { key: "JUNIOR_EVENT_COORDINATOR", pts: 14 },
        { key: "EVENT_VOLUNTEER", pts: 10 },
        { key: "FEST_CLUB_COORDINATOR", pts: 18 },
      ]);

      // Category 2: NSS_AND_CLUBS (ngo_volunteering, max 20)
      const nss = inDbAfter.find((c) => c.categoryCode === "NSS_AND_CLUBS");
      expect(nss.group).toBe("ngo_volunteering");
      expect(nss.maxPointsPerCategory).toBe(20);
      expect(nss.options.map((o) => ({ key: o.optionKey, pts: o.points }))).toEqual([
        { key: "BLOOD_DONATION_SEM", pts: 10 },
        { key: "BLOOD_DONATION_ANNUAL", pts: 20 },
        { key: "BOOK_DRIVE_COORD_SINGLE", pts: 5 },
        { key: "BOOK_DRIVE_COORD_MULTI", pts: 20 },
        { key: "INDEC_ACTIVITY", pts: 20 },
      ]);

      // Category 3: CLUB_COORDINATOR (college_events, max 20)
      const clubCoord = inDbAfter.find((c) => c.categoryCode === "CLUB_COORDINATOR");
      expect(clubCoord.group).toBe("college_events");
      expect(clubCoord.maxPointsPerCategory).toBe(20);
      expect(clubCoord.options.map((o) => ({ key: o.optionKey, pts: o.points }))).toEqual([
        { key: "MAIN_COORDINATOR", pts: 20 },
        { key: "COORDINATOR", pts: 10 },
      ]);

      // Category 4: PROFESSIONAL_BODIES (college_events, max 20)
      const profBodies = inDbAfter.find((c) => c.categoryCode === "PROFESSIONAL_BODIES");
      expect(profBodies.group).toBe("college_events");
      expect(profBodies.maxPointsPerCategory).toBe(20);
      expect(profBodies.options.map((o) => ({ key: o.optionKey, pts: o.points }))).toEqual([
        { key: "LEADERSHIP_CORE", pts: 20 },
        { key: "LEADERSHIP_EXEC", pts: 20 },
        { key: "EC_MEMBER", pts: 10 },
      ]);

      // Category 5: WORKSHOPS_VAC (college_events, max 20)
      const workshops = inDbAfter.find((c) => c.categoryCode === "WORKSHOPS_VAC");
      expect(workshops.group).toBe("college_events");
      expect(workshops.maxPointsPerCategory).toBe(20);
      expect(workshops.options.map((o) => ({ key: o.optionKey, pts: o.points }))).toEqual([
        { key: "TWO_WEEKS_COURSE", pts: 20 },
        { key: "ONE_WEEK_COURSE", pts: 10 },
        { key: "DEPT_SEMINAR_ORGANIZER", pts: 5 },
      ]);

      // Category 6: HEALTH_WELLBEING (college_events, max 20)
      const health = inDbAfter.find((c) => c.categoryCode === "HEALTH_WELLBEING");
      expect(health.group).toBe("college_events");
      expect(health.maxPointsPerCategory).toBe(20);
      expect(health.options.map((o) => ({ key: o.optionKey, pts: o.points }))).toEqual([
        { key: "WALK_10_DAYS", pts: 20 },
        { key: "WALKATHON_IMPACT", pts: 2 },
      ]);
    });

    it("--remove only removes categories created by this seed and never ones referenced by events", async () => {
      // Ensure all 6 categories are seeded
      await seedActivityCategories({ apply: true });

      // Create a custom category not in the seed list
      const customCat = await ActivityCategory.create({
        name: "Custom Hackathon",
        categoryCode: "CUSTOM_HACKATHON",
        group: "college_events",
        maxPointsPerCategory: 20,
        options: [{ optionKey: "WINNER", name: "Winner", points: 20 }],
      });

      // Create an event referencing COLLEGE_FESTS
      const referencedEvent = await Event.create({
        clubId: clubA._id,
        title: "UTSAV 2026",
        description: "College fest event",
        category: "Cultural",
        venueId: venue._id,
        startTime: new Date(Date.now() + 100000),
        endTime: new Date(Date.now() + 200000),
        seatLimit: 500,
        registrationDeadline: new Date(Date.now() + 50000),
        status: "approved",
        activityCategorySnapshot: {
          categoryCode: "COLLEGE_FESTS",
          categoryName: "Technical and Cultural Fests (PHASESHIFT & UTSAV)",
          group: "college_events",
          categoryMaxPoints: 20,
        },
        createdBy: leadA._id,
      });

      // Execute --remove in dry-run first
      const dryRemove = await seedActivityCategories({ isRemove: true, isApply: false });
      expect(dryRemove.applied).toBe(false);
      expect(dryRemove.protectedCount).toBe(1); // COLLEGE_FESTS protected
      expect(dryRemove.count).toBe(5); // 5 unreferenced seeded categories eligible for removal

      // Execute --remove with apply
      const applyRemove = await seedActivityCategories({ isRemove: true, isApply: true });
      expect(applyRemove.applied).toBe(true);
      expect(applyRemove.count).toBe(5);
      expect(applyRemove.protectedCount).toBe(1);

      // Verify COLLEGE_FESTS is still in DB (protected from deletion)
      const collegeFestsStillExists = await ActivityCategory.findOne({ categoryCode: "COLLEGE_FESTS" });
      expect(collegeFestsStillExists).not.toBeNull();

      // Verify custom non-seeded category was NEVER touched
      const customStillExists = await ActivityCategory.findOne({ categoryCode: "CUSTOM_HACKATHON" });
      expect(customStillExists).not.toBeNull();

      // Verify the other 5 seeded categories were removed
      const remainingCount = await ActivityCategory.countDocuments();
      expect(remainingCount).toBe(2); // COLLEGE_FESTS + CUSTOM_HACKATHON

      // Clean up event and custom category, and re-seed for subsequent test integrity
      await Event.deleteOne({ _id: referencedEvent._id });
      await ActivityCategory.deleteOne({ _id: customCat._id });
      await seedActivityCategories({ apply: true });
    });

    it("backfillUserPointFields initializes missing fields cleanly", async () => {
      // Create user without point fields
      const unbackfilledUser = await User.create({
        name: "Legacy Student",
        email: "legacy@bmsce.ac.in",
        passwordHash: "hash",
        role: "student",
        accountStatus: "active",
        branch: "CSE",
        year: 1,
      });

      await backfillUserPointFields({ apply: true });

      const updated = await User.findById(unbackfilledUser._id);
      expect(updated.pointsTotal).toBe(0);
      expect(updated.pointsCollegeEvents).toBe(0);
      expect(updated.pointsNgoVolunteering).toBe(0);
      expect(updated.isLateralEntry).toBe(false);
    });

    it("reconcilePointsTotals recalculates and detects discrepancies", async () => {
      // Seed an active ledger row for student1 with 10 points
      await PointsLedger.create({
        userId: student1._id,
        eventId: new mongoose.Types.ObjectId(),
        registrationId: new mongoose.Types.ObjectId(),
        categoryCode: "COLLEGE_FESTS",
        categoryGroup: "college_events",
        role: "EVENT_VOLUNTEER",
        points: 10,
        status: "credited",
      });

      // Simulate drift: user totals say 50 but ledger only has 10
      await User.updateOne({ _id: student1._id }, { $set: { pointsTotal: 50 } });

      const dryRunRes = await reconcilePointsTotals({ apply: false });
      expect(dryRunRes.applied).toBe(false);
      expect(dryRunRes.discrepancies.length).toBeGreaterThan(0);

      const applyRes = await reconcilePointsTotals({ apply: true });
      expect(applyRes.applied).toBe(true);

      const userAfter = await User.findById(student1._id);
      expect(userAfter.pointsTotal).toBe(10); // Reconciled back to ledger truth
    });
  });
});
