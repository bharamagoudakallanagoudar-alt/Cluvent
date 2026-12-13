import mongoose from "mongoose";
import ActivityCategory from "../models/ActivityCategory.js";
import Event from "../models/Event.js";
import Registration from "../models/Registration.js";
import PointsLedger from "../models/PointsLedger.js";
import User from "../models/User.js";
import AuditLog from "../models/AuditLog.js";
import {
  creditPointsAtomically,
  summarizePointsBySource,
  adjustPointsAtomically,
  revokePointsAtomically,
  getCurrentAcademicYearRange,
} from "../services/points.service.js";

/**
 * GET /api/activity-categories
 * Public/authenticated endpoint returning active categories for event creation forms.
 */
export async function getActivityCategories(req, res, next) {
  try {
    const filter = { active: true };
    if (req.query.group !== undefined) {
      if (typeof req.query.group !== "string" || !req.query.group.trim()) {
        return res.status(400).json({ success: false, message: "Invalid query parameter format" });
      }
      filter.group = req.query.group.trim();
    }
    const categories = await ActivityCategory.find(filter).sort({ name: 1 }).lean();
    return res.status(200).json({ success: true, data: { categories } });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/admin/activity-categories
 * Admin-only endpoint returning all categories including inactive ones.
 */
export async function getAdminActivityCategories(req, res, next) {
  try {
    const categories = await ActivityCategory.find().sort({ createdAt: -1 }).lean();
    return res.status(200).json({ success: true, data: { categories } });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/admin/activity-categories
 * Admin-only: Creates a new master activity category.
 */
export async function createActivityCategory(req, res, next) {
  try {
    const { name, categoryCode, group, maxPointsPerCategory, options, description } = req.body;

    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({ success: false, message: "Category name is required" });
    }
    if (!categoryCode || typeof categoryCode !== "string" || !categoryCode.trim()) {
      return res.status(400).json({ success: false, message: "Category code is required" });
    }
    if (!group || !["college_events", "ngo_volunteering"].includes(group)) {
      return res.status(400).json({ success: false, message: "Valid group (college_events or ngo_volunteering) is required" });
    }
    if (!Array.isArray(options) || options.length === 0) {
      return res.status(400).json({ success: false, message: "At least one option is required" });
    }

    const cleanCode = categoryCode.trim().toUpperCase();
    if (!/^[A-Z0-9_]+$/.test(cleanCode)) {
      return res.status(400).json({ success: false, message: "Category code must be alphanumeric uppercase with underscores" });
    }

    const existing = await ActivityCategory.findOne({ categoryCode: cleanCode });
    if (existing) {
      return res.status(409).json({ success: false, message: `Category with code '${cleanCode}' already exists` });
    }

    const category = await ActivityCategory.create({
      name: name.trim(),
      categoryCode: cleanCode,
      group,
      maxPointsPerCategory: typeof maxPointsPerCategory === "number" ? Math.min(20, Math.max(1, maxPointsPerCategory)) : 20,
      options,
      description: typeof description === "string" ? description.trim() : "",
      createdBy: req.user.id,
    });

    await AuditLog.create({
      actorId: req.user.id,
      role: req.user.role,
      action: "create_activity_category",
      targetType: "activity_category",
      targetId: category._id,
      details: { categoryCode: cleanCode, name: category.name, group },
    });

    return res.status(201).json({ success: true, data: { category } });
  } catch (error) {
    next(error);
  }
}

/**
 * PUT /api/admin/activity-categories/:id
 * Admin-only: Updates category options, active state, or description.
 */
export async function updateActivityCategory(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid category ID" });
    }

    const category = await ActivityCategory.findById(id);
    if (!category) {
      return res.status(404).json({ success: false, message: "Activity category not found" });
    }

    const { name, maxPointsPerCategory, options, active, description } = req.body;

    if (typeof name === "string" && name.trim()) {
      category.name = name.trim();
    }
    if (typeof maxPointsPerCategory === "number" && maxPointsPerCategory >= 1 && maxPointsPerCategory <= 20) {
      category.maxPointsPerCategory = maxPointsPerCategory;
    }
    if (Array.isArray(options) && options.length > 0) {
      category.options = options;
    }
    if (typeof active === "boolean") {
      category.active = active;
    }
    if (typeof description === "string") {
      category.description = description.trim();
    }
    category.updatedBy = req.user.id;

    await category.save();

    await AuditLog.create({
      actorId: req.user.id,
      role: req.user.role,
      action: "update_activity_category",
      targetType: "activity_category",
      targetId: category._id,
      details: { categoryCode: category.categoryCode, name: category.name, active: category.active },
    });

    return res.status(200).json({ success: true, data: { category } });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/events/:id/points-roster
 * Retrieves attended attendee roster for an event without leaking email (Item 6).
 */
export async function getEventPointsRoster(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid event ID" });
    }

    const event = await Event.findById(id);
    if (!event || event.archived) {
      return res.status(404).json({ success: false, message: "Event not found" });
    }

    // Foreign club lead isolation: return identical 404 to avoid leaking existence
    if (req.user.role === "club_lead") {
      const leadClubId = req.user.clubId ? req.user.clubId.toString() : null;
      const eventClubId = event.clubId ? event.clubId.toString() : null;
      if (leadClubId !== eventClubId) {
        return res.status(404).json({ success: false, message: "Event not found" });
      }
    }

    // Fetch attended registrations only
    const registrations = await Registration.find({ eventId: id, attended: true })
      .populate("userId", "name rollNo branch year isLateralEntry")
      .lean();

    const snapshot = event.activityCategorySnapshot;
    const defaultOptionKey = snapshot?.defaultOptionKey || null;

    // Item 6: Output must NOT include email
    const roster = registrations.map((reg) => ({
      registrationId: reg._id,
      userId: reg.userId?._id || reg.userId,
      name: reg.userId?.name || "Student",
      rollNo: reg.userId?.rollNo || "",
      branch: reg.userId?.branch || "",
      year: reg.userId?.year || null,
      isLateralEntry: Boolean(reg.userId?.isLateralEntry),
      attended: reg.attended,
      role: reg.pointsRoleKey || defaultOptionKey,
    }));

    return res.status(200).json({
      success: true,
      data: {
        event: {
          _id: event._id,
          title: event.title,
          status: event.status,
          pointsStatus: event.pointsStatus,
          endTime: event.endTime,
          activityCategorySnapshot: event.activityCategorySnapshot,
        },
        roster,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PUT /api/events/:id/points-roster
 * Updates attendee roles before points confirmation. Uses event's frozen snapshot options only (Item 3).
 */
export async function updateEventPointsRoster(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid event ID" });
    }

    const event = await Event.findById(id);
    if (!event || event.archived) {
      return res.status(404).json({ success: false, message: "Event not found" });
    }

    if (req.user.role === "club_lead") {
      const leadClubId = req.user.clubId ? req.user.clubId.toString() : null;
      const eventClubId = event.clubId ? event.clubId.toString() : null;
      if (leadClubId !== eventClubId) {
        return res.status(404).json({ success: false, message: "Event not found" });
      }
    }

    if (event.pointsStatus === "credited" || event.pointsStatus === "crediting") {
      return res.status(400).json({
        success: false,
        message: "Points roster cannot be modified after confirmation has started or completed",
      });
    }

    const snapshot = event.activityCategorySnapshot;
    if (!snapshot || !Array.isArray(snapshot.options)) {
      return res.status(400).json({
        success: false,
        message: "Event does not have an activity category configured",
      });
    }

    const allowedOptionKeys = new Set(snapshot.options.map((o) => o.optionKey));

    const { roster } = req.body;
    if (!Array.isArray(roster) || roster.length === 0) {
      return res.status(400).json({ success: false, message: "roster array cannot be empty" });
    }

    const seenRegIds = new Set();
    const validatedUpdates = [];

    // Step 1: Pre-validate all items (Bug 4)
    for (const item of roster) {
      if (!item || typeof item !== "object") {
        return res.status(400).json({ success: false, message: "Roster items must be valid objects" });
      }

      // typeof string guard on registrationId
      if (typeof item.registrationId !== "string" || !item.registrationId.trim()) {
        return res.status(400).json({
          success: false,
          message: "registrationId must be a non-empty string",
        });
      }

      const regId = item.registrationId.trim();
      if (!mongoose.Types.ObjectId.isValid(regId)) {
        return res.status(400).json({
          success: false,
          message: `Invalid registration ID format: ${regId}`,
        });
      }

      // Reject duplicate registrationIds in request
      if (seenRegIds.has(regId)) {
        return res.status(400).json({
          success: false,
          message: `Duplicate registration ID in roster request: ${regId}`,
        });
      }
      seenRegIds.add(regId);

      // typeof string guard on role key
      const rawRole = item.pointsRoleKey !== undefined ? item.pointsRoleKey : item.role;
      if (typeof rawRole !== "string" || !rawRole.trim()) {
        return res.status(400).json({
          success: false,
          message: `Role key for registration ${regId} must be a non-empty string`,
        });
      }

      const cleanKey = rawRole.trim().toUpperCase();
      if (!allowedOptionKeys.has(cleanKey)) {
        return res.status(400).json({
          success: false,
          message: `Invalid role option '${cleanKey}'. Allowed options: ${[...allowedOptionKeys].join(", ")}`,
        });
      }

      validatedUpdates.push({ registrationId: regId, roleKey: cleanKey });
    }

    // Step 2: Validate that all registrations exist, belong to this event, and attended
    const regIdsArray = Array.from(seenRegIds);
    const existingAttendedRegs = await Registration.find({
      _id: { $in: regIdsArray },
      eventId: id,
      attended: true,
    });

    if (existingAttendedRegs.length !== regIdsArray.length) {
      const foundSet = new Set(existingAttendedRegs.map((r) => r._id.toString()));
      const missingId = regIdsArray.find((rId) => !foundSet.has(rId));
      return res.status(400).json({
        success: false,
        message: `Registration ${missingId} does not belong to this event or was not marked attended`,
      });
    }

    // Step 3: Apply updates atomically via bulkWrite only after 100% validation passed
    const bulkOps = validatedUpdates.map((u) => ({
      updateOne: {
        filter: { _id: u.registrationId, eventId: id, attended: true },
        update: { $set: { pointsRoleKey: u.roleKey } },
      },
    }));

    const bulkRes = await Registration.bulkWrite(bulkOps);

    await AuditLog.create({
      actorId: req.user.id || req.user._id,
      role: req.user.role,
      action: "UPDATE_POINTS_ROSTER",
      targetType: "event",
      targetId: id,
      details: {
        eventId: id,
        updatedAttendeesCount: validatedUpdates.length,
        modifiedCount: bulkRes.modifiedCount,
        rolesAssigned: [...new Set(validatedUpdates.map((u) => u.roleKey))],
      },
    });

    return res.status(200).json({
      success: true,
      message: `Roster updated successfully (${bulkRes.modifiedCount} attendee roles updated)`,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/events/:id/points/confirm
 * Atomically locks event with 5-minute lease and credits points for attended attendees (Item 1, 2, 3).
 */
export async function confirmEventPoints(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid event ID" });
    }

    const event = await Event.findById(id);
    if (!event || event.archived) {
      return res.status(404).json({ success: false, message: "Event not found" });
    }

    if (req.user.role === "club_lead") {
      const leadClubId = req.user.clubId ? req.user.clubId.toString() : null;
      const eventClubId = event.clubId ? event.clubId.toString() : null;
      if (leadClubId !== eventClubId) {
        return res.status(404).json({ success: false, message: "Event not found" });
      }
    }

    if (event.status !== "approved") {
      return res.status(400).json({ success: false, message: "Only approved events can award activity points" });
    }

    const now = new Date();
    if (new Date(event.endTime) > now) {
      return res.status(400).json({
        success: false,
        message: "Points can only be credited after the event has ended",
      });
    }

    if (event.pointsStatus === "credited") {
      return res.status(409).json({ success: false, message: "Points for this event have already been credited" });
    }

    const snapshot = event.activityCategorySnapshot;
    if (!snapshot || !snapshot.categoryCode) {
      return res.status(400).json({
        success: false,
        message: "Event does not have an activity category configured",
      });
    }

    // Bug 1: Atomic lease acquisition in a single findOneAndUpdate filter (no read-then-check, no same-actor bypass)
    const staleThreshold = new Date(now.getTime() - 5 * 60 * 1000);

    const lockedEvent = await Event.findOneAndUpdate(
      {
        _id: id,
        status: "approved",
        endTime: { $lte: now },
        $or: [
          { pointsStatus: { $in: ["pending_event_end", "ready_to_credit"] } },
          {
            pointsStatus: "crediting",
            "pointsCrediting.startedAt": { $lt: staleThreshold },
          },
        ],
      },
      {
        $set: {
          pointsStatus: "crediting",
          "pointsCrediting.startedAt": now,
          "pointsCrediting.by": req.user.id,
        },
      },
      { new: true }
    );

    if (!lockedEvent) {
      return res.status(409).json({
        success: false,
        message: "Points crediting is currently in progress or points have already been credited",
      });
    }

    // Fetch attended registrations
    const registrations = await Registration.find({ eventId: id, attended: true });

    let creditedCount = 0;
    let skippedCount = 0;
    const failedStudents = [];
    let processedInBatch = 0;

    for (const reg of registrations) {
      processedInBatch++;
      // Bug 1: Refresh the lease every 10 students so a long healthy batch run is never considered stale
      if (processedInBatch % 10 === 0) {
        await Event.updateOne(
          { _id: id, pointsStatus: "crediting" },
          { $set: { "pointsCrediting.startedAt": new Date() } }
        );
      }

      const roleKey = reg.pointsRoleKey || snapshot.defaultOptionKey;
      const option = snapshot.options?.find((o) => o.optionKey === roleKey);
      const nominalPoints = option ? option.points : snapshot.defaultPoints;

      try {
        const result = await creditPointsAtomically({
          userId: reg.userId,
          eventId: id,
          registrationId: reg._id,
          role: roleKey,
          categoryCode: snapshot.categoryCode,
          categoryGroup: snapshot.group,
          categoryMaxPoints: snapshot.categoryMaxPoints || 20,
          nominalPoints,
          actorId: req.user.id,
        });

        if (result.isDuplicate) {
          skippedCount++;
        } else {
          creditedCount++;
        }
      } catch (err) {
        if (err.isDuplicate || err.code === "DUPLICATE_CREDIT") {
          skippedCount++;
        } else {
          failedStudents.push({
            userId: reg.userId,
            registrationId: reg._id,
            reason: err.message,
          });
        }
      }
    }

    // Bug 3: Only set pointsStatus "credited" when every attended student ended with a credited ledger row
    if (failedStudents.length === 0) {
      // All attended students succeeded: mark event credited and clear lease
      await Event.findByIdAndUpdate(id, {
        $set: {
          pointsStatus: "credited",
          pointsCreditedAt: new Date(),
          pointsCreditedBy: req.user.id,
          "pointsCrediting.startedAt": null,
          "pointsCrediting.by": null,
        },
      });

      await AuditLog.create({
        actorId: req.user.id,
        role: req.user.role,
        action: "confirm_event_points",
        targetType: "event",
        targetId: id,
        details: {
          creditedCount,
          skippedCount,
          failedCount: 0,
          totalAttended: registrations.length,
          categoryCode: snapshot.categoryCode,
        },
      });

      return res.status(200).json({
        success: true,
        message: "Event activity points credited successfully",
        data: {
          creditedCount,
          skippedCount,
          failedCount: 0,
          totalAttended: registrations.length,
        },
      });
    } else {
      // Bug 3: Some students failed -> keep event in 'crediting' status without clearing lease
      await AuditLog.create({
        actorId: req.user.id,
        role: req.user.role,
        action: "confirm_event_points_partial",
        targetType: "event",
        targetId: id,
        details: {
          creditedCount,
          skippedCount,
          failedCount: failedStudents.length,
          failedStudents,
          totalAttended: registrations.length,
          categoryCode: snapshot.categoryCode,
        },
      });

      return res.status(200).json({
        success: false,
        message: "Partial points crediting: some students failed to credit. Event remains in crediting state for resumption.",
        data: {
          creditedCount,
          skippedCount,
          failedCount: failedStudents.length,
          failedStudents,
          totalAttended: registrations.length,
        },
      });
    }
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/admin/points/:id/adjust
 * Admin-only points adjustment (Item 4).
 */
export async function adjustPoints(req, res, _next) {
  try {
    const { id } = req.params;
    const { newPoints, reason } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid ledger ID" });
    }

    const updated = await adjustPointsAtomically({
      ledgerId: id,
      newPoints: Number(newPoints),
      reason,
      adminId: req.user.id,
    });

    await AuditLog.create({
      actorId: req.user.id,
      role: req.user.role,
      action: "adjust_points_ledger",
      targetType: "points_ledger",
      targetId: id,
      details: { newPoints, reason, userId: updated.userId },
    });

    return res.status(200).json({
      success: true,
      message: "Points ledger row adjusted successfully",
      data: { ledgerEntry: updated },
    });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
}

/**
 * POST /api/admin/points/:id/revoke
 * Admin-only points revocation (Item 4).
 */
export async function revokePoints(req, res, _next) {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid ledger ID" });
    }

    const revoked = await revokePointsAtomically({
      ledgerId: id,
      reason,
      adminId: req.user.id,
    });

    await AuditLog.create({
      actorId: req.user.id,
      role: req.user.role,
      action: "revoke_points_ledger",
      targetType: "points_ledger",
      targetId: id,
      details: { reason, userId: revoked.userId },
    });

    return res.status(200).json({
      success: true,
      message: "Points ledger row revoked successfully",
      data: { ledgerEntry: revoked },
    });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
}

/**
 * GET /api/me/points
 * Student points summary, category breakdown, academic year progress vs 30 pts, and ledger history (Item 7 & 10).
 */
export async function getMyPoints(req, res, next) {
  try {
    const userId = req.user.id;
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const academicYear = getCurrentAcademicYearRange(new Date());

    const ledger = await PointsLedger.find({
      userId,
      $or: [
        { status: { $in: ["credited", "adjusted"] } },
        { status: "revoked", "verification.status": "rejected" },
      ],
    })
      .populate("eventId", "title category startTime endTime activityCategorySnapshot")
      .sort({ creditedAt: -1 })
      .lean();

    const activeLedger = ledger.filter(
      (row) => row.status === "credited" || row.status === "adjusted"
    );

    const currentYearPoints = activeLedger
      .filter((row) => row.creditedAt >= academicYear.startDate && row.creditedAt <= academicYear.endDate)
      .reduce((sum, r) => sum + r.points, 0);

    const pointsVerified = activeLedger
      .filter((row) => row.verification?.status === "verified")
      .reduce((sum, r) => sum + r.points, 0);

    const pointsPendingVerification = activeLedger
      .filter((row) => !row.verification || row.verification?.status === "pending")
      .reduce((sum, r) => sum + r.points, 0);
    const sourceTallies = summarizePointsBySource(activeLedger);

    const sanitizedLedger = ledger.map((row) => {
      const { verification, ...rest } = row;
      return {
        ...rest,
        verification: {
          status: verification?.status || "pending",
          note: verification?.note ?? null,
          at: verification?.at ?? null,
        },
      };
    });

    const degreeTarget = user.isLateralEntry ? 75 : 100;

    return res.status(200).json({
      success: true,
      data: {
        pointsTotal: user.pointsTotal || 0,
        pointsVerified,
        pointsPendingVerification,
        sourceTallies,
        profileVerification: user.profileVerification || {
          status: "unverified",
          verifiedBy: null,
          verifiedAt: null,
          note: null,
        },
        degreeTarget,
        isLateralEntry: Boolean(user.isLateralEntry),
        groupTallies: {
          collegeEvents: {
            points: user.pointsCollegeEvents || 0,
            cap: 60,
          },
          ngoVolunteering: {
            points: user.pointsNgoVolunteering || 0,
            cap: 40,
          },
        },
        categoryBreakdown: user.pointsByCategory || {},
        currentAcademicYear: {
          label: academicYear.label,
          startDate: academicYear.startDate,
          endDate: academicYear.endDate,
          pointsEarned: currentYearPoints,
          annualBenchmark: 30, // Display only per Clause 14
        },
        ledger: sanitizedLedger,
      },
    });
  } catch (error) {
    next(error);
  }
}
