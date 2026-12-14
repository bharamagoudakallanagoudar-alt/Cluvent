import mongoose from "mongoose";
import Event from "../models/Event.js";
import VolunteerApplication from "../models/VolunteerApplication.js";

/** Resolves interrupted approval steps. Defaults to preview-only mode. */
export async function reconcileVolunteerApprovals(options = {}) {
  const apply = Boolean(options.apply || options.isApply);
  const uri = options.mongoUri || process.env.MONGO_URI;
  if (!uri && mongoose.connection.readyState === 0) {
    throw new Error("MONGO_URI environment variable is required.");
  }
  const shouldDisconnect = options.disconnect ?? (mongoose.connection.readyState === 0);
  if (mongoose.connection.readyState === 0) await mongoose.connect(uri, { autoIndex: false });
  const log = options.log !== false ? (...args) => console.log(...args) : () => {};

  const stuck = await VolunteerApplication.find({ status: "approving" }).select("+approvalClaimToken").lean();
  const actions = [];
  for (const application of stuck) {
    const event = await Event.findById(application.eventId).setOptions({ includeArchived: true }).select("approvedApplicationIds").lean();
    const slotClaimed = Boolean(event?.approvedApplicationIds?.some((id) => id.toString() === application._id.toString()));
    const nextStatus = slotClaimed ? "approved" : "pending";
    actions.push({ applicationId: application._id, eventId: application.eventId, slotClaimed, nextStatus });
    log(`[${apply ? "APPLY" : "DRY-RUN"}] ${application._id}: ${slotClaimed ? "finalize approved" : "return to pending"}`);

    if (apply) {
      await VolunteerApplication.updateOne(
        { _id: application._id, status: "approving" },
        {
          $set: {
            status: nextStatus,
            approvalClaimedAt: null,
            approvalClaimToken: null,
            ...(slotClaimed ? { reviewedAt: new Date() } : { reviewedBy: null, reviewedAt: null }),
          },
        }
      );
    }
  }

  if (!actions.length) log("No stuck volunteer approvals found.");
  else if (!apply) log("DRY-RUN: no applications were changed. Pass --apply to reconcile.");
  if (shouldDisconnect) await mongoose.disconnect();
  return { applied: apply, scanned: stuck.length, actions };
}

if (process.argv[1]?.endsWith("reconcileVolunteerApprovals.js")) {
  reconcileVolunteerApprovals({ apply: process.argv.includes("--apply") })
    .then(() => process.exit(0))
    .catch((error) => {
      console.error("Volunteer approval reconciliation error:", error.message);
      process.exit(1);
    });
}
