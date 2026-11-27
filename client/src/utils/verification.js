/**
 * Verification status labels and tones for both proctor and student surfaces.
 */

export const PROFILE_STATUS_META = Object.freeze({
  verified: { label: "Verified", tone: "success" },
  unverified: { label: "Awaiting verification", tone: "warning" },
  needs_correction: { label: "Needs correction", tone: "danger" },
});

export const LEDGER_STATUS_META = Object.freeze({
  verified: { label: "Verified by Proctor", tone: "success" },
  pending: { label: "Pending Proctor Verification", tone: "warning" },
  rejected: { label: "Rejected by Proctor", tone: "danger" },
});

export function getProfileStatusMeta(status) {
  return PROFILE_STATUS_META[status] || PROFILE_STATUS_META.unverified;
}

export function getLedgerVerificationStatus(row) {
  if (row?.status === "revoked" && row?.verification?.status === "rejected") {
    return "rejected";
  }
  return row?.verification?.status || "pending";
}

export function getLedgerStatusMeta(rowOrStatus) {
  const status =
    typeof rowOrStatus === "string" ? rowOrStatus : getLedgerVerificationStatus(rowOrStatus);
  return LEDGER_STATUS_META[status] || LEDGER_STATUS_META.pending;
}

export function isLedgerPending(row) {
  return row?.status !== "revoked" && getLedgerVerificationStatus(row) === "pending";
}

export function getRejectedNote(row) {
  if (getLedgerVerificationStatus(row) !== "rejected") return null;
  const note = row?.verification?.note;
  return typeof note === "string" && note.trim() ? note.trim() : null;
}
