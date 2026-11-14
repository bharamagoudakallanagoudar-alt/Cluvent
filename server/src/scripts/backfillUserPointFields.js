import "dotenv/config";
import mongoose from "mongoose";
import User from "../models/User.js";

/**
 * Migration script: Backfills missing point tally fields on User documents.
 * Ensures pointsTotal, pointsCollegeEvents, pointsNgoVolunteering, pointsByCategory,
 * and isLateralEntry exist on all users so atomic conditional headroom queries never miss documents.
 */
export async function runBackfillUserPointFields(options = {}) {
  const isApply = Boolean(options.isApply || options.apply);
  const mongoUri = options.mongoUri || null;
  const log = options.log !== false;
  const uri = mongoUri || process.env.MONGO_URI;
  if (!uri && mongoose.connection.readyState === 0) {
    throw new Error("MONGO_URI environment variable is required.");
  }

  const shouldDisconnect = mongoose.connection.readyState === 0;
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(uri);
  }

  const logger = (...args) => {
    if (log) console.log(...args);
  };

  logger("====================================================");
  logger(`ACTION: BACKFILL USER POINT FIELDS (${isApply ? "LIVE EXECUTION" : "DRY-RUN"})`);
  if (!isApply) {
    logger("Mode: DRY-RUN (Preview only - no changes will be made).");
    logger("Pass '--apply' to persist changes to the database.");
  }
  logger("====================================================");

  // Find all users missing any of the point fields
  const filter = {
    $or: [
      { pointsTotal: { $exists: false } },
      { pointsCollegeEvents: { $exists: false } },
      { pointsNgoVolunteering: { $exists: false } },
      { pointsByCategory: { $exists: false } },
      { isLateralEntry: { $exists: false } },
    ],
  };

  const usersToUpdate = await User.find(filter);
  logger(`Found ${usersToUpdate.length} user(s) requiring point fields backfill.`);

  if (usersToUpdate.length === 0) {
    logger("All user records already have point fields initialized.");
    if (shouldDisconnect) await mongoose.disconnect();
    return { count: 0, applied: isApply };
  }

  usersToUpdate.forEach((u) => {
    logger(`  - [${u._id}] ${u.email} (${u.role})`);
  });

  if (isApply) {
    const res = await User.updateMany(filter, [
      {
        $set: {
          pointsTotal: { $ifNull: ["$pointsTotal", 0] },
          pointsCollegeEvents: { $ifNull: ["$pointsCollegeEvents", 0] },
          pointsNgoVolunteering: { $ifNull: ["$pointsNgoVolunteering", 0] },
          pointsByCategory: { $ifNull: ["$pointsByCategory", {}] },
          isLateralEntry: { $ifNull: ["$isLateralEntry", false] },
        },
      },
    ]);
    logger(`\nSuccessfully backfilled ${res.modifiedCount} user document(s).`);
    if (shouldDisconnect) await mongoose.disconnect();
    return { count: res.modifiedCount, applied: true };
  } else {
    logger("\nDry-run complete. Run with '--apply' to perform the backfill.");
    if (shouldDisconnect) await mongoose.disconnect();
    return { count: usersToUpdate.length, applied: false };
  }
}

export { runBackfillUserPointFields as backfillUserPointFields };

// Allow direct CLI execution
if (process.argv[1]?.endsWith("backfillUserPointFields.js")) {
  const isApply = process.argv.includes("--apply");

  runBackfillUserPointFields({ isApply })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("\n[Backfill User Point Fields Error]:", err.message);
      process.exit(1);
    });
}
