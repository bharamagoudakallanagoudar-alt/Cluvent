/**
 * client/src/utils/clubHelpers.js
 *
 * Pure helpers for Club Lead dashboard, IST event date/time conversion,
 * live venue clash checks, event form validation, scan response mapping,
 * and URL filter/pagination state.
 */

import { EVENT_CATEGORIES } from "./categories.js";

const IST_OFFSET_MS = 330 * 60 * 1000;
const MAX_EVENT_DURATION_MS = 7 * 24 * 60 * 60 * 1000;
const POINTS_LEASE_MS = 5 * 60 * 1000;

export function buildVolunteerRecruitmentPayload(values, { hasVolunteerOption = false } = {}) {
  const enabled = Boolean(values.volunteerEnabled) && hasVolunteerOption;
  const rawRequired = values.volunteerRequired ?? "0";
  const required = rawRequired === "" ? 0 : Number(rawRequired);
  if (!Number.isInteger(required) || required < 0 || required > 500) {
    return { valid: false, error: "Volunteer slots must be a whole number from 0 to 500." };
  }
  if (enabled && required < 1) {
    return { valid: false, error: "Enter at least one volunteer slot to enable recruitment." };
  }

  const roles = String(values.volunteerRolesText || "")
    .split(",")
    .map((role) => role.trim())
    .filter(Boolean);
  if (roles.length > 20 || roles.some((role) => role.length > 80)) {
    return { valid: false, error: "Enter up to 20 volunteer roles, each no longer than 80 characters." };
  }

  let deadline = null;
  if (values.volunteerDeadlineDate || values.volunteerDeadlineTime) {
    deadline = fromIstFieldsToIso(values.volunteerDeadlineDate, values.volunteerDeadlineTime);
    if (!deadline) {
      return { valid: false, error: "Enter a valid volunteer application deadline in IST." };
    }
  }
  if (enabled && !deadline) {
    return { valid: false, error: "Set a volunteer application deadline to enable recruitment." };
  }

  return {
    valid: true,
    payload: { enabled, required, roles, deadline },
  };
}

export const CLUB_EVENT_FILTER_TABS = Object.freeze([
  { key: "all", label: "All" },
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
  { key: "cancelled", label: "Cancelled" },
]);

const STATUS_META = Object.freeze({
  pending: { label: "Pending", chipClass: "status-pending" },
  approved: { label: "Approved", chipClass: "status-approved" },
  rejected: { label: "Rejected", chipClass: "status-rejected" },
  cancelled: { label: "Cancelled", chipClass: "status-cancelled" },
  completed: { label: "Completed", chipClass: "status-completed" },
  draft: { label: "Draft", chipClass: "status-draft" },
});

export function getEventStatusMeta(status) {
  const key = String(status || "pending").toLowerCase();
  return STATUS_META[key] || { label: status || "Unknown", chipClass: "status-cancelled" };
}

/**
 * Converts a UTC/ISO timestamp to IST (UTC+05:30) { dateStr: "YYYY-MM-DD", timeStr: "HH:mm" }.
 * Uses explicit UTC arithmetic (+330 min) so output is identical regardless of device TZ.
 */
export function toIstDateTimeFields(isoInput) {
  if (!isoInput) return { dateStr: "", timeStr: "" };
  const date = isoInput instanceof Date ? isoInput : new Date(isoInput);
  if (isNaN(date.getTime())) return { dateStr: "", timeStr: "" };

  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  const year = ist.getUTCFullYear();
  const month = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const day = String(ist.getUTCDate()).padStart(2, "0");
  const hours = String(ist.getUTCHours()).padStart(2, "0");
  const minutes = String(ist.getUTCMinutes()).padStart(2, "0");

  return {
    dateStr: `${year}-${month}-${day}`,
    timeStr: `${hours}:${minutes}`,
  };
}

/**
 * Converts IST date ("YYYY-MM-DD") and time ("HH:mm") to an ISO 8601 string with +05:30 offset.
 * Returns null if dateStr/timeStr is missing or represents an invalid calendar date (e.g. Feb 30).
 */
export function fromIstFieldsToIso(dateStr, timeStr) {
  if (typeof dateStr !== "string" || typeof timeStr !== "string") return null;
  const dTrim = dateStr.trim();
  const tTrim = timeStr.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dTrim) || !/^\d{2}:\d{2}$/.test(tTrim)) {
    return null;
  }

  const [y, m, d] = dTrim.split("-").map(Number);
  const [hh, mm] = tTrim.split(":").map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31 || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return null;
  }

  // Verify real calendar date via UTC round-trip
  const check = new Date(Date.UTC(y, m - 1, d));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() + 1 !== m ||
    check.getUTCDate() !== d
  ) {
    return null;
  }

  return `${dTrim}T${tTrim}:00.000+05:30`;
}

/**
 * Formats an ISO timestamp for readable IST display (e.g. "20 Nov 2026, 3:30 PM IST").
 */
export function formatIstDateTimeReadable(isoInput) {
  if (!isoInput) return "N/A";
  const d = isoInput instanceof Date ? isoInput : new Date(isoInput);
  if (isNaN(d.getTime())) return "N/A";
  return `${new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(d)} IST`;
}

/**
 * Client-side venue clash detection matching server Core Rule 1:
 * existing.start < new.end && existing.end > new.start (back-to-back allowed),
 * same venueId, active booking status (pending/approved or foreign booking),
 * excluding excludeEventId.
 */
export function findClientVenueClashes({
  venueId,
  startTime,
  endTime,
  excludeEventId = null,
  bookings = [],
}) {
  if (!venueId || !startTime || !endTime || !Array.isArray(bookings)) return [];
  const startMs = new Date(startTime).getTime();
  const endMs = new Date(endTime).getTime();
  if (isNaN(startMs) || isNaN(endMs) || endMs <= startMs) return [];

  const targetVenue = venueId.toString();
  const excludeStr = excludeEventId ? excludeEventId.toString() : null;

  return bookings.filter((booking) => {
    if (!booking) return false;
    const bVenueId =
      (typeof booking.venueId === "object" ? booking.venueId?._id : booking.venueId)?.toString() || "";
    if (bVenueId !== targetVenue) return false;

    const bId = (booking.id || booking._id)?.toString();
    if (excludeStr && bId && bId === excludeStr) return false;

    // Foreign club bookings omit status (already filtered to pending/approved by server)
    if (booking.status && !["pending", "approved"].includes(booking.status)) {
      return false;
    }

    const bStart = new Date(booking.startTime).getTime();
    const bEnd = new Date(booking.endTime).getTime();
    if (isNaN(bStart) || isNaN(bEnd)) return false;

    return bStart < endMs && bEnd > startMs;
  });
}

/**
 * Strict privacy-preserving booking title formatter:
 * Foreign bookings always display strictly "Booked".
 */
export function formatVenueBookingLabel(booking) {
  if (!booking || booking.isOwnClub === false) {
    return "Booked";
  }
  return booking.title || "Club Event";
}

/**
 * Parses URL ?status= and ?page= for ClubDashboard.
 */
export function parseClubQuery(searchParams) {
  const rawStatus = (searchParams.get("status") || "all").toLowerCase();
  const allowedStatuses = new Set(CLUB_EVENT_FILTER_TABS.map((t) => t.key));
  const status = allowedStatuses.has(rawStatus) ? rawStatus : "all";

  const rawPage = Number.parseInt(searchParams.get("page") || "1", 10);
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;

  return { status, page };
}

export function buildClubSearchParams({ status = "all", page = 1 }) {
  const params = new URLSearchParams();
  if (status && status !== "all") params.set("status", status);
  if (page > 1) params.set("page", String(page));
  return params;
}

/**
 * Validates create/edit event form values mirroring exact server rules per status.
 */
export function validateClubEventForm(
  values,
  { mode = "create", status = "pending", venues = [], now = new Date() } = {}
) {
  const isApprovedEdit = mode === "edit" && status === "approved";

  const title = (values.title || "").trim();
  if (!title) return { valid: false, error: "Title is required." };
  if (title.length > 100) return { valid: false, error: "Title must not exceed 100 characters." };

  const description = (values.description || "").trim();
  if (description.length > 2000) {
    return { valid: false, error: "Description must not exceed 2000 characters." };
  }

  if (!EVENT_CATEGORIES.includes(values.category)) {
    return { valid: false, error: "Please select a valid category." };
  }

  const venueId = (values.venueId || "").trim();
  if (!isApprovedEdit && !venueId) {
    return { valid: false, error: "Please select a venue." };
  }

  const venue = venues.find((v) => (v._id || v.id)?.toString() === venueId);

  let seatLimit = null;
  if (values.seatLimit !== "" && values.seatLimit !== null && values.seatLimit !== undefined) {
    const parsed = Number(values.seatLimit);
    if (!Number.isInteger(parsed) || parsed < 1) {
      return { valid: false, error: "Seat limit must be a whole number of at least 1." };
    }
    if (venue && parsed > venue.capacity) {
      return {
        valid: false,
        error: `Seat limit (${parsed}) cannot exceed venue capacity (${venue.capacity}).`,
      };
    }
    seatLimit = parsed;
  }

  const posterUrl = (values.posterUrl || "").trim();
  if (posterUrl) {
    if (posterUrl.length > 2048) {
      return { valid: false, error: "Poster URL cannot exceed 2048 characters." };
    }
    try {
      const parsedUrl = new URL(posterUrl);
      if (parsedUrl.protocol !== "https:") {
        return { valid: false, error: "Poster URL must start with https://" };
      }
    } catch {
      return { valid: false, error: "Poster URL must be a valid https:// URL." };
    }
  }

  const skillsTagged = (values.skillsText || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (isApprovedEdit) {
    const payload = {
      title,
      description,
      category: values.category,
      posterUrl,
      skillsTagged,
    };
    if (seatLimit !== null) payload.seatLimit = seatLimit;
    return { valid: true, payload };
  }

  const startIso = fromIstFieldsToIso(values.startDate, values.startTime);
  if (!startIso) return { valid: false, error: "Valid IST start date and time are required." };
  const endIso = fromIstFieldsToIso(values.endDate, values.endTime);
  if (!endIso) return { valid: false, error: "Valid IST end date and time are required." };

  const startMs = new Date(startIso).getTime();
  const endMs = new Date(endIso).getTime();
  if (mode === "create" && startMs < now.getTime() - 60000) {
    return { valid: false, error: "Event start time cannot be in the past." };
  }
  if (endMs <= startMs) {
    return { valid: false, error: "End time must be strictly after start time." };
  }
  if (endMs - startMs > MAX_EVENT_DURATION_MS) {
    return { valid: false, error: "Event duration cannot exceed 7 days." };
  }

  const actCatId = (values.activityCategoryId || "").trim();
  const actOptionKey = (values.activityOptionKey || "").trim();
  if (actCatId && !actOptionKey) {
    return { valid: false, error: "Please choose a default activity points role option." };
  }

  const payload = {
    title,
    description,
    category: values.category,
    venueId,
    startTime: startIso,
    endTime: endIso,
    posterUrl,
    skillsTagged,
  };

  if (mode === "create") {
    const deadlineIso = fromIstFieldsToIso(values.deadlineDate, values.deadlineTime);
    if (!deadlineIso) {
      return { valid: false, error: "Valid IST registration deadline date and time are required." };
    }
    if (new Date(deadlineIso).getTime() > startMs) {
      return {
        valid: false,
        error: "Registration deadline must be on or before the event start time.",
      };
    }
    payload.registrationDeadline = deadlineIso;
    if (seatLimit !== null) payload.seatLimit = seatLimit;
    if (actCatId) {
      payload.activityCategoryId = actCatId;
      payload.activityOptionKey = actOptionKey;
    }
  } else {
    if (seatLimit !== null) payload.seatLimit = seatLimit;
    if (actCatId) {
      payload.activityCategoryId = actCatId;
      payload.activityOptionKey = actOptionKey;
    } else if (values.activityCategoryId === "" || values.activityCategoryId === null) {
      payload.activityCategoryId = null;
    }
  }

  return { valid: true, payload };
}

/**
 * Formats only the last 4 characters of a QR token for safe session UI display.
 */
export function formatTokenLast4(token) {
  const clean = typeof token === "string" ? token.trim() : "";
  if (!clean) return "••••";
  return `••••${clean.slice(-4)}`;
}

/**
 * Maps POST /api/attendance/scan responses and errors to structured UI feedback.
 * Defensively parses ISO timestamps in "Check-in is only allowed between <A> and <B>"
 * to display IST times, falling back verbatim if unparseable.
 */
export function mapScanApiResult({ ok, data, err, token }) {
  const tokenTail = formatTokenLast4(token);

  if (ok) {
    return {
      kind: "success",
      tone: "tone-success",
      title: "Checked in",
      message: data?.message || "Attendee checked in successfully.",
      tokenTail,
      attendedAt: data?.data?.attendedAt || new Date().toISOString(),
    };
  }

  const status = err?.status;
  const rawMsg = err?.data?.message || err?.message || "Scan failed.";

  if (status === 409) {
    return {
      kind: "already_checked_in",
      tone: "tone-warning",
      title: "Already checked in",
      message: rawMsg,
      tokenTail,
    };
  }

  if (status === 404) {
    return {
      kind: "not_registered",
      tone: "tone-danger",
      title: "Not registered / Invalid QR",
      message: rawMsg,
      tokenTail,
    };
  }

  if (status === 429) {
    return {
      kind: "rate_limited",
      tone: "tone-warning",
      title: "Rate limited",
      message: rawMsg,
      tokenTail,
    };
  }

  if (/belongs to a different event/i.test(rawMsg)) {
    return {
      kind: "wrong_event",
      tone: "tone-danger",
      title: "Wrong event QR",
      message: rawMsg,
      tokenTail,
    };
  }

  if (/not active or approved/i.test(rawMsg)) {
    return {
      kind: "event_inactive",
      tone: "tone-danger",
      title: "Event not active",
      message: rawMsg,
      tokenTail,
    };
  }

  const windowMatch = rawMsg.match(/Check-in is only allowed between\s+(\S+)\s+and\s+(\S+)/i);
  if (windowMatch) {
    const d1 = new Date(windowMatch[1]);
    const d2 = new Date(windowMatch[2]);
    if (!isNaN(d1.getTime()) && !isNaN(d2.getTime())) {
      return {
        kind: "outside_window",
        tone: "tone-warning",
        title: "Outside check-in window",
        message: `Check-in is allowed between ${formatIstDateTimeReadable(d1)} and ${formatIstDateTimeReadable(d2)}.`,
        tokenTail,
      };
    }
    return {
      kind: "outside_window",
      tone: "tone-warning",
      title: "Outside check-in window",
      message: rawMsg,
      tokenTail,
    };
  }

  if (/Cannot check in/i.test(rawMsg)) {
    return {
      kind: "not_active_registration",
      tone: "tone-danger",
      title: "Registration not eligible",
      message: rawMsg,
      tokenTail,
    };
  }

  return {
    kind: "error",
    tone: "tone-danger",
    title: "Scan failed",
    message: rawMsg,
    tokenTail,
  };
}

/**
 * Determines whether the "Submit points for Proctor verification" action is enabled
 * mirroring server confirmEventPoints rules.
 */
export function getPointsConfirmEligibility(
  event,
  { attendanceCount = 0, hasUnsavedChanges = false, now = new Date() } = {}
) {
  if (!event) return { allowed: false, reason: "Event not loaded." };
  if (event.status !== "approved") {
    return { allowed: false, reason: "Only approved events can submit activity points." };
  }
  if (!event.activityCategorySnapshot?.categoryCode) {
    return { allowed: false, reason: "This event has no activity category configured." };
  }
  if (new Date(event.endTime).getTime() > now.getTime()) {
    return { allowed: false, reason: "Points can only be submitted after the event has ended." };
  }
  if (event.pointsStatus === "credited") {
    return { allowed: false, reason: "Points have already been submitted for Proctor verification." };
  }
  if (event.pointsStatus === "crediting") {
    const startedAt = event.pointsCrediting?.startedAt
      ? new Date(event.pointsCrediting.startedAt).getTime()
      : 0;
    if (startedAt && now.getTime() - startedAt < POINTS_LEASE_MS) {
      return {
        allowed: false,
        reason: "Points submission is in progress (or waiting for the 5-minute retry lease).",
      };
    }
  }
  if (attendanceCount <= 0) {
    return { allowed: false, reason: "At least one attended student is required to submit points." };
  }
  if (hasUnsavedChanges) {
    return {
      allowed: false,
      reason: "Save or discard unsaved roster role changes before submitting points.",
    };
  }
  return { allowed: true, reason: null };
}
