import mongoose from "mongoose";

const activityOptionSchema = new mongoose.Schema(
  {
    optionKey: {
      type: String,
      required: [true, "Option key is required"],
      trim: true,
      uppercase: true,
      match: [/^[A-Z0-9_]+$/, "Option key must be alphanumeric uppercase with underscores"],
    },
    name: {
      type: String,
      required: [true, "Option name is required"],
      trim: true,
    },
    points: {
      type: Number,
      required: [true, "Option points are required"],
      min: [1, "Points must be at least 1"],
      max: [20, "Points cannot exceed 20"],
    },
    description: {
      type: String,
      trim: true,
      default: "",
    },
  },
  { _id: true }
);

const activityCategorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Category name is required"],
      trim: true,
    },
    categoryCode: {
      type: String,
      required: [true, "Category code is required"],
      uppercase: true,
      trim: true,
      match: [/^[A-Z0-9_]+$/, "Category code must be alphanumeric uppercase with underscores"],
    },
    group: {
      type: String,
      enum: ["college_events", "ngo_volunteering"],
      required: [true, "Category group is required"],
    },
    maxPointsPerCategory: {
      type: Number,
      default: 20,
      min: [1, "Category max points must be at least 1"],
      max: [20, "Category max points cannot exceed 20"],
    },
    options: {
      type: [activityOptionSchema],
      validate: [
        (opts) => Array.isArray(opts) && opts.length > 0,
        "Category must have at least one option",
      ],
    },
    active: {
      type: Boolean,
      default: true,
      index: true,
    },
    description: {
      type: String,
      trim: true,
      default: "",
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

activityCategorySchema.index({ categoryCode: 1 }, { unique: true });
activityCategorySchema.index({ group: 1, active: 1 });

const ActivityCategory =
  mongoose.models.ActivityCategory || mongoose.model("ActivityCategory", activityCategorySchema);

export default ActivityCategory;
