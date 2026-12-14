export const VOLUNTEER_STATUS_LABELS = {
  pending: "Pending",
  approving: "Pending",
  approved: "Approved",
  rejected: "Not selected",
  withdrawn: "Withdrawn",
};

export function getVolunteerSlotsAvailable(summary, now = new Date()) {
  if (!summary?.enabled) return { open: false, slots: 0, reason: "closed" };
  if (summary.deadline && new Date(summary.deadline) <= now) return { open: false, slots: 0, reason: "closed" };
  const slots = Math.max(0, Number(summary.slotsAvailable) || 0);
  return { open: slots > 0, slots, reason: slots > 0 ? null : "full" };
}

export function getVolunteerStatusLabel(status) {
  return VOLUNTEER_STATUS_LABELS[status] || "Pending";
}

export function getClubVolunteerStatusLabel(status) {
  const labels = {
    pending: "Pending review",
    approving: "Approval in progress",
    approved: "Approved",
    rejected: "Rejected",
    withdrawn: "Withdrawn",
  };
  return labels[status] || "Unknown status";
}

export function getVolunteerPointsStatusLabel(status) {
  const labels = {
    not_proposed: "Points not proposed",
    pending: "Pending Proctor",
    verified: "Verified",
    rejected: "Rejected by Proctor",
  };
  return labels[status] || "Points status unavailable";
}

export function mapVolunteerManagementError(error) {
  const code = error?.data?.code || error?.code;
  const messages = {
    VOLUNTEER_SLOTS_FULL_OR_CLOSED: "There are no volunteer slots available for this event.",
    APPLICATION_NOT_PENDING: "This application has already been reviewed.",
    APPLICATION_NOT_FOUND: "This volunteer application is no longer available. Refresh the list.",
    INVALID_REVIEW_DECISION: "Choose whether to approve or reject this application.",
    INVALID_VOLUNTEER_ATTENDANCE: "Enter attendance and hours from 0 to 24.",
    VOLUNTEER_EVENT_NOT_ENDED: "Volunteer points can be proposed after the event ends.",
    VOLUNTEER_POINTS_ALREADY_PROPOSED: "Points have already been proposed for this volunteer.",
    VOLUNTEER_POINTS_UNAVAILABLE: "This event does not have a volunteer points option.",
  };
  return messages[code] || error?.data?.message || error?.message || "Couldn’t update volunteer details. Please try again.";
}

export function mapVolunteerError(error) {
  const code = error?.data?.code || error?.code;
  const messages = {
    VOLUNTEER_APPLICATION_EXISTS: "You’ve already applied to volunteer for this event.",
    VOLUNTEER_APPLICATIONS_CLOSED: "Volunteer applications are closed.",
    VOLUNTEER_SLOTS_FULL_OR_CLOSED: "Volunteer slots are full or closed.",
    VOLUNTEER_POINTS_UNAVAILABLE: "Volunteer points are not configured for this event.",
    VOLUNTEER_RATE_LIMITED: "You’ve made several volunteer requests. Please try again shortly.",
  };
  return messages[code] || error?.message || "Couldn’t submit your volunteer application. Please try again.";
}

export function summarizeVolunteerSources(sourceTallies = {}) {
  const zero = { total: 0, verified: 0, pending: 0 };
  const attendee = sourceTallies.attendee || zero;
  const volunteer = sourceTallies.volunteer || zero;
  return { attendee: { ...zero, ...attendee }, volunteer: { ...zero, ...volunteer } };
}

export function getVolunteerPointsVerification(application, ledger = []) {
  const entry = ledger.find((row) =>
    row.volunteerApplicationId === application?.id ||
    row.volunteerApplicationId === application?._id ||
    row._id === application?.pointsLedgerId
  );
  if (!entry) return "Not proposed";
  if (entry.verification?.status === "verified") return "Verified";
  if (entry.verification?.status === "rejected") return "Rejected";
  return "Pending verification";
}
