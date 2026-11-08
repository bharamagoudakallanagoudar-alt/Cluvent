import mongoose from "mongoose";
import Venue from "../models/Venue.js";
import { checkVenueConflict } from "../services/venueConflict.js";

// Strict ISO 8601 with required timezone (Z or +/-HH:mm / +/-HHmm)
const ISO_8601_TIMEZONE_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/;
const MAX_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

/**
 * POST /api/events/check-conflict
 * Authenticated endpoint for club_lead and admin to check venue scheduling conflicts.
 * Shapes response according to caller role (admin gets full details; club_lead gets redacted timings/venue).
 */
export const checkConflict = async (req, res, next) => {
  try {
    const { venueId, startTime, endTime, excludeEventId } = req.body;

    // 1. VenueId validation
    if (!venueId || typeof venueId !== "string" || !mongoose.Types.ObjectId.isValid(venueId)) {
      return res.status(400).json({
        success: false,
        message: "Valid venueId is required",
      });
    }

    // 2. Date input type and timezone format validation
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

    // 3. Optional excludeEventId validation
    if (
      excludeEventId !== undefined &&
      (typeof excludeEventId !== "string" || !mongoose.Types.ObjectId.isValid(excludeEventId))
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid excludeEventId",
      });
    }

    // 4. Venue existence and active check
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

    // 5. Query conflict service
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

    // 6. Shape response based on caller role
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

