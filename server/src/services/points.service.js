import User from "../models/User.js";
import PointsLedger from "../models/PointsLedger.js";

/**
 * Calculates the current BMSCE Academic Year (August 1 to July 31 in IST).
 * Display only, used to track annual points progress against the 30-point benchmark.
 */
export function getCurrentAcademicYearRange(now = new Date()) {
  const istFormatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "numeric",
  });
  const parts = istFormatter.formatToParts(now);
  const yearPart = parts.find((p) => p.type === "year")?.value;
  const monthPart = parts.find((p) => p.type === "month")?.value;

  const year = parseInt(yearPart, 10);
  const month = parseInt(monthPart, 10);

  // If August (8) through December (12), academic year is YYYY to YYYY+1
  // If January (1) through July (7), academic year is YYYY-1 to YYYY
  const startYear = month >= 8 ? year : year - 1;
  const endYear = startYear + 1;

  const startDate = new Date(`${startYear}-08-01T00:00:00+05:30`);
  const endDate = new Date(`${endYear}-07-31T23:59:59.999+05:30`);

  return {
    startYear,
    endYear,
    label: `${startYear}-${endYear}`,
    startDate,
    endDate,
  };
}

/**
 * Atomically credits activity points for a student on an event with cap enforcement.
 * Follows the 3-step consistency protocol (Item 1 & 4):
 * 1. Creates a PointsLedger row with status 'pending' (unique index {userId, eventId} guards duplicates).
 * 2. Computes headroom inside a bounded retry loop and conditionally increments User points.
 * 3. On success, updates the ledger row to final points and status 'credited'. If retries fail, compensates by deleting the pending row.
 */
export async function creditPointsAtomically({
  userId,
  eventId,
  registrationId = null,
  sourceType = "attendee",
  volunteerApplicationId = null,
  hoursWorkedSnapshot = null,
  role,
  categoryCode,
  categoryGroup,
  categoryMaxPoints = 20,
  nominalPoints = 0,
  actorId,
  maxRetries = 5,
}) {
  // Step 1: Create PointsLedger row first with status "pending"
  let pendingRow;
  let isResumedPending = false;
  try {
    pendingRow = await PointsLedger.create({
      userId,
      eventId,
      registrationId,
      sourceType,
      volunteerApplicationId,
      hoursWorkedSnapshot,
      role,
      categoryCode,
      categoryGroup,
      nominalPoints,
      points: 0,
      status: "pending",
      creditedBy: actorId,
    });
  } catch (err) {
    // E11000 Duplicate key on { userId: 1, eventId: 1, sourceType: 1 }
    if (err.code === 11000) {
      const existingRow = await PointsLedger.findOne({ userId, eventId, sourceType });
      if (!existingRow) {
        throw err;
      }

      // If already finalized (credited, adjusted, revoked), skip cleanly
      if (["credited", "adjusted", "revoked"].includes(existingRow.status)) {
        return {
          isDuplicate: true,
          status: existingRow.status,
          pointsCredited: existingRow.points,
          ledgerEntry: existingRow,
        };
      }

      // If pending, continue credit flow using this existing pending row (Bug 2)
      if (existingRow.status === "pending") {
        pendingRow = existingRow;
        isResumedPending = true;
      } else {
        throw err;
      }
    } else {
      throw err;
    }
  }

  // Step 2: Retry loop with headroom calculation inside
  const catMax = categoryMaxPoints || 20;
  const groupField = categoryGroup === "college_events" ? "pointsCollegeEvents" : "pointsNgoVolunteering";
  const groupMax = categoryGroup === "college_events" ? 60 : 40;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    const user = await User.findById(userId);
    if (!user) {
      if (!isResumedPending) {
        await PointsLedger.deleteOne({ _id: pendingRow._id });
      }
      throw new Error(`Student with ID ${userId} not found`);
    }

    const degreeMax = user.isLateralEntry ? 75 : 100;
    const currentTotal = user.pointsTotal || 0;
    const currentGroup = user[groupField] || 0;
    const currentCat = (user.pointsByCategory && user.pointsByCategory[categoryCode]) || 0;

    const hDegree = Math.max(0, degreeMax - currentTotal);
    const hGroup = Math.max(0, groupMax - currentGroup);
    const hCat = Math.max(0, catMax - currentCat);

    const pointsToCredit = Math.min(nominalPoints, hDegree, hGroup, hCat);

    let cappedReason = null;
    if (pointsToCredit < nominalPoints) {
      const reasons = [];
      if (hDegree <= pointsToCredit) reasons.push(`Degree cap reached (${degreeMax} pts)`);
      if (hGroup <= pointsToCredit) reasons.push(`Group cap reached (${categoryGroup} ${groupMax} pts)`);
      if (hCat <= pointsToCredit) reasons.push(`Category cap reached (${categoryCode} ${catMax} pts)`);
      cappedReason = reasons.join("; ") || "Exceeded allowance";
    }

    // Zero-credit case: Headroom is already 0. Finalize pending row conditionally.
    if (pointsToCredit === 0) {
      const updatedLedger = await PointsLedger.findOneAndUpdate(
        { _id: pendingRow._id, status: "pending" },
        {
          $set: {
            points: 0,
            status: "credited",
            isCapped: true,
            cappedReason: cappedReason || `Exceeds Category cap (0 pts remaining)`,
          },
        },
        { new: true }
      );

      if (!updatedLedger) {
        // Another concurrent worker finalized it
        const current = await PointsLedger.findById(pendingRow._id);
        return {
          isDuplicate: true,
          status: current?.status,
          pointsCredited: current?.points || 0,
          ledgerEntry: current,
        };
      }

      return {
        pointsCredited: 0,
        isCapped: true,
        cappedReason: cappedReason || `Exceeds Category cap (0 pts remaining)`,
        ledgerEntry: updatedLedger,
      };
    }

    // Conditional atomic increment on User using $expr and $ifNull for missing-field defense
    const updatedUser = await User.findOneAndUpdate(
      {
        _id: userId,
        $expr: {
          $and: [
            { $lte: [{ $ifNull: ["$pointsTotal", 0] }, degreeMax - pointsToCredit] },
            { $lte: [{ $ifNull: [`$${groupField}`, 0] }, groupMax - pointsToCredit] },
            { $lte: [{ $ifNull: [`$pointsByCategory.${categoryCode}`, 0] }, catMax - pointsToCredit] },
          ],
        },
      },
      {
        $inc: {
          pointsTotal: pointsToCredit,
          [groupField]: pointsToCredit,
          [`pointsByCategory.${categoryCode}`]: pointsToCredit,
        },
      },
      { new: true }
    );

    if (updatedUser) {
      // Step 3: Success on User! Conditionally finalize the pending ledger row from "pending" to "credited"
      const updatedLedger = await PointsLedger.findOneAndUpdate(
        { _id: pendingRow._id, status: "pending" },
        {
          $set: {
            points: pointsToCredit,
            status: "credited",
            isCapped: pointsToCredit < nominalPoints,
            cappedReason,
          },
        },
        { new: true }
      );

      if (!updatedLedger) {
        // Concurrency defense: Another runner finalized this pending row while we were incrementing User.
        // Immediately rollback our User increment so the student is NEVER double-credited:
        await User.findByIdAndUpdate(userId, {
          $inc: {
            pointsTotal: -pointsToCredit,
            [groupField]: -pointsToCredit,
            [`pointsByCategory.${categoryCode}`]: -pointsToCredit,
          },
        });
        const current = await PointsLedger.findById(pendingRow._id);
        return {
          isDuplicate: true,
          status: current?.status,
          pointsCredited: current?.points || 0,
          ledgerEntry: current,
        };
      }

      return {
        pointsCredited: pointsToCredit,
        isCapped: pointsToCredit < nominalPoints,
        cappedReason,
        ledgerEntry: updatedLedger,
      };
    }

    // If updatedUser is null, headroom shrunk between calculation and query; retry.
  }

  // If retries exhausted without succeeding:
  if (!isResumedPending) {
    await PointsLedger.deleteOne({ _id: pendingRow._id });
  }
  throw new Error("Unable to credit points due to concurrent cap contention; please retry.");
}

/** Summarizes active points by source without changing the published total semantics. */
export function summarizePointsBySource(ledgerRows = []) {
  const summary = {
    attendee: { total: 0, verified: 0, pending: 0 },
    volunteer: { total: 0, verified: 0, pending: 0 },
  };

  for (const row of ledgerRows) {
    if (!["credited", "adjusted"].includes(row.status)) continue;
    const source = row.sourceType === "volunteer" ? "volunteer" : "attendee";
    const points = Number(row.points) || 0;
    summary[source].total += points;
    if (row.verification?.status === "verified") {
      summary[source].verified += points;
    } else {
      summary[source].pending += points;
    }
  }

  return summary;
}

/**
 * Admin adjustment of an existing PointsLedger row (Item 4).
 * Re-evaluates caps conditionally for upward adjustments and guards zero floor for downward adjustments.
 */
export async function adjustPointsAtomically({ ledgerId, newPoints, reason, adminId }) {
  if (typeof newPoints !== "number" || newPoints < 0 || newPoints > 20) {
    throw new Error("New points must be a number between 0 and 20");
  }
  if (!reason || typeof reason !== "string" || reason.trim().length < 5) {
    throw new Error("Adjustment reason is required (minimum 5 characters)");
  }

  const ledgerRow = await PointsLedger.findById(ledgerId);
  if (!ledgerRow) throw new Error("Points ledger row not found");

  if (ledgerRow.status === "revoked") {
    throw new Error("Cannot adjust a revoked points ledger row");
  }

  const oldPoints = ledgerRow.points;
  const delta = newPoints - oldPoints;
  if (delta === 0) return ledgerRow;

  const user = await User.findById(ledgerRow.userId);
  if (!user) throw new Error("Student not found");

  const groupField = ledgerRow.categoryGroup === "college_events" ? "pointsCollegeEvents" : "pointsNgoVolunteering";

  if (delta < 0) {
    // Downward adjustment: Ensure totals never fall below 0
    const absDelta = Math.abs(delta);
    const updatedUser = await User.findOneAndUpdate(
      {
        _id: user._id,
        $expr: {
          $and: [
            { $gte: [{ $ifNull: ["$pointsTotal", 0] }, absDelta] },
            { $gte: [{ $ifNull: [`$${groupField}`, 0] }, absDelta] },
            { $gte: [{ $ifNull: [`$pointsByCategory.${ledgerRow.categoryCode}`, 0] }, absDelta] },
          ],
        },
      },
      {
        $inc: {
          pointsTotal: delta,
          [groupField]: delta,
          [`pointsByCategory.${ledgerRow.categoryCode}`]: delta,
        },
      },
      { new: true }
    );

    if (!updatedUser) {
      throw new Error("Cannot reduce points below zero");
    }
  } else {
    // Upward adjustment: Check degree, group, and category caps
    const degreeMax = user.isLateralEntry ? 75 : 100;
    const groupMax = ledgerRow.categoryGroup === "college_events" ? 60 : 40;
    const catMax = 20;

    const updatedUser = await User.findOneAndUpdate(
      {
        _id: user._id,
        $expr: {
          $and: [
            { $lte: [{ $ifNull: ["$pointsTotal", 0] }, degreeMax - delta] },
            { $lte: [{ $ifNull: [`$${groupField}`, 0] }, groupMax - delta] },
            { $lte: [{ $ifNull: [`$pointsByCategory.${ledgerRow.categoryCode}`, 0] }, catMax - delta] },
          ],
        },
      },
      {
        $inc: {
          pointsTotal: delta,
          [groupField]: delta,
          [`pointsByCategory.${ledgerRow.categoryCode}`]: delta,
        },
      },
      { new: true }
    );

    if (!updatedUser) {
      throw new Error("Upward adjustment would exceed student's degree, group, or category cap");
    }
  }

  ledgerRow.points = newPoints;
  ledgerRow.status = "adjusted";
  ledgerRow.adjustedBy = adminId;
  ledgerRow.adjustmentReason = reason.trim();
  await ledgerRow.save();

  return ledgerRow;
}

/**
 * Admin revocation of an existing PointsLedger row (Item 4).
 * Reverts points to 0 with zero floor guard.
 */
export async function revokePointsAtomically({ ledgerId, reason, adminId }) {
  if (!reason || typeof reason !== "string" || reason.trim().length < 5) {
    throw new Error("Revocation reason is required (minimum 5 characters)");
  }

  const ledgerRow = await PointsLedger.findById(ledgerId);
  if (!ledgerRow) throw new Error("Points ledger row not found");

  if (ledgerRow.status === "revoked") {
    throw new Error("Points ledger row is already revoked");
  }

  const pointsToRevert = ledgerRow.points;
  const user = await User.findById(ledgerRow.userId);
  if (!user) throw new Error("Student not found");

  if (pointsToRevert > 0) {
    const groupField = ledgerRow.categoryGroup === "college_events" ? "pointsCollegeEvents" : "pointsNgoVolunteering";

    const updatedUser = await User.findOneAndUpdate(
      {
        _id: user._id,
        $expr: {
          $and: [
            { $gte: [{ $ifNull: ["$pointsTotal", 0] }, pointsToRevert] },
            { $gte: [{ $ifNull: [`$${groupField}`, 0] }, pointsToRevert] },
            { $gte: [{ $ifNull: [`$pointsByCategory.${ledgerRow.categoryCode}`, 0] }, pointsToRevert] },
          ],
        },
      },
      {
        $inc: {
          pointsTotal: -pointsToRevert,
          [groupField]: -pointsToRevert,
          [`pointsByCategory.${ledgerRow.categoryCode}`]: -pointsToRevert,
        },
      },
      { new: true }
    );

    if (!updatedUser) {
      throw new Error("Cannot revoke points: user points total would fall below zero");
    }
  }

  ledgerRow.points = 0;
  ledgerRow.status = "revoked";
  ledgerRow.adjustedBy = adminId;
  ledgerRow.adjustmentReason = reason.trim();
  await ledgerRow.save();

  return ledgerRow;
}

