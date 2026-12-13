import { describe, it, expect, beforeAll, afterAll, beforeEach } from "@jest/globals";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import PointsLedger from "../models/PointsLedger.js";
import { backfillPointsLedgerSource } from "../scripts/backfillPointsLedgerSource.js";

describe("backfillPointsLedgerSource", () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    await PointsLedger.init();
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    await PointsLedger.deleteMany({});
  });

  it("previews legacy rows by default without writing", async () => {
    const legacy = new mongoose.Types.ObjectId();
    await PointsLedger.collection.insertOne({
      _id: legacy,
      userId: new mongoose.Types.ObjectId(),
      eventId: new mongoose.Types.ObjectId(),
      role: "EVENT_VOLUNTEER",
      categoryCode: "COLLEGE_FESTS",
      categoryGroup: "college_events",
      points: 10,
      status: "credited",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const result = await backfillPointsLedgerSource({ log: false });

    expect(result).toEqual({ applied: false, matchingCount: 1, modifiedCount: 0 });
    expect((await PointsLedger.collection.findOne({ _id: legacy })).sourceType).toBeUndefined();
  });

  it("backfills only missing source values as attendee", async () => {
    const legacy = new mongoose.Types.ObjectId();
    const volunteer = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();
    const eventId = new mongoose.Types.ObjectId();
    const base = {
      userId,
      eventId,
      role: "EVENT_VOLUNTEER",
      categoryCode: "COLLEGE_FESTS",
      categoryGroup: "college_events",
      points: 10,
      status: "credited",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    await PointsLedger.collection.insertMany([
      { ...base, _id: legacy },
      { ...base, _id: volunteer, sourceType: "volunteer" },
    ]);

    const result = await backfillPointsLedgerSource({ apply: true, log: false });

    expect(result).toEqual({ applied: true, matchingCount: 1, modifiedCount: 1 });
    expect((await PointsLedger.collection.findOne({ _id: legacy })).sourceType).toBe("attendee");
    expect((await PointsLedger.collection.findOne({ _id: volunteer })).sourceType).toBe("volunteer");
  });
});
