import mongoose from "mongoose";
import { ALLOWED_BRANCHES, ALLOWED_SECTIONS } from "../constants/academic.js";

const proctorAssignmentSchema = new mongoose.Schema(
  {
    proctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Proctor ID is required"],
      index: true,
    },
    branch: {
      type: String,
      required: [true, "Branch is required"],
      enum: ALLOWED_BRANCHES,
    },
    batch: {
      type: String,
      required: [true, "2-digit batch code is required"],
      match: [/^\d{2}$/, "Batch must be a 2-digit code (e.g. '23')"],
      trim: true,
    },
    sections: {
      type: [
        {
          type: String,
          enum: ALLOWED_SECTIONS,
          trim: true,
          uppercase: true,
        },
      ],
      validate: [
        (v) => Array.isArray(v) && v.length > 0,
        "At least one section must be assigned",
      ],
      required: true,
    },
    active: {
      type: Boolean,
      default: true,
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

// Partial unique multikey index: rejects two active assignments that share a section for the same branch and batch
proctorAssignmentSchema.index(
  { branch: 1, batch: 1, sections: 1 },
  { unique: true, partialFilterExpression: { active: true } }
);

// Query optimization for proctor's active assignments
proctorAssignmentSchema.index({ proctorId: 1, active: 1 });

const ProctorAssignment =
  mongoose.models.ProctorAssignment ||
  mongoose.model("ProctorAssignment", proctorAssignmentSchema);

export default ProctorAssignment;
