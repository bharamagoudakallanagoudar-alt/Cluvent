import mongoose from "mongoose";
import Venue from "../models/Venue.js";
import Club from "../models/Club.js";
import Event from "../models/Event.js";
import ActivityCategory from "../models/ActivityCategory.js";
import Registration from "../models/Registration.js";
import Certificate from "../models/Certificate.js";
import PointsLedger from "../models/PointsLedger.js";
import { checkVenueConflict, findVenueConflicts } from "../services/venueConflict.js";
import { releaseEventReservations } from "../services/registrationQuota.service.js";

// Strict ISO 8601 with required timezone (Z or +/-HH:mm / +/-HHmm)
const ISO_8601_TIMEZONE_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/;
const MAX_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function validateVolunteerRecruitment(input, snapshot) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { valid: false, message: "volunteerRecruitment must be an object" };
  if (typeof input.enabled !== "boolean") return { valid: false, message: "volunteerRecruitment.enabled must be boolean" };
  const required = input.required ?? 0;
  const roles = input.roles ?? [];
  const deadline = input.deadline ?? null;
  if (!Number.isInteger(required) || required < 0 || required > 500) return { valid: false, message: "volunteerRecruitment.required must be an integer from 0 to 500" };
  if (!Array.isArray(roles) || roles.length > 20 || roles.some((role) => typeof role !== "string" || !role.trim() || role.trim().length > 80)) return { valid: false, message: "volunteerRecruitment.roles must contain up to 20 non-empty role names" };
  if (deadline !== null && (typeof deadline !== "string" || Number.isNaN(new Date(deadline).getTime()))) return { valid: false, message: "volunteerRecruitment.deadline must be a valid date or null" };
  if (input.enabled && (!required || !snapshot?.options?.some((option) => option.optionKey === "EVENT_VOLUNTEER"))) return { valid: false, code: "VOLUNTEER_POINTS_UNAVAILABLE", message: "Recruitment requires slots and a frozen EVENT_VOLUNTEER points option" };
  return { valid: true, value: { enabled: input.enabled, required, roles: roles.map((role) => role.trim()), deadline: deadline ? new Date(deadline) : null } };
}

/**
 * Validates posterUrl:
 * Must be empty or a valid https:// URL with length <= 2048 characters.
 * Rejects javascript:, data:, and insecure http: protocols.
 */
export function validatePosterUrl(posterUrl) {
  if (posterUrl === undefined || posterUrl === null || posterUrl === "") {
    return { valid: true, url: "" };
  }
  if (typeof posterUrl !== "string") {
    return { valid: false, message: "posterUrl must be a string" };
  }
  const trimmed = posterUrl.trim();
  if (!trimmed) {
    return { valid: true, url: "" };
  }
  if (trimmed.length > 2048) {
    return { valid: false, message: "posterUrl cannot exceed 2048 characters" };
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, message: "posterUrl must be a valid https:// URL" };
  }
  if (parsed.protocol !== "https:") {
    return { valid: false, message: "posterUrl must use https: protocol" };
  }
  return { valid: true, url: trimmed };
}

/**
 * POST /api/events/check-conflict (T6 endpoint)
 */
export const checkConflict = async (req, res, next) => {
  try {
    const { venueId, startTime, endTime, excludeEventId } = req.body;

    if (!venueId || typeof venueId !== "string" || !mongoose.Types.ObjectId.isValid(venueId)) {
      return res.status(400).json({
        success: false,
        message: "Valid venueId is required",
      });
    }

    if (typeof startTime !== "string" || !ISO_8601_TIMEZONE_REGEX.test(startTime)) {
      return res.status(400).json({
        success: false,
        message: "startTime must be an ISO 8601 string with a valid timezone (e.g. 2026-11-15T10:00:00.000Z)",
      });
    }

    if (typeof endTime !== "string" || !ISO_8601_TIMEZONE_REGEX.test(endTime)) {
      return res.status(400).json({
        success: false,
        message: "endTime must be an ISO 8601 string with a valid timezone (e.g. 2026-11-15T12:00:00.000Z)",
      });
    }

    const startDate = new Date(startTime);
    const endDate = new Date(endTime);

    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: "Invalid startTime or endTime date representation",
      });
    }

    if (endDate <= startDate) {
      return res.status(400).json({
        success: false,
        message: "endTime must be strictly after startTime",
      });
    }

    if (endDate.getTime() - startDate.getTime() > MAX_DURATION_MS) {
      return res.status(400).json({
        success: false,
        message: "Event duration cannot exceed 7 days",
      });
    }

    if (
      excludeEventId !== undefined &&
      (typeof excludeEventId !== "string" || !mongoose.Types.ObjectId.isValid(excludeEventId))
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid excludeEventId",
      });
    }

    const venue = await Venue.findById(venueId);
    if (!venue) {
      return res.status(404).json({
        success: false,
        message: "Venue not found",
      });
    }

    if (!venue.active) {
      return res.status(400).json({
        success: false,
        message: "Venue is inactive and cannot be booked",
      });
    }

    const { conflict, conflictingEvent } = await checkVenueConflict({
      venueId,
      startTime: startDate,
      endTime: endDate,
      excludeEventId: excludeEventId || null,
    });

    if (!conflict || !conflictingEvent) {
      return res.status(200).json({
        success: true,
        data: {
          conflict: false,
          conflictingEvent: null,
        },
      });
    }

    const isAdmin = req.user?.role === "admin";
    let shapedConflictingEvent;
    if (isAdmin) {
      shapedConflictingEvent = {
        _id: conflictingEvent._id,
        title: conflictingEvent.title,
        status: conflictingEvent.status,
        startTime: conflictingEvent.startTime,
        endTime: conflictingEvent.endTime,
        clubId: conflictingEvent.clubId ? { name: conflictingEvent.clubId.name } : null,
        venueId: conflictingEvent.venueId ? { name: conflictingEvent.venueId.name } : null,
      };
    } else {
      shapedConflictingEvent = {
        _id: conflictingEvent._id,
        startTime: conflictingEvent.startTime,
        endTime: conflictingEvent.endTime,
        venueId: conflictingEvent.venueId ? { name: conflictingEvent.venueId.name } : null,
      };
    }

    return res.status(200).json({
      success: true,
      data: {
        conflict: true,
        conflictingEvent: shapedConflictingEvent,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/events
 * Create a new event with insert-then-recheck concurrency tiebreak.
 */
export const createEvent = async (req, res, next) => {
  try {
    const {
      title,
      description,
      category,
      venueId,
      startTime,
      endTime,
      registrationDeadline,
      seatLimit,
      skillsTagged,
      activityPoints,
      posterUrl,
    } = req.body;

    const role = req.user?.role;
    let targetClubId;

    if (role === "admin") {
      if (req.body.clubId) {
        if (typeof req.body.clubId !== "string" || !mongoose.Types.ObjectId.isValid(req.body.clubId)) {
          return res.status(400).json({ success: false, message: "Invalid or non-existent clubId" });
        }
        const clubExists = await Club.exists({ _id: req.body.clubId });
        if (!clubExists) {
          return res.status(400).json({ success: false, message: "Invalid or non-existent clubId" });
        }
        targetClubId = req.body.clubId;
      } else if (req.user.clubId) {
        targetClubId = req.user.clubId;
      } else {
        return res.status(400).json({ success: false, message: "clubId is required for admin event creation" });
      }
    } else if (role === "club_lead") {
      if (!req.user.clubId) {
        return res.status(403).json({ success: false, message: "Club lead is not assigned to any club" });
      }
      targetClubId = req.user.clubId;
    } else {
      return res.status(403).json({ success: false, message: "Only club leads and admins can create events" });
    }

    // Input validations
    if (!title || typeof title !== "string" || !title.trim()) {
      return res.status(400).json({ success: false, message: "Title is required" });
    }
    if (title.trim().length > 100) {
      return res.status(400).json({ success: false, message: "Title must not exceed 100 characters" });
    }

    if (!category || typeof category !== "string" || !category.trim()) {
      return res.status(400).json({ success: false, message: "Category is required" });
    }

    const allowedCategories = Event.schema.path("category")?.enumValues || [];
    const canonicalCategory = allowedCategories.find(
      (c) => c.toLowerCase() === category.trim().toLowerCase()
    );
    if (!canonicalCategory) {
      return res.status(400).json({
        success: false,
        message: `Invalid category. Allowed categories: ${allowedCategories.join(", ")}`,
      });
    }

    if (!venueId || typeof venueId !== "string" || !mongoose.Types.ObjectId.isValid(venueId)) {
      return res.status(400).json({ success: false, message: "Valid venueId is required" });
    }

    const venue = await Venue.findById(venueId);
    if (!venue) {
      return res.status(404).json({ success: false, message: "Venue not found" });
    }
    if (!venue.active) {
      return res.status(400).json({ success: false, message: "Venue is inactive and cannot be booked" });
    }

    // Capacity validation
    let parsedSeatLimit = null;
    if (seatLimit !== undefined && seatLimit !== null) {
      if (typeof seatLimit !== "number" || !Number.isInteger(seatLimit) || seatLimit < 1) {
        return res.status(400).json({ success: false, message: "seatLimit must be an integer >= 1" });
      }
      if (seatLimit > venue.capacity) {
        return res.status(400).json({
          success: false,
          message: `Seat limit (${seatLimit}) cannot exceed venue capacity of ${venue.capacity}`,
        });
      }
      parsedSeatLimit = seatLimit;
    }

    // Date validations
    if (typeof startTime !== "string" || !ISO_8601_TIMEZONE_REGEX.test(startTime)) {
      return res.status(400).json({ success: false, message: "startTime must be an ISO 8601 string with a valid timezone" });
    }
    if (typeof endTime !== "string" || !ISO_8601_TIMEZONE_REGEX.test(endTime)) {
      return res.status(400).json({ success: false, message: "endTime must be an ISO 8601 string with a valid timezone" });
    }
    if (typeof registrationDeadline !== "string" || !ISO_8601_TIMEZONE_REGEX.test(registrationDeadline)) {
      return res.status(400).json({ success: false, message: "registrationDeadline must be an ISO 8601 string with a valid timezone" });
    }

    const startDate = new Date(startTime);
    const endDate = new Date(endTime);
    const deadlineDate = new Date(registrationDeadline);

    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime()) || isNaN(deadlineDate.getTime())) {
      return res.status(400).json({ success: false, message: "Invalid date format provided" });
    }

    const clockSkewGraceMs = 60000; // 1-minute buffer
    if (startDate.getTime() < Date.now() - clockSkewGraceMs) {
      return res.status(400).json({ success: false, message: "Event start time cannot be in the past" });
    }
    if (endDate <= startDate) {
      return res.status(400).json({ success: false, message: "endTime must be strictly after startTime" });
    }
    if (deadlineDate > startDate) {
      return res.status(400).json({ success: false, message: "registrationDeadline must be on or before start time" });
    }
    if (endDate.getTime() - startDate.getTime() > MAX_DURATION_MS) {
      return res.status(400).json({ success: false, message: "Event duration cannot exceed 7 days" });
    }

    // Step 1: Fast pre-check
    const preCheck = await checkVenueConflict({
      venueId,
      startTime: startDate,
      endTime: endDate,
    });
    if (preCheck.conflict) {
      return res.status(409).json({
        success: false,
        message: "Venue is already booked for this time slot",
        data: { conflictingEvent: preCheck.conflictingEvent },
      });
    }

    // Activity Points category validation & snapshotting (T15)
    let activityCategorySnapshot = null;
    let computedActivityPoints = 0;
    let pointsStatus = "not_applicable";

    const { activityCategoryId, activityOptionKey } = req.body;
    if (activityCategoryId !== undefined && activityCategoryId !== null && activityCategoryId !== "") {
      if (typeof activityCategoryId !== "string" || !mongoose.Types.ObjectId.isValid(activityCategoryId)) {
        return res.status(400).json({ success: false, message: "Invalid activityCategoryId" });
      }
      const actCat = await ActivityCategory.findOne({ _id: activityCategoryId, active: true });
      if (!actCat) {
        return res.status(400).json({ success: false, message: "Active activity category not found" });
      }
      if (!activityOptionKey || typeof activityOptionKey !== "string" || !activityOptionKey.trim()) {
        return res.status(400).json({ success: false, message: "activityOptionKey is required when activityCategoryId is provided" });
      }
      const trimmedOptionKey = activityOptionKey.trim().toUpperCase();
      const selectedOption = actCat.options.find((o) => o.optionKey === trimmedOptionKey);
      if (!selectedOption) {
        return res.status(400).json({
          success: false,
          message: `Invalid activity option '${trimmedOptionKey}'. Available options: ${actCat.options.map((o) => o.optionKey).join(", ")}`,
        });
      }

      activityCategorySnapshot = {
        categoryId: actCat._id,
        categoryCode: actCat.categoryCode,
        categoryName: actCat.name,
        group: actCat.group,
        categoryMaxPoints: actCat.maxPointsPerCategory,
        options: actCat.options.map((o) => ({
          optionKey: o.optionKey,
          name: o.name,
          points: o.points,
        })),
        defaultOptionKey: selectedOption.optionKey,
        defaultPoints: selectedOption.points,
      };
      computedActivityPoints = selectedOption.points;
      pointsStatus = "pending_event_end";
    } else if (typeof activityPoints === "number" && activityPoints >= 0) {
      computedActivityPoints = activityPoints;
    }

    // posterUrl validation
    let validatedPosterUrl = "";
    if (posterUrl !== undefined && posterUrl !== null) {
      const posterCheck = validatePosterUrl(posterUrl);
      if (!posterCheck.valid) {
        return res.status(400).json({ success: false, message: posterCheck.message });
      }
      validatedPosterUrl = posterCheck.url;
    }

    let volunteerRecruitment = { enabled: false, required: 0, roles: [], deadline: null };
    if (req.body.volunteerRecruitment !== undefined) {
      const recruitment = validateVolunteerRecruitment(req.body.volunteerRecruitment, activityCategorySnapshot);
      if (!recruitment.valid) return res.status(400).json({ success: false, code: recruitment.code || "INVALID_VOLUNTEER_RECRUITMENT", message: recruitment.message });
      volunteerRecruitment = recruitment.value;
    }

    // Step 2: Insert as pending
    const newEvent = await Event.create({
      clubId: targetClubId,
      createdBy: req.user.id || req.user._id,
      title: title.trim(),
      description: typeof description === "string" ? description.trim() : "",
      category: canonicalCategory,
      venueId,
      startTime: startDate,
      endTime: endDate,
      registrationDeadline: deadlineDate,
      seatLimit: parsedSeatLimit,
      skillsTagged: Array.isArray(skillsTagged) ? skillsTagged.filter(s => typeof s === "string").map(s => s.trim()) : [],
      activityCategorySnapshot: activityCategorySnapshot || undefined,
      activityPoints: computedActivityPoints,
      pointsStatus,
      posterUrl: validatedPosterUrl,
      volunteerRecruitment,
      status: "pending",
      archived: false,
    });

    // Step 3: Concurrency insert race check
    const overlapping = await findVenueConflicts({
      venueId,
      startTime: startDate,
      endTime: endDate,
      excludeEventId: newEvent._id,
    });

    // Loser rule: I lose if ANY overlapping event has a smaller _id than mine (ordered by _id only)
    const smallerIdEvent = overlapping.find(
      (other) => other._id.toString() < newEvent._id.toString()
    );

    if (smallerIdEvent) {
      await Event.findByIdAndDelete(newEvent._id);
      await releaseEventReservations(newEvent._id);
      return res.status(409).json({
        success: false,
        message: "Venue booking collision detected during concurrent submission",
        data: { conflictingEvent: smallerIdEvent },
      });
    }

    return res.status(201).json({
      success: true,
      data: {
        event: newEvent,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/events
 * Read events with filters, pagination, and role-based visibility.
 */
export const getEvents = async (req, res, next) => {
  try {
    // NoSQL injection guards on query parameters
    const stringQueryParams = ["status", "club", "venue", "category", "startDate", "endDate", "includeArchived", "page", "limit"];
    for (const param of stringQueryParams) {
      if (req.query[param] !== undefined && typeof req.query[param] !== "string") {
        if (param === "category") {
          return res.status(400).json({ success: false, message: "Category must be a non-empty string" });
        }
        return res.status(400).json({ success: false, message: "Invalid query parameter format" });
      }
    }

    const role = req.user?.role;
    const filter = {};
    const queryOptions = {};

    // 1. Role-based visibility
    if (role === "admin") {
      if (req.query.includeArchived === "true") {
        queryOptions.includeArchived = true;
      }
      if (typeof req.query.status === "string" && req.query.status.trim()) {
        filter.status = req.query.status.trim().toLowerCase();
      }
    } else if (role === "club_lead") {
      // Club lead sees own club's events + approved events of other clubs
      const isIncludeArchived = req.query.includeArchived === "true";
      if (isIncludeArchived) {
        queryOptions.includeArchived = true;
      }
      const otherClubsCondition = isIncludeArchived
        ? { status: "approved", archived: { $ne: true } }
        : { status: "approved" };

      if (typeof req.query.status === "string" && req.query.status.trim()) {
        const requestedStatus = req.query.status.trim().toLowerCase();
        filter.$and = [
          { status: requestedStatus },
          {
            $or: [
              otherClubsCondition,
              { clubId: req.user.clubId },
            ],
          },
        ];
      } else {
        filter.$or = [
          otherClubsCondition,
          { clubId: req.user.clubId },
        ];
      }
    } else {
      // Students and public: ALWAYS approved only; ignore ?status
      filter.status = "approved";
    }

    // 2. Query filters with typeof guards
    if (typeof req.query.club === "string" && mongoose.Types.ObjectId.isValid(req.query.club)) {
      filter.clubId = req.query.club;
    }

    if (typeof req.query.venue === "string" && mongoose.Types.ObjectId.isValid(req.query.venue)) {
      filter.venueId = req.query.venue;
    }

    if (req.query.category !== undefined) {
      if (typeof req.query.category !== "string" || !req.query.category.trim()) {
        return res.status(400).json({ success: false, message: "Category must be a non-empty string" });
      }
      const allowedCategories = Event.schema.path("category")?.enumValues || [];
      const canonicalCategory = allowedCategories.find(
        (c) => c.toLowerCase() === req.query.category.trim().toLowerCase()
      );
      if (!canonicalCategory) {
        return res.status(400).json({
          success: false,
          message: `Invalid category. Allowed categories: ${allowedCategories.join(", ")}`,
        });
      }
      filter.category = canonicalCategory;
    }

    // Date range filters
    if (typeof req.query.startDate === "string" && ISO_8601_TIMEZONE_REGEX.test(req.query.startDate)) {
      filter.startTime = { ...filter.startTime, $gte: new Date(req.query.startDate) };
    }
    if (typeof req.query.endDate === "string" && ISO_8601_TIMEZONE_REGEX.test(req.query.endDate)) {
      filter.startTime = { ...filter.startTime, $lte: new Date(req.query.endDate) };
    }

    // 3. Pagination (capped at max 50)
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const [events, total] = await Promise.all([
      Event.find(filter, null, queryOptions)
        .collation({ locale: "en", strength: 2 })
        .sort({ startTime: 1 })
        .skip(skip)
        .limit(limit)
        .populate("clubId", "name logo")
        .populate("venueId", "name capacity")
        .populate("createdBy", "name role")
        .lean(),
      Event.countDocuments(filter, queryOptions).collation({ locale: "en", strength: 2 }),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        events,
        pagination: {
          total,
          page,
          limit,
          pages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/events/:id
 * Read single event details with role-based authorization.
 */
export const getEventById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid event ID" });
    }

    const role = req.user?.role;
    const isAdmin = role === "admin";
    const queryOptions = isAdmin && req.query.includeArchived === "true" ? { includeArchived: true } : {};

    const event = await Event.findById(id, null, queryOptions)
      .populate("clubId", "name logo")
      .populate("venueId", "name capacity")
      .populate("createdBy", "name role")
      .lean();

    if (!event) {
      return res.status(404).json({ success: false, message: "Event not found" });
    }

    if (event.archived && !queryOptions.includeArchived) {
      return res.status(404).json({ success: false, message: "Event not found" });
    }

    // Authorization check for non-approved events
    if (event.status !== "approved") {
      if (!req.user || role === "student") {
        return res.status(404).json({ success: false, message: "Event not found" });
      }
      if (role === "club_lead") {
        const leadClubId = req.user.clubId ? req.user.clubId.toString() : null;
        const eventClubId = event.clubId?._id ? event.clubId._id.toString() : event.clubId?.toString();
        if (eventClubId !== leadClubId) {
          return res.status(404).json({ success: false, message: "Event not found" });
        }
      }
    }

    return res.status(200).json({
      success: true,
      data: { event },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT/PATCH /api/events/:id
 * Atomic conditional update with conflict recheck and tiebreak rollback.
 */
export const updateEvent = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid event ID" });
    }

    const role = req.user?.role;
    const isClubLead = role === "club_lead";

    // Disallow self-approval
    if (isClubLead && req.body.status !== undefined) {
      return res.status(403).json({ success: false, message: "Only admin can approve events" });
    }

    const existing = await Event.findById(id);
    if (!existing || existing.archived) {
      return res.status(404).json({ success: false, message: "Event not found" });
    }

    // Ownership check
    if (isClubLead && (!req.user.clubId || existing.clubId.toString() !== req.user.clubId.toString())) {
      return res.status(403).json({ success: false, message: "Not authorized to modify this event" });
    }

    // Approved events: cannot change venue, time, or activity category/points
    if (existing.status === "approved") {
      if (req.body.venueId !== undefined || req.body.startTime !== undefined || req.body.endTime !== undefined) {
        return res.status(400).json({
          success: false,
          message: "Cannot change venue or time of an approved event. Cancel and recreate the event instead.",
        });
      }
      if (req.body.activityCategoryId !== undefined || req.body.activityOptionKey !== undefined) {
        return res.status(400).json({
          success: false,
          message: "Cannot change activity category or points on an approved event",
        });
      }
    }

    // Whitelist and sanitize updates
    const updates = {};

    // Activity points update on non-approved events (Item 9)
    if (existing.status !== "approved" && req.body.activityCategoryId !== undefined) {
      if (req.body.activityCategoryId === null || req.body.activityCategoryId === "") {
        updates.activityCategorySnapshot = null;
        updates.activityPoints = 0;
        updates.pointsStatus = "not_applicable";
      } else {
        if (typeof req.body.activityCategoryId !== "string" || !mongoose.Types.ObjectId.isValid(req.body.activityCategoryId)) {
          return res.status(400).json({ success: false, message: "Invalid activityCategoryId" });
        }
        const actCat = await ActivityCategory.findOne({ _id: req.body.activityCategoryId, active: true });
        if (!actCat) {
          return res.status(400).json({ success: false, message: "Active activity category not found" });
        }
        if (!req.body.activityOptionKey || typeof req.body.activityOptionKey !== "string" || !req.body.activityOptionKey.trim()) {
          return res.status(400).json({ success: false, message: "activityOptionKey is required when activityCategoryId is provided" });
        }
        const trimmedOptionKey = req.body.activityOptionKey.trim().toUpperCase();
        const selectedOption = actCat.options.find((o) => o.optionKey === trimmedOptionKey);
        if (!selectedOption) {
          return res.status(400).json({
            success: false,
            message: `Invalid activity option '${trimmedOptionKey}'. Available options: ${actCat.options.map((o) => o.optionKey).join(", ")}`,
          });
        }
        updates.activityCategorySnapshot = {
          categoryId: actCat._id,
          categoryCode: actCat.categoryCode,
          categoryName: actCat.name,
          group: actCat.group,
          categoryMaxPoints: actCat.maxPointsPerCategory,
          options: actCat.options.map((o) => ({
            optionKey: o.optionKey,
            name: o.name,
            points: o.points,
          })),
          defaultOptionKey: selectedOption.optionKey,
          defaultPoints: selectedOption.points,
        };
        updates.activityPoints = selectedOption.points;
        updates.pointsStatus = "pending_event_end";
      }
    }

    if (typeof req.body.title === "string" && req.body.title.trim()) {
      updates.title = req.body.title.trim().slice(0, 100);
    }
    if (typeof req.body.description === "string") {
      updates.description = req.body.description.trim().slice(0, 2000);
    }
    if (req.body.category !== undefined) {
      if (typeof req.body.category !== "string" || !req.body.category.trim()) {
        return res.status(400).json({ success: false, message: "Category must be a non-empty string" });
      }
      const allowedCategories = Event.schema.path("category")?.enumValues || [];
      const canonicalCategory = allowedCategories.find(
        (c) => c.toLowerCase() === req.body.category.trim().toLowerCase()
      );
      if (!canonicalCategory) {
        return res.status(400).json({
          success: false,
          message: `Invalid category. Allowed categories: ${allowedCategories.join(", ")}`,
        });
      }
      updates.category = canonicalCategory;
    }
    if (req.body.posterUrl !== undefined && req.body.posterUrl !== null) {
      const posterCheck = validatePosterUrl(req.body.posterUrl);
      if (!posterCheck.valid) {
        return res.status(400).json({ success: false, message: posterCheck.message });
      }
      updates.posterUrl = posterCheck.url;
    }
    if (Array.isArray(req.body.skillsTagged)) {
      updates.skillsTagged = req.body.skillsTagged.filter(s => typeof s === "string").map(s => s.trim());
    }
    if (typeof req.body.activityPoints === "number" && req.body.activityPoints >= 0) {
      updates.activityPoints = req.body.activityPoints;
    }

    if (req.body.volunteerRecruitment !== undefined) {
      const recruitment = validateVolunteerRecruitment(req.body.volunteerRecruitment, updates.activityCategorySnapshot || existing.activityCategorySnapshot);
      if (!recruitment.valid) return res.status(400).json({ success: false, code: recruitment.code || "INVALID_VOLUNTEER_RECRUITMENT", message: recruitment.message });
      updates.volunteerRecruitment = recruitment.value;
    }

    // Capacity validation if updated
    if (req.body.seatLimit !== undefined && req.body.seatLimit !== null) {
      if (typeof req.body.seatLimit !== "number" || !Number.isInteger(req.body.seatLimit) || req.body.seatLimit < 1) {
        return res.status(400).json({ success: false, message: "seatLimit must be an integer >= 1" });
      }
      const venue = await Venue.findById(req.body.venueId || existing.venueId);
      if (venue && req.body.seatLimit > venue.capacity) {
        return res.status(400).json({
          success: false,
          message: `Seat limit (${req.body.seatLimit}) cannot exceed venue capacity of ${venue.capacity}`,
        });
      }
      updates.seatLimit = req.body.seatLimit;
    }

    // Handle venue or time modifications
    const targetVenueId = req.body.venueId || existing.venueId.toString();
    const targetStartTime = req.body.startTime ? new Date(req.body.startTime) : existing.startTime;
    const targetEndTime = req.body.endTime ? new Date(req.body.endTime) : existing.endTime;

    const timesOrVenueChanging =
      (req.body.venueId && req.body.venueId !== existing.venueId.toString()) ||
      (req.body.startTime && new Date(req.body.startTime).getTime() !== existing.startTime.getTime()) ||
      (req.body.endTime && new Date(req.body.endTime).getTime() !== existing.endTime.getTime());

    if (timesOrVenueChanging) {
      if (req.body.venueId) {
        if (!mongoose.Types.ObjectId.isValid(req.body.venueId)) {
          return res.status(400).json({ success: false, message: "Invalid venueId" });
        }
        const venue = await Venue.findById(req.body.venueId);
        if (!venue) return res.status(404).json({ success: false, message: "Venue not found" });
        if (!venue.active) return res.status(400).json({ success: false, message: "Venue is inactive" });
        updates.venueId = req.body.venueId;
      }

      if (req.body.startTime) {
        if (typeof req.body.startTime !== "string" || !ISO_8601_TIMEZONE_REGEX.test(req.body.startTime)) {
          return res.status(400).json({ success: false, message: "Invalid startTime ISO string" });
        }
        updates.startTime = targetStartTime;
      }

      if (req.body.endTime) {
        if (typeof req.body.endTime !== "string" || !ISO_8601_TIMEZONE_REGEX.test(req.body.endTime)) {
          return res.status(400).json({ success: false, message: "Invalid endTime ISO string" });
        }
        updates.endTime = targetEndTime;
      }

      if (targetEndTime <= targetStartTime) {
        return res.status(400).json({ success: false, message: "endTime must be strictly after startTime" });
      }

      // Fast pre-check
      const preCheck = await checkVenueConflict({
        venueId: targetVenueId,
        startTime: targetStartTime,
        endTime: targetEndTime,
        excludeEventId: id,
      });
      if (preCheck.conflict) {
        return res.status(409).json({
          success: false,
          message: "Venue is already booked for this time slot",
          data: { conflictingEvent: preCheck.conflictingEvent },
        });
      }
    }

    // Save previous times for atomic rollback if race lost
    const prevValues = {
      venueId: existing.venueId,
      startTime: existing.startTime,
      endTime: existing.endTime,
    };

    // Conditional atomic update
    const filter = isClubLead
      ? { _id: id, clubId: req.user.clubId, status: existing.status, archived: { $ne: true } }
      : { _id: id, archived: { $ne: true } };

    const updated = await Event.findOneAndUpdate(filter, { $set: updates }, { new: true });
    if (!updated) {
      return res.status(404).json({ success: false, message: "Event not found or not in editable state" });
    }

    // If times/venue changed, run post-check concurrency tiebreak
    if (timesOrVenueChanging) {
      const overlapping = await findVenueConflicts({
        venueId: targetVenueId,
        startTime: targetStartTime,
        endTime: targetEndTime,
        excludeEventId: id,
      });

      const smallerIdEvent = overlapping.find((other) => other._id.toString() < id.toString());
      if (smallerIdEvent) {
        // Lost race: roll back previous times and venue
        await Event.findByIdAndUpdate(id, { $set: prevValues });
        return res.status(409).json({
          success: false,
          message: "Venue booking collision detected during update",
          data: { conflictingEvent: smallerIdEvent },
        });
      }
    }

    return res.status(200).json({
      success: true,
      data: { event: updated },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/events/:id
 * Soft delete / Cancel event. Sets status: "cancelled", archived: true.
 */
export const cancelEvent = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid event ID" });
    }

    const role = req.user?.role;
    const isClubLead = role === "club_lead";

    const existing = await Event.findById(id);
    if (!existing || existing.archived) {
      return res.status(404).json({ success: false, message: "Event not found" });
    }

    // Ownership check
    if (isClubLead && (!req.user.clubId || existing.clubId.toString() !== req.user.clubId.toString())) {
      return res.status(403).json({ success: false, message: "Not authorized to modify this event" });
    }

    if (!["pending", "approved"].includes(existing.status)) {
      return res.status(400).json({ success: false, message: `Cannot cancel event with status '${existing.status}'` });
    }

    const filter = isClubLead
      ? { _id: id, clubId: req.user.clubId, status: existing.status, archived: { $ne: true } }
      : { _id: id, status: existing.status, archived: { $ne: true } };

    const cancelled = await Event.findOneAndUpdate(
      filter,
      { $set: { status: "cancelled", archived: true, "volunteerRecruitment.enabled": false, approvedApplicationIds: [] } },
      { new: true }
    );

    if (!cancelled) {
      return res.status(404).json({
        success: false,
        message: "Event not found or already cancelled",
      });
    }

    await releaseEventReservations(cancelled._id);

    return res.status(200).json({
      success: true,
      message: "Event cancelled successfully",
      data: { event: cancelled },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/events/:id/overview
 * Club Lead & Admin only: operational overview for a single event.
 * Foreign-club lead receives identical 404 as missing event.
 * Returns exact stats: registrationsCount (active), cancelledRegistrationsCount,
 * attendanceCount, certificatesIssuedCount, and pointsSummary from PointsLedger rows.
 */
export const getEventOverview = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid event ID" });
    }

    const event = await Event.findById(id)
      .setOptions({ includeArchived: true })
      .populate("clubId", "name logo")
      .populate("venueId", "name capacity")
      .populate("createdBy", "name role")
      .lean();

    if (!event) {
      return res.status(404).json({ success: false, message: "Event not found" });
    }

    if (req.user?.role === "club_lead") {
      const leadClubId = req.user.clubId ? req.user.clubId.toString() : null;
      const eventClubId = event.clubId?._id ? event.clubId._id.toString() : event.clubId?.toString();
      if (!leadClubId || eventClubId !== leadClubId) {
        return res.status(404).json({ success: false, message: "Event not found" });
      }
    }

    const [
      registrationsCount,
      cancelledRegistrationsCount,
      attendanceCount,
      certificatesIssuedCount,
      ledgerRows,
    ] = await Promise.all([
      Registration.countDocuments({ eventId: event._id, status: "registered" }),
      Registration.countDocuments({ eventId: event._id, status: "cancelled" }),
      Registration.countDocuments({ eventId: event._id, status: "registered", attended: true }),
      Certificate.countDocuments({ eventId: event._id, revokedAt: null }),
      PointsLedger.find({ eventId: event._id }).select("status verification.status").lean(),
    ]);

    let pendingVerificationCount = 0;
    let verifiedCount = 0;
    let rejectedCount = 0;

    for (const row of ledgerRows) {
      const verStatus = row.verification?.status || "pending";
      if ((row.status === "credited" || row.status === "adjusted") && verStatus === "pending") {
        pendingVerificationCount += 1;
      } else if ((row.status === "credited" || row.status === "adjusted") && verStatus === "verified") {
        verifiedCount += 1;
      } else if (row.status === "revoked" && verStatus === "rejected") {
        rejectedCount += 1;
      }
    }

    return res.status(200).json({
      success: true,
      data: {
        event,
        stats: {
          registrationsCount,
          cancelledRegistrationsCount,
          attendanceCount,
          certificatesIssuedCount,
          pointsSummary: {
            status: ledgerRows.length > 0 ? "submitted" : "not_submitted",
            pendingVerificationCount,
            verifiedCount,
            rejectedCount,
          },
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

