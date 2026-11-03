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
      enum: ["registered", "waitlisted", "cancelled"],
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
  },
  {
    timestamps: true,
  }
);

// Unique compound index: a student cannot register twice for the same event
registrationSchema.index({ eventId: 1, userId: 1 }, { unique: true });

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
