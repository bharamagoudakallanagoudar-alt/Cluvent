import "dotenv/config";
import mongoose from "mongoose";
import Club, { normalizeClubName } from "../models/Club.js";

export async function backfillClubNormalizedName(options = {}) {
  const apply = Boolean(options.apply || options.isApply);
  const uri = options.mongoUri || process.env.MONGO_URI;
  if (!uri && mongoose.connection.readyState === 0) throw new Error("MONGO_URI environment variable is required.");
  const shouldDisconnect = options.disconnect ?? (mongoose.connection.readyState === 0);
  if (mongoose.connection.readyState === 0) await mongoose.connect(uri, { autoIndex: false });

  try {
    const log = options.log !== false ? (...args) => console.log(...args) : () => {};
    const clubs = await Club.find({}).select("name normalizedName").lean();
    const groups = new Map();
    for (const club of clubs) {
      const normalizedName = normalizeClubName(club.name);
      const entries = groups.get(normalizedName) || [];
      entries.push(club);
      groups.set(normalizedName, entries);
    }
    const collisions = [...groups.entries()].filter(([, entries]) => entries.length > 1);
    const missing = clubs.filter((club) => typeof club.normalizedName !== "string");
    log(`Clubs to backfill: ${missing.length}`);
    for (const [name, entries] of collisions) {
      log(`COLLISION ${JSON.stringify(name)}: ${entries.map((club) => `${club._id} (${club.name})`).join(", ")}`);
    }
    if (apply && collisions.length) {
      log("REFUSED: resolve normalized-name collisions before applying the backfill.");
      return { applied: false, refused: true, collisions: collisions.length, missing: missing.length, modified: 0 };
    }
    let modified = 0;
    if (apply) {
      for (const club of missing) {
        const result = await Club.collection.updateOne(
          { _id: club._id, normalizedName: { $exists: false } },
          { $set: { normalizedName: normalizeClubName(club.name) } }
        );
        modified += result.modifiedCount || 0;
      }
      log(`Backfilled ${modified} club(s).`);
      log("Next: run npm run sync-indexes -- --apply to build the partial unique index.");
    } else {
      log("DRY-RUN: no data changed. Backfill first, then synchronize indexes.");
    }
    return { applied: apply, refused: false, collisions: collisions.length, missing: missing.length, modified };
  } finally {
    if (shouldDisconnect) await mongoose.disconnect();
  }
}

if (process.argv[1]?.endsWith("backfillClubNormalizedName.js")) {
  backfillClubNormalizedName({ apply: process.argv.includes("--apply") })
    .then((result) => process.exit(result.refused ? 1 : 0))
    .catch((error) => {
      console.error("Club name backfill error:", error.message);
      process.exit(1);
    });
}
