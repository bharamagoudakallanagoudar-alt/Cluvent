import mongoose from "mongoose";
import Event from "../models/Event.js";

/**
 * Checks for venue scheduling conflicts according to Cluvent Core Rule 1:
 * Two events overlap if existing.start < new.end AND existing.end > new.start,
 * same venue, status in ("pending", "approved"), excluding the event being edited.
 * Back-to-back events (end == start) are allowed.
 * Cancelled and archived events are strictly ignored.
 *
 * @param {Object} params
 * @param {string|mongoose.Types.ObjectId} params.venueId
 * @param {string|Date} params.startTime - ISO 8601 string or Date object
 * @param {string|Date} params.endTime - ISO 8601 string or Date object
 * @param {string|mongoose.Types.ObjectId} [params.excludeEventId=null] - Event to exclude (for edit/tiebreak)
 * @returns {Promise<{conflict: boolean, conflictingEvent: Object|null}>}
 */
export async function checkVenueConflict({
  venueId,
  startTime,
  endTime,
  excludeEventId = null,
}) {
  if (!venueId || !mongoose.Types.ObjectId.isValid(venueId)) {
    throw new Error("Invalid or missing venueId");
  }

  const startDate = startTime instanceof Date ? startTime : new Date(startTime);
  const endDate = endTime instanceof Date ? endTime : new Date(endTime);

  if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
    throw new Error("Invalid startTime or endTime date representation");
  }

  if (endDate <= startDate) {
    throw new Error("endTime must be strictly after startTime");
  }

  const query = {
    venueId: new mongoose.Types.ObjectId(venueId.toString()),
    status: { $in: ["pending", "approved"] },
    archived: { $ne: true },
    startTime: { $lt: endDate },
    endTime: { $gt: startDate },
  };

  if (excludeEventId && mongoose.Types.ObjectId.isValid(excludeEventId)) {
    query._id = { $ne: new mongoose.Types.ObjectId(excludeEventId.toString()) };
  }

  const conflictingEvent = await Event.findOne(query)
    .populate("clubId", "name")
    .populate("venueId", "name capacity")
    .lean();

  return {
    conflict: Boolean(conflictingEvent),
    conflictingEvent: conflictingEvent || null,
  };
}

