/**
 * client/src/utils/calendarBucketing.js
 *
 * Pure utilities for calendar grid calculations and event bucketing pinned strictly to Asia/Kolkata (IST, +05:30).
 *
 * Rules:
 * - Always 42 cells (6 rows x 7 cols) per month grid to eliminate layout jump.
 * - Week starts on Sunday (index 0).
 * - Multi-day events (e.g. 14:30 IST to 02:30 IST next day) are bucketed into both days.
 * - UTC timestamps are strictly evaluated in Asia/Kolkata (e.g. 20:00 UTC maps to 01:30 IST next day).
 * - Bounded window: current month - 24 to current month + 12.
 */

export const IST_TIMEZONE = "Asia/Kolkata";
export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

import { formatEventSchedule } from "./dateFormatter.js";

/**
 * Returns year, month (1-12), and day (1-31) in Asia/Kolkata.
 * @param {Date|string|number} dateInput
 * @returns {{ year: number, month: number, day: number, dateStr: string }}
 */
export function getIstDateParts(dateInput) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(d.getTime())) {
    return { year: NaN, month: NaN, day: NaN, dateStr: "" };
  }

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: IST_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);

  const get = (type) => parts.find((p) => p.type === type)?.value;
  const year = Number(get("year"));
  const month = Number(get("month"));
  const day = Number(get("day"));
  const dateStr = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

  return { year, month, day, dateStr };
}

/**
 * Returns YYYY-MM-DD string in Asia/Kolkata.
 */
export function getIstDateKey(dateInput) {
  return getIstDateParts(dateInput).dateStr;
}

/**
 * Checks whether a month (year, month 1-12) is within current month - 24 to + 12 in Asia/Kolkata.
 */
export function isMonthInAllowedWindow(year, month, now = new Date()) {
  const { year: currYear, month: currMonth } = getIstDateParts(now);
  if (isNaN(currYear) || isNaN(currMonth)) return false;

  const currIndex = currYear * 12 + (currMonth - 1);
  const queryIndex = year * 12 + (month - 1);
  const diff = queryIndex - currIndex;
  return diff >= -24 && diff <= 12;
}

/**
 * Returns formatted month & year string (e.g. "November 2026").
 */
export function formatIstMonthTitle(year, month) {
  const d = new Date(Date.UTC(year, month - 1, 1, 12, 0, 0));
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    month: "long",
    year: "numeric",
  }).format(d);
}

/**
 * Generates an exact 42-cell (6 rows x 7 columns) calendar grid for a given year and month (1-12).
 * Preceding and trailing days from adjacent months fill the grid.
 *
 * @param {number} year
 * @param {number} month 1-12
 * @param {Date} [now]
 * @returns {Array<object>} Exactly 42 cell objects
 */
export function generateMonthGrid(year, month, now = new Date()) {
  const todayKey = getIstDateKey(now);

  // 1st day of target month at 00:00:00 IST (+05:30)
  const firstDayIst = new Date(`${year}-${String(month).padStart(2, "0")}-01T00:00:00.000+05:30`);
  // Day of week for 1st day in IST (0 = Sun, 1 = Mon, ..., 6 = Sat)
  // Use Intl to get weekday index in IST
  const weekdayShort = new Intl.DateTimeFormat("en-US", {
    timeZone: IST_TIMEZONE,
    weekday: "short",
  }).format(firstDayIst);
  const firstDayOfWeek = WEEKDAYS.indexOf(weekdayShort); // 0..6

  // Number of days in target month (handle leap years)
  const daysInMonth = new Date(year, month, 0).getDate();

  // Number of days in preceding month
  const prevMonthDays = new Date(year, month - 1, 0).getDate();

  const cells = [];

  // Preceding month trailing days (firstDayOfWeek days)
  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  for (let i = firstDayOfWeek - 1; i >= 0; i--) {
    const dayNumber = prevMonthDays - i;
    const dateStr = `${prevYear}-${String(prevMonth).padStart(2, "0")}-${String(dayNumber).padStart(2, "0")}`;
    cells.push({
      dateStr,
      dayNumber,
      year: prevYear,
      month: prevMonth,
      isCurrentMonth: false,
      isToday: dateStr === todayKey,
      dayOfWeek: cells.length % 7,
    });
  }

  // Current month days
  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    cells.push({
      dateStr,
      dayNumber: day,
      year,
      month,
      isCurrentMonth: true,
      isToday: dateStr === todayKey,
      dayOfWeek: cells.length % 7,
    });
  }

  // Trailing days from succeeding month to complete 42 cells (6 rows x 7 cols)
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  let nextDay = 1;
  while (cells.length < 42) {
    const dateStr = `${nextYear}-${String(nextMonth).padStart(2, "0")}-${String(nextDay).padStart(2, "0")}`;
    cells.push({
      dateStr,
      dayNumber: nextDay,
      year: nextYear,
      month: nextMonth,
      isCurrentMonth: false,
      isToday: dateStr === todayKey,
      dayOfWeek: cells.length % 7,
    });
    nextDay++;
  }

  return cells;
}

/**
 * Buckets an array of events into an object mapping dateStr (YYYY-MM-DD) to an array of events.
 * Correctly spans multi-day events across all intermediate calendar days in IST.
 *
 * @param {Array<object>} events
 * @returns {Record<string, Array<object>>} Map of YYYY-MM-DD -> events
 */
export function bucketEventsByIstDay(events = []) {
  const buckets = {};

  if (!Array.isArray(events)) return buckets;

  for (const event of events) {
    if (!event || !event.startTime) continue;

    const startParts = getIstDateParts(event.startTime);
    if (isNaN(startParts.year)) continue;

    const endParts = event.endTime
      ? getIstDateParts(event.endTime)
      : startParts;

    const startKey = startParts.dateStr;
    const endKey = isNaN(endParts.year) ? startKey : endParts.dateStr;

    // Fast path: same day event in IST
    if (startKey === endKey) {
      if (!buckets[startKey]) buckets[startKey] = [];
      buckets[startKey].push(event);
      continue;
    }

    // Multi-day span: iterate through all dates from start to end
    // Use UTC dates to increment day safely without DST issues (IST has no DST anyway)
    let currentUtc = new Date(Date.UTC(startParts.year, startParts.month - 1, startParts.day));
    const endUtc = new Date(Date.UTC(endParts.year, endParts.month - 1, endParts.day));

    // Cap multi-day loop at 31 days to guard against bad data
    let safetyCounter = 0;
    while (currentUtc <= endUtc && safetyCounter < 31) {
      const y = currentUtc.getUTCFullYear();
      const m = String(currentUtc.getUTCMonth() + 1).padStart(2, "0");
      const d = String(currentUtc.getUTCDate()).padStart(2, "0");
      const dayKey = `${y}-${m}-${d}`;

      if (!buckets[dayKey]) buckets[dayKey] = [];
      buckets[dayKey].push(event);

      currentUtc.setUTCDate(currentUtc.getUTCDate() + 1);
      safetyCounter++;
    }
  }

  // Sort events within each day bucket by startTime ascending
  for (const dayKey in buckets) {
    buckets[dayKey].sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  }

  return buckets;
}

/**
 * Counts the number of UNIQUE events (by _id / id) occurring within the specified month in IST.
 */
export function countUniqueEventsInMonth(events = [], year, monthNum) {
  if (!Array.isArray(events)) return 0;
  const monthPrefix = `${year}-${String(monthNum).padStart(2, "0")}`;
  const uniqueIds = new Set();
  const buckets = bucketEventsByIstDay(events);

  for (const [dateStr, evList] of Object.entries(buckets)) {
    if (dateStr.startsWith(monthPrefix)) {
      for (const ev of evList) {
        const id = (ev.id || ev._id || `${ev.title}-${ev.startTime}`)?.toString();
        if (id) uniqueIds.add(id);
      }
    }
  }

  return uniqueIds.size;
}

/**
 * Counts unique registered events in the specified month in IST.
 */
export function countUniqueRegisteredInMonth(events = [], year, monthNum, registeredIds) {
  if (!Array.isArray(events) || !registeredIds) return 0;
  const monthPrefix = `${year}-${String(monthNum).padStart(2, "0")}`;
  const uniqueIds = new Set();
  const buckets = bucketEventsByIstDay(events);

  for (const [dateStr, evList] of Object.entries(buckets)) {
    if (dateStr.startsWith(monthPrefix)) {
      for (const ev of evList) {
        const rawId = (ev.id || ev._id)?.toString();
        const id = (rawId || `${ev.title}-${ev.startTime}`)?.toString();
        if (id && rawId && registeredIds.has(rawId)) {
          uniqueIds.add(id);
        }
      }
    }
  }

  return uniqueIds.size;
}

/**
 * Formats time strictly in Asia/Kolkata (e.g. "10:30 AM").
 */
export function formatIstTime(isoString) {
  if (!isoString) return "";
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return "";

  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(d).toUpperCase();
}

/**
 * Formats time range strictly in Asia/Kolkata with IST designation
 * (e.g. "10:30 AM IST" or "10:30 AM - 12:30 PM IST").
 */
export function formatIstChipTime(startTime, endTime) {
  if (!startTime) return "";
  const startStr = formatIstTime(startTime);
  if (!startStr) return "";

  if (!endTime) {
    return `${startStr} IST`;
  }

  const endStr = formatIstTime(endTime);
  if (!endStr || endStr === startStr) {
    return `${startStr} IST`;
  }

  return `${startStr} - ${endStr} IST`;
}

/**
 * Returns hour + minute/60 in IST decimal (0.0 to 24.0).
 */
export function getIstTimeDecimal(isoString) {
  if (!isoString) return NaN;
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return NaN;

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: IST_TIMEZONE,
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(d);

  const hour = Number(parts.find((p) => p.type === "hour")?.value);
  const minute = Number(parts.find((p) => p.type === "minute")?.value);
  return hour + minute / 60;
}

/**
 * Computes relative day pill in IST (TODAY, TOMORROW, IN N DAYS, or short date).
 */
export function getIstRelativeDayLabel(targetDateStr, now = new Date()) {
  if (!targetDateStr) return "";
  const todayStr = getIstDateKey(now);
  if (targetDateStr === todayStr) return "TODAY";

  const [tY, tM, tD] = targetDateStr.split("-").map(Number);
  const [cY, cM, cD] = todayStr.split("-").map(Number);
  const targetUtc = Date.UTC(tY, tM - 1, tD);
  const currentUtc = Date.UTC(cY, cM - 1, cD);
  const diffDays = Math.round((targetUtc - currentUtc) / 86400000);

  if (diffDays === 1) return "TOMORROW";
  if (diffDays > 1 && diffDays <= 14) return `IN ${diffDays} DAYS`;
  if (diffDays < 0) return "PAST";

  const d = new Date(Date.UTC(tY, tM - 1, tD, 12, 0, 0));
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    day: "numeric",
    month: "short",
  }).format(d).toUpperCase();
}

/**
 * Dynamically computes visible hour range for timeline from day's events.
 * Minimum 8:00 to 18:00, padded with 1 hour before and after.
 */
export function computeTimelineRange(dayEvents = []) {
  let minH = 8;
  let maxH = 18;

  for (const ev of dayEvents) {
    if (!ev) continue;
    const startDec = typeof ev.displayStartDecimal === "number"
      ? ev.displayStartDecimal
      : (ev.startTime ? getIstTimeDecimal(ev.startTime) : NaN);
    const endDec = typeof ev.displayEndDecimal === "number"
      ? ev.displayEndDecimal
      : (ev.endTime ? getIstTimeDecimal(ev.endTime) : (isNaN(startDec) ? NaN : startDec + 2));

    if (!isNaN(startDec)) {
      minH = Math.min(minH, Math.floor(startDec) - 1);
    }
    if (!isNaN(endDec)) {
      maxH = Math.max(maxH, Math.ceil(endDec) + 1);
    }
  }

  const startHour = Math.max(0, Math.min(minH, 8));
  const endHour = Math.min(24, Math.max(maxH, 18));
  return { startHour, endHour };
}

/**
 * Processes events for the day timeline, clipping events crossing midnight.
 */
export function processDayTimelineEvents(dayEvents = [], dateStr) {
  if (!Array.isArray(dayEvents)) return [];

  return dayEvents.map((event) => {
    const startParts = getIstDateParts(event.startTime);
    const endParts = event.endTime ? getIstDateParts(event.endTime) : startParts;

    const startedPreviousDay = Boolean(startParts.dateStr && startParts.dateStr < dateStr);
    const continuesNextDay = Boolean(endParts.dateStr && endParts.dateStr > dateStr);

    let displayStartDecimal = startedPreviousDay ? 0 : getIstTimeDecimal(event.startTime);
    let displayEndDecimal = continuesNextDay ? 24 : (event.endTime ? getIstTimeDecimal(event.endTime) : displayStartDecimal + 1.5);

    if (isNaN(displayStartDecimal)) displayStartDecimal = 8;
    if (isNaN(displayEndDecimal) || displayEndDecimal <= displayStartDecimal) {
      displayEndDecimal = Math.min(24, displayStartDecimal + 1.5);
    }

    return {
      ...event,
      displayStartDecimal,
      displayEndDecimal,
      durationHours: Math.max(0.5, displayEndDecimal - displayStartDecimal),
      startedPreviousDay,
      continuesNextDay,
    };
  });
}

/**
 * Returns nearby events +/- 3 days from the target dateStr in IST.
 */
export function getNearbyEvents(allEvents = [], dateStr, dayRange = 3) {
  if (!Array.isArray(allEvents) || !dateStr) return [];
  const [y, m, d] = dateStr.split("-").map(Number);
  const targetUtc = Date.UTC(y, m - 1, d);

  const buckets = bucketEventsByIstDay(allEvents);
  const nearby = [];

  for (const [dayKey, evList] of Object.entries(buckets)) {
    if (dayKey === dateStr) continue; // Exclude current day

    const [dy, dm, dd] = dayKey.split("-").map(Number);
    const dayUtc = Date.UTC(dy, dm - 1, dd);
    const diffDays = Math.round((dayUtc - targetUtc) / 86400000);

    if (Math.abs(diffDays) <= dayRange) {
      for (const ev of evList) {
        nearby.push({ ...ev, nearbyDayKey: dayKey, diffDays });
      }
    }
  }

  // Deduplicate and sort by startTime
  const seen = new Set();
  const deduped = nearby.filter((ev) => {
    const id = (ev.id || ev._id)?.toString();
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });

  return deduped.sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
}

/**
 * Returns formatted event schedule as a safe string (never a bare object).
 * Safe for direct rendering in JSX.
 */
export function formatEventScheduleText(event) {
  const schedule = formatEventSchedule(event);
  if (!schedule) return "Schedule TBA";
  if (schedule.secondary) {
    return `${schedule.primary} • ${schedule.secondary}`;
  }
  return schedule.primary || "Schedule TBA";
}

/**
 * Resolves event metadata with comprehensive null/undefined fallback guards.
 * Handles venue (string, object with name, or null), club (string, object with name, or null),
 * seatsLeft, activityPoints, and scheduleText.
 */
export function resolveEventMeta(event) {
  if (!event || typeof event !== "object") {
    return {
      venueName: "Campus Venue",
      clubName: "BMSCE Club",
      scheduleText: "Schedule TBA",
      hasSeats: false,
      seatsLeft: null,
      isFull: false,
      activityPoints: 0,
    };
  }

  const venueName =
    event.venueName ||
    event.venue ||
    (typeof event.venueId === "object" && event.venueId ? event.venueId.name : null) ||
    "Campus Venue";

  const clubName =
    event.clubName ||
    event.club ||
    (typeof event.clubId === "object" && event.clubId ? event.clubId.name : null) ||
    "BMSCE Club";

  const scheduleText = formatEventScheduleText(event);

  const hasSeats = typeof event.seatsLeft === "number";
  const isFull = hasSeats && event.seatsLeft <= 0;
  const activityPoints = typeof event.activityPoints === "number" ? event.activityPoints : 0;

  return {
    venueName,
    clubName,
    scheduleText,
    hasSeats,
    seatsLeft: event.seatsLeft,
    isFull,
    activityPoints,
  };
}
