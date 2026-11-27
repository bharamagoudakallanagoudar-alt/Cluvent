import mongoose from "mongoose";

const auditLogSchema = new mongoose.Schema(
  {
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Actor ID is required"],
    },
    role: {
      type: String,
      enum: ["student", "club_lead", "admin", "proctor"],
      required: [true, "Role is required"],
    },
    action: {
      type: String,
      required: [true, "Action is required"],
      trim: true,
    },
    targetType: {
      type: String,
      required: [true, "Target type is required"],
      trim: true,
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    details: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({}),
    },
    createdAt: {
      type: Date,
      default: Date.now,
      immutable: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false }, // strictly append-only, no updatedAt
  }
);

// Pre-hooks to strictly enforce append-only behavior (no updates or deletes allowed)
const throwAppendOnlyError = function () {
  throw new Error("AuditLog is append-only: updates and deletes are prohibited");
};

const prohibitedQueryHooks = [
  "updateOne",
  "updateMany",
  "findOneAndUpdate",
  "replaceOne",
  "findOneAndReplace",
  "deleteOne",
  "deleteMany",
  "findOneAndDelete",
];

prohibitedQueryHooks.forEach((hookName) => {
  auditLogSchema.pre(hookName, throwAppendOnlyError);
});

auditLogSchema.pre(["deleteOne"], { document: true, query: false }, throwAppendOnlyError);

const AuditLog = mongoose.models.AuditLog || mongoose.model("AuditLog", auditLogSchema);

export default AuditLog;
