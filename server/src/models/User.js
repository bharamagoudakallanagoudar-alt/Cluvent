import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
    },
    legalConsentAcceptedAt: {
      type: Date,
      default: null,
    },
    legalConsentPolicyVersion: {
      type: String,
      default: null,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: function () {
        if (this.role === "proctor") return false;
        return !this.googleSub;
      },
      default: null,
    },
    googleSub: {
      type: String,
      trim: true,
    },
    section: {
      type: String,
      trim: true,
      uppercase: true,
      default: null,
    },
    role: {
      type: String,
      enum: ["student", "club_lead", "admin", "proctor"],
      default: "student",
      required: true,
    },
    branch: {
      type: String,
      trim: true,
      default: null,
    },
    year: {
      type: Number,
      default: null,
    },
    rollNo: {
      type: String,
      trim: true,
      uppercase: true,
      default: null,
    },
    profileVerification: {
      status: {
        type: String,
        enum: ["unverified", "verified", "needs_correction"],
        default: "unverified",
      },
      verifiedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
      },
      verifiedAt: {
        type: Date,
        default: null,
      },
      note: {
        type: String,
        default: null,
        maxlength: 500,
      },
    },
    clubId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Club",
      default: null,
    },
    skillsEarned: {
      type: Map,
      of: Number,
      default: () => new Map(),
    },
    pointsTotal: {
      type: Number,
      default: 0,
      min: 0,
    },
    isLateralEntry: {
      type: Boolean,
      default: false,
    },
    pointsCollegeEvents: {
      type: Number,
      default: 0,
      min: 0,
    },
    pointsNgoVolunteering: {
      type: Number,
      default: 0,
      min: 0,
    },
    pointsByCategory: {
      type: Object,
      default: () => ({}),
    },
    requestedClubName: {
      type: String,
      trim: true,
      minlength: 1,
      maxlength: 100,
      default: null,
    },
    accountStatus: {
      type: String,
      enum: ["active", "pending", "approving", "rejected", "suspended"],
      default: "pending",
      required: true,
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    rejectionReason: {
      type: String,
      default: null,
    },
    failedLoginCount: {
      type: Number,
      default: 0,
      select: false,
    },
    lockedUntil: {
      type: Date,
      default: null,
      select: false,
    },
    registrationQuotaReservations: {
      type: [
        {
          _id: false,
          token: { type: String, required: true },
          registrationId: { type: mongoose.Schema.Types.ObjectId, ref: "Registration", default: null },
          eventId: { type: mongoose.Schema.Types.ObjectId, ref: "Event", required: true },
          endTime: { type: Date, required: true },
          createdAt: { type: Date, required: true },
        },
      ],
      default: [],
      select: false,
    },
    registrationQuotaInitialized: {
      type: Boolean,
      default: false,
      select: false,
    },
    registrationQuotaVersion: {
      type: Number,
      default: 0,
      select: false,
    },
    tokenVersion: {
      type: Number,
      default: 0,
    },
    passwordResetTokenHash: {
      type: String,
      default: null,
      select: false,
    },
    passwordResetExpiresAt: {
      type: Date,
      default: null,
      select: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.passwordHash;
        delete ret.failedLoginCount;
        delete ret.lockedUntil;
        delete ret.registrationQuotaReservations;
        delete ret.registrationQuotaInitialized;
        delete ret.registrationQuotaVersion;
        delete ret.tokenVersion;
        delete ret.passwordResetTokenHash;
        delete ret.passwordResetExpiresAt;
        return ret;
      },
    },
  }
);

userSchema.index(
  { googleSub: 1 },
  {
    unique: true,
    partialFilterExpression: { googleSub: { $type: "string" } },
  }
);

userSchema.index({ role: 1, branch: 1, section: 1 });
userSchema.index({ "profileVerification.status": 1 });

const User = mongoose.models.User || mongoose.model("User", userSchema);

export default User;

