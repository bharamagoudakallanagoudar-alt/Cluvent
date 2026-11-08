import mongoose from "mongoose";

const certificateSchema = new mongoose.Schema(
  {
    registrationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Registration",
      required: [true, "Registration ID is required"],
      unique: true,
    },
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Event",
      required: [true, "Event ID is required"],
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User ID is required"],
    },
    verificationId: {
      type: String,
      required: [true, "Verification ID is required"],
      unique: true,
      trim: true,
    },
    issuedAt: {
      type: Date,
      default: Date.now,
    },
    issuedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    // Immutable snapshots captured at issue time (read by verify and /me/certificates)
    studentName: {
      type: String,
      required: [true, "Student name snapshot is required"],
      trim: true,
    },
    eventTitle: {
      type: String,
      required: [true, "Event title snapshot is required"],
      trim: true,
    },
    clubName: {
      type: String,
      required: [true, "Club name snapshot is required"],
      trim: true,
    },
    eventDate: {
      type: Date,
      required: [true, "Event date snapshot is required"],
    },
    revokedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Compound unique index ensuring only one certificate per student per event
certificateSchema.index({ eventId: 1, userId: 1 }, { unique: true });

const Certificate = mongoose.models.Certificate || mongoose.model("Certificate", certificateSchema);

export default Certificate;
