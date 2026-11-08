import mongoose from "mongoose";

const loginLogSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    role: {
      type: String,
      enum: ["student", "club_lead", "admin"],
      default: null,
    },
    success: {
      type: Boolean,
      required: [true, "Success status is required"],
    },
    ip: {
      type: String,
      default: "",
    },
    deviceType: {
      type: String,
      default: "unknown",
    },
    browser: {
      type: String,
      default: "unknown",
    },
    os: {
      type: String,
      default: "unknown",
    },
    sessionId: {
      type: String,
      default: null,
    },
    failureReason: {
      type: String,
      enum: ["bad_password", "locked", "account_not_active"],
      default: null,
    },
    loggedInAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
    loggedOutAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// TTL index: auto-deletes document 90 days after loggedInAt (90 * 24 * 60 * 60 = 7776000 seconds)
loginLogSchema.index({ loggedInAt: 1 }, { expireAfterSeconds: 7776000 });

const LoginLog = mongoose.models.LoginLog || mongoose.model("LoginLog", loginLogSchema);

export default LoginLog;
