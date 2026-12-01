import request from "supertest";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../app.js";
import User from "../models/User.js";
import Club from "../models/Club.js";
import Venue from "../models/Venue.js";
import Event from "../models/Event.js";
import Registration from "../models/Registration.js";
import Certificate from "../models/Certificate.js";
import PointsLedger from "../models/PointsLedger.js";
import { getCurrentIstMonthInfo } from "../controllers/public.controller.js";

describe("T19a Server Read-Only APIs (Venue Bookings, Club Summary, Event Overview, Admin Summary & Clubs)", () => {
  let mongod;
  const originalEnv = { ...process.env };
  const JWT_SECRET = "t19a_test_jwt_secret_key_1234567890_min_32_chars";

  let adminUser;
  let adminToken;
  let club1;
  let club2;
  let lead1User;
  let lead1Token;
  let lead2User;
  let unassignedLeadUser;
  let unassignedLeadToken;
  let student1;
  let student2;
  let studentToken;
  let proctorUser;
  let proctorToken;
  let venue1;
  let venue2;
  let inactiveVenue;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    const uri = `${mongod.getUri()}cluvent_t19a_test`;
    await mongoose.connect(uri);
  }, 60000);

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongod) await mongod.stop();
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

    venue1 = await Venue.create({ name: "Auditorium Alpha", capacity: 300, active: true });
    venue2 = await Venue.create({ name: "Seminar Beta", capacity: 120, active: true });
    inactiveVenue = await Venue.create({ name: "Closed Hall", capacity: 50, active: false });

    club1 = await Club.create({ name: "Alpha Coding Club", description: "Algorithms & Dev" });
    club2 = await Club.create({ name: "Beta Robotics Club", description: "Mechatronics & AI" });

    adminUser = await User.create({
      name: "Admin User",
      email: "admin.t19@bmsce.ac.in",
      passwordHash,
      role: "admin",
      accountStatus: "active",
    });
    adminToken = jwt.sign({ id: adminUser._id.toString(), role: "admin", clubId: null }, JWT_SECRET);

    lead1User = await User.create({
      name: "Alpha Lead",
      email: "alpha.lead@bmsce.ac.in",
      passwordHash,
      role: "club_lead",
      accountStatus: "active",
      clubId: club1._id,
    });
    club1.leadId = lead1User._id;
    await club1.save();
    lead1Token = jwt.sign(
      { id: lead1User._id.toString(), role: "club_lead", clubId: club1._id.toString() },
      JWT_SECRET
    );

    lead2User = await User.create({
      name: "Secret Beta Organizer",
      email: "beta.lead@bmsce.ac.in",
      passwordHash,
      role: "club_lead",
      accountStatus: "active",
      clubId: club2._id,
    });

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
      JWT_SECRET
    );

    student1 = await User.create({
      name: "Student One",
      email: "student1.t19@bmsce.ac.in",
      passwordHash,
      role: "student",
      branch: "CSE",
      year: 3,
      section: "A",
      rollNo: "1BM23CS001",
      accountStatus: "active",
    });
    student2 = await User.create({
      name: "Student Two",
      email: "student2.t19@bmsce.ac.in",
      passwordHash,
      role: "student",
      branch: "CSE",
      year: 3,
      section: "A",
      rollNo: "1BM23CS002",
      accountStatus: "active",
    });
    studentToken = jwt.sign(
      { id: student1._id.toString(), role: "student", clubId: null },
      JWT_SECRET
    );

    proctorUser = await User.create({
      name: "Proctor User",
      email: "proctor.t19@bmsce.ac.in",
      passwordHash,
      role: "proctor",
      accountStatus: "active",
    });
    proctorToken = jwt.sign(
      { id: proctorUser._id.toString(), role: "proctor", clubId: null },
      JWT_SECRET
    );
  });

  describe("1. GET /api/venues/bookings", () => {
    it("rejects unauthenticated (401), student (403), and proctor (403)", async () => {
      const { monthStr } = getCurrentIstMonthInfo();

      const unauth = await request(app).get(`/api/venues/bookings?month=${monthStr}`);
      expect(unauth.status).toBe(401);

      const stud = await request(app)
        .get(`/api/venues/bookings?month=${monthStr}`)
        .set("Authorization", `Bearer ${studentToken}`);
      expect(stud.status).toBe(403);

      const proc = await request(app)
        .get(`/api/venues/bookings?month=${monthStr}`)
        .set("Authorization", `Bearer ${proctorToken}`);
      expect(proc.status).toBe(403);
    });

    it("validates query params (missing month, invalid format, unknown key, invalid venueId)", async () => {
      const missing = await request(app)
        .get("/api/venues/bookings")
        .set("Authorization", `Bearer ${lead1Token}`);
      expect(missing.status).toBe(400);

      const badFmt = await request(app)
        .get("/api/venues/bookings?month=2026-13")
        .set("Authorization", `Bearer ${lead1Token}`);
      expect(badFmt.status).toBe(400);

      const unknownParam = await request(app)
        .get("/api/venues/bookings?month=2026-11&foo=bar")
        .set("Authorization", `Bearer ${lead1Token}`);
      expect(unknownParam.status).toBe(400);

      const { monthStr } = getCurrentIstMonthInfo();
      const badVenue = await request(app)
        .get(`/api/venues/bookings?month=${monthStr}&venueId=not-an-id`)
        .set("Authorization", `Bearer ${lead1Token}`);
      expect(badVenue.status).toBe(400);
    });

    it("enforces strict cross-club privacy for club_lead and full visibility for admin", async () => {
      const { monthStr, monthStartUtc } = getCurrentIstMonthInfo();
      const day5Start = new Date(monthStartUtc.getTime() + 4 * 24 * 60 * 60 * 1000 + 10 * 60 * 60 * 1000);
      const day5End = new Date(day5Start.getTime() + 2 * 60 * 60 * 1000);
      const day6Start = new Date(monthStartUtc.getTime() + 5 * 24 * 60 * 60 * 1000 + 10 * 60 * 60 * 1000);
      const day6End = new Date(day6Start.getTime() + 2 * 60 * 60 * 1000);

      // Own pending event
      const ownEvent = await Event.create({
        clubId: club1._id,
        title: "Alpha Public Workshop",
        category: "Workshop",
        venueId: venue1._id,
        startTime: day5Start,
        endTime: day5End,
        registrationDeadline: new Date(day5Start.getTime() - 3600000),
        seatLimit: 100,
        registeredCount: 12,
        status: "pending",
        createdBy: lead1User._id,
      });

      // Other club's pending & approved events
      const foreignPending = await Event.create({
        clubId: club2._id,
        title: "Secret Robotics Gala",
        description: "Super secret description",
        category: "Hackathon",
        venueId: venue1._id,
        startTime: day6Start,
        endTime: day6End,
        registrationDeadline: new Date(day6Start.getTime() - 3600000),
        seatLimit: 80,
        registeredCount: 5,
        status: "pending",
        createdBy: lead2User._id,
      });

      const foreignApproved = await Event.create({
        clubId: club2._id,
        title: "Hidden Drone Show",
        category: "Technical",
        venueId: venue2._id,
        startTime: day6Start,
        endTime: day6End,
        registrationDeadline: new Date(day6Start.getTime() - 3600000),
        seatLimit: 60,
        status: "approved",
        createdBy: lead2User._id,
      });

      // Excluded statuses (cancelled, rejected, archived)
      await Event.create({
        clubId: club2._id,
        title: "Cancelled Foreign Event",
        category: "General",
        venueId: venue2._id,
        startTime: day5Start,
        endTime: day5End,
        registrationDeadline: new Date(day5Start.getTime() - 3600000),
        status: "cancelled",
        archived: true,
        createdBy: lead2User._id,
      });
      await Event.create({
        clubId: club2._id,
        title: "Rejected Foreign Event",
        category: "General",
        venueId: venue2._id,
        startTime: day5Start,
        endTime: day5End,
        registrationDeadline: new Date(day5Start.getTime() - 3600000),
        status: "rejected",
        rejectionReason: "No slot",
        createdBy: lead2User._id,
      });

      // 1) Club Lead request
      const leadRes = await request(app)
        .get(`/api/venues/bookings?month=${monthStr}`)
        .set("Authorization", `Bearer ${lead1Token}`);

      expect(leadRes.status).toBe(200);
      expect(leadRes.body.success).toBe(true);
      expect(leadRes.body.data.bookings).toHaveLength(3);

      const serialized = JSON.stringify(leadRes.body);
      expect(serialized).not.toContain("Secret Robotics Gala");
      expect(serialized).not.toContain("Hidden Drone Show");
      expect(serialized).not.toContain("Beta Robotics Club");
      expect(serialized).not.toContain("Secret Beta Organizer");
      expect(serialized).not.toContain(club2._id.toString());
      expect(serialized).not.toContain(lead2User._id.toString());
      expect(serialized).not.toContain(foreignPending._id.toString());
      expect(serialized).not.toContain(foreignApproved._id.toString());

      const foreignBookings = leadRes.body.data.bookings.filter((b) => !b.isOwnClub);
      expect(foreignBookings).toHaveLength(2);
      for (const b of foreignBookings) {
        expect(Object.keys(b).sort()).toEqual([
          "endTime",
          "isOwnClub",
          "startTime",
          "venueId",
          "venueName",
        ]);
        expect(b.isOwnClub).toBe(false);
      }

      const ownBookings = leadRes.body.data.bookings.filter((b) => b.isOwnClub);
      expect(ownBookings).toHaveLength(1);
      expect(ownBookings[0].id).toBe(ownEvent._id.toString());
      expect(ownBookings[0].title).toBe("Alpha Public Workshop");
      expect(ownBookings[0].status).toBe("pending");
      expect(ownBookings[0].clubName).toBe("Alpha Coding Club");

      // 2) Venue filter check
      const filteredRes = await request(app)
        .get(`/api/venues/bookings?month=${monthStr}&venueId=${venue2._id}`)
        .set("Authorization", `Bearer ${lead1Token}`);
      expect(filteredRes.status).toBe(200);
      expect(filteredRes.body.data.bookings).toHaveLength(1);
      expect(filteredRes.body.data.bookings[0].venueId).toBe(venue2._id.toString());

      // 3) Admin receives full details for all clubs
      const adminRes = await request(app)
        .get(`/api/venues/bookings?month=${monthStr}`)
        .set("Authorization", `Bearer ${adminToken}`);
      expect(adminRes.status).toBe(200);
      expect(adminRes.body.data.bookings).toHaveLength(3);
      const foreignForAdmin = adminRes.body.data.bookings.find(
        (b) => b.id === foreignPending._id.toString()
      );
      expect(foreignForAdmin.title).toBe("Secret Robotics Gala");
      expect(foreignForAdmin.clubName).toBe("Beta Robotics Club");
      expect(foreignForAdmin.status).toBe("pending");
    });

    it("applies exact IST (+05:30) month boundary filtering", async () => {
      const { monthStr, monthEndUtc } = getCurrentIstMonthInfo();
      // Event starting strictly at monthEndUtc + 1 hour (in next IST month)
      const nextMonthStart = new Date(monthEndUtc.getTime() + 60 * 60 * 1000);
      const nextMonthEnd = new Date(nextMonthStart.getTime() + 2 * 60 * 60 * 1000);

      // Event ending strictly at monthEndUtc - 30 min (still in requested IST month)
      const thisMonthStart = new Date(monthEndUtc.getTime() - 2 * 60 * 60 * 1000);
      const thisMonthEnd = new Date(monthEndUtc.getTime() - 30 * 60 * 1000);

      await Event.create({
        clubId: club1._id,
        title: "Month End Event",
        category: "General",
        venueId: venue1._id,
        startTime: thisMonthStart,
        endTime: thisMonthEnd,
        registrationDeadline: new Date(thisMonthStart.getTime() - 3600000),
        status: "approved",
        createdBy: lead1User._id,
      });

      await Event.create({
        clubId: club1._id,
        title: "Next Month Event",
        category: "General",
        venueId: venue1._id,
        startTime: nextMonthStart,
        endTime: nextMonthEnd,
        registrationDeadline: new Date(nextMonthStart.getTime() - 3600000),
        status: "approved",
        createdBy: lead1User._id,
      });

      const res = await request(app)
        .get(`/api/venues/bookings?month=${monthStr}`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.bookings).toHaveLength(1);
      expect(res.body.data.bookings[0].title).toBe("Month End Event");
    });
  });

  describe("2. GET /api/club/summary", () => {
    it("enforces club_lead role and returns zeros cleanly when clubId is null", async () => {
      const unauth = await request(app).get("/api/club/summary");
      expect(unauth.status).toBe(401);

      const asAdmin = await request(app)
        .get("/api/club/summary")
        .set("Authorization", `Bearer ${adminToken}`);
      expect(asAdmin.status).toBe(403);

      const asStudent = await request(app)
        .get("/api/club/summary")
        .set("Authorization", `Bearer ${studentToken}`);
      expect(asStudent.status).toBe(403);

      const nullClub = await request(app)
        .get("/api/club/summary")
        .set("Authorization", `Bearer ${unassignedLeadToken}`);
      expect(nullClub.status).toBe(200);
      expect(nullClub.body.data).toEqual({
        club: null,
        countsByStatus: {
          pending: 0,
          approved: 0,
          rejected: 0,
          cancelled: 0,
          completed: 0,
          draft: 0,
        },
        upcomingRegistrations: 0,
        attendanceRate: 0,
      });
    });

    it("computes countsByStatus, upcomingRegistrations, and ended-approved attendanceRate accurately", async () => {
      const now = Date.now();
      const futureStart = new Date(now + 3 * 86400000);
      const futureEnd = new Date(futureStart.getTime() + 7200000);
      const pastStart = new Date(now - 5 * 86400000);
      const pastEnd = new Date(pastStart.getTime() + 7200000);

      const upcomingApproved = await Event.create({
        clubId: club1._id,
        title: "Upcoming Approved",
        category: "Workshop",
        venueId: venue1._id,
        startTime: futureStart,
        endTime: futureEnd,
        registrationDeadline: new Date(futureStart.getTime() - 3600000),
        seatLimit: 50,
        status: "approved",
        createdBy: lead1User._id,
      });

      const endedApproved = await Event.create({
        clubId: club1._id,
        title: "Ended Approved",
        category: "Technical",
        venueId: venue1._id,
        startTime: pastStart,
        endTime: pastEnd,
        registrationDeadline: new Date(pastStart.getTime() - 3600000),
        seatLimit: 50,
        status: "approved",
        createdBy: lead1User._id,
      });

      await Event.create({
        clubId: club1._id,
        title: "Pending Event",
        category: "Technical",
        venueId: venue2._id,
        startTime: futureStart,
        endTime: futureEnd,
        registrationDeadline: new Date(futureStart.getTime() - 3600000),
        status: "pending",
        createdBy: lead1User._id,
      });

      await Event.create({
        clubId: club1._id,
        title: "Rejected Event",
        category: "General",
        venueId: venue2._id,
        startTime: futureStart,
        endTime: futureEnd,
        registrationDeadline: new Date(futureStart.getTime() - 3600000),
        status: "rejected",
        rejectionReason: "Conflict",
        createdBy: lead1User._id,
      });

      await Event.create({
        clubId: club1._id,
        title: "Cancelled Event",
        category: "General",
        venueId: venue2._id,
        startTime: futureStart,
        endTime: futureEnd,
        registrationDeadline: new Date(futureStart.getTime() - 3600000),
        status: "cancelled",
        archived: true,
        createdBy: lead1User._id,
      });

      // Upcoming: 1 registered, 1 cancelled (only 1 should count)
      await Registration.create({
        eventId: upcomingApproved._id,
        userId: student1._id,
        status: "registered",
        qrToken: "qr-up-1",
      });
      await Registration.create({
        eventId: upcomingApproved._id,
        userId: student2._id,
        status: "cancelled",
        qrToken: "qr-up-2",
      });

      // Ended approved: 2 registered (1 attended, 1 absent), plus 1 cancelled (excluded from rate)
      const student3 = await User.create({
        name: "Student Three",
        email: "student3.t19@bmsce.ac.in",
        passwordHash: "hash",
        role: "student",
        accountStatus: "active",
      });
      await Registration.create({
        eventId: endedApproved._id,
        userId: student1._id,
        status: "registered",
        attended: true,
        qrToken: "qr-past-1",
      });
      await Registration.create({
        eventId: endedApproved._id,
        userId: student2._id,
        status: "registered",
        attended: false,
        qrToken: "qr-past-2",
      });
      await Registration.create({
        eventId: endedApproved._id,
        userId: student3._id,
        status: "cancelled",
        attended: false,
        qrToken: "qr-past-3",
      });

      const res = await request(app)
        .get("/api/club/summary")
        .set("Authorization", `Bearer ${lead1Token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.club.name).toBe("Alpha Coding Club");
      expect(res.body.data.countsByStatus).toEqual({
        pending: 1,
        approved: 2,
        rejected: 1,
        cancelled: 1,
        completed: 0,
        draft: 0,
      });
      expect(res.body.data.upcomingRegistrations).toBe(1);
      expect(res.body.data.attendanceRate).toBe(50);
    });
  });

  describe("3. GET /api/events/:id/overview", () => {
    it("enforces role checks and identical 404 isolation for foreign club events", async () => {
      const start = new Date(Date.now() + 86400000);
      const end = new Date(start.getTime() + 3600000);

      const foreignEvent = await Event.create({
        clubId: club2._id,
        title: "Foreign Event",
        category: "Technical",
        venueId: venue1._id,
        startTime: start,
        endTime: end,
        registrationDeadline: new Date(start.getTime() - 1800000),
        status: "approved",
        createdBy: lead2User._id,
      });

      const unauth = await request(app).get(`/api/events/${foreignEvent._id}/overview`);
      expect(unauth.status).toBe(401);

      const asStudent = await request(app)
        .get(`/api/events/${foreignEvent._id}/overview`)
        .set("Authorization", `Bearer ${studentToken}`);
      expect(asStudent.status).toBe(403);

      const foreignRes = await request(app)
        .get(`/api/events/${foreignEvent._id}/overview`)
        .set("Authorization", `Bearer ${lead1Token}`);
      const missingRes = await request(app)
        .get(`/api/events/${new mongoose.Types.ObjectId()}/overview`)
        .set("Authorization", `Bearer ${lead1Token}`);

      expect(foreignRes.status).toBe(404);
      expect(missingRes.status).toBe(404);
      expect(foreignRes.body).toEqual(missingRes.body);
    });

    it("returns exact counts for registrations, attendance, certificates, and PointsLedger summary", async () => {
      const start = new Date(Date.now() - 2 * 86400000);
      const end = new Date(start.getTime() + 7200000);

      const ownEvent = await Event.create({
        clubId: club1._id,
        title: "Flagship Coding Contest",
        category: "Hackathon",
        venueId: venue1._id,
        startTime: start,
        endTime: end,
        registrationDeadline: new Date(start.getTime() - 3600000),
        seatLimit: 100,
        registeredCount: 3,
        status: "approved",
        createdBy: lead1User._id,
      });

      const reg1 = await Registration.create({
        eventId: ownEvent._id,
        userId: student1._id,
        status: "registered",
        attended: true,
        qrToken: "ov-qr-1",
      });
      const reg2 = await Registration.create({
        eventId: ownEvent._id,
        userId: student2._id,
        status: "registered",
        attended: true,
        qrToken: "ov-qr-2",
      });
      const student3 = await User.create({
        name: "Student Three",
        email: "s3.ov@bmsce.ac.in",
        passwordHash: "hash",
        role: "student",
        accountStatus: "active",
      });
      await Registration.create({
        eventId: ownEvent._id,
        userId: student3._id,
        status: "cancelled",
        attended: false,
        qrToken: "ov-qr-3",
      });

      // Before points submission
      const beforeRes = await request(app)
        .get(`/api/events/${ownEvent._id}/overview`)
        .set("Authorization", `Bearer ${lead1Token}`);

      expect(beforeRes.status).toBe(200);
      expect(beforeRes.body.data.stats).toEqual({
        registrationsCount: 2,
        cancelledRegistrationsCount: 1,
        attendanceCount: 2,
        certificatesIssuedCount: 0,
        pointsSummary: {
          status: "not_submitted",
          pendingVerificationCount: 0,
          verifiedCount: 0,
          rejectedCount: 0,
        },
      });

      // Issue 1 active cert + 1 revoked cert
      await Certificate.create({
        registrationId: reg1._id,
        eventId: ownEvent._id,
        userId: student1._id,
        verificationId: "a".repeat(32),
        studentName: student1.name,
        eventTitle: ownEvent.title,
        clubName: club1.name,
        eventDate: start,
      });
      await Certificate.create({
        registrationId: reg2._id,
        eventId: ownEvent._id,
        userId: student2._id,
        verificationId: "b".repeat(32),
        studentName: student2.name,
        eventTitle: ownEvent.title,
        clubName: club1.name,
        eventDate: start,
        revokedAt: new Date(),
      });

      // Create ledger rows covering pending, verified, and rejected
      await PointsLedger.create({
        userId: student1._id,
        eventId: ownEvent._id,
        registrationId: reg1._id,
        role: "PARTICIPANT",
        categoryCode: "TECH",
        categoryGroup: "college_events",
        nominalPoints: 10,
        points: 10,
        status: "credited",
        verification: { status: "pending" },
      });
      await PointsLedger.create({
        userId: student2._id,
        eventId: ownEvent._id,
        registrationId: reg2._id,
        role: "PARTICIPANT",
        categoryCode: "TECH",
        categoryGroup: "college_events",
        nominalPoints: 10,
        points: 10,
        status: "adjusted",
        verification: { status: "verified" },
      });
      await PointsLedger.create({
        userId: student3._id,
        eventId: ownEvent._id,
        role: "PARTICIPANT",
        categoryCode: "TECH",
        categoryGroup: "college_events",
        nominalPoints: 10,
        points: 0,
        status: "revoked",
        verification: { status: "rejected", note: "Absent" },
      });

      const afterRes = await request(app)
        .get(`/api/events/${ownEvent._id}/overview`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(afterRes.status).toBe(200);
      expect(afterRes.body.data.stats).toEqual({
        registrationsCount: 2,
        cancelledRegistrationsCount: 1,
        attendanceCount: 2,
        certificatesIssuedCount: 1,
        pointsSummary: {
          status: "submitted",
          pendingVerificationCount: 1,
          verifiedCount: 1,
          rejectedCount: 1,
        },
      });
    });
  });

  describe("4. GET /api/admin/summary & GET /api/admin/clubs", () => {
    it("enforces admin role on both endpoints", async () => {
      for (const path of ["/api/admin/summary", "/api/admin/clubs"]) {
        const unauth = await request(app).get(path);
        expect(unauth.status).toBe(401);

        const asLead = await request(app).get(path).set("Authorization", `Bearer ${lead1Token}`);
        expect(asLead.status).toBe(403);

        const asProctor = await request(app)
          .get(path)
          .set("Authorization", `Bearer ${proctorToken}`);
        expect(asProctor.status).toBe(403);
      }
    });

    it("returns exact admin summary counts and sorted club list", async () => {
      const now = Date.now();
      const { monthStartUtc } = getCurrentIstMonthInfo();

      // Pending club lead
      await User.create({
        name: "Pending Applicant",
        email: "applicant.lead@bmsce.ac.in",
        passwordHash: "hash",
        role: "club_lead",
        accountStatus: "pending",
      });

      // Pending event
      await Event.create({
        clubId: club1._id,
        title: "Pending Admin Review",
        category: "Technical",
        venueId: venue1._id,
        startTime: new Date(now + 2 * 86400000),
        endTime: new Date(now + 2 * 86400000 + 3600000),
        registrationDeadline: new Date(now + 86400000),
        status: "pending",
        createdBy: lead1User._id,
      });

      // 2 upcoming approved events on venue1 & venue2, approved this IST month
      await Event.create({
        clubId: club1._id,
        title: "Upcoming V1 Event",
        category: "Workshop",
        venueId: venue1._id,
        startTime: new Date(now + 3 * 86400000),
        endTime: new Date(now + 3 * 86400000 + 3600000),
        registrationDeadline: new Date(now + 2 * 86400000),
        status: "approved",
        approvedAt: new Date(monthStartUtc.getTime() + 1000),
        approvedBy: adminUser._id,
        createdBy: lead1User._id,
      });

      await Event.create({
        clubId: club2._id,
        title: "Upcoming V2 Event",
        category: "Workshop",
        venueId: venue2._id,
        startTime: new Date(now + 4 * 86400000),
        endTime: new Date(now + 4 * 86400000 + 3600000),
        registrationDeadline: new Date(now + 3 * 86400000),
        status: "approved",
        approvedAt: new Date(monthStartUtc.getTime() + 2000),
        approvedBy: adminUser._id,
        createdBy: lead2User._id,
      });

      // Past approved event approved last year (should NOT count in upcomingEvents or approvedThisMonth)
      await Event.create({
        clubId: club2._id,
        title: "Old Event",
        category: "General",
        venueId: inactiveVenue._id,
        startTime: new Date(now - 60 * 86400000),
        endTime: new Date(now - 60 * 86400000 + 3600000),
        registrationDeadline: new Date(now - 61 * 86400000),
        status: "approved",
        approvedAt: new Date(now - 65 * 86400000),
        approvedBy: adminUser._id,
        createdBy: lead2User._id,
      });

      const summaryRes = await request(app)
        .get("/api/admin/summary")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(summaryRes.status).toBe(200);
      expect(summaryRes.body.data).toEqual({
        pendingEvents: 1,
        pendingClubLeads: 1,
        approvedThisMonth: 2,
        upcomingEvents: 2,
        venuesInUse: 2,
        activeVenuesTotal: 2,
      });

      const clubsRes = await request(app)
        .get("/api/admin/clubs")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(clubsRes.status).toBe(200);
      expect(clubsRes.body.data.clubs).toEqual([
        {
          id: club1._id.toString(),
          name: "Alpha Coding Club",
          description: "Algorithms & Dev",
          logo: "",
          leadId: lead1User._id.toString(),
          leadName: "Alpha Lead",
        },
        {
          id: club2._id.toString(),
          name: "Beta Robotics Club",
          description: "Mechatronics & AI",
          logo: "",
          leadId: null,
          leadName: null,
        },
      ]);
    });
  });
});
