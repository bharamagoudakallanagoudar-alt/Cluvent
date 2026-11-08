import mongoose from "mongoose";
import Event from "../models/Event.js";
import Registration from "../models/Registration.js";
import Certificate from "../models/Certificate.js";
import { issueCertificateForRegistration } from "../services/certificate.service.js";

/**
 * Explicitly issue a certificate for an attendee (Club Lead or Admin).
 * Enforces club isolation: returns identical 404 as unknown event for foreign-club leads.
 * Idempotent: returns 201 on new creation, 200 with existing certificate on repeat.
 */
export async function issueEventCertificates(req, res) {
  try {
    const { id } = req.params;
    const { registrationId } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid event ID",
      });
    }

    if (typeof registrationId !== "string" || !mongoose.Types.ObjectId.isValid(registrationId)) {
      return res.status(400).json({
        success: false,
        message: "Valid registrationId is required",
      });
    }

    const event = await Event.findById(id).setOptions({ includeArchived: true });
    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
      });
    }

    // Club isolation: foreign-club lead receives identical 404
    if (req.user.role === "club_lead" && event.clubId?.toString() !== req.user.clubId?.toString()) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
      });
    }

    // Registration must belong to event :id
    const registration = await Registration.findOne({ _id: registrationId, eventId: event._id });
    if (!registration) {
      return res.status(404).json({
        success: false,
        message: "Registration not found",
      });
    }

    if (!registration.attended || registration.status !== "registered") {
      return res.status(400).json({
        success: false,
        message: "Certificate can only be issued to students who attended the event",
      });
    }

    const result = await issueCertificateForRegistration({
      registrationId: registration._id,
      actorId: req.user.id,
    });

    const statusCode = result.isNew ? 201 : 200;
    const message = result.isNew
      ? "Certificate issued successfully"
      : "Certificate already issued";

    return res.status(statusCode).json({
      success: true,
      message,
      data: result.certificate,
    });
  } catch (error) {
    const status = error.status || 500;
    return res.status(status).json({
      success: false,
      message: error.message || "Failed to issue certificate",
    });
  }
}

/**
 * Fetch all certificates for the currently authenticated student.
 * Reads from the immutable snapshots, capped at 50, sorted newest first.
 */
export async function getMyCertificates(req, res) {
  try {
    const limit = Math.min(Math.max(1, parseInt(req.query.limit, 10) || 50), 50);

    const certificates = await Certificate.find({ userId: req.user.id })
      .sort({ issuedAt: -1, _id: -1 })
      .limit(limit)
      .lean();

    return res.status(200).json({
      success: true,
      data: certificates,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to retrieve certificates",
    });
  }
}

/**
 * Public certificate verification endpoint.
 * Validates 32-hex string format without querying the database on invalid formats.
 * Sets Cache-Control: no-store and returns strictly non-sensitive snapshot fields.
 */
export async function verifyCertificate(req, res) {
  try {
    const { verificationId } = req.params;

    // Validate format: must be exactly 32 hex characters
    if (typeof verificationId !== "string" || !/^[a-f0-9]{32}$/i.test(verificationId.trim())) {
      return res.status(404).json({
        success: false,
        message: "Certificate not found or invalid verification ID",
      });
    }

    res.set("Cache-Control", "no-store");

    const cert = await Certificate.findOne({
      verificationId: verificationId.trim().toLowerCase(),
    }).lean();

    if (!cert) {
      return res.status(404).json({
        success: false,
        message: "Certificate not found or invalid verification ID",
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        verificationId: cert.verificationId,
        studentName: cert.studentName,
        eventTitle: cert.eventTitle,
        clubName: cert.clubName,
        eventDate: cert.eventDate,
        issuedAt: cert.issuedAt,
        valid: !cert.revokedAt,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to verify certificate",
    });
  }
}

