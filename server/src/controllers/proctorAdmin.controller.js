import mongoose from "mongoose";
import User from "../models/User.js";
import ProctorAssignment from "../models/ProctorAssignment.js";
import AuditLog from "../models/AuditLog.js";
import { getAllowedEmailDomain, sanitizeUser } from "./auth.controller.js";
import {
  ALLOWED_BRANCHES,
  ALLOWED_SECTIONS,
  validateBranch,
} from "../constants/academic.js";
import {
  checkAssignmentOverlaps,
  buildProctorStudentMongoFilter,
} from "../utils/proctorScope.js";

/**
 * Validates assignment items from request payload.
 */
export function validateAssignmentsPayload(assignments) {
  if (!Array.isArray(assignments) || assignments.length === 0) {
    return { error: "At least one assignment is required" };
  }

  const validatedList = [];
  for (const item of assignments) {
    if (!item || typeof item !== "object") {
      return { error: "Each assignment must be an object" };
    }
    const { branch, batch, sections } = item;
    const canonicalBranch = validateBranch(branch);
    if (!canonicalBranch) {
      return {
        error: `Invalid branch '${branch}'. Allowed: ${ALLOWED_BRANCHES.join(", ")}`,
      };
    }

    if (typeof batch !== "string" || !/^\d{2}$/.test(batch.trim())) {
      return { error: `Invalid batch '${batch}'. Batch must be a 2-digit code (e.g. '23')` };
    }
    const normalizedBatch = batch.trim();

    if (!Array.isArray(sections) || sections.length === 0) {
      return { error: "Each assignment must specify at least one section" };
    }

    const normalizedSections = [];
    for (const sec of sections) {
      if (typeof sec !== "string") {
        return { error: "Section must be a string" };
      }
      const upperSec = sec.trim().toUpperCase();
      if (!ALLOWED_SECTIONS.includes(upperSec)) {
        return {
          error: `Invalid section '${sec}'. Allowed: ${ALLOWED_SECTIONS.join(", ")}`,
        };
      }
      if (!normalizedSections.includes(upperSec)) {
        normalizedSections.push(upperSec);
      }
    }

    validatedList.push({
      branch: canonicalBranch,
      batch: normalizedBatch,
      sections: normalizedSections,
    });
  }

  return { validatedAssignments: validatedList };
}

/**
 * POST /api/admin/proctors
 * Creates a new proctor user and assigns initial academic scopes.
 */
export async function createProctor(req, res, next) {
  try {
    const { name, email, assignments } = req.body || {};

    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({ success: false, message: "Name is required" });
    }

    if (!email || typeof email !== "string" || !email.trim()) {
      return res.status(400).json({ success: false, message: "Email is required" });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const allowedDomain = getAllowedEmailDomain();
    const parts = normalizedEmail.split("@");

    if (parts.length < 2 || parts[parts.length - 1] !== allowedDomain) {
      return res.status(400).json({
        success: false,
        message: `Email must belong to the college domain (@${allowedDomain})`,
      });
    }

    const localPart = parts.slice(0, -1).join("@");
    if (localPart.includes("+")) {
      return res.status(400).json({
        success: false,
        message: "Plus-addressing is not permitted for proctor accounts",
      });
    }

    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "A user with this email already exists",
      });
    }

    const { error: assignError, validatedAssignments } = validateAssignmentsPayload(assignments);
    if (assignError) {
      return res.status(400).json({ success: false, message: assignError });
    }

    // App-level overlap check for friendly 409
    const activeAssignments = await ProctorAssignment.find({ active: true }).lean();
    const overlapResult = checkAssignmentOverlaps(validatedAssignments, activeAssignments);
    if (overlapResult.hasOverlap) {
      return res.status(409).json({
        success: false,
        message: overlapResult.message || "Assignment overlap detected",
        data: overlapResult,
      });
    }

    // Create user with role proctor
    let proctorUser = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      role: "proctor",
      accountStatus: "active",
      passwordHash: null,
      googleSub: null,
      approvedBy: req.user.id,
      approvedAt: new Date(),
    });

    // Insert assignments
    const assignmentDocs = validatedAssignments.map((a) => ({
      proctorId: proctorUser._id,
      branch: a.branch,
      batch: a.batch,
      sections: a.sections,
      active: true,
      createdBy: req.user.id,
    }));

    let createdAssignments;
    try {
      createdAssignments = await ProctorAssignment.insertMany(assignmentDocs);
    } catch (insertErr) {
      // Rollback user on duplicate key or DB constraint error
      await User.findByIdAndDelete(proctorUser._id);
      if (insertErr.code === 11000) {
        return res.status(409).json({
          success: false,
          message: "Assignment overlap: a section is already actively assigned to another proctor",
        });
      }
      throw insertErr;
    }

    await AuditLog.create({
      actorId: req.user.id,
      role: req.user.role,
      action: "CREATE_PROCTOR",
      targetType: "user",
      targetId: proctorUser._id,
      details: {
        proctorId: proctorUser._id,
        email: normalizedEmail,
        assignmentsCount: createdAssignments.length,
      },
    });

    return res.status(201).json({
      success: true,
      message: "Proctor created successfully",
      data: {
        proctor: sanitizeUser(proctorUser),
        assignments: createdAssignments,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/admin/proctors
 * Lists proctor accounts with their active assignments and student count.
 */
export async function getProctors(req, res, next) {
  try {
    const { status, search } = req.query;

    const filter = { role: "proctor" };
    if (typeof status === "string" && ["active", "suspended"].includes(status.trim())) {
      filter.accountStatus = status.trim();
    }

    if (typeof search === "string" && search.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { name: { $regex: escaped, $options: "i" } },
        { email: { $regex: escaped, $options: "i" } },
      ];
    }

    const proctors = await User.find(filter).sort({ createdAt: -1 }).lean();

    const proctorIds = proctors.map((p) => p._id);
    const allAssignments = await ProctorAssignment.find({
      proctorId: { $in: proctorIds },
      active: true,
    }).lean();

    const assignmentsByProctor = new Map();
    for (const a of allAssignments) {
      const pid = a.proctorId.toString();
      if (!assignmentsByProctor.has(pid)) {
        assignmentsByProctor.set(pid, []);
      }
      assignmentsByProctor.get(pid).push(a);
    }

    const result = await Promise.all(
      proctors.map(async (p) => {
        const pAssignments = assignmentsByProctor.get(p._id.toString()) || [];
        const studentFilter = buildProctorStudentMongoFilter(pAssignments);
        const studentCount = studentFilter._id === null ? 0 : await User.countDocuments(studentFilter);

        return {
          id: p._id.toString(),
          name: p.name,
          email: p.email,
          role: p.role,
          accountStatus: p.accountStatus,
          assignments: pAssignments.map((a) => ({
            id: a._id.toString(),
            branch: a.branch,
            batch: a.batch,
            sections: a.sections,
            active: a.active,
          })),
          studentCount,
          createdAt: p.createdAt,
        };
      })
    );

    return res.status(200).json({
      success: true,
      data: { proctors: result },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PUT /api/admin/proctors/:id/assignments
 * Replaces a proctor's assignments.
 * Requirement 2: No sessions/transactions. Insert new ones first, deactivate old ones; on failure rollback.
 */
export async function updateProctorAssignments(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, message: "Proctor not found" });
    }

    const proctor = await User.findOne({ _id: id, role: "proctor" });
    if (!proctor) {
      return res.status(404).json({ success: false, message: "Proctor not found" });
    }

    const { assignments } = req.body || {};
    const { error: assignError, validatedAssignments } = validateAssignmentsPayload(assignments);
    if (assignError) {
      return res.status(400).json({ success: false, message: assignError });
    }

    // App-level overlap check against other proctors
    const allActiveAssignments = await ProctorAssignment.find({ active: true }).lean();
    const overlapResult = checkAssignmentOverlaps(validatedAssignments, allActiveAssignments, id);
    if (overlapResult.hasOverlap) {
      return res.status(409).json({
        success: false,
        message: overlapResult.message || "Assignment overlap detected",
        data: overlapResult,
      });
    }

    const oldActive = await ProctorAssignment.find({ proctorId: id, active: true }).lean();
    const oldIds = oldActive.map((a) => a._id);

    // Check if new assignments share sections with proctor's OWN old active assignments
    const selfOverlapResult = checkAssignmentOverlaps(validatedAssignments, oldActive);
    const sharesWithSelf = selfOverlapResult.hasOverlap;

    const newDocs = validatedAssignments.map((a) => ({
      proctorId: id,
      branch: a.branch,
      batch: a.batch,
      sections: a.sections,
      active: true,
      createdBy: req.user.id,
    }));

    let insertedAssignments = [];

    if (!sharesWithSelf) {
      // Direct requirement 2 path: insert new first, deactivate old
      try {
        insertedAssignments = await ProctorAssignment.insertMany(newDocs);
        if (oldIds.length > 0) {
          await ProctorAssignment.updateMany({ _id: { $in: oldIds } }, { $set: { active: false } });
        }
      } catch (err) {
        if (insertedAssignments.length > 0) {
          await ProctorAssignment.deleteMany({ _id: { $in: insertedAssignments.map((a) => a._id) } });
        }
        if (err.code === 11000) {
          return res.status(409).json({
            success: false,
            message: "Assignment overlap: a section is already actively assigned to another proctor",
          });
        }
        throw err;
      }
    } else {
      // Modifying own sections: deactivate old, insert new; on failure reactivate old and delete inserted
      await ProctorAssignment.updateMany({ _id: { $in: oldIds } }, { $set: { active: false } });
      try {
        insertedAssignments = await ProctorAssignment.insertMany(newDocs);
      } catch (err) {
        if (insertedAssignments.length > 0) {
          await ProctorAssignment.deleteMany({ _id: { $in: insertedAssignments.map((a) => a._id) } });
        }
        await ProctorAssignment.updateMany({ _id: { $in: oldIds } }, { $set: { active: true } });
        if (err.code === 11000) {
          return res.status(409).json({
            success: false,
            message: "Assignment overlap: a section is already actively assigned to another proctor",
          });
        }
        throw err;
      }
    }

    await AuditLog.create({
      actorId: req.user.id,
      role: req.user.role,
      action: "UPDATE_PROCTOR_ASSIGNMENTS",
      targetType: "user",
      targetId: id,
      details: {
        proctorId: id,
        oldAssignmentsCount: oldIds.length,
        newAssignmentsCount: insertedAssignments.length,
      },
    });

    return res.status(200).json({
      success: true,
      message: "Proctor assignments updated successfully",
      data: { assignments: insertedAssignments },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PATCH /api/admin/proctors/:id/status
 * Updates proctor active/suspended status.
 * Requirement 4: Suspending does NOT deactivate assignments; blocks access via accountStatus.
 */
export async function updateProctorStatus(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, message: "Proctor not found" });
    }

    const { status } = req.body || {};
    if (!status || !["active", "suspended"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be either 'active' or 'suspended'",
      });
    }

    const proctor = await User.findOne({ _id: id, role: "proctor" });
    if (!proctor) {
      return res.status(404).json({ success: false, message: "Proctor not found" });
    }

    proctor.accountStatus = status;
    await proctor.save();

    await AuditLog.create({
      actorId: req.user.id,
      role: req.user.role,
      action: status === "suspended" ? "SUSPEND_PROCTOR" : "ACTIVATE_PROCTOR",
      targetType: "user",
      targetId: id,
      details: { status },
    });

    return res.status(200).json({
      success: true,
      message: `Proctor account status updated to ${status}`,
      data: { proctor: sanitizeUser(proctor) },
    });
  } catch (error) {
    next(error);
  }
}
