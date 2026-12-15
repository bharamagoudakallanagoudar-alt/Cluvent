import "dotenv/config";
import mongoose from "mongoose";
import PointsLedger from "../models/PointsLedger.js";

const LEGACY_SOURCE_FILTER = {
  $or: [{ sourceType: { $exists: false } }, { sourceType: null }, { sourceType: "" }],
};

/** Backfills legacy points rows as attendee rows. Defaults to a read-only preview. */
export async function backfillPointsLedgerSource(options = {}) {
  const apply = Boolean(options.apply || options.isApply);
  const uri = options.mongoUri || process.env.MONGO_URI;
  if (!uri && mongoose.connection.readyState === 0) {
    throw new Error("MONGO_URI environment variable is required.");
  }

  const shouldDisconnect = options.disconnect ?? (mongoose.connection.readyState === 0);
  if (mongoose.connection.readyState === 0) await mongoose.connect(uri, { autoIndex: false });

  const log = options.log !== false ? (...args) => console.log(...args) : () => {};
  const matchingCount = await PointsLedger.countDocuments(LEGACY_SOURCE_FILTER);
  log(`Legacy points rows missing sourceType: ${matchingCount}`);

  let modifiedCount = 0;
  if (apply && matchingCount > 0) {
    const result = await PointsLedger.updateMany(LEGACY_SOURCE_FILTER, {
      $set: { sourceType: "attendee" },
    });
    modifiedCount = result.modifiedCount || 0;
    log(`Backfilled attendee source on ${modifiedCount} row(s).`);
  } else if (!apply) {
    log("DRY-RUN: no rows were changed. Pass --apply to write attendee source values.");
  }

  if (shouldDisconnect) await mongoose.disconnect();
  return { applied: apply, matchingCount, modifiedCount };
}

if (process.argv[1]?.endsWith("backfillPointsLedgerSource.js")) {
  backfillPointsLedgerSource({ apply: process.argv.includes("--apply") })
    .then(() => process.exit(0))
    .catch((error) => {
      console.error("Points source backfill error:", error.message);
      process.exit(1);
    });
}
