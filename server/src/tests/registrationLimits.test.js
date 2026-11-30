import { describe, it, expect, beforeAll, afterAll, beforeEach } from "@jest/globals";
import express from "express";
import request from "supertest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import jwt from "jsonwebtoken";
import app from "../app.js";
import User from "../models/User.js";
import Club from "../models/Club.js";
import Venue from "../models/Venue.js";
import Event from "../models/Event.js";
import Registration from "../models/Registration.js";
import ProctorAssignment from "../models/ProctorAssignment.js";
import { createRegistrationRateLimiter } from "../middleware/rateLimiter.js";
import { getMaxActiveRegistrations } from "../services/registrationQuota.service.js";

const JWT_SECRET = "sec2_test_jwt_secret_key_1234567890_min_32_chars";
const PRIVATE_FIELDS = [
  "registrationQuotaReservations",
  "registrationQuotaInitialized",
  "registrationQuotaVersion",
  "quotaToken",
];

function tokenFor(user) {
  return jwt.sign(
    { id: user._id.toString(), role: user.role, clubId: user.clubId?.toString() || null },
    JWT_SECRET
  );
}

function auth(user) {
  return `Bearer ${tokenFor(user)}`;
}

function expectPrivateFieldsHidden(body) {
  const serialized = JSON.stringify(body);
  for (const field of PRIVATE_FIELDS) {
    expect(serialized).not.toContain(field);
  }
}

describe("SEC-2 Registration abuse limits", () => {
  let mongoServer;
  let club;
  let venue;
  let lead;
  let admin;
  let student;
  let otherStudent;
  let proctor;
  const originalEnv = { ...process.env };

  beforeAll(async () => {
    process.env.NODE_ENV = "test";
    process.env.JWT_SECRET = JWT_SECRET;
    process.env.ALLOWED_EMAIL_DOMAIN = "bmsce.ac.in";
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    await Promise.all([
      User.syncIndexes(),
      Registration.syncIndexes(),
      ProctorAssignment.syncIndexes(),
    ]);
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
    process.env = originalEnv;
  });

  beforeEach(async () => {
    process.env.NODE_ENV = "test";
    process.env.JWT_SECRET = JWT_SECRET;
    delete process.env.MAX_ACTIVE_REGISTRATIONS;
    delete process.env.REGISTRATION_RATE_LIMIT;

    for (const collection of Object.values(mongoose.connection.collections)) {
      await collection.deleteMany({});
    }

    club = await Club.create({ name: "SEC-2 Club", description: "Registration limits" });
    venue = await Venue.create({ name: "SEC-2 Venue", capacity: 500, active: true });
    lead = await User.create({
      name: "SEC-2 Lead",
      email: "sec2.lead@bmsce.ac.in",
      passwordHash: "hash",
      role: "club_lead",
      clubId: club._id,
      accountStatus: "active",
    });
    admin = await User.create({
      name: "SEC-2 Admin",
      email: "sec2.admin@bmsce.ac.in",
      passwordHash: "hash",
      role: "admin",
      accountStatus: "active",
    });
    student = await User.create({
      name: "SEC-2 Student",
      email: "sec2.student@bmsce.ac.in",
      passwordHash: "hash",
      role: "student",
      accountStatus: "active",
      rollNo: "1BM23CS001",
      branch: "CSE",
      year: 2,
      section: "A",
    });
    otherStudent = await User.create({
      name: "SEC-2 Other Student",
      email: "sec2.other@bmsce.ac.in",
      passwordHash: "hash",
      role: "student",
      accountStatus: "active",
      rollNo: "1BM23CS002",
      branch: "CSE",
      year: 2,
      section: "A",
    });
    proctor = await User.create({
      name: "SEC-2 Proctor",
      email: "sec2.proctor@bmsce.ac.in",
      passwordHash: null,
      googleSub: "sec2-proctor-google-sub",
      role: "proctor",
      accountStatus: "active",
    });
    await ProctorAssignment.create({
      proctorId: proctor._id,
      branch: "CSE",
      batch: "23",
      sections: ["A"],
      active: true,
      createdBy: admin._id,
    });
  });

  async function createEvent(overrides = {}) {
    const startTime = overrides.startTime || new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    return Event.create({
      clubId: club._id,
      title: overrides.title || `SEC-2 Event ${new mongoose.Types.ObjectId()}`,
      category: "Technical",
      venueId: venue._id,
      startTime,
      endTime: overrides.endTime || new Date(startTime.getTime() + 2 * 60 * 60 * 1000),
      registrationDeadline:
        overrides.registrationDeadline === undefined
          ? new Date(startTime.getTime() - 60 * 60 * 1000)
          : overrides.registrationDeadline,
      seatLimit: 50,
      registeredCount: 0,
      status: "approved",
      createdBy: lead._id,
      ...overrides,
    });
  }

  async function createStartedEvent(overrides = {}) {
    return createEvent({
      startTime: new Date(Date.now() - 60 * 60 * 1000),
      endTime: new Date(Date.now() + 60 * 60 * 1000),
      registrationDeadline: new Date(Date.now() - 2 * 60 * 60 * 1000),
      ...overrides,
    });
  }

  async function createRegistration(event, user = student, status = "registered", overrides = {}) {
    return Registration.create({
      eventId: event._id,
      userId: user._id,
      status,
      qrToken: new mongoose.Types.ObjectId().toString(),
      ...overrides,
    });
  }

  async function privateUser(userId = student._id) {
    return User.findById(userId).select(
      "+registrationQuotaReservations +registrationQuotaInitialized +registrationQuotaVersion"
    );
  }

  function register(event, user = student) {
    return request(app).post(`/api/events/${event._id}/register`).set("Authorization", auth(user));
  }

  it("uses a default cap of 10 and accepts a positive environment override", () => {
    expect(getMaxActiveRegistrations()).toBe(10);
    process.env.MAX_ACTIVE_REGISTRATIONS = "3";
    expect(getMaxActiveRegistrations()).toBe(3);
    process.env.MAX_ACTIVE_REGISTRATIONS = "0";
    expect(getMaxActiveRegistrations()).toBe(10);
  });

  it("returns ACTIVE_REGISTRATION_LIMIT only when real active upcoming registrations reach the cap", async () => {
    process.env.MAX_ACTIVE_REGISTRATIONS = "3";
    const statuses = ["registered", "waitlisted", "offered"];
    for (const status of statuses) {
      const event = await createEvent({ title: `Active ${status}` });
      await createRegistration(event, student, status);
    }
    const candidate = await createEvent({ title: "Over cap" });

    const res = await register(candidate);

    expect(res.status).toBe(409);
    expect(res.body.code).toBe("ACTIVE_REGISTRATION_LIMIT");
    expect(res.body.message).toContain("3 active upcoming registrations");
    expect((await Event.findById(candidate._id)).registeredCount).toBe(0);
    expect((await privateUser()).registrationQuotaReservations).toHaveLength(3);
  });

  it("does not count ended events or terminal registration statuses", async () => {
    process.env.MAX_ACTIVE_REGISTRATIONS = "1";
    const ended = await createEvent({
      startTime: new Date(Date.now() - 3 * 60 * 60 * 1000),
      endTime: new Date(Date.now() - 60 * 60 * 1000),
      registrationDeadline: new Date(Date.now() - 4 * 60 * 60 * 1000),
    });
    await createRegistration(ended);
    for (const status of ["cancelled", "withdrawn", "offer_expired"]) {
      const event = await createEvent({ title: `Terminal ${status}` });
      await createRegistration(event, student, status);
    }
    const candidate = await createEvent({ title: "Capacity available" });

    const res = await register(candidate);

    expect(res.status).toBe(201);
    expectPrivateFieldsHidden(res.body);
  });

  it("returns the existing duplicate error instead of the cap error", async () => {
    process.env.MAX_ACTIVE_REGISTRATIONS = "1";
    const event = await createEvent();
    await createRegistration(event);

    const res = await register(event);

    expect(res.status).toBe(409);
    expect(res.body.code).not.toBe("ACTIVE_REGISTRATION_LIMIT");
    expect(res.body.message).toMatch(/already registered or on waitlist/i);
  });

  it("releases every losing reservation in a parallel duplicate-registration race", async () => {
    const event = await createEvent({ title: "Duplicate quota race" });

    const responses = await Promise.all(Array.from({ length: 5 }, () => register(event)));

    expect(responses.filter((res) => res.status === 201)).toHaveLength(1);
    expect(responses.filter((res) => res.status === 409)).toHaveLength(4);
    expect((await Event.findById(event._id)).registeredCount).toBe(1);
    const quota = await privateUser();
    expect(quota.registrationQuotaReservations).toHaveLength(1);
    expect(quota.registrationQuotaReservations[0].eventId.toString()).toBe(event._id.toString());
  });

  it("allows only one of two parallel requests at the cap boundary", async () => {
    process.env.MAX_ACTIVE_REGISTRATIONS = "2";
    const existingEvent = await createEvent({ title: "Existing active" });
    await createRegistration(existingEvent);
    const first = await createEvent({ title: "Parallel first" });
    const second = await createEvent({ title: "Parallel second" });

    const responses = await Promise.all([register(first), register(second)]);

    expect(responses.map((res) => res.status).sort()).toEqual([201, 409]);
    expect(responses.find((res) => res.status === 409).body.code).toBe(
      "ACTIVE_REGISTRATION_LIMIT"
    );
    expect(
      await Registration.countDocuments({
        userId: student._id,
        status: { $in: ["registered", "waitlisted", "offered"] },
      })
    ).toBe(2);
    expect((await privateUser()).registrationQuotaReservations).toHaveLength(2);
    expect((await Event.findById(first._id)).registeredCount).toBe(
      responses[0].status === 201 ? 1 : 0
    );
    expect((await Event.findById(second._id)).registeredCount).toBe(
      responses[1].status === 201 ? 1 : 0
    );
  });

  it("self-heals a stale reservation and retries instead of locking the student out", async () => {
    process.env.MAX_ACTIVE_REGISTRATIONS = "1";
    await User.updateOne(
      { _id: student._id },
      {
        $set: {
          registrationQuotaInitialized: true,
          registrationQuotaReservations: [
            {
              token: "leaked-reservation",
              registrationId: new mongoose.Types.ObjectId(),
              eventId: new mongoose.Types.ObjectId(),
              endTime: new Date(Date.now() + 60 * 60 * 1000),
              createdAt: new Date(),
            },
          ],
        },
      }
    );
    const candidate = await createEvent({ title: "Self-healed registration" });

    const res = await register(candidate);

    expect(res.status).toBe(201);
    const savedRegistration = await Registration.findOne({
      eventId: candidate._id,
      userId: student._id,
    }).select("+quotaToken");
    const quota = await privateUser();
    expect(quota.registrationQuotaReservations).toHaveLength(1);
    expect(quota.registrationQuotaReservations[0].token).toBe(savedRegistration.quotaToken);
    expect(quota.registrationQuotaReservations[0].token).not.toBe("leaked-reservation");
  });

  it("imports pre-feature registrations idempotently across two parallel first requests", async () => {
    const legacyEvent = await createEvent({ title: "Legacy active" });
    await createRegistration(legacyEvent);
    const first = await createEvent({ title: "First parallel import" });
    const second = await createEvent({ title: "Second parallel import" });

    const responses = await Promise.all([register(first), register(second)]);

    expect(responses.map((res) => res.status)).toEqual([201, 201]);
    const quota = await privateUser();
    expect(quota.registrationQuotaInitialized).toBe(true);
    expect(quota.registrationQuotaReservations).toHaveLength(3);
    expect(
      new Set(quota.registrationQuotaReservations.map((entry) => entry.eventId.toString())).size
    ).toBe(3);
    expect(new Set(quota.registrationQuotaReservations.map((entry) => entry.token)).size).toBe(3);
  });

  it("releases a reservation when the atomic seat claim fails", async () => {
    process.env.MAX_ACTIVE_REGISTRATIONS = "1";
    const full = await createEvent({ seatLimit: 1, registeredCount: 1 });
    await createRegistration(full, otherStudent);

    const failed = await register(full);

    expect(failed.status).toBe(409);
    expect(failed.body.message).toMatch(/event is full/i);
    expect((await privateUser()).registrationQuotaReservations).toHaveLength(0);

    const available = await createEvent({ title: "After failed claim" });
    expect((await register(available)).status).toBe(201);
  });

  it("releases capacity on student cancellation and allows another registration", async () => {
    process.env.MAX_ACTIVE_REGISTRATIONS = "1";
    const first = await createEvent({ title: "Cancel to release" });
    expect((await register(first)).status).toBe(201);

    const cancelled = await request(app)
      .delete(`/api/events/${first._id}/register`)
      .set("Authorization", auth(student));

    expect(cancelled.status).toBe(200);
    expectPrivateFieldsHidden(cancelled.body);
    expect((await privateUser()).registrationQuotaReservations).toHaveLength(0);
    const second = await createEvent({ title: "Use released capacity" });
    expect((await register(second)).status).toBe(201);
  });

  it("blocks student self-cancellation after start without changing registration or quota", async () => {
    const started = await createStartedEvent({ registeredCount: 1 });
    const registration = await createRegistration(started, student, "registered", {
      quotaToken: "started-token",
    });
    await User.updateOne(
      { _id: student._id },
      {
        $set: {
          registrationQuotaInitialized: true,
          registrationQuotaReservations: [
            {
              token: "started-token",
              registrationId: registration._id,
              eventId: started._id,
              endTime: started.endTime,
              createdAt: new Date(),
            },
          ],
        },
      }
    );

    const res = await request(app)
      .delete(`/api/events/${started._id}/register`)
      .set("Authorization", auth(student));

    expect(res.status).toBe(409);
    expect(res.body.code).toBe("EVENT_ALREADY_STARTED");
    expect((await Registration.findById(registration._id)).status).toBe("registered");
    expect((await Event.findById(started._id)).registeredCount).toBe(1);
    expect((await privateUser()).registrationQuotaReservations).toHaveLength(1);
  });

  it.each(["club_lead", "admin"])(
    "allows %s event cancellation after start and releases all event reservations",
    async (role) => {
      const actor = role === "admin" ? admin : lead;
      const started = await createStartedEvent({ registeredCount: 1 });
      const registration = await createRegistration(started, student, "registered", {
        quotaToken: "event-cancel-token",
      });
      await User.updateOne(
        { _id: student._id },
        {
          $set: {
            registrationQuotaInitialized: true,
            registrationQuotaReservations: [
              {
                token: "event-cancel-token",
                registrationId: registration._id,
                eventId: started._id,
                endTime: started.endTime,
                createdAt: new Date(),
              },
            ],
          },
        }
      );

      const res = await request(app)
        .delete(`/api/events/${started._id}`)
        .set("Authorization", auth(actor));

      expect(res.status).toBe(200);
      expect((await privateUser()).registrationQuotaReservations).toHaveLength(0);
    }
  );

  it("enforces one shared per-user rate bucket while isolating another user on the same IP", async () => {
    process.env.REGISTRATION_RATE_LIMIT = "2";
    const limitedApp = express();
    limitedApp.use(express.json());
    limitedApp.use((req, _res, next) => {
      req.user = { id: req.get("x-test-user") };
      next();
    });
    const limiter = createRegistrationRateLimiter({ enabledInTest: true });
    limitedApp.post("/register", limiter, (_req, res) =>
      res.status(201).json({ success: true })
    );
    limitedApp.delete("/register", limiter, (_req, res) =>
      res.status(200).json({ success: true })
    );

    expect((await request(limitedApp).post("/register").set("x-test-user", "student-1")).status).toBe(201);
    expect((await request(limitedApp).delete("/register").set("x-test-user", "student-1")).status).toBe(200);
    const limited = await request(limitedApp).post("/register").set("x-test-user", "student-1");
    expect(limited.status).toBe(429);
    expect(limited.body.code).toBe("REGISTRATION_RATE_LIMITED");
    expect(limited.headers["retry-after"]).toBeDefined();
    expect((await request(limitedApp).delete("/register").set("x-test-user", "student-2")).status).toBe(200);
  });

  it("never exposes private quota fields through user, student, proctor, or admin responses", async () => {
    const event = await createEvent({ registeredCount: 1 });
    await createRegistration(event, student, "registered", { quotaToken: "private-token" });
    const pendingLead = await User.create({
      name: "Pending Lead",
      email: "sec2.pending@bmsce.ac.in",
      passwordHash: "hash",
      role: "club_lead",
      accountStatus: "pending",
    });
    const reservation = {
      token: "private-token",
      registrationId: new mongoose.Types.ObjectId(),
      eventId: event._id,
      endTime: event.endTime,
      createdAt: new Date(),
    };
    await User.updateMany(
      { _id: { $in: [student._id, proctor._id, pendingLead._id] } },
      {
        $set: {
          registrationQuotaInitialized: true,
          registrationQuotaVersion: 9,
          registrationQuotaReservations: [reservation],
        },
      }
    );

    const defaultUser = await User.findById(student._id);
    expect(defaultUser.registrationQuotaReservations).toBeUndefined();
    expect(defaultUser.registrationQuotaInitialized).toBeUndefined();
    expect(defaultUser.registrationQuotaVersion).toBeUndefined();
    const defaultRegistration = await Registration.findOne({ eventId: event._id });
    expect(defaultRegistration.quotaToken).toBeUndefined();

    const responses = await Promise.all([
      request(app).get("/api/auth/me").set("Authorization", auth(student)),
      request(app).get("/api/me/registrations").set("Authorization", auth(student)),
      request(app).get("/api/me/points").set("Authorization", auth(student)),
      request(app).get("/api/me/certificates").set("Authorization", auth(student)),
      request(app)
        .get(`/api/proctor/students/${student._id}`)
        .set("Authorization", auth(proctor)),
      request(app).get("/api/admin/proctors").set("Authorization", auth(admin)),
      request(app).get("/api/admin/club-leads/pending").set("Authorization", auth(admin)),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(200);
      expectPrivateFieldsHidden(res.body);
    }
  });
});
