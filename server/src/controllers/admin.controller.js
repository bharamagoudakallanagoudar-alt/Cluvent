import mongoose from "mongoose";
import User from "../models/User.js";
import Club from "../models/Club.js";
import { sanitizeUser } from "./auth.controller.js";

/**
 * GET /api/admin/club-leads/pending
 * Returns pending Club Leads with sensitive fields (passwordHash, __v) strictly excluded.
 * Limited to 50 entries.
 */
export const getPendingClubLeads = async (req, res, next) => {
  try {
    const pendingUsers = await User.find({
      role: "club_lead",
      accountStatus: "pending",
    })
      .select("name email branch year rollNo clubId createdAt")
      .sort({ createdAt: 1 })
      .limit(50)
      .lean();

    const leads = pendingUsers.map((u) => ({
      id: u._id.toString(),
      name: u.name,
      email: u.email,
      branch: u.branch ?? null,
      year: u.year ?? null,
      rollNo: u.rollNo ?? null,
      clubId: u.clubId ? u.clubId.toString() : null,
      createdAt: u.createdAt,
    }));

    return res.status(200).json({
      success: true,
      data: leads,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT or POST /api/admin/club-leads/:id/approve
 * Atomically claims the club (leadId: null -> leadId: userId).
 * Conditionally transitions the user from pending -> active.
 * Rolls back club claim if user update fails.
 */
export const approveClubLead = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Club Lead ID format",
      });
    }

    const user = await User.findById(id);
    if (!user || user.role !== "club_lead") {
      return res.status(404).json({
        success: false,
        message: "Club Lead not found",
      });
    }

    if (user.accountStatus !== "pending") {
      return res.status(409).json({
        success: false,
        message: `User is not in pending status (current status: ${user.accountStatus})`,
      });
    }

    const { clubId } = req.body;

    if (!clubId || !mongoose.Types.ObjectId.isValid(clubId)) {
      return res.status(400).json({
        success: false,
        message: "A valid clubId is required in the request body",
      });
    }

    const club = await Club.findById(clubId);
    if (!club) {
      return res.status(404).json({
        success: false,
        message: "Club not found",
      });
    }

    // 1. Atomic claim of the club
    const claimedClub = await Club.findOneAndUpdate(
      { _id: clubId, leadId: null },
      { leadId: user._id },
      { new: true }
    );

    if (!claimedClub) {
      return res.status(409).json({
        success: false,
        message: "Club is already assigned to another active lead",
      });
    }

    // 2. Conditional pending -> active transition
    const updatedUser = await User.findOneAndUpdate(
      { _id: user._id, role: "club_lead", accountStatus: "pending" },
      {
        accountStatus: "active",
        clubId: claimedClub._id,
        approvedBy: req.user.id,
        approvedAt: new Date(),
      },
      { new: true }
    );

    if (!updatedUser) {
      // Rollback the club claim
      await Club.findOneAndUpdate(
        { _id: clubId, leadId: user._id },
        { leadId: null }
      );
      return res.status(409).json({
        success: false,
        message: "Failed to activate user: account is no longer pending",
      });
    }

    // Log notification per PRD/TASKS.md
    console.log(
      `[EMAIL NOTIFICATION] To: ${updatedUser.email} | Subject: Account Approved | Club: ${claimedClub.name}`
    );

    return res.status(200).json({
      success: true,
      data: {
        user: sanitizeUser(updatedUser),
        message: "Club Lead approved successfully",
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT or POST /api/admin/club-leads/:id/reject
 * Rejects pending Club Lead with a trimmed reason between 1 and 500 characters.
 * approvedBy set from req.user.id.
 */
export const rejectClubLead = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Club Lead ID format",
      });
    }

    if (!reason || typeof reason !== "string" || !reason.trim() || reason.trim().length > 500) {
      return res.status(400).json({
        success: false,
        message: "Rejection reason is required and must be between 1 and 500 characters",
      });
    }

    const userExists = await User.findOne({ _id: id, role: "club_lead" });
    if (!userExists) {
      return res.status(404).json({
        success: false,
        message: "Club Lead not found",
      });
    }

    // Atomic conditional transition from pending -> rejected
    const updatedUser = await User.findOneAndUpdate(
      { _id: id, role: "club_lead", accountStatus: "pending" },
      {
        accountStatus: "rejected",
        rejectionReason: reason.trim(),
      },
      { new: true }
    );

    if (!updatedUser) {
      return res.status(409).json({
        success: false,
        message: `User is no longer in pending status (current status: ${userExists.accountStatus})`,
      });
    }

    // Log notification per PRD/TASKS.md
    console.log(
      `[EMAIL NOTIFICATION] To: ${updatedUser.email} | Subject: Account Rejected | Reason: ${reason.trim()}`
    );

    return res.status(200).json({
      success: true,
      data: {
        user: sanitizeUser(updatedUser),
        message: "Club Lead rejected successfully",
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/club-leads/:id/suspend
 * Suspends Club Lead atomically from 'active' status only,
 * and resets Club.leadId to null (filter leadId == user._id),
 * preserving user.clubId for historical record.
 */
export const suspendClubLead = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Club Lead ID format",
      });
    }

    const userExists = await User.findOne({ _id: id, role: "club_lead" });
    if (!userExists) {
      return res.status(404).json({
        success: false,
        message: "Club Lead not found",
      });
    }

    // Atomic conditional transition from active -> suspended only
    const updatedUser = await User.findOneAndUpdate(
      { _id: id, role: "club_lead", accountStatus: "active" },
      { accountStatus: "suspended" },
      { new: true }
    );

    if (!updatedUser) {
      return res.status(409).json({
        success: false,
        message: `User is not in active status (current status: ${userExists.accountStatus})`,
      });
    }

    // Reset Club.leadId to null so the club can be reassigned
    await Club.findOneAndUpdate({ leadId: updatedUser._id }, { leadId: null });

    // Log notification per PRD/TASKS.md
    console.log(
      `[EMAIL NOTIFICATION] To: ${updatedUser.email} | Subject: Account Suspended | Message: Your club lead account has been suspended.`
    );

    return res.status(200).json({
      success: true,
      data: {
        user: sanitizeUser(updatedUser),
        message: "Club Lead suspended successfully",
      },
    });
  } catch (error) {
    next(error);
  }
};

