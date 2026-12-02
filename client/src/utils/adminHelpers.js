/**
 * client/src/utils/adminHelpers.js
 *
 * Pure helpers for the Admin Dashboard (T19b-2-lite):
 * - Event approval queue filter tabs & URL query parsing
 * - Reject reason validation (trimmed 1..500 chars)
 * - Unassigned club selector options & applicant preselection logic
 * - Admin venue calendar booking display with safe masked fallback
 */

export const ADMIN_EVENT_QUEUE_TABS = Object.freeze([
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
  { key: "all", label: "All" },
]);

export const REJECT_REASON_MAX = 500;

export function parseAdminQueueQuery(searchParams) {
  const rawStatus = (searchParams.get("status") || "pending").toLowerCase();
  const allowed = new Set(ADMIN_EVENT_QUEUE_TABS.map((t) => t.key));
  const status = allowed.has(rawStatus) ? rawStatus : "pending";

  const rawPage = Number.parseInt(searchParams.get("page") || "1", 10);
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;

  return { status, page };
}

export function buildAdminQueueSearchParams({ status = "pending", page = 1 } = {}) {
  const params = new URLSearchParams();
  if (status && status !== "pending") params.set("status", status);
  if (page > 1) params.set("page", String(page));
  return params;
}

export function validateRejectReason(reason) {
  if (typeof reason !== "string") {
    return {
      valid: false,
      trimmed: "",
      length: 0,
      error: "Rejection reason is required.",
    };
  }
  const trimmed = reason.trim();
  if (!trimmed) {
    return {
      valid: false,
      trimmed: "",
      length: 0,
      error: "Rejection reason is required.",
    };
  }
  if (trimmed.length > REJECT_REASON_MAX) {
    return {
      valid: false,
      trimmed,
      length: trimmed.length,
      error: `Rejection reason must not exceed ${REJECT_REASON_MAX} characters.`,
    };
  }
  return {
    valid: true,
    trimmed,
    length: trimmed.length,
    error: null,
  };
}

/**
 * Filters clubs strictly to unassigned ones (leadId === null) and determines
 * whether a pending applicant's requested club can be preselected or was claimed.
 */
export function resolveLeadClubSelection(lead, clubs = []) {
  const list = Array.isArray(clubs) ? clubs : [];
  const unassignedClubs = list.filter((club) => club && club.leadId === null);

  const reqClubId = lead?.clubId ? String(lead.clubId) : "";
  if (!reqClubId) {
    return {
      unassignedClubs,
      initialClubId: "",
      requestedClubClaimed: false,
      requestedClubName: null,
      claimedByName: null,
    };
  }

  const requestedClub = list.find((c) => String(c.id || c._id) === reqClubId);
  if (!requestedClub) {
    return {
      unassignedClubs,
      initialClubId: "",
      requestedClubClaimed: false,
      requestedClubName: null,
      claimedByName: null,
    };
  }

  if (requestedClub.leadId !== null) {
    return {
      unassignedClubs,
      initialClubId: "",
      requestedClubClaimed: true,
      requestedClubName: requestedClub.name || "Requested club",
      claimedByName: requestedClub.leadName || "another lead",
    };
  }

  return {
    unassignedClubs,
    initialClubId: String(requestedClub.id || requestedClub._id),
    requestedClubClaimed: false,
    requestedClubName: requestedClub.name || null,
    claimedByName: null,
  };
}

/**
 * Formats a venue booking for VenueClashCalendar.
 * When adminMode is true, displays full title and clubName when both exist;
 * if title or clubName is missing (e.g., masked payload), falls back cleanly to "Booked".
 */
export function resolveVenueCalendarBooking(booking, adminMode = false) {
  if (!adminMode) {
    if (!booking || booking.isOwnClub === false) {
      return {
        label: "Booked",
        chipText: "Booked",
        clubName: null,
        isMasked: true,
        isOwn: false,
      };
    }
    return {
      label: booking.title || "Club Event",
      chipText: "Your club",
      clubName: null,
      isMasked: false,
      isOwn: true,
    };
  }

  const title = typeof booking?.title === "string" ? booking.title.trim() : "";
  const clubName = typeof booking?.clubName === "string" ? booking.clubName.trim() : "";
  if (!booking || !title || !clubName) {
    return {
      label: "Booked",
      chipText: "Booked",
      clubName: null,
      isMasked: true,
      isOwn: false,
    };
  }

  return {
    label: title,
    chipText: clubName,
    clubName,
    isMasked: false,
    isOwn: true,
  };
}
