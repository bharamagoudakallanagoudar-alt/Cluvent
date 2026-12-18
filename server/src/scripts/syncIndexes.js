import "dotenv/config";
import mongoose from "mongoose";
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

/**
 * Migration utility to synchronize Mongoose schema indexes with MongoDB Atlas.
 * Scoped to models requiring active index management:
 * 1. Registration (partial unique on active statuses, partial unique on qrToken)
 * 2. Venue (case-insensitive unique index on name)
 * 3. Certificate (unique verificationId, unique registrationId)
 * 4. PointsLedger (unique compound index on userId + eventId + sourceType, status index)
 * 5. ActivityCategory (unique categoryCode, compound group + active index)
 * 6. Event (venue conflict compound indexes, pointsStatus index from T15)
 * 7. VolunteerApplication (unique event + student application, roster indexes)
 * 8. Club (partial unique normalized name; backfill names before applying)
 *
 * Default is DRY-RUN (inspects and prints diff without modifying database).
 * Pass --apply flag to execute index synchronization.
 */
export async function syncAllIndexes(options = {}) {
  const isApply = Boolean(
    options.isApply || options.apply || process.argv.includes("--apply")
  );
  const mongoUri = options.mongoUri || null;
  const log = options.log !== false;
  const uri = mongoUri || process.env.MONGO_URI;
  if (!uri && mongoose.connection.readyState === 0) {
    throw new Error("MONGO_URI environment variable is required.");
  }

  const shouldDisconnect = options.disconnect ?? (mongoose.connection.readyState === 0);
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(uri, { autoIndex: false });
  }

  const logger = (...args) => {
    if (log) console.log(...args);
  };
  const isSourceAwareUniqueIndex = (index) =>
    index.unique === true &&
    index.key?.userId === 1 &&
    index.key?.eventId === 1 &&
    index.key?.sourceType === 1 &&
    Object.keys(index.key).length === 3;
  const isLegacyUniqueIndex = (index) =>
    index.unique === true &&
    index.key?.userId === 1 &&
    index.key?.eventId === 1 &&
    Object.keys(index.key).length === 2;
  const missingSourceTypeFilter = {
    $or: [
      { sourceType: { $exists: false } },
      { sourceType: null },
      { sourceType: "" },
    ],
  };
  const sourceAwareIndexName = "userId_1_eventId_1_sourceType_1";
  const getIndexes = async () => {
    try {
      return await PointsLedger.collection.indexes();
    } catch (error) {
      if (error.code === 26 || error.codeName === "NamespaceNotFound") return [];
      throw error;
    }
  };

  logger("====================================================");
  if (isApply) {
    logger("MODE: APPLY (live index modifications will be executed)");
  } else {
    logger("MODE: DRY-RUN (preview only - no changes will be made)");
    logger("To apply index changes, run with the --apply flag.");
  }
  logger("====================================================");

  logger("Connecting to database...");

  const models = [
    Registration,
    Venue,
    Certificate,
    PointsLedger,
    ActivityCategory,
    Event,
    User,
    ProctorAssignment,
    VolunteerApplication,
    Club,
  ];
  const results = {};

  for (const model of models) {
    logger(`\nModel: ${model.modelName}`);

    if (isApply) {
      logger(`  Applying index synchronization...`);
      if (model === PointsLedger) {
        let indexes = await getIndexes();
        const legacyIndex = indexes.find(isLegacyUniqueIndex);
        if (legacyIndex) {
          const missingSourceCount = await PointsLedger.countDocuments(missingSourceTypeFilter);
          if (missingSourceCount > 0) {
            const reason = `${missingSourceCount} PointsLedger document(s) lack sourceType.`;
            logger(`  Refusing to drop legacy index ${legacyIndex.name}: ${reason}`);
            results[model.modelName] = { action: "skipped", reason };
            continue;
          }

          if (!indexes.some(isSourceAwareUniqueIndex)) {
            logger("  Creating source-aware unique index before removing the legacy index...");
            try {
              await PointsLedger.collection.createIndex(
                { userId: 1, eventId: 1, sourceType: 1 },
                { unique: true, name: sourceAwareIndexName }
              );
            } catch {
              // Keep the legacy index if creation cannot be confirmed.
            }
            indexes = await getIndexes();
          }

          const recheckedMissingSourceCount = await PointsLedger.countDocuments(missingSourceTypeFilter);
          const hasSourceAwareUniqueIndex = indexes.some(isSourceAwareUniqueIndex);
          if (recheckedMissingSourceCount > 0 || !hasSourceAwareUniqueIndex) {
            const reason = recheckedMissingSourceCount > 0
              ? `${recheckedMissingSourceCount} PointsLedger document(s) lack sourceType.`
              : "the source-aware unique index is missing.";
            logger(`  Refusing to drop legacy index ${legacyIndex.name}: ${reason}`);
            results[model.modelName] = { action: "skipped", reason };
            continue;
          }

          indexes = await getIndexes();
          if (!indexes.some(isSourceAwareUniqueIndex)) {
            const reason = "the source-aware unique index is missing.";
            logger(`  Refusing to drop legacy index ${legacyIndex.name}: ${reason}`);
            results[model.modelName] = { action: "skipped", reason };
            continue;
          }

          logger(`  Dropping legacy unique index ${legacyIndex.name}; sourceType is complete and the new unique index exists...`);
          await PointsLedger.collection.dropIndex(legacyIndex.name);
        }
      }
      const result = await model.syncIndexes();
      logger(`  Result:`, result || "Already in sync");
      results[model.modelName] = { action: "sync", result };
    } else {
      logger(`  Computing index differences...`);
      let diff = await model.diffIndexes();
      let blockedDrops = [];
      if (model === PointsLedger) {
        const indexes = await getIndexes();
        const legacyIndex = indexes.find(isLegacyUniqueIndex);
        if (legacyIndex) {
          const missingSourceCount = await PointsLedger.countDocuments(missingSourceTypeFilter);
          const hasSourceAwareUniqueIndex = indexes.some(isSourceAwareUniqueIndex);
          if (missingSourceCount > 0 || !hasSourceAwareUniqueIndex) {
            const reason = missingSourceCount > 0
              ? `${missingSourceCount} PointsLedger document(s) lack sourceType.`
              : "the source-aware unique index is missing.";
            logger(`  Refusing to drop legacy index ${legacyIndex.name}: ${reason}`);
            blockedDrops = [legacyIndex.name];
            diff = {
              ...diff,
              toDrop: (diff.toDrop || []).filter((name) => name !== legacyIndex.name),
            };
          }
        }
      }
      logger(`  Indexes to drop:  `, diff.toDrop || []);
      logger(`  Indexes to create:`, diff.toCreate || []);
      results[model.modelName] = { action: "diff", diff, blockedDrops };
    }
  }

  logger("\n====================================================");
  logger(isApply ? "Index synchronization complete." : "Dry-run complete. Database remained unchanged.");
  logger("====================================================");

  if (shouldDisconnect) {
    await mongoose.disconnect();
  }

  return results;
}

// Allow direct CLI execution
if (process.argv[1]?.endsWith("syncIndexes.js")) {
  syncAllIndexes()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Index synchronization error:", err.message);
      process.exit(1);
    });
}
