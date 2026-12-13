import mongoose from "mongoose";

const volunteerApplicationSchema = new mongoose.Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Event",
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    role: { type: String, trim: true, maxlength: 80, default: "Volunteer" },
    status: {
      type: String,
      enum: ["pending", "approving", "approved", "rejected", "withdrawn"],
      default: "pending",
      required: true,
      index: true,
    },
    approvalClaimedAt: { type: Date, default: null },
    approvalClaimToken: { type: String, default: null, select: false },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    reviewedAt: { type: Date, default: null },
    attendanceStatus: { type: String, enum: ["unmarked", "attended", "absent"], default: "unmarked" },
    hoursWorked: { type: Number, min: 0, max: 24, default: null },
    pointsLedgerId: { type: mongoose.Schema.Types.ObjectId, ref: "PointsLedger", default: null },
  },
  { timestamps: true }
);

volunteerApplicationSchema.index({ eventId: 1, userId: 1 }, { unique: true });
volunteerApplicationSchema.index({ eventId: 1, status: 1, createdAt: 1 });

const VolunteerApplication = mongoose.models.VolunteerApplication ||
  mongoose.model("VolunteerApplication", volunteerApplicationSchema);

export default VolunteerApplication;
