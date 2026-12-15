import "dotenv/config";
import mongoose from "mongoose";
import User from "../models/User.js";
import ProctorAssignment from "../models/ProctorAssignment.js";
import AuditLog from "../models/AuditLog.js";
import { getAllowedEmailDomain } from "../controllers/auth.controller.js";
import { ALLOWED_BRANCHES, ALLOWED_SECTIONS, validateBranch } from "../constants/academic.js";
import { checkAssignmentOverlaps } from "../utils/proctorScope.js";

/**
 * Parses CLI arguments into an options object.
 * Supports --key=value and --key value formats.
 */
export function parseArgs(argv = process.argv.slice(2)) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith("--")) {
      const eqIdx = arg.indexOf("=");
      if (eqIdx !== -1) {
        const key = arg.slice(2, eqIdx);
        const value = arg.slice(eqIdx + 1);
        args[key] = value;
      } else {
        const key = arg.slice(2);
        const nextArg = argv[i + 1];
        if (nextArg && !nextArg.startsWith("--")) {
          args[key] = nextArg;
          i++;
        } else {
          args[key] = true;
        }
      }
    }
  }
  return args;
}

/**
 * CLI script to create a proctor and their academic assignment.
 * Defaults to DRY RUN. Only writes with --apply --db=<database name>.
 */
export async function runCreateProctor(options = {}) {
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
  const connectedDbName =
    mongoose.connection.name || mongoose.connection.db?.databaseName || "unknown_db";

  logger("====================================================");
  logger(`ACTION: CREATE PROCTOR (${isApply ? "LIVE WRITE" : "DRY-RUN"})`);
  logger(`Database: ${connectedDbName}`);
  if (!isApply) {
    logger("Mode: DRY-RUN (Preview only - no changes will be made).");
    logger(`To write changes, pass: --apply --db=${connectedDbName}`);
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
      throw new Error(
        `Database name mismatch: provided '--db=${targetDbName}', but connected to '${connectedDbName}'.`
      );
    }
  }

  const name = options.name ? String(options.name).trim() : "";
  const email = options.email ? String(options.email).trim().toLowerCase() : "";
  const branchInput = options.branch ? String(options.branch).trim() : "";
  const batchInput = options.batch ? String(options.batch).trim() : "";
  const sectionsInput = options.sections;

  if (!name) {
    if (shouldDisconnect) await mongoose.disconnect();
    throw new Error("--name is required (e.g. --name=\"Dr. Alan Turing\")");
  }

  if (!email) {
    if (shouldDisconnect) await mongoose.disconnect();
    throw new Error("--email is required (e.g. --email=\"proctor@bmsce.ac.in\")");
  }

  const allowedDomain = getAllowedEmailDomain();
  const parts = email.split("@");
  if (parts.length < 2 || parts[parts.length - 1] !== allowedDomain) {
    if (shouldDisconnect) await mongoose.disconnect();
    throw new Error(`Email must belong to the college domain (@${allowedDomain})`);
  }

  const localPart = parts.slice(0, -1).join("@");
  if (localPart.includes("+")) {
    if (shouldDisconnect) await mongoose.disconnect();
    throw new Error("Plus-addressing is not permitted for proctor accounts");
  }

  const existingUser = await User.findOne({ email });
  if (existingUser) {
    if (shouldDisconnect) await mongoose.disconnect();
    throw new Error(`A user with email '${email}' already exists.`);
  }

  const canonicalBranch = validateBranch(branchInput);
  if (!canonicalBranch) {
    if (shouldDisconnect) await mongoose.disconnect();
    throw new Error(`Invalid branch '${branchInput}'. Allowed: ${ALLOWED_BRANCHES.join(", ")}`);
  }

  if (!/^\d{2}$/.test(batchInput)) {
    if (shouldDisconnect) await mongoose.disconnect();
    throw new Error(`Invalid batch '${batchInput}'. Batch must be a 2-digit code (e.g. '23')`);
  }

  let sectionsList = [];
  if (Array.isArray(sectionsInput)) {
    sectionsList = sectionsInput.map((s) => String(s).trim().toUpperCase());
  } else if (typeof sectionsInput === "string") {
    sectionsList = sectionsInput
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
  }

  if (sectionsList.length === 0) {
    if (shouldDisconnect) await mongoose.disconnect();
    throw new Error("--sections is required (e.g. --sections=A,B,C)");
  }

  for (const sec of sectionsList) {
    if (!ALLOWED_SECTIONS.includes(sec)) {
      if (shouldDisconnect) await mongoose.disconnect();
      throw new Error(`Invalid section '${sec}'. Allowed: ${ALLOWED_SECTIONS.join(", ")}`);
    }
  }

  const uniqueSections = [...new Set(sectionsList)];
  const candidateAssignment = {
    branch: canonicalBranch,
    batch: batchInput,
    sections: uniqueSections,
  };

  const activeAssignments = await ProctorAssignment.find({ active: true }).lean();
  const overlapCheck = checkAssignmentOverlaps([candidateAssignment], activeAssignments);
  if (overlapCheck.hasOverlap) {
    if (shouldDisconnect) await mongoose.disconnect();
    throw new Error(overlapCheck.message || "Assignment overlap detected");
  }

  logger("Validation passed:");
  logger(`  Name:     ${name}`);
  logger(`  Email:    ${email}`);
  logger(`  Branch:   ${canonicalBranch}`);
  logger(`  Batch:    ${batchInput}`);
  logger(`  Sections: [${uniqueSections.join(", ")}]`);

  if (!isApply) {
    logger("\n[DRY-RUN] No changes were made to the database.");
    logger(`To write this proctor, re-run with: --apply --db=${connectedDbName}`);
    if (shouldDisconnect) await mongoose.disconnect();
    return {
      isDryRun: true,
      data: { name, email, branch: canonicalBranch, batch: batchInput, sections: uniqueSections },
    };
  }

  // Proctor creation must have an existing admin to attribute the sensitive action to.
  const adminUser = await User.findOne({ role: "admin" }).lean();
  if (!adminUser) {
    if (shouldDisconnect) await mongoose.disconnect();
    throw new Error("Cannot create a proctor without an existing admin account.");
  }
  const createdById = adminUser._id;

  const proctor = await User.create({
    name,
    email,
    role: "proctor",
    accountStatus: "active",
    passwordHash: null,
    googleSub: null,
    approvedBy: createdById,
    approvedAt: new Date(),
  });

  let assignmentDoc;
  try {
    assignmentDoc = await ProctorAssignment.create({
      proctorId: proctor._id,
      branch: canonicalBranch,
      batch: batchInput,
      sections: uniqueSections,
      active: true,
      createdBy: createdById,
    });
  } catch (err) {
    await User.findByIdAndDelete(proctor._id);
    if (shouldDisconnect) await mongoose.disconnect();
    if (err.code === 11000) {
      throw new Error("Assignment overlap: a section is already actively assigned to another proctor");
    }
    throw err;
  }

  await AuditLog.create({
    actorId: createdById,
    role: "admin",
    action: "CREATE_PROCTOR",
    targetType: "user",
    targetId: proctor._id,
    details: {
      proctorId: proctor._id,
      email,
      source: "cli_create_proctor",
    },
  });

  logger(`\nSUCCESS: Proctor created with ID ${proctor._id}`);
  logger(`Assignment created with ID ${assignmentDoc._id}`);

  if (shouldDisconnect) await mongoose.disconnect();
  return {
    isDryRun: false,
    proctor,
    assignment: assignmentDoc,
  };
}

// Execute when invoked directly
if (process.argv[1] && process.argv[1].endsWith("createProctor.js")) {
  const cliArgs = parseArgs();
  runCreateProctor(cliArgs)
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(`ERROR: ${err.message}`);
      process.exit(1);
    });
}
