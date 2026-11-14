import "dotenv/config";
import mongoose from "mongoose";
import Event, { EVENT_CATEGORIES } from "../models/Event.js";

/**
 * Migration utility to normalize legacy event category strings to canonical casing.
 *
 * Default is DRY-RUN (inspects and prints diff without modifying database).
 * Pass --apply flag to execute updates.
 */
export async function normalizeEventCategories() {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    throw new Error("MONGO_URI environment variable is required.");
  }

  const isApply = process.argv.includes("--apply");

  console.log("====================================================");
  if (isApply) {
    console.log("MODE: APPLY (database modifications will be executed)");
  } else {
    console.log("MODE: DRY-RUN (preview only - no changes will be made)");
    console.log("To apply changes, run with the --apply flag.");
  }
  console.log("====================================================");

  console.log("Connecting to database...");
  await mongoose.connect(uri);

  // Include archived events so the entire collection is normalized
  const events = await Event.find({}, null, { includeArchived: true });
  console.log(`Inspecting ${events.length} event(s)...`);

  const updates = [];

  for (const event of events) {
    const rawCategory = event.category || "";
    const canonical = EVENT_CATEGORIES.find(
      (c) => c.toLowerCase() === rawCategory.trim().toLowerCase()
    );

    if (canonical && rawCategory !== canonical) {
      updates.push({
        id: event._id,
        title: event.title,
        from: rawCategory,
        to: canonical,
      });
    }
  }

  if (updates.length === 0) {
    console.log("All event categories are already in canonical format. Nothing to do.");
  } else {
    console.log(`Found ${updates.length} event(s) with non-canonical category strings:`);
    updates.forEach((u) => {
      console.log(`  - [${u.id}] "${u.title}": "${u.from}" -> "${u.to}"`);
    });

    if (isApply) {
      console.log("\nApplying updates...");
      const bulkOps = updates.map((u) => ({
        updateOne: {
          filter: { _id: u.id },
          update: { $set: { category: u.to } },
        },
      }));

      const res = await Event.bulkWrite(bulkOps);
      console.log(`Successfully updated ${res.modifiedCount} event(s).`);
    } else {
      console.log("\nDry-run complete. Run with '--apply' to persist these changes.");
    }
  }

  console.log("====================================================");
  await mongoose.disconnect();
}

// Allow direct CLI execution
if (process.argv[1]?.endsWith("normalizeCategories.js")) {
  normalizeEventCategories()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Migration error:", err.message);
      process.exit(1);
    });
}

