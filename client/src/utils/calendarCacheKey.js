/**
 * client/src/utils/calendarCacheKey.js
 *
 * Pure helpers for calendar month cache keys, URL construction, and
 * endpoint/venueId cache isolation used by useCalendarMonth.
 */

export function getCalendarCachePrefix({ endpoint = "/public/calendar", venueId = "" } = {}) {
  const normalizedEndpoint = endpoint || "/public/calendar";
  const normalizedVenue = venueId ? String(venueId) : "all";
  return `${normalizedEndpoint}::${normalizedVenue}::`;
}

export function buildCalendarCacheKey({
  endpoint = "/public/calendar",
  venueId = "",
  month = "",
} = {}) {
  return `${getCalendarCachePrefix({ endpoint, venueId })}${month}`;
}

export function buildCalendarRequestUrl({
  endpoint = "/public/calendar",
  venueId = "",
  month = "",
} = {}) {
  const normalizedEndpoint = endpoint || "/public/calendar";
  if (normalizedEndpoint === "/public/calendar" && !venueId) {
    return `/public/calendar?month=${month}`;
  }
  const params = new URLSearchParams();
  params.set("month", month);
  if (venueId) {
    params.set("venueId", String(venueId));
  }
  return `${normalizedEndpoint}?${params.toString()}`;
}

export function collectScopedCacheEvents(cacheMap, { endpoint, venueId, currentEvents }) {
  const prefix = getCalendarCachePrefix({ endpoint, venueId });
  const combined = [];

  for (const [key, entry] of cacheMap.entries()) {
    if (key.startsWith(prefix) && Array.isArray(entry?.events)) {
      combined.push(...entry.events);
    }
  }
  if (Array.isArray(currentEvents)) {
    combined.push(...currentEvents);
  }

  const seen = new Set();
  return combined.filter((ev) => {
    const id = (
      ev.id ||
      ev._id ||
      `${ev.venueId || ""}-${ev.startTime || ""}-${ev.endTime || ""}-${ev.title || "Booked"}`
    )?.toString();
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}
