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
