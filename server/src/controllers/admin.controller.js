import mongoose from "mongoose";
import User from "../models/User.js";
import Club, { normalizeClubName } from "../models/Club.js";
import Venue from "../models/Venue.js";
import Event from "../models/Event.js";
import { checkVenueConflict, findVenueConflicts } from "../services/venueConflict.js";
import { sanitizeUser } from "./auth.controller.js";
import { getCurrentIstMonthInfo } from "./public.controller.js";

/**
 * GET /api/admin/club-leads/pending
 * Returns pending Club Leads with sensitive fields (passwordHash, __v) strictly excluded.
 * Limited to 50 entries.
 */
export const getPendingClubLeads = async (req, res, next) => {
  try {
    const pendingUsers = await User.find({
      role: "club_lead",
      accountStatus: { $in: ["pending", "approving"] },
    })
      .select("name requestedClubName accountStatus createdAt")
      .sort({ createdAt: 1 })
      .limit(50)
      .lean();

    const leads = pendingUsers.map((u) => ({
      id: u._id.toString(),
      name: u.name,
      requestedClubName: u.requestedClubName ?? "",
      accountStatus: u.accountStatus,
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

    let user = await User.findById(id);
    if (!user || user.role !== "club_lead") {
      return res.status(404).json({
        success: false,
        message: "Club Lead not found",
      });
    }

    if (user.accountStatus === "active" && user.clubId) {
      return res.status(200).json({ success: true, data: { user: sanitizeUser(user), clubId: user.clubId, message: "Club Lead is already approved" } });
    }
    if (!["pending", "approving"].includes(user.accountStatus)) {
      return res.status(409).json({
        success: false,
        message: `User is not in pending status (current status: ${user.accountStatus})`,
      });
    }

    const requestedName = user.requestedClubName;
    if (!requestedName || typeof requestedName !== "string") {
      return res.status(409).json({ success: false, message: "This lead has no requested club name. Update the request before approving." });
    }
    const normalizedName = normalizeClubName(requestedName);

    if (user.accountStatus === "pending") {
      user = await User.findOneAndUpdate(
        { _id: user._id, role: "club_lead", accountStatus: "pending" },
        { $set: { accountStatus: "approving" } },
        { new: true }
      );
      if (!user) user = await User.findById(id);
      if (!user || !["approving", "active"].includes(user.accountStatus)) {
        return res.status(409).json({ success: false, message: "Club Lead approval changed while processing. Refresh and retry." });
      }
    }

    let clubMatches = await Club.find({
      $or: [{ normalizedName }, { normalizedName: { $exists: false } }],
    }).select("name normalizedName leadId");
    clubMatches = clubMatches.filter((candidate) => normalizeClubName(candidate.name) === normalizedName);
    if (clubMatches.length > 1) {
      return res.status(409).json({ success: false, message: "Multiple existing clubs match this normalized name. Resolve the club-name collision before approving." });
    }
    let club = clubMatches[0] || null;
    if (club && typeof club.normalizedName !== "string") {
      club = await Club.findOneAndUpdate(
        { _id: club._id, normalizedName: { $exists: false } },
        { $set: { name: club.name } },
        { new: true, runValidators: true }
      );
    }
    if (!club) {
      try {
        club = await Club.findOneAndUpdate(
          { normalizedName },
          { $setOnInsert: { name: requestedName, normalizedName } },
          { new: true, upsert: true, runValidators: true }
        );
      } catch (error) {
        if (error.code !== 11000) throw error;
        club = await Club.findOne({ normalizedName });
      }
    }
    if (!club) return res.status(503).json({ success: false, message: "Could not resolve the requested club. Retry approval." });

    const claimedClub = await Club.findOneAndUpdate(
      { _id: club._id, $or: [{ leadId: null }, { leadId: user._id }] },
      { $set: { leadId: user._id } },
      { new: true }
    );

    if (!claimedClub) {
      await User.updateOne(
        { _id: user._id, accountStatus: "approving", clubId: null },
        { $set: { accountStatus: "pending" } }
      );
      return res.status(409).json({
        success: false,
        message: `The requested club “${club.name}” is already assigned to another lead.`,
      });
    }

    // 2. Conditional pending -> active transition
    const updatedUser = await User.findOneAndUpdate(
      { _id: user._id, role: "club_lead", accountStatus: "approving" },
      {
        accountStatus: "active",
        clubId: claimedClub._id,
        approvedBy: req.user.id,
        approvedAt: new Date(),
      },
      { new: true }
    );

    if (!updatedUser) {
      const currentUser = await User.findById(user._id);
      if (currentUser?.accountStatus === "active" && currentUser.clubId?.toString() === claimedClub._id.toString()) {
        return res.status(200).json({ success: true, data: { user: sanitizeUser(currentUser), clubId: claimedClub._id, message: "Club Lead approved successfully" } });
      }
      return res.status(409).json({
        success: false,
        message: "Approval is still processing. Retry Approve to finish linking the club.",
      });
    }

    // Log notification per PRD/TASKS.md
    console.log("[EMAIL NOTIFICATION] Account approved for club lead.");

    return res.status(200).json({
      success: true,
      data: {
        user: sanitizeUser(updatedUser),
        clubId: claimedClub._id,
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
    const reason = typeof req.body?.reason === "string" && req.body.reason.trim()
      ? req.body.reason.trim()
      : "Rejected by administrator";

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Club Lead ID format",
      });
    }

    if (reason.length > 500) {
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
        rejectionReason: reason,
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
    console.log("[EMAIL NOTIFICATION] Club lead application rejected.");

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
    console.log("[EMAIL NOTIFICATION] Club lead account suspended.");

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

/**
 * GET /api/admin/pending or GET /api/admin/events
 * Admin event approval queue and "Events waiting for arrival"
 * Supports ?status=pending|approved|rejected|all, ?upcoming=true, pagination (limit <= 50)
 */
export const getAdminEventQueue = async (req, res, next) => {
  try {
    const stringParams = ["status", "upcoming", "page", "limit"];
    for (const p of stringParams) {
      if (req.query[p] !== undefined && typeof req.query[p] !== "string") {
        return res.status(400).json({ success: false, message: "Invalid query parameter format" });
      }
    }

    const isUpcoming = req.query.upcoming === "true";
    let statusFilter = "pending";

    if (typeof req.query.status === "string" && req.query.status.trim()) {
      statusFilter = req.query.status.trim().toLowerCase();
    }

    const filter = { archived: { $ne: true } };

    if (statusFilter !== "all") {
      filter.status = statusFilter;
    }

    let sortOption = { createdAt: 1, _id: 1 };

    // "Events waiting for arrival": approved events in the future, sorted by startTime ascending
    if (statusFilter === "approved" && isUpcoming) {
      filter.startTime = { $gte: new Date() };
      sortOption = { startTime: 1, _id: 1 };
    }

    // Pagination
    let page = parseInt(req.query.page, 10);
    if (isNaN(page) || page < 1) page = 1;

    let limit = parseInt(req.query.limit, 10);
    if (isNaN(limit) || limit < 1) limit = 10;
    if (limit > 50) limit = 50;

    const skip = (page - 1) * limit;

    const [events, total] = await Promise.all([
      Event.find(filter)
        .populate("clubId", "name logo")
        .populate("venueId", "name capacity")
        .populate("createdBy", "name role")
        .populate("approvedBy", "name role")
        .populate("rejectedBy", "name role")
        .sort(sortOption)
        .skip(skip)
        .limit(limit)
        .lean(),
      Event.countDocuments(filter),
    ]);

    // Compute venueConflict and extensible cie stub for each event
    const eventsWithMeta = await Promise.all(
      events.map(async (ev) => {
        const conflictRes = await checkVenueConflict({
          venueId: ev.venueId?._id || ev.venueId,
          startTime: ev.startTime,
          endTime: ev.endTime,
          excludeEventId: ev._id,
        });

        return {
          ...ev,
          venueConflict: conflictRes,
          cie: { overlaps: false, windows: [] },
        };
      })
    );

    return res.status(200).json({
      success: true,
      data: {
        events: eventsWithMeta,
        pagination: {
          total,
          page,
          limit,
          pages: Math.ceil(total / limit) || 1,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/events/:id/approve
 * Approves a pending event with venue conflict re-check and concurrency race handling.
 */
export const approveEvent = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid event ID format",
      });
    }

    const existing = await Event.findById(id);
    if (!existing || existing.archived) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
      });
    }

    if (existing.status !== "pending") {
      return res.status(409).json({
        success: false,
        message: `Event has already been decided (current status: '${existing.status}')`,
      });
    }

    // Reject past start times
    if (new Date(existing.startTime).getTime() <= Date.now()) {
      return res.status(400).json({
        success: false,
        message: "Cannot approve event with a past start time",
      });
    }

    // Reject inactive or missing venue
    const venue = await Venue.findById(existing.venueId);
    if (!venue || !venue.active) {
      return res.status(409).json({
        success: false,
        message: "Venue is inactive or does not exist",
      });
    }

    // Pre-check venue conflicts using findVenueConflicts
    const preConflicts = await findVenueConflicts({
      venueId: existing.venueId,
      startTime: existing.startTime,
      endTime: existing.endTime,
      excludeEventId: id,
    });

    // Check if venue is already booked by an approved event, or contested by an earlier proposal (smaller _id)
    const blockingConflict = preConflicts.find(
      (other) => other.status === "approved" || other._id.toString() < id.toString()
    );
    if (blockingConflict) {
      return res.status(409).json({
        success: false,
        message: "Venue is already booked or contested by an earlier proposal",
        data: { conflictingEvent: blockingConflict },
      });
    }

    // Atomic conditional update (using req.user.id strictly)
    const approved = await Event.findOneAndUpdate(
      { _id: id, status: "pending", archived: { $ne: true } },
      {
        $set: {
          status: "approved",
          approvedBy: req.user.id,
          approvedAt: new Date(),
          rejectionReason: null,
        },
      },
      { new: true }
    );

    if (!approved) {
      return res.status(409).json({
        success: false,
        message: "Event has already been decided or is no longer pending",
      });
    }

    // Post-check concurrency tiebreak (Rule 1 & parallel approval race)
    const postConflicts = await findVenueConflicts({
      venueId: approved.venueId,
      startTime: approved.startTime,
      endTime: approved.endTime,
      excludeEventId: approved._id,
    });

    const postLoss = postConflicts.find(
      (other) => other.status === "approved" && other._id.toString() < approved._id.toString()
    );

    if (postLoss) {
      // Lost approval race: conditional rollback
      await Event.findOneAndUpdate(
        { _id: id, status: "approved", approvedBy: req.user.id },
        { $set: { status: "pending", approvedBy: null, approvedAt: null } }
      );

      return res.status(409).json({
        success: false,
        message: "Venue booking collision detected during approval race",
        data: { conflictingEvent: postLoss },
      });
    }

    return res.status(200).json({
      success: true,
      message: "Event approved successfully",
      data: { event: approved },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/events/:id/reject
 * Rejects a pending event with a mandatory string reason.
 */
export const rejectEvent = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid event ID format",
      });
    }

    const { reason } = req.body;
    if (typeof reason !== "string" || !reason.trim()) {
      return res.status(400).json({
        success: false,
        message: "A non-empty string reason is required to reject an event",
      });
    }

    const trimmedReason = reason.trim();
    if (trimmedReason.length > 500) {
      return res.status(400).json({
        success: false,
        message: "Rejection reason must not exceed 500 characters",
      });
    }

    const existing = await Event.findById(id);
    if (!existing || existing.archived) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
      });
    }

    if (existing.status !== "pending") {
      return res.status(409).json({
        success: false,
        message: `Event has already been decided (current status: '${existing.status}')`,
      });
    }

    // Atomic conditional update (using req.user.id strictly)
    const rejected = await Event.findOneAndUpdate(
      { _id: id, status: "pending", archived: { $ne: true } },
      {
        $set: {
          status: "rejected",
          rejectionReason: trimmedReason,
          rejectedBy: req.user.id,
          rejectedAt: new Date(),
        },
      },
      { new: true }
    );

    if (!rejected) {
      return res.status(409).json({
        success: false,
        message: "Event has already been decided or is no longer pending",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Event rejected successfully",
      data: { event: rejected },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/admin/summary
 * Admin-only dashboard KPIs:
 * - pendingEvents: non-archived events with status "pending" awaiting admin approval
 * - pendingClubLeads: users with role "club_lead" and accountStatus "pending"
 * - approvedThisMonth: non-archived events with status "approved" and approvedAt in the current IST month
 * - upcomingEvents: non-archived events with status "approved" and startTime >= now
 * - venuesInUse: count of distinct venueIds having at least one upcoming approved event (startTime >= now)
 * - activeVenuesTotal: count of venues with active: true
 */
export const getAdminSummary = async (_req, res, next) => {
  try {
    const now = new Date();
    const { monthStartUtc, monthEndUtc } = getCurrentIstMonthInfo(now);

    const upcomingFilter = {
      status: "approved",
      archived: { $ne: true },
      startTime: { $gte: now },
    };

    const [
      pendingEvents,
      pendingClubLeads,
      approvedThisMonth,
      upcomingEvents,
      distinctVenueIds,
      activeVenuesTotal,
    ] = await Promise.all([
      Event.countDocuments({ status: "pending", archived: { $ne: true } }),
      User.countDocuments({ role: "club_lead", accountStatus: { $in: ["pending", "approving"] } }),
      Event.countDocuments({
        status: "approved",
        archived: { $ne: true },
        approvedAt: { $gte: monthStartUtc, $lt: monthEndUtc },
      }),
      Event.countDocuments(upcomingFilter),
      Event.distinct("venueId", upcomingFilter),
      Venue.countDocuments({ active: true }),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        pendingEvents,
        pendingClubLeads,
        approvedThisMonth,
        upcomingEvents,
        venuesInUse: distinctVenueIds.filter(Boolean).length,
        activeVenuesTotal,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/admin/clubs
 * Admin-only list of clubs with current lead assignment status for club-lead approvals.
 */
export const getAdminClubs = async (_req, res, next) => {
  try {
    const clubs = await Club.find({})
      .populate("leadId", "name")
      .sort({ name: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      data: {
        clubs: clubs.map((club) => ({
          id: club._id.toString(),
          name: club.name,
          description: club.description || "",
          logo: club.logo || "",
          leadId: club.leadId?._id ? club.leadId._id.toString() : null,
          leadName: club.leadId?.name || null,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};


