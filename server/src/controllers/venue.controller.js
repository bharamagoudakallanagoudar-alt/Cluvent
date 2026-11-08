import mongoose from "mongoose";
import Venue from "../models/Venue.js";
import Event from "../models/Event.js";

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

