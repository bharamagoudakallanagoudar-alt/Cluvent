import mongoose from "mongoose";

const clubLeadershipSchema = new mongoose.Schema(
  {
    clubId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Club",
      required: [true, "Club ID is required"],
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User ID is required"],
    },
    role: {
      type: String,
      enum: ["primary", "co-lead"],
      default: "primary",
      required: true,
    },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "terminated"],
      default: "pending",
      required: true,
    },
    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Requested by user ID is required"],
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    startDate: {
      type: Date,
      default: null,
    },
    endDate: {
      type: Date,
      default: null,
    },
    reason: {
      type: String,
      trim: true,
      default: "",
    },
  },
  {
    timestamps: true,
  }
);

clubLeadershipSchema.index({ clubId: 1, userId: 1 });

const ClubLeadership =
  mongoose.models.ClubLeadership || mongoose.model("ClubLeadership", clubLeadershipSchema);

export default ClubLeadership;
