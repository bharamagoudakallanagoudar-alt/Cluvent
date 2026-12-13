import crypto from "node:crypto";
import Event from "../models/Event.js";
import VolunteerApplication from "../models/VolunteerApplication.js";

/** Claims one event slot and finalizes a pending application without a multi-document transaction. */
export async function approveVolunteerApplication({ applicationId, eventId, reviewerId }) {
  const claimToken = crypto.randomUUID();
  const claiming = await VolunteerApplication.findOneAndUpdate(
    { _id: applicationId, eventId, status: "pending" },
    {
      $set: {
        status: "approving",
        approvalClaimedAt: new Date(),
        approvalClaimToken: claimToken,
        reviewedBy: reviewerId,
      },
    },
    { new: true }
  );

  if (!claiming) {
    const current = await VolunteerApplication.findOne({ _id: applicationId, eventId });
    if (current?.status === "approved") return { approved: true, duplicate: true, application: current };
    return { approved: false, reason: current ? "APPLICATION_NOT_PENDING" : "APPLICATION_NOT_FOUND" };
  }

  const slot = await Event.findOneAndUpdate(
    {
      _id: eventId,
      status: "approved",
      "volunteerRecruitment.enabled": true,
      $and: [
        {
          $or: [
            { "volunteerRecruitment.deadline": null },
            { "volunteerRecruitment.deadline": { $gt: new Date() } },
          ],
        },
        {
          $or: [
            { approvedApplicationIds: claiming._id },
            {
              $expr: {
                $lt: [
                  { $size: { $ifNull: ["$approvedApplicationIds", []] } },
                  "$volunteerRecruitment.required",
                ],
              },
            },
          ],
        },
      ],
    },
    { $addToSet: { approvedApplicationIds: claiming._id } },
    { new: true }
  );

  if (!slot) {
    await VolunteerApplication.updateOne(
      { _id: claiming._id, status: "approving", approvalClaimToken: claimToken },
      {
        $set: { status: "pending", approvalClaimedAt: null, approvalClaimToken: null, reviewedBy: null },
      }
    );
    return { approved: false, reason: "VOLUNTEER_SLOTS_FULL_OR_CLOSED" };
  }

  const application = await VolunteerApplication.findOneAndUpdate(
    { _id: claiming._id, status: "approving", approvalClaimToken: claimToken },
    {
      $set: { status: "approved", reviewedAt: new Date(), approvalClaimToken: null },
    },
    { new: true }
  );

  if (!application) {
    return { approved: false, reason: "APPROVAL_RECONCILIATION_REQUIRED", slotClaimed: true };
  }
  return { approved: true, duplicate: false, application };
}
