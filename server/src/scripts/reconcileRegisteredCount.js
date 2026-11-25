import "dotenv/config";
import mongoose from "mongoose";
import Event from "../models/Event.js";
import Registration from "../models/Registration.js";

/**
 * Statuses that actively hold an event seat in registeredCount.
 * Per UPDATES.md Section 5:
 * - "registered": student has an active confirmed seat.
 * - "offered": student has been offered a seat during waitlist promotion; seat is held until accepted, declined, or expired.
 *
 * Statuses that do NOT hold a seat:
 * - "waitlisted": queued in waitlist, not yet offered a seat.
 * - "offer_expired": promotional offer expired, seat released.
 * - "withdrawn": student withdrew from queue/event, seat released.
 * - "cancelled": registration cancelled, seat released.
 */
export const SEAT_HOLDING_STATUSES = ["registered", "offered"];
export const NON_SEAT_STATUSES = ["waitlisted", "offer_expired", "withdrawn", "cancelled"];

/**
 * Reconcile script for Event.registeredCount.
 * Compares stored counter with ground truth active registrations.
 *
 * @param {Object} options
 * @param {boolean} [options.isApply=false] - Whether to apply fixes
 * @param {string} [options.dbName] - Required when isApply is true; must match connected DB name
 * @param {string} [options.mongoUri] - Optional explicit connection URI (in tests)
 * @param {boolean} [options.log=true] - Whether to output logs
 */
export async function runReconcileRegisteredCount(options = {}) {
  const isApply = Boolean(options.isApply || options.apply);
  const targetDbName = options.db || options.dbName || null;
  const mongoUri = options.mongoUri || process.env.MONGO_URI;
  const log = options.log !== false;

  const logger = (...args) => {
    if (log) console.log(...args);
  };

  const shouldDisconnect = mongoose.connection.readyState === 0;
  if (mongoose.connection.readyState === 0) {
    if (!mongoUri) {
      throw new Error("MONGO_URI environment variable is required.");
    }
    await mongoose.connect(mongoUri);
  }

  // Extract database name only - NEVER print or log the full URI
  const connectedDbName = mongoose.connection.name || mongoose.connection.db?.databaseName || "unknown_db";

  logger("====================================================");
  logger(`ACTION: RECONCILE REGISTERED COUNTS (${isApply ? "LIVE SYNC" : "DRY-RUN"})`);
  logger(`Database: ${connectedDbName}`);
  logger(`Seat-holding statuses counted: [${SEAT_HOLDING_STATUSES.join(", ")}]`);
  if (!isApply) {
    logger("Mode: DRY-RUN (Preview only - no changes will be made).");
    logger(`To apply fixes, pass: --apply --db=${connectedDbName}`);
  }
  logger("====================================================");

  // Safety guard: --apply requires an explicit matching --db=<name> argument
  if (isApply) {
    if (!targetDbName) {
      if (shouldDisconnect) await mongoose.disconnect();
      throw new Error("--apply requires an explicit --db=<name> argument matching the connected database.");
    }
    if (targetDbName !== connectedDbName) {
      if (shouldDisconnect) await mongoose.disconnect();
      throw new Error(`Database name mismatch: provided '--db=${targetDbName}', but connected to '${connectedDbName}'.`);
    }
  }

  // Query non-archived events
  const events = await Event.find({ archived: { $ne: true } }).lean();
  const mismatches = [];
  const skippedEvents = [];
  let fixedCount = 0;

  for (const event of events) {
    const stored = typeof event.registeredCount === "number" ? event.registeredCount : 0;
    const actual = await Registration.countDocuments({
      eventId: event._id,
      status: { $in: SEAT_HOLDING_STATUSES },
    });

    if (stored !== actual) {
      mismatches.push({
        eventId: event._id.toString(),
        title: event.title,
        stored,
        actual,
      });

      if (isApply) {
        // Guarded atomic update: only update if registeredCount still matches the value read
        const updateResult = await Event.findOneAndUpdate(
          { _id: event._id, registeredCount: stored },
          { $set: { registeredCount: actual } },
          { new: true }
        );

        if (!updateResult) {
          skippedEvents.push({
            eventId: event._id.toString(),
            title: event.title,
            reason: "changed during run, re-run",
          });
          logger(`⚠️  [SKIPPED] "${event.title}" [${event._id}]: counter changed during run, re-run.`);
        } else {
          fixedCount++;
          logger(`✅ [FIXED] "${event.title}" [${event._id}]: updated registeredCount ${stored} -> ${actual}.`);
        }
      }
    }
  }

  // Report results
  if (mismatches.length === 0) {
    logger("\n✨ All event registeredCounts match active registration documents. Zero mismatches found.");
  } else {
    logger(`\nFound ${mismatches.length} event(s) with registeredCount discrepancies:`);
    mismatches.forEach((m) => {
      logger(`  - [${m.eventId}] "${m.title}": stored=${m.stored} | actual=${m.actual}`);
    });
  }

  if (isApply) {
    logger(`\nReconciliation Summary: ${fixedCount} fixed, ${skippedEvents.length} skipped.`);
  } else {
    logger(`\nDry-run complete. Discrepancies reported: ${mismatches.length}. No changes made.`);
  }

  if (shouldDisconnect) {
    await mongoose.disconnect();
  }

  return {
    dbName: connectedDbName,
    totalChecked: events.length,
    discrepanciesCount: mismatches.length,
    fixedCount,
    skippedCount: skippedEvents.length,
    mismatches,
    skippedEvents,
    isApply,
  };
}

export { runReconcileRegisteredCount as reconcileRegisteredCount };

// CLI Execution Entry Point
if (process.argv[1]?.endsWith("reconcileRegisteredCount.js")) {
  const args = process.argv.slice(2);
  const isApply = args.includes("--apply");

  let dbName = null;
  const dbArg = args.find((a) => a.startsWith("--db="));
  if (dbArg) {
    dbName = dbArg.split("=")[1];
  } else {
    const dbIndex = args.indexOf("--db");
    if (dbIndex !== -1 && args[dbIndex + 1]) {
      dbName = args[dbIndex + 1];
    }
  }

  runReconcileRegisteredCount({ isApply, dbName })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("\n[Reconcile Registered Count Error]:", err.message);
      process.exit(1);
    });
}
