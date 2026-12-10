import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import {
  buildDemoEventDefinitions,
  runDemoEventsSeed,
} from "../scripts/seedDemoEvents.js";
import User from "../models/User.js";
import Club from "../models/Club.js";
import Venue from "../models/Venue.js";
import Event from "../models/Event.js";
import Registration from "../models/Registration.js";
import Certificate from "../models/Certificate.js";

describe("seedDemoEvents Script Suite", () => {
  let mongod;
  let mongoUri;
  let adminUser;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    mongoUri = `${mongod.getUri()}cluvent_test`;
    await mongoose.connect(mongoUri);
  }, 60000);

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongod) {
      await mongod.stop();
    }
  }, 30000);

  beforeEach(async () => {
    const collections = mongoose.connection.collections;
    for (const key in collections) {
      await collections[key].deleteMany({});
    }

    // Seed admin
    adminUser = await User.create({
      name: "BMSCE Admin",
      email: "admin@bmsce.ac.in",
      passwordHash: "hash123",
      role: "admin",
      accountStatus: "active",
      branch: "Administration",
      year: 4,
    });

    // Seed standard clubs
    const clubNames = [
      "Protocol Club",
      "Rotaract Club of BMSCE",
      "IEEE BMSCE Student Branch",
      "Pentagram",
      "Ninaad",
    ];
    for (const name of clubNames) {
      await Club.create({
        name,
        description: `Description of ${name}`,
        leadId: adminUser._id,
      });
    }

    // Seed standard venues
    const venueDefs = [
      { name: "Dr. B.S. Narayan Memorial Hall", capacity: 1000, active: true },
      { name: "Indoor Sports Complex", capacity: 1200, active: true },
      { name: "Library Seminar Hall", capacity: 250, active: true },
      { name: "Platinum Jubilee Block Hall", capacity: 300, active: true },
      { name: "Mechanical Seminar Hall", capacity: 150, active: true },
    ];
    for (const v of venueDefs) {
      await Venue.create(v);
    }
  });

  const seedPastDemoEvents = async () => {
    const pastBaseTime = Date.now() - 45 * 24 * 60 * 60 * 1000;
    await runDemoEventsSeed({
      isApply: true,
      mongoUri,
      log: false,
      baseTime: pastBaseTime,
    });
    return pastBaseTime;
  };

  it("performs dry-run by default and inserts 0 events", async () => {
    const res = await runDemoEventsSeed({
      isApply: false,
      isRemove: false,
      mongoUri,
      log: true,
    });

    expect(res.applied).toBe(false);
    expect(res.count).toBe(9); // 9 definitions generated

    const inDb = await Event.countDocuments({});
    expect(inDb).toBe(0); // Nothing written
  });

  it("persists 9 demo events when --apply is provided", async () => {
    const res = await runDemoEventsSeed({
      isApply: true,
      isRemove: false,
      mongoUri,
      log: false,
    });

    expect(res.applied).toBe(true);
    expect(res.count).toBe(9);

    const events = await Event.find({ createdBy: adminUser._id });
    expect(events).toHaveLength(9);

    // Assert criteria
    const now = Date.now();
    const categories = new Set();
    let midnightCrossCount = 0;

    for (const ev of events) {
      expect(ev.title.startsWith("[Demo] ")).toBe(true);
      expect(ev.status).toBe("approved");
      expect(ev.archived).toBe(false);
      expect(ev.startTime.getTime()).toBeGreaterThan(now);
      expect(ev.endTime.getTime()).toBeGreaterThan(ev.startTime.getTime());
      expect(ev.activityPoints).toBe(0);
      expect(ev.posterUrl).toBe("");
      expect(ev.skillsTagged.length).toBeGreaterThan(0);
      expect(ev.seatLimit).toBeGreaterThan(0);

      categories.add(ev.category);

      const startDay = new Date(ev.startTime).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" });
      const endDay = new Date(ev.endTime).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" });
      if (startDay !== endDay) {
        midnightCrossCount++;
      }
    }

    // Covers at least 5 different categories
    expect(categories.size).toBeGreaterThanOrEqual(5);

    // At least one event crosses midnight in IST
    expect(midnightCrossCount).toBeGreaterThanOrEqual(1);
  });

  it("is idempotent: re-running --apply does not double-insert", async () => {
    await runDemoEventsSeed({ isApply: true, isRemove: false, mongoUri, log: false });
    const countFirst = await Event.countDocuments({ createdBy: adminUser._id });
    expect(countFirst).toBe(9);

    const resSecond = await runDemoEventsSeed({ isApply: true, isRemove: false, mongoUri, log: false });
    expect(resSecond.count).toBe(0); // 0 new events inserted

    const countSecond = await Event.countDocuments({ createdBy: adminUser._id });
    expect(countSecond).toBe(9);
  });

  it("refreshes past demo dates while preserving registrations, counters, status and other fields", async () => {
    await seedPastDemoEvents();
    const target = await Event.findOne({ title: /^\[Demo\] / }).sort({ startTime: 1 });
    expect(target.startTime.getTime()).toBeLessThan(Date.now());

    const students = await User.create(
      Array.from({ length: 5 }, (_, i) => ({
        name: `Refresh Student ${i + 1}`,
        email: `refresh.student.${i + 1}@bmsce.ac.in`,
        passwordHash: "test-hash",
        role: "student",
        accountStatus: "active",
      }))
    );
    await Registration.create(
      students.map((student) => ({
        eventId: target._id,
        userId: student._id,
        status: "registered",
      }))
    );
    await Event.updateOne({ _id: target._id }, { $set: { registeredCount: 5 } });
    const before = await Event.findById(target._id).lean();
    const registrationsBefore = await Registration.find({ eventId: target._id }).sort({ userId: 1 }).lean();
    const refreshBaseTime = Date.now();

    const result = await runDemoEventsSeed({
      isRefreshDates: true,
      isApply: true,
      mongoUri,
      log: false,
      baseTime: refreshBaseTime,
    });

    const after = await Event.findById(target._id).lean();
    const registrationsAfter = await Registration.find({ eventId: target._id }).sort({ userId: 1 }).lean();
    expect(result).toMatchObject({ action: "refresh-dates", updated: 9, skipped: 0, applied: true });
    expect(after.startTime.getTime()).toBeGreaterThan(refreshBaseTime);
    expect(after.endTime.getTime()).toBeGreaterThan(after.startTime.getTime());
    expect(after.registrationDeadline.getTime()).toBeLessThanOrEqual(after.startTime.getTime());
    expect(after.registeredCount).toBe(5);
    expect(after.seatLimit).toBe(before.seatLimit);
    expect(after.status).toBe("approved");
    expect(after.createdBy.toString()).toBe(before.createdBy.toString());
    expect(after.clubId.toString()).toBe(before.clubId.toString());
    expect(after.venueId.toString()).toBe(before.venueId.toString());
    expect(after.approvedAt).toEqual(before.approvedAt);
    expect(after.updatedAt).toEqual(before.updatedAt);
    expect(registrationsAfter).toEqual(registrationsBefore);
  });

  it("keeps dates unchanged in --refresh-dates dry-run", async () => {
    await seedPastDemoEvents();
    const before = await Event.find({ title: /^\[Demo\] / }).sort({ _id: 1 }).lean();

    const result = await runDemoEventsSeed({
      isRefreshDates: true,
      isApply: false,
      mongoUri,
      log: false,
    });

    const after = await Event.find({ title: /^\[Demo\] / }).sort({ _id: 1 }).lean();
    expect(result).toMatchObject({ action: "refresh-dates", updated: 0, skipped: 0, eligible: 9, applied: false });
    expect(after.map((event) => [event.startTime, event.endTime, event.registrationDeadline, event.updatedAt]))
      .toEqual(before.map((event) => [event.startTime, event.endTime, event.registrationDeadline, event.updatedAt]));
  });

  it("ignores non-demo titles and demo-prefixed events created by another user", async () => {
    await seedPastDemoEvents();
    const otherUser = await User.create({
      name: "Other Club Lead",
      email: "refresh.other.lead@bmsce.ac.in",
      passwordHash: "test-hash",
      role: "club_lead",
      accountStatus: "active",
    });
    const venue = await Venue.findOne();
    const club = await Club.findOne();
    const pastStart = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
    const untouchedEvents = await Event.create([
      {
        title: "Regular Admin Event",
        category: "Technical",
        clubId: club._id,
        venueId: venue._id,
        startTime: pastStart,
        endTime: new Date(pastStart.getTime() + 60 * 60 * 1000),
        createdBy: adminUser._id,
        status: "approved",
      },
      {
        title: "[Demo] Other User Event",
        category: "Technical",
        clubId: club._id,
        venueId: venue._id,
        startTime: pastStart,
        endTime: new Date(pastStart.getTime() + 60 * 60 * 1000),
        createdBy: otherUser._id,
        status: "approved",
      },
    ]);
    const before = untouchedEvents.map((event) => ({
      id: event._id.toString(),
      startTime: event.startTime,
      endTime: event.endTime,
      registrationDeadline: event.registrationDeadline,
      updatedAt: event.updatedAt,
    }));

    const result = await runDemoEventsSeed({ isRefreshDates: true, isApply: true, mongoUri, log: false });
    const after = await Event.find({ _id: { $in: untouchedEvents.map((event) => event._id) } }).sort({ _id: 1 }).lean();

    expect(result.updated).toBe(9);
    expect(after.map((event) => ({
      id: event._id.toString(),
      startTime: event.startTime,
      endTime: event.endTime,
      registrationDeadline: event.registrationDeadline,
      updatedAt: event.updatedAt,
    })).sort((a, b) => a.id.localeCompare(b.id))).toEqual(before.sort((a, b) => a.id.localeCompare(b.id)));
  });

  it("skips a demo event with a venue clash and continues refreshing others", async () => {
    await seedPastDemoEvents();
    const refreshBaseTime = Date.now();
    const clubs = await Club.find();
    const venues = await Venue.find({ active: true });
    const definitions = buildDemoEventDefinitions({
      clubsMap: new Map(clubs.map((club) => [club.name, club])),
      venuesMap: new Map(venues.map((venue) => [venue.name, venue])),
      adminId: adminUser._id,
      baseTime: refreshBaseTime,
    });
    const targetDefinition = definitions[0];
    const blocker = await Event.create({
      title: "Existing venue booking",
      category: targetDefinition.category,
      clubId: targetDefinition.clubId,
      venueId: targetDefinition.venueId,
      startTime: targetDefinition.startTime,
      endTime: targetDefinition.endTime,
      createdBy: adminUser._id,
      status: "approved",
    });
    const target = await Event.findOne({ title: targetDefinition.title, createdBy: adminUser._id });
    const oldStartTime = target.startTime;

    const result = await runDemoEventsSeed({
      isRefreshDates: true,
      isApply: true,
      mongoUri,
      log: false,
      baseTime: refreshBaseTime,
    });

    const refreshedTarget = await Event.findById(target._id);
    expect(result).toMatchObject({ action: "refresh-dates", updated: 8, skipped: 1, applied: true });
    expect(refreshedTarget.startTime).toEqual(oldStartTime);
    expect(await Event.findById(blocker._id)).not.toBeNull();
  });

  it("is idempotent: a second refresh on the same base date changes nothing", async () => {
    await seedPastDemoEvents();
    const refreshBaseTime = Date.now();
    const first = await runDemoEventsSeed({
      isRefreshDates: true,
      isApply: true,
      mongoUri,
      log: false,
      baseTime: refreshBaseTime,
    });
    const beforeSecondRun = await Event.find({ title: /^\[Demo\] / }).sort({ _id: 1 }).lean();

    const second = await runDemoEventsSeed({
      isRefreshDates: true,
      isApply: true,
      mongoUri,
      log: false,
      baseTime: refreshBaseTime,
    });
    const afterSecondRun = await Event.find({ title: /^\[Demo\] / }).sort({ _id: 1 }).lean();

    expect(first.updated).toBe(9);
    expect(second).toMatchObject({ action: "refresh-dates", updated: 0, skipped: 9, applied: true });
    expect(afterSecondRun.map((event) => [event.startTime, event.endTime, event.registrationDeadline, event.updatedAt]))
      .toEqual(beforeSecondRun.map((event) => [event.startTime, event.endTime, event.registrationDeadline, event.updatedAt]));
  });

  it("handles --remove dry-run without deleting events", async () => {
    await runDemoEventsSeed({ isApply: true, isRemove: false, mongoUri, log: false });
    expect(await Event.countDocuments({})).toBe(9);

    const res = await runDemoEventsSeed({
      isApply: false,
      isRemove: true,
      mongoUri,
      log: false,
    });

    expect(res.applied).toBe(false);
    expect(res.count).toBe(9);
    expect(await Event.countDocuments({})).toBe(9); // Unchanged
  });

  it("deletes only demo events when --remove --apply is provided", async () => {
    // Seed demo events
    await runDemoEventsSeed({ isApply: true, isRemove: false, mongoUri, log: false });

    // Seed a non-demo event that must NOT be removed
    const venue = await Venue.findOne();
    const club = await Club.findOne();
    const nonDemo = await Event.create({
      title: "Real Hackathon 2026",
      category: "Hackathon",
      clubId: club._id,
      venueId: venue._id,
      startTime: new Date(Date.now() + 100000),
      endTime: new Date(Date.now() + 200000),
      createdBy: adminUser._id,
      status: "approved",
    });

    expect(await Event.countDocuments({})).toBe(10);

    const res = await runDemoEventsSeed({
      isApply: true,
      isRemove: true,
      mongoUri,
      log: false,
    });

    expect(res.applied).toBe(true);
    expect(res.count).toBe(9);

    const remaining = await Event.find({});
    expect(remaining).toHaveLength(1);
    expect(remaining[0]._id.toString()).toBe(nonDemo._id.toString());
  });

  it("does not remove non-demo user's event even if titled with '[Demo] ' prefix", async () => {
    // Seed demo events
    await runDemoEventsSeed({ isApply: true, isRemove: false, mongoUri, log: false });

    // Create a non-demo club lead user
    const otherUser = await User.create({
      name: "Club Lead User",
      email: "lead.student@bmsce.ac.in",
      passwordHash: "hash456",
      role: "club_lead",
      accountStatus: "active",
      branch: "Computer Science",
      year: 3,
    });

    const venue = await Venue.findOne();
    const club = await Club.findOne();

    // Create an event with title "[Demo] Fake Test" but createdBy otherUser
    const otherUserDemoEvent = await Event.create({
      title: "[Demo] Club Lead Personal Event",
      category: "Technical",
      clubId: club._id,
      venueId: venue._id,
      startTime: new Date(Date.now() + 500000),
      endTime: new Date(Date.now() + 600000),
      createdBy: otherUser._id,
      status: "approved",
    });

    expect(await Event.countDocuments({})).toBe(10);

    const res = await runDemoEventsSeed({
      isApply: true,
      isRemove: true,
      mongoUri,
      log: false,
    });

    expect(res.applied).toBe(true);
    expect(res.count).toBe(9);

    // Assert otherUser's event was preserved
    const remaining = await Event.find({});
    expect(remaining).toHaveLength(1);
    expect(remaining[0]._id.toString()).toBe(otherUserDemoEvent._id.toString());
    expect(remaining[0].title).toBe("[Demo] Club Lead Personal Event");
  });

  it("refuses removal and exits non-zero if Registration, Certificate or attendance exists for demo event", async () => {
    // Seed demo events
    await runDemoEventsSeed({ isApply: true, isRemove: false, mongoUri, log: false });

    const demoEvents = await Event.find({ createdBy: adminUser._id });
    expect(demoEvents.length).toBe(9);
    const targetEvent = demoEvents[0];

    // Create a student user
    const studentUser = await User.create({
      name: "Demo Student",
      email: "demo.student@bmsce.ac.in",
      passwordHash: "hashstudent",
      role: "student",
      accountStatus: "active",
      branch: "Information Science",
      year: 2,
    });

    // Create a registration with attendance marked
    const reg = await Registration.create({
      eventId: targetEvent._id,
      userId: studentUser._id,
      status: "registered",
      attended: true,
      attendedAt: new Date(),
    });

    // Create a certificate for this registration
    await Certificate.create({
      registrationId: reg._id,
      eventId: targetEvent._id,
      userId: studentUser._id,
      verificationId: "a1b2c3d4e5f60718293a4b5c6d7e8f90",
      studentName: "Demo Student",
      eventTitle: targetEvent.title,
      clubName: "Protocol Club",
      eventDate: new Date(),
    });

    // Verify dry-run warns but does not throw or delete
    const dryRunRes = await runDemoEventsSeed({
      isApply: false,
      isRemove: true,
      mongoUri,
      log: false,
    });
    expect(dryRunRes.applied).toBe(false);
    expect(await Event.countDocuments({ createdBy: adminUser._id })).toBe(9);

    // Verify --remove --apply throws with breakdown
    await expect(
      runDemoEventsSeed({
        isApply: true,
        isRemove: true,
        mongoUri,
        log: false,
      })
    ).rejects.toThrow(
      /Refusing to remove demo events: existing associated records detected \(1 registration\(s\), 1 attendance check-in\(s\), 1 certificate\(s\)\)/i
    );

    // Verify 0 events were deleted
    expect(await Event.countDocuments({ createdBy: adminUser._id })).toBe(9);
  });

  it("aborts with clear error if admin user or venues/clubs are missing", async () => {
    await User.deleteMany({}); // Delete admin

    await expect(
      runDemoEventsSeed({ isApply: false, isRemove: false, mongoUri, log: false })
    ).rejects.toThrow(/Admin user not found/i);
  });
});
