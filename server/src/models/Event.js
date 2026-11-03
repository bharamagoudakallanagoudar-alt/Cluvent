import mongoose from "mongoose";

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
    },
    description: {
      type: String,
      trim: true,
      default: "",
    },
    category: {
      type: String,
      required: [true, "Category is required"],
      trim: true,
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
      required: [true, "Seat limit is required"],
      min: [1, "Seat limit must be at least 1"],
    },
    registeredCount: {
      type: Number,
      default: 0,
      min: [0, "Registered count cannot be negative"],
    },
    registrationDeadline: {
      type: Date,
      required: [true, "Registration deadline is required"],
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
