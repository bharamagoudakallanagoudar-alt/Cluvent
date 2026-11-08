import mongoose from "mongoose";
import Registration from "../models/Registration.js";
import Event from "../models/Event.js";
import { issueCertificateForRegistration } from "../services/certificate.service.js";

/**
 * Scan QR code and atomically mark attendance.
 * Club lead can only check in attendees for their own club's events.
 * Returns identical 404 for unknown tokens and cross-club scans.
 */
export async function scanAttendance(req, res) {
  try {
    const { qrToken, eventId } = req.body || {};

    if (typeof eventId !== "string" || !mongoose.Types.ObjectId.isValid(eventId)) {
      return res.status(400).json({
        success: false,
        message: "eventId is required",
      });
    }

    if (typeof qrToken !== "string" || !qrToken.trim()) {
      return res.status(400).json({
        success: false,
        message: "qrToken is required",
      });
    }

    const trimmedToken = qrToken.trim();

    // Find registration by token and populate event with includeArchived: true
    const registration = await Registration.findOne({ qrToken: trimmedToken })
      .populate({ path: "eventId", options: { includeArchived: true } });

    if (!registration) {
      return res.status(404).json({
        success: false,
        message: "Invalid QR code",
      });
    }

    // Club isolation: foreign-club lead gets identical 404 to avoid leaking event existence/status
    if (req.user.role === "club_lead") {
      const eventClubId = registration.eventId?.clubId ? registration.eventId.clubId.toString() : null;
      const userClubId = req.user.clubId ? req.user.clubId.toString() : null;
      if (eventClubId !== userClubId) {
        return res.status(404).json({
          success: false,
          message: "Invalid QR code",
        });
      }
    }

    // Verify eventId matches the registration's event
    const regEventId = registration.eventId?._id
      ? registration.eventId._id.toString()
      : registration.eventId?.toString();

    if (regEventId !== eventId) {
      return res.status(400).json({
        success: false,
        message: "QR code belongs to a different event",
      });
    }

    const event = registration.eventId;
    if (!event || event.status !== "approved" || event.archived === true) {
      return res.status(400).json({
        success: false,
        message: "Event is not active or approved",
      });
    }

    if (registration.status !== "registered") {
      return res.status(400).json({
        success: false,
        message: `Cannot check in a ${registration.status} registration`,
      });
    }

    // Configurable time window (default 120 minutes) around event
    const windowMinutes = Number(process.env.CHECKIN_WINDOW_MINUTES) || 120;
    const windowMs = windowMinutes * 60 * 1000;
    const now = Date.now();
    const startMs = new Date(event.startTime).getTime();
    const endMs = new Date(event.endTime).getTime();
    const allowedStart = startMs - windowMs;
    const allowedEnd = endMs + windowMs;

    if (now < allowedStart || now > allowedEnd) {
      return res.status(400).json({
        success: false,
        message: `Check-in is only allowed between ${new Date(allowedStart).toISOString()} and ${new Date(allowedEnd).toISOString()}`,
      });
    }

    // Atomic conditional check-in
    const updated = await Registration.findOneAndUpdate(
      { _id: registration._id, status: "registered", attended: false },
      {
        $set: {
          attended: true,
          attendedAt: new Date(),
          checkedInBy: req.user.id,
        },
      },
      { new: true }
    );

    if (!updated) {
      return res.status(409).json({
        success: false,
        message: "Attendee has already been checked in",
      });
    }

    // Best-effort auto-issue of certificate on check-in; never fails the scan
    try {
      await issueCertificateForRegistration({
        registrationId: updated._id,
        actorId: req.user.id,
      });
    } catch {
      // Intentionally suppressed to guarantee scan response integrity and zero token/PII leakage
    }

    return res.status(200).json({
      success: true,
      message: "Attendee checked in successfully",
      data: {
        registrationId: updated._id,
        attended: updated.attended,
        attendedAt: updated.attendedAt,
        userId: updated.userId,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to process check-in",
    });
  }
}

/**
 * Fetch attendance roster and stats for an event.
 * Club leads can only access their own club's events; admins can view all.
 * Attendees projected with only name, rollNo, branch, year (strictly no email).
 */
export async function getEventAttendance(req, res) {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid event ID",
      });
    }

    const event = await Event.findById(id).setOptions({ includeArchived: true });
    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
      });
    }

    if (req.user.role === "club_lead" && event.clubId?.toString() !== req.user.clubId?.toString()) {
      return res.status(403).json({
        success: false,
        message: "You can only view attendance for your own club's events",
      });
    }

    const [totalRegistered, totalPresent, totalCancelled, attendees] = await Promise.all([
      Registration.countDocuments({ eventId: event._id, status: "registered" }),
      Registration.countDocuments({ eventId: event._id, status: "registered", attended: true }),
      Registration.countDocuments({ eventId: event._id, status: "cancelled" }),
      Registration.find({ eventId: event._id, status: "registered" })
        .select("userId status attended attendedAt checkedInBy createdAt")
        .populate("userId", "name rollNo branch year")
        .sort({ attendedAt: -1, createdAt: 1 })
        .limit(1000)
        .lean(),
    ]);

    const totalAbsent = totalRegistered - totalPresent;

    return res.status(200).json({
      success: true,
      data: {
        eventId: event._id,
        totalRegistered,
        totalPresent,
        totalAbsent,
        totalCancelled,
        attendees: attendees.map((a) => ({
          registrationId: a._id,
          user: a.userId,
          status: a.status,
          attended: a.attended,
          attendedAt: a.attendedAt,
          checkedInBy: a.checkedInBy,
        })),
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to retrieve attendance roster",
    });
  }
}

/**
 * Fetch a student's own QR token and attendance status for an event.
 * Sets Cache-Control: no-store header.
 */
export async function getStudentEventQr(req, res) {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid event ID",
      });
    }

    res.set("Cache-Control", "no-store");

    const registration = await Registration.findOne({
      eventId: id,
      userId: req.user.id,
      status: "registered",
    })
      .select("qrToken attended")
      .lean();

    if (!registration) {
      return res.status(404).json({
        success: false,
        message: "Registration not found",
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        qrToken: registration.qrToken,
        attended: registration.attended,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch QR code",
    });
  }
}

