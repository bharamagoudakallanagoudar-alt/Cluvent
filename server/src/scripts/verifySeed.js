import "dotenv/config";
import mongoose from "mongoose";
import bcrypt from "bcrypt";
import { runSeed } from "./seed.js";
import User from "../models/User.js";
import Club from "../models/Club.js";
import Venue from "../models/Venue.js";

/**
 * Verification script for seed script idempotency and relations.
 * Strictly operates on `cluvent_test` database, NEVER on main database.
 */
export async function verifySeedIdempotence() {
  const mainUri = process.env.MONGO_URI;
  if (!mainUri) {
    throw new Error("MONGO_URI is required for test connection.");
  }

  // Derive separate test database URI
  let testUri = process.env.TEST_MONGO_URI;
  if (!testUri) {
    if (mainUri.includes("/cluvent")) {
      testUri = mainUri.replace(/\/cluvent(\?|$)/, "/cluvent_test$1");
    } else {
      testUri = mainUri.replace(/\/?(\?|$)/, "/cluvent_test$1");
    }
  }

  console.log("Connecting to TEST database (cluvent_test)...");
  await mongoose.connect(testUri);

  // Safety Assertion: ensure we are NEVER on the main database
  const currentDb = mongoose.connection.name;
  if (currentDb === "cluvent" || !currentDb.includes("test")) {
    await mongoose.disconnect();
    throw new Error(`CRITICAL SAFETY ABORT: Connected to '${currentDb}'. Tests must only run on cluvent_test!`);
  }
  console.log(`Verified safety: executing on test database '${currentDb}'.`);

  // Clean test database for controlled test run
  await mongoose.connection.dropDatabase();
  console.log("Reset test database cleanly.");

  // --- PASS 1: First seed run ---
  console.log("\nExecuting Seed Pass 1...");
  const pass1 = await runSeed({ log: false, mongoUri: testUri });

  // Assertions for Pass 1
  if (
    pass1.summary.venues.created !== 5 ||
    pass1.summary.clubs.created !== 5 ||
    pass1.summary.admin.created !== 1 ||
    pass1.summary.clubLeads.created !== 2 ||
    pass1.summary.students.created !== 10
  ) {
    throw new Error(`Pass 1 Assertion Failed: Unexpected created counts ${JSON.stringify(pass1.summary)}`);
  }

  const userCount1 = await User.countDocuments();
  const venueCount1 = await Venue.countDocuments();
  const clubCount1 = await Club.countDocuments();

  if (userCount1 !== 13 || venueCount1 !== 5 || clubCount1 !== 5) {
    throw new Error(`Pass 1 DB Counts Failed: users=${userCount1}, venues=${venueCount1}, clubs=${clubCount1}`);
  }
  console.log("Pass 1 assertions passed (5 venues, 5 clubs, 13 users created).");

  // Save the admin's original passwordHash to verify it is NOT modified in Pass 2
  const adminBeforePass2 = await User.findOne({ role: "admin" });
  const adminOriginalHash = adminBeforePass2.passwordHash;

  // --- PASS 2: Second seed run (Idempotence test) ---
  console.log("\nExecuting Seed Pass 2 (Idempotency check)...");
  const pass2 = await runSeed({ log: false, mongoUri: testUri });

  // Assertions for Pass 2: exactly 0 created, all 23 existed
  const totalCreatedPass2 =
    pass2.summary.venues.created +
    pass2.summary.clubs.created +
    pass2.summary.admin.created +
    pass2.summary.clubLeads.created +
    pass2.summary.students.created;

  if (totalCreatedPass2 !== 0) {
    throw new Error(`Pass 2 Failed: Expected 0 new items created, but got ${totalCreatedPass2}`);
  }

  const userCount2 = await User.countDocuments();
  const venueCount2 = await Venue.countDocuments();
  const clubCount2 = await Club.countDocuments();

  if (userCount2 !== 13 || venueCount2 !== 5 || clubCount2 !== 5) {
    throw new Error(
      `Pass 2 Count Drift Failed: Counts changed! users=${userCount2} (was ${userCount1}), venues=${venueCount2}, clubs=${clubCount2}`
    );
  }
  console.log("Pass 2 assertions passed (0 items created, counts 100% stable).");

  // Verify $setOnInsert protection: existing passwordHash was NOT modified
  const adminAfterPass2 = await User.findOne({ role: "admin" });
  if (adminAfterPass2.passwordHash !== adminOriginalHash) {
    throw new Error("Security Failure: Existing passwordHash was modified during re-seed!");
  }
  const isPasswordValid = await bcrypt.compare(process.env.SEED_PASSWORD, adminAfterPass2.passwordHash);
  if (!isPasswordValid) {
    throw new Error("Password verification failed for admin user.");
  }
  console.log("Password hash integrity verified ($setOnInsert preserved existing hash).");

  // Verify bidirectional relationships
  const protocolClub = await Club.findOne({ name: "Protocol Club" });
  const protocolLead = await User.findOne({ email: `lead.protocol@${process.env.ALLOWED_EMAIL_DOMAIN}` });

  if (!protocolClub.leadId || !protocolClub.leadId.equals(protocolLead._id)) {
    throw new Error("Relationship mismatch: Protocol Club leadId does not match Protocol Lead User _id.");
  }
  if (!protocolLead.clubId || !protocolLead.clubId.equals(protocolClub._id)) {
    throw new Error("Relationship mismatch: Protocol Lead clubId does not match Protocol Club _id.");
  }
  console.log("Bidirectional Club <-> Club Lead relationships verified.");

  // Clean test database after verification
  await mongoose.connection.dropDatabase();
  console.log("Cleaned up test database.");

  await mongoose.disconnect();
  console.log("\n==========================================");
  console.log("🎉 ALL SEED VERIFICATION CHECKS PASSED!");
  console.log("==========================================\n");
  return true;
}

// Standalone execution
const isMain = process.argv[1] && process.argv[1].endsWith("verifySeed.js");
if (isMain) {
  verifySeedIdempotence()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("❌ Verification failed:", err.message);
      process.exit(1);
    });
}

