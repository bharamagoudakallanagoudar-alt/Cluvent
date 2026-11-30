import mongoose from "mongoose";

const registrationSchema = new mongoose.Schema(
  {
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
    status: {
      type: String,
      enum: [
        "registered",
        "waitlisted",
        "offered",
        "offer_expired",
        "withdrawn",
        "cancelled",
      ],
      default: "registered",
      required: true,
    },
    qrToken: {
      type: String,
      trim: true,
    },
    attended: {
      type: Boolean,
      default: false,
    },
    attendedAt: {
      type: Date,
      default: null,
    },
    checkedInBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    // Roster role option assigned for activity points crediting (T15)
    pointsRoleKey: {
      type: String,
      trim: true,
      default: null,
    },
    // Future-ready waitlist fields (UPDATES.md Section 5)
    waitlistJoinedAt: {
      type: Date,
      default: null,
    },
    waitlistSeq: {
      type: Number,
      default: null,
    },
    offerExpiresAt: {
      type: Date,
      default: null,
    },
    quotaToken: {
      type: String,
      default: null,
      select: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.quotaToken;
        return ret;
      },
    },
  }
);

// Named partial unique index on active statuses so cancelled/withdrawn students can register again
registrationSchema.index(
  { eventId: 1, userId: 1 },
  {
    name: "uniq_active_registration",
    unique: true,
    partialFilterExpression: {
      status: { $in: ["registered", "waitlisted", "offered"] },
    },
  }
);

// Partial unique index on qrToken so undefined/null registrations never collide
registrationSchema.index(
  { qrToken: 1 },
  {
    unique: true,
    partialFilterExpression: { qrToken: { $type: "string" } },
  }
);

const Registration = mongoose.models.Registration || mongoose.model("Registration", registrationSchema);

export default Registration;
