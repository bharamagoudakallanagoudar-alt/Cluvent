import "dotenv/config";
import mongoose from "mongoose";
import Registration from "../models/Registration.js";
import Venue from "../models/Venue.js";
import Certificate from "../models/Certificate.js";

/**
 * Migration utility to synchronize Mongoose schema indexes with MongoDB Atlas.
 * Scoped strictly to models requiring index adjustments: Registration, Venue, Certificate.
 *
 * Default is DRY-RUN (inspects and prints diff without modifying database).
 * Pass --apply flag to execute index synchronization.
 */
export async function syncAllIndexes() {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    throw new Error("MONGO_URI environment variable is required.");
  }

  const isApply = process.argv.includes("--apply");

  console.log("====================================================");
  if (isApply) {
    console.log("MODE: APPLY (live index modifications will be executed)");
  } else {
    console.log("MODE: DRY-RUN (preview only - no changes will be made)");
    console.log("To apply index changes, run with the --apply flag.");
  }
  console.log("====================================================");

  console.log("Connecting to database...");
  await mongoose.connect(uri);

  const models = [Registration, Venue, Certificate];

  for (const model of models) {
    console.log(`\nModel: ${model.modelName}`);

    if (isApply) {
      console.log(`  Applying index synchronization...`);
      const result = await model.syncIndexes();
      console.log(`  Result:`, result || "Already in sync");
    } else {
      console.log(`  Computing index differences...`);
      const diff = await model.diffIndexes();
      console.log(`  Indexes to drop:  `, diff.toDrop || []);
      console.log(`  Indexes to create:`, diff.toCreate || []);
    }
  }

  console.log("\n====================================================");
  console.log(isApply ? "Index synchronization complete." : "Dry-run complete. Database remained unchanged.");
  console.log("====================================================");

  await mongoose.disconnect();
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
