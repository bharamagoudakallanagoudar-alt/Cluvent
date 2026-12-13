import mongoose from "mongoose";

const pointsLedgerSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User ID is required"],
      index: true,
    },
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Event",
      required: [true, "Event ID is required"],
      index: true,
    },
    registrationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Registration",
      default: null,
    },
    sourceType: {
      type: String,
      enum: ["attendee", "volunteer"],
      default: "attendee",
      required: true,
    },
    volunteerApplicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "VolunteerApplication",
      default: null,
    },
    hoursWorkedSnapshot: {
      type: Number,
      min: [0, "Hours worked cannot be negative"],
      default: null,
    },
    role: {
      type: String,
      required: [true, "Role is required"],
      trim: true,
    },
    categoryCode: {
      type: String,
      required: [true, "Category code is required"],
      uppercase: true,
      trim: true,
    },
    categoryGroup: {
      type: String,
      enum: ["college_events", "ngo_volunteering"],
      required: [true, "Category group is required"],
    },
    nominalPoints: {
      type: Number,
      required: [true, "Nominal points are required"],
      min: [0, "Nominal points cannot be negative"],
      default: 0,
    },
    points: {
      type: Number,
      min: [0, "Points cannot be negative"],
      default: 0,
    },
    isCapped: {
      type: Boolean,
      default: false,
    },
    cappedReason: {
      type: String,
      default: null,
    },
    status: {
      type: String,
      enum: ["pending", "credited", "adjusted", "revoked"],
      default: "pending",
      index: true,
    },
    verification: {
      status: {
        type: String,
        enum: ["pending", "verified", "rejected"],
        default: "pending",
        index: true,
      },
      by: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
      },
      at: {
        type: Date,
        default: null,
      },
      note: {
        type: String,
        default: null,
        maxlength: 500,
      },
    },
    creditedAt: {
      type: Date,
      default: Date.now,
    },
    creditedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    adjustedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    adjustmentReason: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// One attendee and one volunteer ledger entry can exist per student/event.
pointsLedgerSchema.index({ userId: 1, eventId: 1, sourceType: 1 }, { unique: true });
pointsLedgerSchema.index({ userId: 1, "verification.status": 1, status: 1 });

const PointsLedger = mongoose.models.PointsLedger || mongoose.model("PointsLedger", pointsLedgerSchema);

export default PointsLedger;
