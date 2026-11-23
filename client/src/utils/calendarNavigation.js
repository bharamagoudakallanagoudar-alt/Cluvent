/**
 * client/src/utils/calendarNavigation.js
 *
 * Pure navigation and date verification helpers for the student calendar.
 * All calendar operations are strictly pinned to Asia/Kolkata (IST).
 */

import { isMonthInAllowedWindow, getIstDateKey } from "./calendarBucketing.js";

const DATE_REGEX = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * Validates whether a date string is in strict YYYY-MM-DD format
 * and represents a real calendar date (checks leap years, 30/31 day months).
 * @param {string} dateStr
 * @returns {boolean}
 */
export function isValidCalendarDate(dateStr) {
  if (typeof dateStr !== "string") return false;
  if (!DATE_REGEX.test(dateStr)) return false;

  const [y, m, d] = dateStr.split("-").map(Number);
  const dateObj = new Date(Date.UTC(y, m - 1, d));

  return (
    dateObj.getUTCFullYear() === y &&
    dateObj.getUTCMonth() === m - 1 &&
    dateObj.getUTCDate() === d
  );
}

/**
 * Validates a month string (YYYY-MM) and checks whether it falls within
 * the allowed window (-24 to +12 months from current month).
 * @param {string} monthStr
 * @param {Date} [now]
 * @returns {boolean}
 */
export function isValidMonthParam(monthStr, now = new Date()) {
  if (typeof monthStr !== "string") return false;
  if (!MONTH_REGEX.test(monthStr)) return false;

  const [y, m] = monthStr.split("-").map(Number);
  return isMonthInAllowedWindow(y, m, now);
}

/**
 * Computes adjacent calendar dates (previous and next day) across month and year boundaries.
 * @param {string} dateStr YYYY-MM-DD
 * @returns {{ prevDate: string | null, nextDate: string | null }}
 */
export function getAdjacentDays(dateStr) {
  if (!isValidCalendarDate(dateStr)) {
    return { prevDate: null, nextDate: null };
  }

  const [y, m, d] = dateStr.split("-").map(Number);
  const prev = new Date(Date.UTC(y, m - 1, d - 1));
  const next = new Date(Date.UTC(y, m - 1, d + 1));

  const pad = (n) => String(n).padStart(2, "0");
  const toStr = (dt) => `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;

  return {
    prevDate: toStr(prev),
    nextDate: toStr(next),
  };
}

/**
 * Finds the earliest date in the loaded events list that is strictly after currentDateStr.
 * Returns null if no subsequent event exists in the dataset.
 * @param {string} currentDateStr YYYY-MM-DD
 * @param {Array<object>} events
 * @returns {string | null}
 */
export function findNextEventDate(currentDateStr, events = []) {
  if (!isValidCalendarDate(currentDateStr) || !Array.isArray(events)) {
    return null;
  }

  const futureDates = new Set();

  for (const event of events) {
    if (!event || !event.startTime) continue;
    const eventDayKey = getIstDateKey(event.startTime);
    if (eventDayKey && eventDayKey > currentDateStr) {
      futureDates.add(eventDayKey);
    }
  }

  if (futureDates.size === 0) return null;

  const sortedDates = Array.from(futureDates).sort();
  return sortedDates[0] || null;
}
