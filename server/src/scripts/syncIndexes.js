import "dotenv/config";
import mongoose from "mongoose";
import Registration from "../models/Registration.js";
import Event from "../models/Event.js";
import User from "../models/User.js";
import Venue from "../models/Venue.js";
import Club from "../models/Club.js";
import AuditLog from "../models/AuditLog.js";
import Certificate from "../models/Certificate.js";

/**
 * Migration utility to synchronize Mongoose schema indexes with MongoDB Atlas.
 * Drops obsolete indexes (such as the legacy compound unique index on { eventId, userId })
 * and builds new named partial unique indexes (e.g. uniq_active_registration).
 */
export async function syncAllIndexes() {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    throw new Error("MONGO_URI environment variable is required to sync indexes.");
  }

  console.log("Connecting to database for index synchronization...");
  await mongoose.connect(uri);

  const models = [Registration, Event, User, Venue, Club, AuditLog, Certificate];

  for (const model of models) {
    console.log(`Syncing indexes for model: ${model.modelName}...`);
    const result = await model.syncIndexes();
    console.log(`  Result for ${model.modelName}:`, result || "Already in sync");
  }

  console.log("Index synchronization complete.");
  await mongoose.disconnect();
}

// Allow direct CLI execution
if (process.argv[1]?.endsWith("syncIndexes.js")) {
  syncAllIndexes()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Index synchronization failed:", err.message);
      process.exit(1);
    });
}

