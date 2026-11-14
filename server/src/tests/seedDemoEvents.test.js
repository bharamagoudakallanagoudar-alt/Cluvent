import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { runDemoEventsSeed } from "../scripts/seedDemoEvents.js";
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
