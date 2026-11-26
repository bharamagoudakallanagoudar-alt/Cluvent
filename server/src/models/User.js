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
    passwordHash: {
      type: String,
      required: function () {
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
      enum: ["student", "club_lead", "admin"],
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
      default: null,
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
    accountStatus: {
      type: String,
      enum: ["active", "pending", "rejected", "suspended"],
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
  },
  {
    timestamps: true,
  }
);

userSchema.index(
  { googleSub: 1 },
  {
    unique: true,
    partialFilterExpression: { googleSub: { $type: "string" } },
  }
);

const User = mongoose.models.User || mongoose.model("User", userSchema);

export default User;

