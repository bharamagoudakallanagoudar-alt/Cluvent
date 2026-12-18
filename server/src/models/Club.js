import mongoose from "mongoose";

export const normalizeClubName = (name) =>
  String(name || "").normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();

const clubSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Club name is required"],
      unique: true,
      trim: true,
    },
    normalizedName: {
      type: String,
      default: undefined,
    },
    description: {
      type: String,
      trim: true,
      default: "",
    },
    logo: {
      type: String,
      trim: true,
      default: "",
    },
    leadId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

clubSchema.pre("validate", function deriveNormalizedName(next) {
  if (typeof this.name === "string") {
    this.normalizedName = normalizeClubName(this.name);
  }
  next();
});

clubSchema.pre("insertMany", function deriveNormalizedNames(next, documents) {
  for (const document of documents) {
    if (typeof document.name === "string") {
      document.normalizedName = normalizeClubName(document.name);
    }
  }
  next();
});

for (const operation of ["updateOne", "updateMany", "findOneAndUpdate", "replaceOne"]) {
  clubSchema.pre(operation, function deriveNormalizedNameFromUpdate(next) {
    const update = this.getUpdate();
    if (!update || Array.isArray(update)) return next();
    const replacement = update.$set?.name ?? update.name;
    if (typeof replacement === "string") {
      const normalizedName = normalizeClubName(replacement);
      if (update.$set) update.$set.normalizedName = normalizedName;
      else update.normalizedName = normalizedName;
      this.setUpdate(update);
    }
    next();
  });
}

// Backfill existing clubs before building this partial unique index.
clubSchema.index(
  { normalizedName: 1 },
  { unique: true, partialFilterExpression: { normalizedName: { $type: "string" } } }
);

const Club = mongoose.models.Club || mongoose.model("Club", clubSchema);

export default Club;

