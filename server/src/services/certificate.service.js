import crypto from "crypto";
import Certificate from "../models/Certificate.js";
import Registration from "../models/Registration.js";

/**
 * Generates a 32-character lowercase hex verification ID.
 */
export function generateVerificationId() {
  return crypto.randomBytes(16).toString("hex");
}

/**
 * Atomically and idempotently issues a certificate for a verified registration.
 * Captures immutable snapshots of studentName, eventTitle, clubName, eventDate.
 *
 * @param {Object} params
 * @param {string|mongoose.Types.ObjectId} params.registrationId
 * @param {string|mongoose.Types.ObjectId} [params.actorId]
 * @returns {Promise<{ certificate: Object, isNew: boolean }>}
 */
export async function issueCertificateForRegistration({ registrationId, actorId = null }) {
  const registration = await Registration.findById(registrationId)
    .populate("userId", "name")
    .populate({
      path: "eventId",
      select: "title startTime clubId archived",
      populate: { path: "clubId", select: "name" },
      options: { includeArchived: true },
    });

  if (!registration) {
    const error = new Error("Registration not found");
    error.status = 404;
    throw error;
  }

  if (!registration.attended || registration.status !== "registered") {
    const error = new Error("Certificate can only be issued to students who attended the event");
    error.status = 400;
    throw error;
  }

  const studentName = registration.userId?.name || "Student";
  const eventTitle = registration.eventId?.title || "Event";
  const clubName = registration.eventId?.clubId?.name || "BMSCE Club";
  const eventDate = registration.eventId?.startTime || new Date();
  const eventId = registration.eventId?._id || registration.eventId;
  const userId = registration.userId?._id || registration.userId;

  try {
    const cert = await Certificate.create({
      registrationId: registration._id,
      eventId,
      userId,
      verificationId: generateVerificationId(),
      issuedAt: new Date(),
      issuedBy: actorId,
      studentName,
      eventTitle,
      clubName,
      eventDate,
    });

    return { certificate: cert.toObject(), isNew: true };
  } catch (err) {
    // Catch duplicate key race (E11000) on registrationId or { eventId, userId }
    if (err.code === 11000) {
      const existing = await Certificate.findOne({ registrationId: registration._id }).lean();
      if (existing) {
        return { certificate: existing, isNew: false };
      }
    }
    throw err;
  }
}

