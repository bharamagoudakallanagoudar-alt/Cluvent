import { describe, it, expect, beforeAll, afterAll, jest } from "@jest/globals";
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
import VolunteerApplication from "../models/VolunteerApplication.js";
import Club from "../models/Club.js";

describe("syncIndexes Script Scope & Behavior", () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    const uri = mongoServer.getUri();
    await mongoose.connect(uri, { autoIndex: false });
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  it("covers all managed models in dry-run mode and lists pending indexes without modifying the database", async () => {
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
      "VolunteerApplication",
      "Club",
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

    expect(
      VolunteerApplication.schema.indexes().some(
        ([keys, options]) => keys.eventId === 1 && keys.userId === 1 && options.unique === true
      )
    ).toBe(true);
    expect(results.VolunteerApplication.diff.toCreate).toContainEqual({ eventId: 1, userId: 1 });
  });

  it("synchronizes indexes in apply mode so all managed models report zero diffs", async () => {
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
      "VolunteerApplication",
      "Club",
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
      VolunteerApplication,
      Club,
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

  describe("PointsLedger legacy unique-index migration", () => {
    const legacyIndexName = "userId_1_eventId_1";
    const sourceIndexName = "userId_1_eventId_1_sourceType_1";

    async function prepareIndexState() {
      await PointsLedger.deleteMany({});
      await PointsLedger.syncIndexes();
      const indexes = await PointsLedger.collection.indexes();
      if (indexes.some((index) => index.name === legacyIndexName)) {
        await PointsLedger.collection.dropIndex(legacyIndexName);
      }
      await PointsLedger.collection.createIndex(
        { userId: 1, eventId: 1 },
        { unique: true, name: legacyIndexName }
      );
    }

    async function insertLedgerRow(sourceType) {
      const row = {
        _id: new mongoose.Types.ObjectId(),
        userId: new mongoose.Types.ObjectId(),
        eventId: new mongoose.Types.ObjectId(),
        role: "EVENT_VOLUNTEER",
        categoryCode: "EVENT_VOLUNTEER",
        categoryGroup: "college_events",
        points: 5,
        status: "credited",
        verification: { status: "pending" },
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      if (sourceType !== undefined) row.sourceType = sourceType;
      await PointsLedger.collection.insertOne(row);
    }

    it("refuses to drop the legacy index while any row lacks sourceType", async () => {
      await prepareIndexState();
      await insertLedgerRow();

      const result = await syncAllIndexes({ apply: true, disconnect: false, log: false });
      const indexes = await PointsLedger.collection.indexes();

      expect(result.PointsLedger.action).toBe("skipped");
      expect(result.PointsLedger.reason).toContain("lack sourceType");
      expect(indexes.some((index) => index.name === legacyIndexName)).toBe(true);
      expect(indexes.some((index) => index.name === sourceIndexName)).toBe(true);
    });

    it("refuses to drop the legacy index if the new unique index is still missing", async () => {
      await prepareIndexState();
      await insertLedgerRow("attendee");
      await PointsLedger.collection.dropIndex(sourceIndexName);

      const createIndexSpy = jest
        .spyOn(PointsLedger.collection, "createIndex")
        .mockResolvedValue(sourceIndexName);
      try {
        const result = await syncAllIndexes({ apply: true, disconnect: false, log: false });
        const indexes = await PointsLedger.collection.indexes();

        expect(createIndexSpy).toHaveBeenCalled();
        expect(result.PointsLedger.action).toBe("skipped");
        expect(result.PointsLedger.reason).toBe("the source-aware unique index is missing.");
        expect(indexes.some((index) => index.name === legacyIndexName)).toBe(true);
        expect(indexes.some((index) => index.name === sourceIndexName)).toBe(false);
      } finally {
        createIndexSpy.mockRestore();
      }
    });

    it("drops the legacy index only when sourceType is complete and the new unique index exists", async () => {
      await prepareIndexState();
      await insertLedgerRow("attendee");

      const result = await syncAllIndexes({ apply: true, disconnect: false, log: false });
      const indexes = await PointsLedger.collection.indexes();

      expect(result.PointsLedger.action).toBe("sync");
      expect(indexes.some((index) => index.name === legacyIndexName)).toBe(false);
      expect(indexes.some((index) => index.name === sourceIndexName && index.unique === true)).toBe(true);
    });
  });
});

