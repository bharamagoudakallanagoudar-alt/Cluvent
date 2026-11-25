import { describe, it, expect, beforeAll, afterAll, beforeEach, jest } from "@jest/globals";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import Event from "../models/Event.js";
import Registration from "../models/Registration.js";
import Club from "../models/Club.js";
import Venue from "../models/Venue.js";
import User from "../models/User.js";
import {
  runReconcileRegisteredCount,
  SEAT_HOLDING_STATUSES,
  NON_SEAT_STATUSES,
} from "../scripts/reconcileRegisteredCount.js";

describe("T24a reconcileRegisteredCount Test Suite", () => {
  let mongoServer;
  let testClub;
  let testVenue;
  let leadUser;
  let studentUser;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    const uri = mongoServer.getUri();
    await mongoose.connect(uri);

    testClub = await Club.create({
      name: "Reconcile Test Club",
      description: "Testing reconciliation script",
    });

    testVenue = await Venue.create({
      name: "Reconcile Hall",
      capacity: 300,
      active: true,
    });

    leadUser = await User.create({
      name: "Reconcile Lead",
      email: "reconcile.lead@bmsce.ac.in",
      passwordHash: "hash123",
      role: "club_lead",
      clubId: testClub._id,
      accountStatus: "active",
    });

    studentUser = await User.create({
      name: "Reconcile Student",
      email: "reconcile.student@bmsce.ac.in",
      passwordHash: "hash123",
      role: "student",
      accountStatus: "active",
    });
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
  });

  beforeEach(async () => {
    await Event.deleteMany({});
    await Registration.deleteMany({});
  });

  it("should report zero discrepancies in dry-run when counters match active registrations", async () => {
    const event = await Event.create({
      clubId: testClub._id,
      title: "Clean Event",
      description: "Matches perfectly",
      category: "Technical",
      venueId: testVenue._id,
      seatLimit: 50,
      registeredCount: 1,
      status: "approved",
      startTime: new Date(Date.now() + 86400000),
      endTime: new Date(Date.now() + 90000000),
      createdBy: leadUser._id,
    });

    await Registration.create({
      eventId: event._id,
      userId: studentUser._id,
      status: "registered",
    });

    const result = await runReconcileRegisteredCount({ isApply: false, log: false });

    expect(result.discrepanciesCount).toBe(0);
    expect(result.fixedCount).toBe(0);
    expect(result.mismatches.length).toBe(0);

    const freshEvent = await Event.findById(event._id);
    expect(freshEvent.registeredCount).toBe(1);
  });

  it("should detect mismatch in dry-run and leave database unchanged", async () => {
    // Stored count is 10, actual registrations = 1 (corrupted)
    const event = await Event.create({
      clubId: testClub._id,
      title: "Corrupted Counter Event",
      description: "Stored differs from actual",
      category: "Technical",
      venueId: testVenue._id,
      seatLimit: 50,
      registeredCount: 10,
      status: "approved",
      startTime: new Date(Date.now() + 86400000),
      endTime: new Date(Date.now() + 90000000),
      createdBy: leadUser._id,
    });

    await Registration.create({
      eventId: event._id,
      userId: studentUser._id,
      status: "registered",
    });

    const result = await runReconcileRegisteredCount({ isApply: false, log: false });

    expect(result.discrepanciesCount).toBe(1);
    expect(result.fixedCount).toBe(0);
    expect(result.mismatches[0]).toEqual({
      eventId: event._id.toString(),
      title: "Corrupted Counter Event",
      stored: 10,
      actual: 1,
    });

    // Verify DB was NOT touched in dry-run
    const freshEvent = await Event.findById(event._id);
    expect(freshEvent.registeredCount).toBe(10);
  });

  it("should count 'registered' and 'offered' as seats, but ignore waitlisted, cancelled, withdrawn, and offer_expired", async () => {
    // Create 7 students for 7 different registration statuses
    const students = await User.insertMany([
      { name: "S1", email: "s1.test@bmsce.ac.in", passwordHash: "h", role: "student", accountStatus: "active" },
      { name: "S2", email: "s2.test@bmsce.ac.in", passwordHash: "h", role: "student", accountStatus: "active" },
      { name: "S3", email: "s3.test@bmsce.ac.in", passwordHash: "h", role: "student", accountStatus: "active" },
      { name: "S4", email: "s4.test@bmsce.ac.in", passwordHash: "h", role: "student", accountStatus: "active" },
      { name: "S5", email: "s5.test@bmsce.ac.in", passwordHash: "h", role: "student", accountStatus: "active" },
      { name: "S6", email: "s6.test@bmsce.ac.in", passwordHash: "h", role: "student", accountStatus: "active" },
      { name: "S7", email: "s7.test@bmsce.ac.in", passwordHash: "h", role: "student", accountStatus: "active" },
    ]);

    const event = await Event.create({
      clubId: testClub._id,
      title: "Status Accounting Event",
      description: "Testing waitlist/offered status accounting",
      category: "Technical",
      venueId: testVenue._id,
      seatLimit: 50,
      registeredCount: 99, // deliberately corrupted
      status: "approved",
      startTime: new Date(Date.now() + 86400000),
      endTime: new Date(Date.now() + 90000000),
      createdBy: leadUser._id,
    });

    // 2 registered
    await Registration.create({ eventId: event._id, userId: students[0]._id, status: "registered" });
    await Registration.create({ eventId: event._id, userId: students[1]._id, status: "registered" });

    // 1 offered (holds a seat per UPDATES.md Section 5)
    await Registration.create({ eventId: event._id, userId: students[2]._id, status: "offered" });

    // 2 waitlisted (queued, does not hold a seat)
    await Registration.create({ eventId: event._id, userId: students[3]._id, status: "waitlisted" });
    await Registration.create({ eventId: event._id, userId: students[4]._id, status: "waitlisted" });

    // 1 cancelled (does not hold a seat)
    await Registration.create({ eventId: event._id, userId: students[5]._id, status: "cancelled" });

    // 1 offer_expired (does not hold a seat)
    await Registration.create({ eventId: event._id, userId: students[6]._id, status: "offer_expired" });

    expect(SEAT_HOLDING_STATUSES).toEqual(["registered", "offered"]);
    expect(NON_SEAT_STATUSES).toEqual(["waitlisted", "offer_expired", "withdrawn", "cancelled"]);

    const result = await runReconcileRegisteredCount({ isApply: false, log: false });

    expect(result.discrepanciesCount).toBe(1);
    // Ground truth: 2 registered + 1 offered = 3 seats
    expect(result.mismatches[0].stored).toBe(99);
    expect(result.mismatches[0].actual).toBe(3);
  });

  it("should refuse --apply if --db=<name> is omitted or mismatches connected database", async () => {
    await expect(
      runReconcileRegisteredCount({ isApply: true, log: false })
    ).rejects.toThrow("--apply requires an explicit --db=<name> argument");

    await expect(
      runReconcileRegisteredCount({ isApply: true, dbName: "wrong_db_name", log: false })
    ).rejects.toThrow("Database name mismatch");
  });

  it("should fix corrupted counters when --apply is run with the correct --db=<name>", async () => {
    const connectedDb = mongoose.connection.name;

    const event = await Event.create({
      clubId: testClub._id,
      title: "Fix Me Event",
      description: "Needs counter correction",
      category: "Technical",
      venueId: testVenue._id,
      seatLimit: 50,
      registeredCount: 7, // corrupted
      status: "approved",
      startTime: new Date(Date.now() + 86400000),
      endTime: new Date(Date.now() + 90000000),
      createdBy: leadUser._id,
    });

    await Registration.create({
      eventId: event._id,
      userId: studentUser._id,
      status: "registered",
    });

    const result = await runReconcileRegisteredCount({
      isApply: true,
      dbName: connectedDb,
      log: false,
    });

    expect(result.discrepanciesCount).toBe(1);
    expect(result.fixedCount).toBe(1);
    expect(result.skippedCount).toBe(0);

    const freshEvent = await Event.findById(event._id);
    expect(freshEvent.registeredCount).toBe(1);
  });

  it("should safely skip an event if its counter changed concurrently during --apply", async () => {
    const connectedDb = mongoose.connection.name;

    const event = await Event.create({
      clubId: testClub._id,
      title: "Concurrent Race Event",
      description: "Counter changes mid-run",
      category: "Technical",
      venueId: testVenue._id,
      seatLimit: 50,
      registeredCount: 5,
      status: "approved",
      startTime: new Date(Date.now() + 86400000),
      endTime: new Date(Date.now() + 90000000),
      createdBy: leadUser._id,
    });

    // Actual registrations: 0. So stored (5) != actual (0).
    // Simulate concurrent modification right as the guarded update executes:
    // We hook Event.findOneAndUpdate to change the counter before the guarded write
    const originalFindOneAndUpdate = Event.findOneAndUpdate.bind(Event);
    jest.spyOn(Event, "findOneAndUpdate").mockImplementationOnce(async (filter, update, options) => {
      // Concurrently alter the database counter to 6 so filter { registeredCount: 5 } fails
      await Event.updateOne({ _id: event._id }, { $set: { registeredCount: 6 } });
      return originalFindOneAndUpdate(filter, update, options);
    });

    const result = await runReconcileRegisteredCount({
      isApply: true,
      dbName: connectedDb,
      log: false,
    });

    expect(result.discrepanciesCount).toBe(1);
    expect(result.fixedCount).toBe(0);
    expect(result.skippedCount).toBe(1);
    expect(result.skippedEvents[0]).toEqual({
      eventId: event._id.toString(),
      title: "Concurrent Race Event",
      reason: "changed during run, re-run",
    });

    // The counter remains 6 (not overwritten by stale actual 0)
    const freshEvent = await Event.findById(event._id);
    expect(freshEvent.registeredCount).toBe(6);

    jest.restoreAllMocks();
  });
});
