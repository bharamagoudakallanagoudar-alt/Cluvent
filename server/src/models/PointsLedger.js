import mongoose from "mongoose";

const pointsLedgerSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User ID is required"],
    },
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Event",
      required: [true, "Event ID is required"],
    },
    points: {
      type: Number,
      required: [true, "Points are required"],
      min: [0, "Points cannot be negative"],
    },
    creditedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

// Compound unique index ensuring idempotent points crediting per user per event (Rule 3)
pointsLedgerSchema.index({ userId: 1, eventId: 1 }, { unique: true });

const PointsLedger = mongoose.models.PointsLedger || mongoose.model("PointsLedger", pointsLedgerSchema);

export default PointsLedger;
