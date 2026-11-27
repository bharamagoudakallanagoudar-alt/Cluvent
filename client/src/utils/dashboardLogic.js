/**
 * client/src/utils/dashboardLogic.js
 *
 * Pure functions for Student Dashboard data transformations:
 * - splitRegistrationsByTime(registrations, now)
 * - formatCountdown(event, now)
 * - filterSuggestedEvents(publicEvents, userRegistrations, studentSkills, studentPointsByCategory, now)
 * - mergeYourTrail(pointsLedger, registrations)
 */

import { formatEventSchedule } from "./dateFormatter.js";

/**
 * Splits a student's registrations into upcoming, happeningNow, past,
 * and counts attended.
 *
 * Rules:
 * - cancelled registrations are excluded from upcoming and happeningNow; they go to past.
 * - happeningNow: status !== "cancelled" && startTime <= now && endTime > now
 * - upcoming: status !== "cancelled" && startTime > now
 * - past: status === "cancelled" || endTime <= now || (attended === true && endTime <= now)
 * - registeredCount: upcoming.length + happeningNow.length (active registered events)
 * - attendedCount: total registrations with attended === true
 */
export function splitRegistrationsByTime(registrations = [], now = new Date()) {
  const upcoming = [];
  const happeningNow = [];
  const past = [];
  let attendedCount = 0;

  for (const reg of registrations) {
    if (reg.attended) {
      attendedCount++;
    }

    const ev = reg.eventId;
    const start = ev?.startTime ? new Date(ev.startTime) : null;
    const end = ev?.endTime ? new Date(ev.endTime) : start;

    if (reg.status === "cancelled") {
      past.push(reg);
      continue;
    }

    if (!start || isNaN(start.getTime())) {
      past.push(reg);
      continue;
    }

    const isValidEnd = end && !isNaN(end.getTime());

    if (start <= now && isValidEnd && end > now) {
      happeningNow.push(reg);
    } else if (start > now) {
      upcoming.push(reg);
    } else {
      past.push(reg);
    }
  }

  // Sort upcoming and happeningNow by start time ascending
  upcoming.sort((a, b) => new Date(a.eventId.startTime) - new Date(b.eventId.startTime));
  happeningNow.sort((a, b) => new Date(a.eventId.startTime) - new Date(b.eventId.startTime));
  // Sort past by start time descending
  past.sort((a, b) => new Date(b.eventId?.startTime || 0) - new Date(a.eventId?.startTime || 0));

  return {
    upcoming,
    happeningNow,
    past,
    registeredCount: upcoming.length + happeningNow.length,
    attendedCount,
  };
}

/**
 * Returns countdown text for Next Up section.
 * Rules:
 * - If event has started and not ended: "Happening now"
 * - If diff > 48 hours: returns formatted date string (e.g. "Sat, 20 Nov • 10:00 am")
 * - If diff <= 48 hours and >= 1 hour: "Starts in Xh Ym"
 * - If diff < 1 hour and > 0: "Starts in Xm Ys"
 * - If past end time: "Event ended"
 */
export function formatCountdown(event, now = new Date()) {
  if (!event || !event.startTime) return "";

  const start = new Date(event.startTime);
  const end = event.endTime ? new Date(event.endTime) : null;

  if (isNaN(start.getTime())) return "";

  const diffMs = start.getTime() - now.getTime();

  // If started but not ended
  if (diffMs <= 0) {
    if (end && !isNaN(end.getTime()) && end.getTime() > now.getTime()) {
      return "Happening now";
    }
    return "Event ended";
  }

  const hours48Ms = 48 * 60 * 60 * 1000;
  if (diffMs > hours48Ms) {
    const schedule = formatEventSchedule(event);
    return `${schedule.primary} • ${schedule.secondary}`;
  }

  const totalSeconds = Math.floor(diffMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours >= 1) {
    return minutes > 0 ? `Starts in ${hours}h ${minutes}m` : `Starts in ${hours}h`;
  }

  return `Starts in ${minutes}m ${seconds}s`;
}

/**
 * Filters public events for "What's Next For You":
 * Rules:
 * - Only uses real public API fields: event.category and event.skillsTagged
 * - Excludes events student is already registered for (by event ID)
 * - Excludes events that have ended (endTime <= now or startTime <= now)
 * - Prioritizes events offering skills or categories the student hasn't touched yet
 * - Returns at most `limit` events (default 3)
 */
export function filterSuggestedEvents(
  publicEvents = [],
  registeredEventIds = new Set(),
  studentSkills = {},
  now = new Date(),
  limit = 3
) {
  const eligible = [];
  const knownSkillKeys = new Set(Object.keys(studentSkills || {}));

  for (const ev of publicEvents) {
    const id = (ev._id || ev.id)?.toString();
    if (!id || registeredEventIds.has(id)) continue;

    const start = ev.startTime ? new Date(ev.startTime) : null;
    const end = ev.endTime ? new Date(ev.endTime) : start;

    // Must be in the future
    if (!start || isNaN(start.getTime()) || start <= now) continue;
    if (end && !isNaN(end.getTime()) && end <= now) continue;

    // Check if event offers a new skill
    const tags = Array.isArray(ev.skillsTagged) ? ev.skillsTagged : [];
    const hasNewSkill = tags.some((s) => !knownSkillKeys.has(s));

    eligible.push({
      event: ev,
      hasNewSkill,
    });
  }

  // Sort: events with new skills first, then soonest start time
  eligible.sort((a, b) => {
    if (a.hasNewSkill && !b.hasNewSkill) return -1;
    if (!a.hasNewSkill && b.hasNewSkill) return 1;
    return new Date(a.event.startTime) - new Date(b.event.startTime);
  });

  return eligible.slice(0, limit).map((e) => e.event);
}

/**
 * Merges PointsLedger entries with attended registrations to produce "Your Trail".
 * Rules:
 * - Attended registration with credited points ledger row -> shows points, category, skills
 * - Rejected (revoked) ledger row -> keeps the points visible but marks them rejected
 * - Attended registration without points ledger row -> shows as "Attended" with no points line
 * - Carries verification {status, note, at}; never carries proctor identity
 * - Sorts by timestamp descending
 */
export function mergeYourTrail(pointsLedger = [], registrations = []) {
  const trailMap = new Map();

  // 1. Process ledger rows (credited, adjusted, or rejected-and-revoked)
  for (const row of pointsLedger) {
    const ev = row.eventId;
    const evId = (ev?._id || ev?.id || ev)?.toString();
    if (!evId) continue;

    const verification = row.verification
      ? {
          status: row.verification.status || "pending",
          note: row.verification.note ?? null,
          at: row.verification.at ?? null,
        }
      : null;
    const rejected = row.status === "revoked" || verification?.status === "rejected";

    trailMap.set(evId, {
      id: row._id || evId,
      eventId: evId,
      title: ev?.title || "Campus Event",
      category: ev?.category || "General",
      points: row.points ?? 0,
      role: row.role || "Participant",
      categoryGroup: row.categoryGroup,
      date: row.creditedAt || ev?.startTime,
      status: rejected ? "points_rejected" : "points_credited",
      verification,
      skills: Array.isArray(ev?.skillsTagged) ? ev.skillsTagged : [],
    });
  }

  // 2. Merge attended registrations that might not have ledger points yet
  for (const reg of registrations) {
    if (!reg.attended) continue;
    const ev = reg.eventId;
    const evId = (ev?._id || ev?.id || ev)?.toString();
    if (!evId) continue;

    if (!trailMap.has(evId)) {
      trailMap.set(evId, {
        id: reg._id || evId,
        eventId: evId,
        title: ev?.title || "Campus Event",
        category: ev?.category || "General",
        points: null, // No points credited yet
        role: "Participant",
        date: reg.attendedAt || ev?.startTime,
        status: "attended_no_points",
        verification: null,
        skills: Array.isArray(ev?.skillsTagged) ? ev.skillsTagged : [],
      });
    }
  }

  const trail = Array.from(trailMap.values());
  trail.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
  return trail;
}
