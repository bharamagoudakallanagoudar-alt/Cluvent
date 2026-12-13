import "dotenv/config";
import mongoose from "mongoose";
import User from "../models/User.js";
import PointsLedger from "../models/PointsLedger.js";

/**
 * Reconciliation script:
 * Recomputes student point totals from PointsLedger and checks against User fields.
 *
 * NOTE: Leftover 'pending' rows represent incomplete transactions and are NOT counted.
 * They are reported as orphaned in-flight rows.
 */
export async function runReconcilePointsTotals(options = {}) {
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
  logger(`ACTION: RECONCILE POINTS TOTALS (${isApply ? "LIVE SYNC" : "DRY-RUN"})`);
  if (!isApply) {
    logger("Mode: DRY-RUN (Preview only - no changes will be made).");
    logger("Pass '--apply' to sync user point balances with the ledger.");
  }
  logger("====================================================");

  // 1. Report leftover pending rows (Item 1)
  const pendingRows = await PointsLedger.find({ status: "pending" });
  if (pendingRows.length > 0) {
    logger(`\n⚠️  [NOTICE] Found ${pendingRows.length} leftover 'pending' ledger row(s) (not counted):`);
    pendingRows.forEach((r) => {
      logger(`   - [${r._id}] User: ${r.userId} | Event: ${r.eventId} | CreatedAt: ${r.createdAt}`);
    });
  } else {
    logger("\nZero pending ledger rows found.");
  }

  // 2. Aggregate active credited and adjusted ledger rows
  const aggregated = await PointsLedger.aggregate([
    { $match: { status: { $in: ["credited", "adjusted"] }, points: { $gt: 0 } } },
    {
      $group: {
        _id: "$userId",
        totalPoints: { $sum: "$points" },
        collegePoints: {
          $sum: {
            $cond: [{ $eq: ["$categoryGroup", "college_events"] }, "$points", 0],
          },
        },
        ngoPoints: {
          $sum: {
            $cond: [{ $eq: ["$categoryGroup", "ngo_volunteering"] }, "$points", 0],
          },
        },
        categoryRows: {
          $push: {
            categoryCode: "$categoryCode",
            points: "$points",
          },
        },
        attendeePoints: {
          $sum: {
            $cond: [{ $eq: [{ $ifNull: ["$sourceType", "attendee"] }, "attendee"] }, "$points", 0],
          },
        },
        volunteerPoints: {
          $sum: {
            $cond: [{ $eq: ["$sourceType", "volunteer"] }, "$points", 0],
          },
        },
      },
    },
  ]);

  const userMap = new Map();
  for (const entry of aggregated) {
    const categoryTotals = {};
    for (const row of entry.categoryRows) {
      categoryTotals[row.categoryCode] = (categoryTotals[row.categoryCode] || 0) + row.points;
    }
    userMap.set(entry._id.toString(), {
      totalPoints: entry.totalPoints,
      collegePoints: entry.collegePoints,
      ngoPoints: entry.ngoPoints,
      categoryTotals,
      sourceTotals: {
        attendee: entry.attendeePoints,
        volunteer: entry.volunteerPoints,
      },
    });
  }

  // 3. Scan all students in DB and compare with aggregated totals
  const allStudents = await User.find({ role: "student" });
  const discrepancies = [];

  for (const student of allStudents) {
    const sId = student._id.toString();
    const ledgerData = userMap.get(sId) || {
      totalPoints: 0,
      collegePoints: 0,
      ngoPoints: 0,
      categoryTotals: {},
      sourceTotals: { attendee: 0, volunteer: 0 },
    };

    const currentTotal = student.pointsTotal || 0;
    const currentCollege = student.pointsCollegeEvents || 0;
    const currentNgo = student.pointsNgoVolunteering || 0;
    const currentByCategory = student.pointsByCategory || {};

    const hasTotalMismatch = currentTotal !== ledgerData.totalPoints;
    const hasCollegeMismatch = currentCollege !== ledgerData.collegePoints;
    const hasNgoMismatch = currentNgo !== ledgerData.ngoPoints;

    let hasCategoryMismatch = false;
    const allCatKeys = new Set([
      ...Object.keys(currentByCategory),
      ...Object.keys(ledgerData.categoryTotals),
    ]);
    for (const k of allCatKeys) {
      if ((currentByCategory[k] || 0) !== (ledgerData.categoryTotals[k] || 0)) {
        hasCategoryMismatch = true;
        break;
      }
    }

    if (hasTotalMismatch || hasCollegeMismatch || hasNgoMismatch || hasCategoryMismatch) {
      discrepancies.push({
        userId: student._id,
        email: student.email,
        current: {
          total: currentTotal,
          college: currentCollege,
          ngo: currentNgo,
          byCategory: currentByCategory,
        },
        expected: {
          total: ledgerData.totalPoints,
          college: ledgerData.collegePoints,
          ngo: ledgerData.ngoPoints,
          byCategory: ledgerData.categoryTotals,
          sourceTotals: ledgerData.sourceTotals,
        },
      });
    }
  }

  logger(`\nReconciliation scan complete: scanned ${allStudents.length} student(s).`);
  logger(`Found ${discrepancies.length} discrepancy record(s).`);

  if (discrepancies.length > 0) {
    discrepancies.forEach((d) => {
      logger(`\n  User: ${d.email} [${d.userId}]`);
      logger(`    Total: Current=${d.current.total} | Expected=${d.expected.total}`);
      logger(`    College: Current=${d.current.college} | Expected=${d.expected.college}`);
      logger(`    NGO: Current=${d.current.ngo} | Expected=${d.expected.ngo}`);
      logger(`    Sources: Attendee=${d.expected.sourceTotals.attendee} | Volunteer=${d.expected.sourceTotals.volunteer}`);
    });
  }

  if (isApply && discrepancies.length > 0) {
    logger("\nApplying reconciliation updates to User documents...");
    let syncedCount = 0;
    for (const d of discrepancies) {
      await User.findByIdAndUpdate(d.userId, {
        $set: {
          pointsTotal: d.expected.total,
          pointsCollegeEvents: d.expected.college,
          pointsNgoVolunteering: d.expected.ngo,
          pointsByCategory: d.expected.byCategory,
        },
      });
      syncedCount++;
    }
    logger(`Successfully synced ${syncedCount} user record(s).`);
    if (shouldDisconnect) await mongoose.disconnect();
    return { discrepanciesCount: discrepancies.length, discrepancies, syncedCount, applied: true };
  } else {
    logger(`\n${isApply ? "Zero discrepancies to fix." : "Dry-run complete."}`);
    if (shouldDisconnect) await mongoose.disconnect();
    return { discrepanciesCount: discrepancies.length, discrepancies, syncedCount: 0, applied: false };
  }
}

export { runReconcilePointsTotals as reconcilePointsTotals };

// Allow direct CLI execution
if (process.argv[1]?.endsWith("reconcilePointsTotals.js")) {
  const isApply = process.argv.includes("--apply");

  runReconcilePointsTotals({ isApply })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("\n[Reconcile Points Totals Error]:", err.message);
      process.exit(1);
    });
}
