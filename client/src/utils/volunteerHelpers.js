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
