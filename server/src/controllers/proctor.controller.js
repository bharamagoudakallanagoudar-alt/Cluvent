import mongoose from "mongoose";
import User from "../models/User.js";
import PointsLedger from "../models/PointsLedger.js";
import Registration from "../models/Registration.js";
import Certificate from "../models/Certificate.js";
import ProctorAssignment from "../models/ProctorAssignment.js";
import AuditLog from "../models/AuditLog.js";
import {
  buildProctorStudentMongoFilter,
  isStudentAssignedToProctor,
} from "../utils/proctorScope.js";
import { revokePointsAtomically } from "../services/points.service.js";
import { ALLOWED_SECTIONS } from "../constants/academic.js";

/**
 * Whitelist serializer for student data presented to proctors.
 * Requirement 6: Never leak googleSub, passwordHash, tokens, lockout fields, or internal flags.
 */
export function serializeProctorStudent(student) {
  if (!student) return null;
  const s = student.toObject ? student.toObject() : { ...student };
  return {
    id: s._id ? s._id.toString() : s.id,
    name: s.name,
    email: s.email,
    rollNo: s.rollNo ?? null,
    branch: s.branch ?? null,
    year: s.year ?? null,
    section: s.section ?? null,
    isLateralEntry: Boolean(s.isLateralEntry),
    pointsTotal: s.pointsTotal ?? 0,
    pointsCollegeEvents: s.pointsCollegeEvents ?? 0,
    pointsNgoVolunteering: s.pointsNgoVolunteering ?? 0,
    pointsByCategory: s.pointsByCategory ?? {},
    profileVerification: s.profileVerification || {
      status: "unverified",
      verifiedBy: null,
      verifiedAt: null,
      note: null,
    },
    skillsEarned: s.skillsEarned
      ? s.skillsEarned instanceof Map
        ? Object.fromEntries(s.skillsEarned)
        : s.skillsEarned
      : {},
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  };
}

/**
 * GET /api/proctor/summary
 * Aggregated metrics for assigned students.
 */
export async function getProctorSummary(req, res, next) {
  try {
    const assignments = await ProctorAssignment.find({
      proctorId: req.user.id,
      active: true,
    }).lean();

    const studentFilter = buildProctorStudentMongoFilter(assignments);
    if (studentFilter._id === null) {
      return res.status(200).json({
        success: true,
        data: {
          totalAssigned: 0,
          profiles: {
            verified: 0,
            unverified: 0,
            needs_correction: 0,
          },
          points: {
            averagePoints: 0,
            belowThresholdCount: 0,
            pendingPointsVerifications: 0,
          },
        },
      });
    }

    let threshold = 20;
    if (req.query.threshold !== undefined) {
      const parsedThreshold = Number(req.query.threshold);
      if (Number.isInteger(parsedThreshold) && parsedThreshold >= 1 && parsedThreshold <= 100) {
        threshold = parsedThreshold;
      }
    }

    const totalAssigned = await User.countDocuments(studentFilter);

    const verifiedProfiles = await User.countDocuments({
      ...studentFilter,
      "profileVerification.status": "verified",
    });

    const needsCorrectionProfiles = await User.countDocuments({
      ...studentFilter,
      "profileVerification.status": "needs_correction",
    });

    const unverifiedProfiles = await User.countDocuments({
      ...studentFilter,
      $or: [
        { "profileVerification.status": "unverified" },
        { profileVerification: null },
        { "profileVerification.status": { $exists: false } },
      ],
    });

    const belowThresholdCount = await User.countDocuments({
      ...studentFilter,
      pointsTotal: { $lt: threshold },
    });

    const avgResult = await User.aggregate([
      { $match: studentFilter },
      { $group: { _id: null, avgPoints: { $avg: "$pointsTotal" } } },
    ]);
    const averagePoints =
      avgResult.length > 0 ? Math.round((avgResult[0].avgPoints || 0) * 10) / 10 : 0;

    const studentIds = await User.find(studentFilter).distinct("_id");
    const pendingPointsVerifications = await PointsLedger.countDocuments({
      userId: { $in: studentIds },
      status: { $in: ["credited", "adjusted"] },
      "verification.status": "pending",
    });

    return res.status(200).json({
      success: true,
      data: {
        totalAssigned,
        profiles: {
          verified: verifiedProfiles,
          unverified: unverifiedProfiles,
          needs_correction: needsCorrectionProfiles,
        },
        points: {
          averagePoints,
          belowThresholdCount,
          pendingPointsVerifications,
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/proctor/students
 * Paginated student directory strictly scoped to proctor's active assignments.
 */
export async function getProctorStudents(req, res, next) {
  try {
    const assignments = await ProctorAssignment.find({
      proctorId: req.user.id,
      active: true,
    }).lean();

    const studentFilter = buildProctorStudentMongoFilter(assignments);
    if (studentFilter._id === null) {
      return res.status(200).json({
        success: true,
        data: {
          students: [],
          pagination: {
            page: 1,
            limit: 20,
            total: 0,
            totalPages: 0,
          },
        },
      });
    }

    const page = Math.max(1, Number(req.query.page) || 1);
    const rawLimit = Number(req.query.limit) || 20;
    const limit = Math.min(50, Math.max(1, rawLimit)); // Clamped to max 50

    const queryConditions = [studentFilter];

    if (typeof req.query.section === "string" && req.query.section.trim()) {
      const sec = req.query.section.trim().toUpperCase();
      if (ALLOWED_SECTIONS.includes(sec)) {
        queryConditions.push({ section: sec });
      }
    }

    if (typeof req.query.profileStatus === "string" && req.query.profileStatus.trim()) {
      const status = req.query.profileStatus.trim();
      if (["verified", "needs_correction"].includes(status)) {
        queryConditions.push({ "profileVerification.status": status });
      } else if (status === "unverified") {
        queryConditions.push({
          $or: [
            { "profileVerification.status": "unverified" },
            { profileVerification: null },
            { "profileVerification.status": { $exists: false } },
          ],
        });
      }
    }

    if (req.query.belowPoints !== undefined && req.query.belowPoints !== "") {
      const pts = Number(req.query.belowPoints);
      if (!isNaN(pts) && pts >= 0) {
        queryConditions.push({ pointsTotal: { $lt: pts } });
      }
    }

    if (typeof req.query.search === "string" && req.query.search.trim()) {
      const escaped = req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      queryConditions.push({
        $or: [
          { name: { $regex: escaped, $options: "i" } },
          { rollNo: { $regex: escaped, $options: "i" } },
        ],
      });
    }

    const finalFilter = queryConditions.length === 1 ? queryConditions[0] : { $and: queryConditions };

    const sortField = ["name", "pointsTotal", "rollNo"].includes(req.query.sortBy)
      ? req.query.sortBy
      : "rollNo";
    const sortDir = req.query.order === "desc" ? -1 : 1;

    const total = await User.countDocuments(finalFilter);
    const totalPages = Math.ceil(total / limit);

    const students = await User.find(finalFilter)
      .sort({ [sortField]: sortDir })
      .skip((page - 1) * limit)
      .limit(limit);

    const pageStudentIds = students.map((student) => student._id);
    const pendingCountRows =
      pageStudentIds.length > 0
        ? await PointsLedger.aggregate([
            {
              $match: {
                userId: { $in: pageStudentIds },
                status: { $in: ["credited", "adjusted"] },
                "verification.status": "pending",
              },
            },
            { $group: { _id: "$userId", count: { $sum: 1 } } },
          ])
        : [];
    const pendingCountByUserId = new Map(
      pendingCountRows.map((row) => [row._id.toString(), row.count])
    );

    return res.status(200).json({
      success: true,
      data: {
        students: students.map((student) => ({
          ...serializeProctorStudent(student),
          pendingPointsCount: pendingCountByUserId.get(student._id.toString()) || 0,
        })),
        pagination: {
          page,
          limit,
          total,
          totalPages,
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/proctor/students/:id
 * Detailed student record.
 * Requirement 6: Invalid ObjectId returns 404 (never 500). Out-of-scope student returns 404.
 */
export async function getProctorStudentById(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, message: "Student not found" });
    }

    const assignments = await ProctorAssignment.find({
      proctorId: req.user.id,
      active: true,
    }).lean();

    const student = await User.findById(id);
    if (!student || student.role !== "student") {
      return res.status(404).json({ success: false, message: "Student not found" });
    }

    if (!isStudentAssignedToProctor(student, assignments)) {
      return res.status(404).json({ success: false, message: "Student not found" });
    }

    const [ledger, registrations, certificates] = await Promise.all([
      PointsLedger.find({ userId: student._id })
        .populate("eventId", "title category startTime endTime activityCategorySnapshot")
        .sort({ createdAt: -1 })
        .lean(),
      Registration.find({ userId: student._id })
        .populate({
          path: "eventId",
          select: "title startTime endTime venueId",
          populate: { path: "venueId", select: "name" },
        })
        .sort({ createdAt: -1 })
        .lean(),
      Certificate.find({ userId: student._id }).lean(),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        student: serializeProctorStudent(student),
        points: {
          pointsTotal: student.pointsTotal || 0,
          groupTallies: {
            collegeEvents: {
              points: student.pointsCollegeEvents || 0,
              cap: 60,
            },
            ngoVolunteering: {
              points: student.pointsNgoVolunteering || 0,
              cap: 40,
            },
          },
          categoryBreakdown: student.pointsByCategory || {},
        },
        ledger,
        registrations,
        certificates,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PATCH /api/proctor/students/:id/profile-verification
 * Verifies or flags student profile for corrections.
 */
export async function verifyStudentProfile(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, message: "Student not found" });
    }

    const assignments = await ProctorAssignment.find({
      proctorId: req.user.id,
      active: true,
    }).lean();

    const student = await User.findById(id);
    if (!student || student.role !== "student") {
      return res.status(404).json({ success: false, message: "Student not found" });
    }

    if (!isStudentAssignedToProctor(student, assignments)) {
      return res.status(404).json({ success: false, message: "Student not found" });
    }

    const { status, note } = req.body || {};
    if (!status || !["verified", "needs_correction"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be either 'verified' or 'needs_correction'",
      });
    }

    student.profileVerification = {
      status,
      verifiedBy: req.user.id,
      verifiedAt: new Date(),
      note: typeof note === "string" ? note.trim().slice(0, 500) : null,
    };
    await student.save();

    await AuditLog.create({
      actorId: req.user.id,
      role: req.user.role,
      action: "VERIFY_STUDENT_PROFILE",
      targetType: "user",
      targetId: student._id,
      details: {
        status,
        note: student.profileVerification.note,
      },
    });

    return res.status(200).json({
      success: true,
      message: `Student profile verification status updated to ${status}`,
      data: {
        student: serializeProctorStudent(student),
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PATCH /api/proctor/points/:ledgerId/verification
 * Verifies or rejects points ledger entry.
 * Requirement 3: Atomic claim on pending -> rejected, then call revoke logic.
 * On failure, rollback verification to pending.
 */
export async function verifyPointsLedger(req, res, next) {
  try {
    const { ledgerId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(ledgerId)) {
      return res.status(404).json({ success: false, message: "Ledger entry not found" });
    }

    const ledgerRow = await PointsLedger.findById(ledgerId);
    if (!ledgerRow) {
      return res.status(404).json({ success: false, message: "Ledger entry not found" });
    }

    const assignments = await ProctorAssignment.find({
      proctorId: req.user.id,
      active: true,
    }).lean();

    const student = await User.findById(ledgerRow.userId);
    if (!student || student.role !== "student") {
      return res.status(404).json({ success: false, message: "Ledger entry not found" });
    }

    if (!isStudentAssignedToProctor(student, assignments)) {
      return res.status(404).json({ success: false, message: "Ledger entry not found" });
    }

    const { status, note } = req.body || {};
    if (!status || !["verified", "rejected"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be either 'verified' or 'rejected'",
      });
    }

    const normalizedNote = typeof note === "string" ? note.trim().slice(0, 500) : null;

    if (status === "verified") {
      const updated = await PointsLedger.findOneAndUpdate(
        { _id: ledgerId, "verification.status": "pending" },
        {
          $set: {
            "verification.status": "verified",
            "verification.by": req.user.id,
            "verification.at": new Date(),
            "verification.note": normalizedNote,
          },
        },
        { new: true }
      );

      if (!updated) {
        return res.status(409).json({
          success: false,
          message: "Ledger entry has already been verified or rejected",
        });
      }

      await AuditLog.create({
        actorId: req.user.id,
        role: req.user.role,
        action: "VERIFY_POINTS_LEDGER",
        targetType: "points_ledger",
        targetId: ledgerId,
        details: {
          status: "verified",
          note: normalizedNote,
          userId: student._id,
        },
      });

      return res.status(200).json({
        success: true,
        message: "Points ledger entry verified successfully",
        data: { ledgerEntry: updated },
      });
    }

    // status === "rejected"
    // Step A: Atomically claim { _id, "verification.status": "pending" } -> rejected
    const claimed = await PointsLedger.findOneAndUpdate(
      { _id: ledgerId, "verification.status": "pending" },
      {
        $set: {
          "verification.status": "rejected",
          "verification.by": req.user.id,
          "verification.at": new Date(),
          "verification.note": normalizedNote,
        },
      },
      { new: true }
    );

    if (!claimed) {
      return res.status(409).json({
        success: false,
        message: "Ledger entry has already been verified or rejected",
      });
    }

    // Step B: Call existing atomic revoke logic
    try {
      await revokePointsAtomically({
        ledgerId,
        reason: normalizedNote ? `Proctor rejected: ${normalizedNote}` : "Proctor rejected verification",
        adminId: req.user.id,
      });
    } catch (revokeErr) {
      // Rollback verification to pending (never leave half state)
      await PointsLedger.findByIdAndUpdate(ledgerId, {
        $set: {
          "verification.status": "pending",
          "verification.by": null,
          "verification.at": null,
          "verification.note": null,
        },
      });
      return res.status(400).json({
        success: false,
        message: `Failed to revoke points: ${revokeErr.message}`,
      });
    }

    await AuditLog.create({
      actorId: req.user.id,
      role: req.user.role,
      action: "REJECT_POINTS_LEDGER",
      targetType: "points_ledger",
      targetId: ledgerId,
      details: {
        status: "rejected",
        note: normalizedNote,
        userId: student._id,
      },
    });

    const finalLedger = await PointsLedger.findById(ledgerId);

    return res.status(200).json({
      success: true,
      message: "Points ledger entry rejected and points revoked successfully",
      data: { ledgerEntry: finalLedger },
    });
  } catch (error) {
    next(error);
  }
}
