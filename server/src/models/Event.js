import mongoose from "mongoose";

export const EVENT_CATEGORIES = [
  "Technical",
  "Workshop",
  "Hackathon",
  "Cultural",
  "Sports",
  "Social",
  "General",
];

const eventSchema = new mongoose.Schema(
  {
    clubId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Club",
      required: [true, "Club ID is required"],
    },
    title: {
      type: String,
      required: [true, "Title is required"],
      trim: true,
      minlength: [1, "Title must not be empty"],
      maxlength: [100, "Title must not exceed 100 characters"],
    },
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: [2000, "Description must not exceed 2000 characters"],
    },
    category: {
      type: String,
      required: [true, "Category is required"],
      trim: true,
      maxlength: [50, "Category must not exceed 50 characters"],
      enum: {
        values: EVENT_CATEGORIES,
        message: "{VALUE} is not a valid category",
      },
      set: (v) => {
        if (typeof v !== "string") return v;
        const trimmed = v.trim();
        const matched = EVENT_CATEGORIES.find(
          (c) => c.toLowerCase() === trimmed.toLowerCase()
        );
        return matched || trimmed;
      },
    },
    venueId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Venue",
      required: [true, "Venue ID is required"],
    },
    startTime: {
      type: Date,
      required: [true, "Start time is required"],
    },
    endTime: {
      type: Date,
      required: [true, "End time is required"],
      validate: {
        validator: function (value) {
          if (!value || !this.startTime) return true;
          return value > this.startTime;
        },
        message: "End time must be after start time",
      },
    },
    seatLimit: {
      type: Number,
      default: null,
      min: [1, "Seat limit must be at least 1"],
    },
    registeredCount: {
      type: Number,
      default: 0,
      min: [0, "Registered count cannot be negative"],
    },
    registrationDeadline: {
      type: Date,
      default: null,
      validate: {
        validator: function (value) {
          if (!value || !this.startTime) return true;
          return value <= this.startTime;
        },
        message: "Registration deadline must be on or before start time",
      },
    },
    status: {
      type: String,
      enum: ["draft", "pending", "approved", "rejected", "completed", "cancelled"],
      default: "pending",
      required: true,
    },
    rejectionReason: {
      type: String,
      default: null,
      trim: true,
      maxlength: [500, "Rejection reason must not exceed 500 characters"],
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
    rejectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    rejectedAt: {
      type: Date,
      default: null,
    },
    skillsTagged: {
      type: [String],
      default: [],
    },
    activityPoints: {
      type: Number,
      default: 0,
      min: [0, "Activity points cannot be negative"],
    },
    // Activity Points category snapshot and lifecycle (T15)
    activityCategorySnapshot: {
      categoryId: { type: mongoose.Schema.Types.ObjectId, ref: "ActivityCategory", default: null },
      categoryCode: { type: String, uppercase: true, trim: true, default: null },
      categoryName: { type: String, trim: true, default: null },
      group: { type: String, enum: ["college_events", "ngo_volunteering", null], default: null },
      categoryMaxPoints: { type: Number, default: 20 },
      options: [
        {
          optionKey: { type: String, required: true, uppercase: true, trim: true },
          name: { type: String, required: true, trim: true },
          points: { type: Number, required: true },
        },
      ],
      defaultOptionKey: { type: String, default: null },
      defaultPoints: { type: Number, default: 0 },
    },
    pointsStatus: {
      type: String,
      enum: ["not_applicable", "pending_event_end", "ready_to_credit", "crediting", "credited"],
      default: "not_applicable",
      index: true,
    },
    pointsCreditedAt: {
      type: Date,
      default: null,
    },
    pointsCreditedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    pointsCrediting: {
      startedAt: { type: Date, default: null },
      by: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    },
    posterUrl: {
      type: String,
      trim: true,
      default: "",
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Created by user ID is required"],
    },
    archived: {
      type: Boolean,
      default: false,
    },
    // Future-ready fields (UPDATES.md Section 8) - non-writable in T7
    waitlistEnabled: {
      type: Boolean,
      default: false,
    },
    offerWindowHours: {
      type: Number,
      default: 6,
      min: 1,
      max: 48,
    },
    registrationOpensAt: {
      type: Date,
      default: null,
    },
    waitlistCounter: {
      type: Number,
      default: 0,
    },
    volunteerPoints: {
      type: Number,
      default: 0,
      min: 0,
    },
    volunteerRecruitment: {
      enabled: {
        type: Boolean,
        default: false,
      },
      required: {
        type: Number,
        default: 0,
      },
      roles: {
        type: [String],
        default: [],
      },
      deadline: {
        type: Date,
        default: null,
      },
    },
    approvedApplicationIds: {
      type: [mongoose.Schema.Types.ObjectId],
      ref: "VolunteerApplication",
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

// Indexes
eventSchema.index({ venueId: 1, startTime: 1, endTime: 1 });
eventSchema.index({ venueId: 1, status: 1, startTime: 1, endTime: 1 });

// Pre-query hook: hide archived events unless includeArchived is true or explicitly queried
const queryHooks = [
  "find",
  "findOne",
  "findOneAndUpdate",
  "countDocuments",
  "updateOne",
  "updateMany",
];

queryHooks.forEach((hookName) => {
  eventSchema.pre(hookName, function () {
    const options = this.getOptions() || {};
    if (options.includeArchived) {
      return;
    }

    const query = this.getQuery() || {};
    if (query.archived === undefined) {
      this.where({ archived: { $ne: true } });
    }
  });
});

const Event = mongoose.models.Event || mongoose.model("Event", eventSchema);

export default Event;
