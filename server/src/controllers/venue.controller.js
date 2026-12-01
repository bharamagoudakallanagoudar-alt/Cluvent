import mongoose from "mongoose";
import Venue from "../models/Venue.js";
import Event from "../models/Event.js";
import {
  MONTH_REGEX,
  getIstMonthBounds,
  isMonthInAllowedWindow,
} from "./public.controller.js";

const MAX_VENUE_NAME_LENGTH = 100;
const MAX_VENUE_CAPACITY = 100000;

/**
 * Validates and extracts whitelisted fields for venue creation/update.
 * Strictly prevents NoSQL injection and unintended field injection.
 */
function extractVenueFields(body, isUpdate = false) {
  const fields = {};
  const errors = [];

  // 1. name validation
  if (body.name !== undefined) {
    if (typeof body.name !== "string") {
      errors.push("Venue name must be a string");
    } else {
      const trimmedName = body.name.trim();
      if (trimmedName.length < 1 || trimmedName.length > MAX_VENUE_NAME_LENGTH) {
        errors.push(`Venue name must be between 1 and ${MAX_VENUE_NAME_LENGTH} characters`);
      } else {
        fields.name = trimmedName;
      }
    }
  } else if (!isUpdate) {
    errors.push("Venue name is required");
  }

  // 2. capacity validation
  if (body.capacity !== undefined) {
    if (
      typeof body.capacity !== "number" ||
      !Number.isInteger(body.capacity) ||
      body.capacity < 1 ||
      body.capacity > MAX_VENUE_CAPACITY
    ) {
      errors.push(`Capacity must be an integer between 1 and ${MAX_VENUE_CAPACITY}`);
    } else {
      fields.capacity = body.capacity;
    }
  } else if (!isUpdate) {
    errors.push("Capacity is required");
  }

  // 3. active validation
  if (body.active !== undefined) {
    if (typeof body.active !== "boolean") {
      errors.push("Active must be a boolean");
    } else {
      fields.active = body.active;
    }
  }

  return { fields, errors };
}

/**
 * POST /api/venues
 * Admin only: Create a new venue.
 */
export const createVenue = async (req, res, next) => {
  try {
    const { fields, errors } = extractVenueFields(req.body, false);
    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: errors.join(", "),
      });
    }

    // Friendly pre-check using case-insensitive collation
    const existing = await Venue.findOne({ name: fields.name }).collation({
      locale: "en",
      strength: 2,
    });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: "Venue with this name already exists",
      });
    }

    const venue = await Venue.create({
      name: fields.name,
      capacity: fields.capacity,
      active: fields.active !== undefined ? fields.active : true,
    });

    return res.status(201).json({
      success: true,
      data: {
        venue,
      },
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Venue with this name already exists",
      });
    }
    next(error);
  }
};

/**
 * GET /api/venues
 * Authenticated users:
 * - Admin sees all venues by default, with optional ?active=true|false filter.
 * - Non-admins only see active venues.
 */
export const getVenues = async (req, res, next) => {
  try {
    const filter = {};

    // Validate active query parameter if provided
    if (req.query.active !== undefined) {
      if (req.query.active !== "true" && req.query.active !== "false") {
        return res.status(400).json({
          success: false,
          message: "Query parameter 'active' must be 'true' or 'false'",
        });
      }
    }

    if (req.user?.role === "admin") {
      if (req.query.active !== undefined) {
        filter.active = req.query.active === "true";
      }
    } else {
      filter.active = true;
    }

    const venues = await Venue.find(filter).sort({ name: 1 });

    return res.status(200).json({
      success: true,
      data: {
        venues,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/venues/:id
 * Authenticated users:
 * - Returns venue details by ID.
 * - Inactive venues return 404 for non-admin callers.
 */
export const getVenueById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid venue ID",
      });
    }

    const venue = await Venue.findById(id);
    if (!venue) {
      return res.status(404).json({
        success: false,
        message: "Venue not found",
      });
    }

    if (req.user?.role !== "admin" && !venue.active) {
      return res.status(404).json({
        success: false,
        message: "Venue not found",
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        venue,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT/PATCH /api/venues/:id
 * Admin only: Update venue name, capacity, or active status.
 */
export const updateVenue = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid venue ID",
      });
    }

    const { fields, errors } = extractVenueFields(req.body, true);
    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: errors.join(", "),
      });
    }

    if (Object.keys(fields).length === 0) {
      return res.status(400).json({
        success: false,
        message: "Request body cannot be empty",
      });
    }

    const existingVenue = await Venue.findById(id);
    if (!existingVenue) {
      return res.status(404).json({
        success: false,
        message: "Venue not found",
      });
    }

    // If name is changing, check for conflict with another venue
    if (fields.name) {
      const conflict = await Venue.findOne({
        _id: { $ne: id },
        name: fields.name,
      }).collation({ locale: "en", strength: 2 });

      if (conflict) {
        return res.status(409).json({
          success: false,
          message: "Venue with this name already exists",
        });
      }
    }

    const updatedVenue = await Venue.findByIdAndUpdate(id, fields, {
      new: true,
      runValidators: true,
    });

    return res.status(200).json({
      success: true,
      data: {
        venue: updatedVenue,
      },
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Venue with this name already exists",
      });
    }
    next(error);
  }
};

/**
 * DELETE /api/venues/:id
 * Admin only:
 * - Default: soft-deactivate (active = false, idempotent 200).
 * - ?hard=true: permanently hard delete if no events reference it;
 *               if events (active or archived) reference it, reject with 409.
 */
export const deleteVenue = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid venue ID",
      });
    }

    const isHard = req.query.hard === "true";

    if (isHard) {
      // Must include archived events: bypass pre-find hook
      const hasReferencingEvents = await Event.findOne({ venueId: id })
        .setOptions({ includeArchived: true })
        .select("_id");

      if (hasReferencingEvents) {
        return res.status(409).json({
          success: false,
          message: "Cannot hard delete venue referenced by existing or archived events. Deactivate it instead.",
        });
      }

      const deletedVenue = await Venue.findByIdAndDelete(id);
      if (!deletedVenue) {
        return res.status(404).json({
          success: false,
          message: "Venue not found",
        });
      }

      return res.status(200).json({
        success: true,
        message: "Venue permanently deleted",
        data: {
          venue: deletedVenue,
        },
      });
    }

    // Default: soft deactivation (idempotent 200)
    const venue = await Venue.findByIdAndUpdate(
      id,
      { active: false },
      { new: true }
    );

    if (!venue) {
      return res.status(404).json({
        success: false,
        message: "Venue not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Venue deactivated successfully",
      data: {
        venue,
      },
    });
  } catch (error) {
    next(error);
  }
};

const BOOKINGS_LIMIT = 200;

/**
 * GET /api/venues/bookings?month=YYYY-MM[&venueId=...]
 * Club Lead & Admin only:
 * - Includes pending and approved non-archived events overlapping the requested IST month.
 * - Excludes cancelled, rejected, draft, completed, and archived events.
 * - Strict cross-club privacy for club_lead: other clubs' bookings return ONLY
 *   { venueId, venueName, startTime, endTime, isOwnClub: false }.
 */
export const getVenueBookings = async (req, res, next) => {
  try {
    const allowedQueryKeys = ["month", "venueId"];
    for (const key of Object.keys(req.query)) {
      if (!allowedQueryKeys.includes(key)) {
        return res.status(400).json({
          success: false,
          message: `Invalid query parameter: ${key}`,
        });
      }
      if (typeof req.query[key] !== "string") {
        return res.status(400).json({
          success: false,
          message: `Query parameter '${key}' must be a single string`,
        });
      }
    }

    if (!req.query.month) {
      return res.status(400).json({
        success: false,
        message: "Query parameter 'month' is required (format: YYYY-MM)",
      });
    }

    const monthStr = req.query.month.trim();
    if (!MONTH_REGEX.test(monthStr)) {
      return res.status(400).json({
        success: false,
        message: "Invalid month format. Expected YYYY-MM (e.g. 2026-11)",
      });
    }

    const { year, month, monthStartUtc, monthEndUtc } = getIstMonthBounds(monthStr);
    if (!isMonthInAllowedWindow(year, month)) {
      return res.status(400).json({
        success: false,
        message: "Month must be between 24 months ago and 12 months ahead.",
      });
    }

    const filter = {
      status: { $in: ["pending", "approved"] },
      archived: { $ne: true },
      startTime: { $lt: monthEndUtc },
      endTime: { $gt: monthStartUtc },
    };

    if (req.query.venueId !== undefined && req.query.venueId.trim() !== "") {
      const venueIdParam = req.query.venueId.trim();
      if (!mongoose.Types.ObjectId.isValid(venueIdParam)) {
        return res.status(400).json({
          success: false,
          message: "Invalid venueId format",
        });
      }
      filter.venueId = new mongoose.Types.ObjectId(venueIdParam);
    }

    const rawEvents = await Event.find(filter)
      .select("clubId venueId startTime endTime status title category seatLimit registeredCount")
      .populate({ path: "venueId", select: "name" })
      .populate({ path: "clubId", select: "name" })
      .sort({ startTime: 1, _id: 1 })
      .limit(BOOKINGS_LIMIT + 1)
      .lean();

    const truncated = rawEvents.length > BOOKINGS_LIMIT;
    const eventsToMap = truncated ? rawEvents.slice(0, BOOKINGS_LIMIT) : rawEvents;

    const isAdmin = req.user?.role === "admin";
    const userClubId = req.user?.clubId ? req.user.clubId.toString() : null;

    const bookings = eventsToMap.map((ev) => {
      const evClubId = ev.clubId?._id ? ev.clubId._id.toString() : ev.clubId?.toString() || null;
      const isOwnClub = Boolean(userClubId && evClubId && evClubId === userClubId);
      const venueId = ev.venueId?._id ? ev.venueId._id.toString() : ev.venueId?.toString() || null;
      const venueName = ev.venueId?.name || "Venue TBA";

      // Strict privacy projection for foreign club bookings requested by a club_lead
      if (!isAdmin && !isOwnClub) {
        return {
          venueId,
          venueName,
          startTime: ev.startTime,
          endTime: ev.endTime,
          isOwnClub: false,
        };
      }

      return {
        id: ev._id.toString(),
        venueId,
        venueName,
        startTime: ev.startTime,
        endTime: ev.endTime,
        status: ev.status,
        isOwnClub,
        title: ev.title,
        clubId: evClubId,
        clubName: ev.clubId?.name || "Club",
        category: ev.category,
        seatLimit: typeof ev.seatLimit === "number" ? ev.seatLimit : null,
        registeredCount: typeof ev.registeredCount === "number" ? ev.registeredCount : 0,
      };
    });

    return res.status(200).json({
      success: true,
      data: {
        month: monthStr,
        bookings,
        truncated,
      },
    });
  } catch (error) {
    next(error);
  }
};


