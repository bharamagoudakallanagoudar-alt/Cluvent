import crypto from "crypto";
import mongoose from "mongoose";
import Event from "../models/Event.js";
import Registration from "../models/Registration.js";

/**
 * POST /api/events/:id/register
 * Registers the authenticated student for an approved event with atomic seat limit checking.
 */
export const registerForEvent = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid event ID format",
      });
    }

    if (req.user?.role !== "student") {
      return res.status(403).json({
        success: false,
        message: "Only students can register for events",
      });
    }

    // Pre-check for friendly validation messages
    const existing = await Event.findById(id).setOptions({ includeArchived: true });
    if (!existing || existing.archived) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
      });
    }

    if (existing.status !== "approved") {
      return res.status(400).json({
        success: false,
        message: "Only approved events accept registrations",
      });
    }

    const now = new Date();

    if (new Date(existing.startTime) <= now) {
      return res.status(400).json({
        success: false,
        message: "Event has already started",
      });
    }

    if (existing.registrationDeadline && new Date(existing.registrationDeadline) <= now) {
      return res.status(400).json({
        success: false,
        message: "Registration deadline has passed",
      });
    }

    if (existing.registrationOpensAt && now < new Date(existing.registrationOpensAt)) {
      return res.status(400).json({
        success: false,
        message: "Registration has not opened yet",
      });
    }

    // Duplicate pre-check covering registered, waitlisted, and offered statuses
    const existingActiveReg = await Registration.findOne({
      eventId: id,
      userId: req.user.id,
      status: { $in: ["registered", "waitlisted", "offered"] },
    });

    if (existingActiveReg) {
      return res.status(409).json({
        success: false,
        message: "You are already registered or on waitlist for this event",
      });
    }

    // Atomic claim filter per Core Rule 2 & approval specs
    const claimFilter = {
      _id: id,
      status: "approved",
      archived: { $ne: true },
      startTime: { $gt: now },
      $and: [
        {
          $or: [
            { seatLimit: null },
            { $expr: { $lt: ["$registeredCount", "$seatLimit"] } },
          ],
        },
        {
          $or: [
            { registrationDeadline: null },
            { registrationDeadline: { $gt: now } },
          ],
        },
        {
          $or: [
            { registrationOpensAt: null },
            { registrationOpensAt: { $lte: now } },
          ],
        },
      ],
    };

    const claimedEvent = await Event.findOneAndUpdate(
      claimFilter,
      { $inc: { registeredCount: 1 } },
      { new: true }
    );

    if (!claimedEvent) {
      return res.status(409).json({
        success: false,
        message: "Event is full or no longer accepting registrations",
      });
    }

    // Create Registration with QR token retry loop & atomic rollback on failure
    let registration = null;
    let attempts = 0;
    const maxAttempts = 3;

    while (attempts < maxAttempts) {
      attempts++;
      const qrToken = crypto.randomBytes(24).toString("hex");

      try {
        registration = await Registration.create({
          eventId: id,
          userId: req.user.id,
          status: "registered",
          qrToken,
        });
        break;
      } catch (err) {
        if (err.code === 11000) {
          if (err.keyPattern?.qrToken && attempts < maxAttempts) {
            // QR Token collision: retry generating new token without decrementing seat
            continue;
          }
          // Duplicate user registration: decrement seat with registeredCount > 0 guard
          await Event.findOneAndUpdate(
            { _id: id, registeredCount: { $gt: 0 } },
            { $inc: { registeredCount: -1 } }
          );
          return res.status(409).json({
            success: false,
            message: "You are already registered for this event",
          });
        }

        // Any other failure: rollback seat decrement
        await Event.findOneAndUpdate(
          { _id: id, registeredCount: { $gt: 0 } },
          { $inc: { registeredCount: -1 } }
        );
        throw err;
      }
    }

    return res.status(201).json({
      success: true,
      message: "Registered successfully",
      data: {
        registration,
        remainingSeats:
          claimedEvent.seatLimit !== null
            ? Math.max(0, claimedEvent.seatLimit - claimedEvent.registeredCount)
            : null,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/events/:id/register
 * Cancels active registration for the authenticated student and frees the seat atomically.
 */
export const cancelRegistration = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid event ID format",
      });
    }

    if (req.user?.role !== "student") {
      return res.status(403).json({
        success: false,
        message: "Only students can cancel registrations",
      });
    }

    // Atomic conditional cancel
    const cancelledReg = await Registration.findOneAndUpdate(
      { eventId: id, userId: req.user.id, status: "registered" },
      { $set: { status: "cancelled" } },
      { new: true }
    );

    if (!cancelledReg) {
      return res.status(404).json({
        success: false,
        message: "No active registration found for this event",
      });
    }

    // Decrement seat count atomically with registeredCount > 0 guard
    await Event.findOneAndUpdate(
      { _id: id, registeredCount: { $gt: 0 } },
      { $inc: { registeredCount: -1 } }
    );

    return res.status(200).json({
      success: true,
      message: "Registration cancelled successfully",
      data: { registration: cancelledReg },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/me/registrations
 * Returns the authenticated student's registrations, including archived/cancelled events.
 */
export const getMyRegistrations = async (req, res, next) => {
  try {
    if (req.user?.role !== "student") {
      return res.status(403).json({
        success: false,
        message: "Only students can view their registrations",
      });
    }

    const stringParams = ["status", "page", "limit"];
    for (const p of stringParams) {
      if (req.query[p] !== undefined && typeof req.query[p] !== "string") {
        return res.status(400).json({ success: false, message: "Invalid query parameter format" });
      }
    }

    const filter = { userId: req.user.id };

    if (typeof req.query.status === "string" && req.query.status.trim() && req.query.status !== "all") {
      filter.status = req.query.status.trim().toLowerCase();
    }

    // Pagination
    let page = parseInt(req.query.page, 10);
    if (isNaN(page) || page < 1) page = 1;

    let limit = parseInt(req.query.limit, 10);
    if (isNaN(limit) || limit < 1) limit = 10;
    if (limit > 50) limit = 50;

    const skip = (page - 1) * limit;

    const [registrations, total] = await Promise.all([
      Registration.find(filter)
        .populate({
          path: "eventId",
          match: {},
          options: { includeArchived: true },
          select: "title category venueId startTime endTime posterUrl status archived",
          populate: [
            { path: "venueId", select: "name capacity" },
            { path: "clubId", select: "name logo" },
          ],
        })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Registration.countDocuments(filter),
    ]);

    // Ensure eventId is never null
    const validRegistrations = registrations.filter((r) => r.eventId != null);

    return res.status(200).json({
      success: true,
      data: {
        registrations: validRegistrations,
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

