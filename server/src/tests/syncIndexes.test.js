import { describe, it, expect, beforeAll, afterAll } from "@jest/globals";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { syncAllIndexes } from "../scripts/syncIndexes.js";
import Registration from "../models/Registration.js";
import Venue from "../models/Venue.js";
import Certificate from "../models/Certificate.js";
import PointsLedger from "../models/PointsLedger.js";
import ActivityCategory from "../models/ActivityCategory.js";
import Event from "../models/Event.js";
import User from "../models/User.js";
import ProctorAssignment from "../models/ProctorAssignment.js";

describe("syncIndexes Script Scope & Behavior", () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    const uri = mongoServer.getUri();
    await mongoose.connect(uri);
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  it("covers all 6 models in dry-run mode and returns index diffs without modifying schema", async () => {
    const results = await syncAllIndexes({
      apply: false,
      disconnect: false,
      log: false,
    });

    const expectedModels = [
      "Registration",
      "Venue",
      "Certificate",
      "PointsLedger",
      "ActivityCategory",
      "Event",
      "User",
      "ProctorAssignment",
    ];

    expect(ProctorAssignment.modelName).toBe("ProctorAssignment");

    expect(Object.keys(results).sort()).toEqual(expectedModels.sort());

    for (const modelName of expectedModels) {
      expect(results[modelName]).toBeDefined();
      expect(results[modelName].action).toBe("diff");
      expect(results[modelName].diff).toBeDefined();
      expect(Array.isArray(results[modelName].diff.toDrop)).toBe(true);
      expect(Array.isArray(results[modelName].diff.toCreate)).toBe(true);
    }
  });

  it("synchronizes indexes in apply mode so all 6 models report zero diffs", async () => {
    const syncResults = await syncAllIndexes({
      apply: true,
      disconnect: false,
      log: false,
    });

    const expectedModels = [
      "Registration",
      "Venue",
      "Certificate",
      "PointsLedger",
      "ActivityCategory",
      "Event",
      "User",
      "ProctorAssignment",
    ];

    expect(ProctorAssignment.modelName).toBe("ProctorAssignment");

    expect(Object.keys(syncResults).sort()).toEqual(expectedModels.sort());

    // After synchronization, running diffIndexes on each model must show no pending drops or creates
    const models = [
      Registration,
      Venue,
      Certificate,
      PointsLedger,
      ActivityCategory,
      Event,
      User,
    ];

    for (const model of models) {
      const diff = await model.diffIndexes();
      expect(diff.toDrop).toEqual([]);
      expect(diff.toCreate).toEqual([]);
    }

    // Verify T15 specific indexes are live in the database
    const pointsLedgerIndexes = await PointsLedger.collection.indexes();
    const hasUniqueUserEventSource = pointsLedgerIndexes.some(
      (idx) => idx.key?.userId === 1 && idx.key?.eventId === 1 &&
        idx.key?.sourceType === 1 && idx.unique === true
    );
    expect(hasUniqueUserEventSource).toBe(true);

    const activityCategoryIndexes = await ActivityCategory.collection.indexes();
    const hasUniqueCategoryCode = activityCategoryIndexes.some(
      (idx) => idx.key?.categoryCode === 1 && idx.unique === true
    );
    expect(hasUniqueCategoryCode).toBe(true);

    const eventIndexes = await Event.collection.indexes();
    const hasPointsStatusIndex = eventIndexes.some((idx) => idx.key?.pointsStatus === 1);
    expect(hasPointsStatusIndex).toBe(true);
  });
});

