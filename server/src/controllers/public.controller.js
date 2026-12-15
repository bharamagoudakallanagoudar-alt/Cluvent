import crypto from "crypto";
import Event from "../models/Event.js";
import Club from "../models/Club.js";
import Registration from "../models/Registration.js";
import Certificate from "../models/Certificate.js";
import { logServerError } from "../utils/logServerError.js";

// In-memory cache for public events list (TTL 30s, max 100 entries)
const publicEventsCache = new Map();
const CACHE_TTL_MS = 30 * 1000;
const STATS_CLUBS_CACHE_TTL_MS = 60 * 1000;
const MAX_CACHE_ENTRIES = 100;
let cacheEnabledInTest = false;

const publicStatsCache = new Map();
const publicClubsCache = new Map();
let statsClubsCacheEnabledInTest = false;

export function clearPublicStatsCache() {
  publicStatsCache.clear();
}

export function clearPublicClubsCache() {
  publicClubsCache.clear();
}

export function setPublicStatsClubsCacheEnabledInTest(enabled) {
  statsClubsCacheEnabledInTest = Boolean(enabled);
}

export function clearPublicEventsCache() {
  publicEventsCache.clear();
}

export function setPublicEventsCacheEnabledInTest(enabled) {
  cacheEnabledInTest = Boolean(enabled);
}

// In-memory cache for public calendar list (TTL 30s, max 50 entries)
const publicCalendarCache = new Map();
const MAX_CALENDAR_CACHE_ENTRIES = 50;
let calendarCacheEnabledInTest = false;

export function clearPublicCalendarCache() {
  publicCalendarCache.clear();
}

export function setPublicCalendarCacheEnabledInTest(enabled) {
  calendarCacheEnabledInTest = Boolean(enabled);
}

export const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * Computes UTC Date boundaries [monthStartUtc, monthEndUtc) for a given "YYYY-MM" string in Asia/Kolkata (IST).
 */
export function getIstMonthBounds(monthStr) {
  const [yearStr, mStr] = monthStr.split("-");
  const year = Number(yearStr);
  const month = Number(mStr);
  const monthStartUtc = new Date(`${yearStr}-${mStr}-01T00:00:00.000+05:30`);
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextMonthStr = String(nextMonth).padStart(2, "0");
  const monthEndUtc = new Date(`${nextYear}-${nextMonthStr}-01T00:00:00.000+05:30`);
  return { year, month, monthStartUtc, monthEndUtc };
}

/**
 * Returns the current "YYYY-MM" month string and IST boundaries for a given Date.
 */
export function getCurrentIstMonthInfo(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const yearStr = parts.find((p) => p.type === "year")?.value;
  const mStr = parts.find((p) => p.type === "month")?.value;
  const monthStr = `${yearStr}-${mStr}`;
  return { monthStr, ...getIstMonthBounds(monthStr) };
}

/**
 * Validates whether a given year and month (1-12) fall within
 * current month minus 24 to plus 12 months in Asia/Kolkata (IST).
 */
export function isMonthInAllowedWindow(year, month, now = new Date()) {
  const { year: currYear, month: currMonth } = getCurrentIstMonthInfo(now);

  const currIndex = currYear * 12 + (currMonth - 1);
  const queryIndex = year * 12 + (month - 1);
  const diff = queryIndex - currIndex;
  return diff >= -24 && diff <= 12;
}

/**
 * Shared mapping helper to project Event documents to the public presentation whitelist.
 * Guarantees shape parity across public endpoints.
 */
export function mapPublicEvent(event, allowedCategories = []) {
  const seatLimit = typeof event.seatLimit === "number" ? event.seatLimit : null;
  const registeredCount = typeof event.registeredCount === "number" ? event.registeredCount : 0;
  const seatsLeft = seatLimit !== null ? Math.max(0, seatLimit - registeredCount) : null;
  const canonicalEventCategory =
    allowedCategories.find((c) => c.toLowerCase() === (event.category || "").toLowerCase()) ||
    event.category;

  return {
    id: event._id.toString(),
    title: event.title,
    shortDescription: event.description ? event.description.slice(0, 250) : "",
    description: event.description || "",
    category: canonicalEventCategory,
    clubName: event.clubId?.name || "Club",
    venueName: event.venueId?.name || "Venue TBA",
    startTime: event.startTime,
    endTime: event.endTime,
    capacity: seatLimit,
    seatsLeft,
    activityPoints: event.activityPoints ?? 0,
    skillsTagged: Array.isArray(event.skillsTagged) ? event.skillsTagged : [],
    posterUrl: event.posterUrl || "",
    volunteerRecruitment: {
      enabled: Boolean(event.volunteerRecruitment?.enabled),
      slotsAvailable: event.volunteerRecruitment?.enabled
        ? Math.max(0, (event.volunteerRecruitment.required || 0) - (event.approvedApplicationIds?.length || 0))
        : 0,
      roles: event.volunteerRecruitment?.enabled ? (event.volunteerRecruitment.roles || []) : [],
      deadline: event.volunteerRecruitment?.enabled ? (event.volunteerRecruitment.deadline || null) : null,
    },
    type: "event",
  };
}

/**
 * Public controller for browsing upcoming approved events on the home page.
 * Unauthenticated and rate-limited.
 *
 * NOTE: seatsLeft on this public list can be up to 30 seconds stale due to
 * HTTP and in-memory caching. The authenticated registration endpoint
 * (POST /api/events/:id/register) is the single atomic source of truth.
 */
export async function getPublicEvents(req, res) {
  try {
    const allowedQueryKeys = ["page", "limit", "category"];
    const queryKeys = Object.keys(req.query);

    // Reject unknown query parameters
    for (const key of queryKeys) {
      if (!allowedQueryKeys.includes(key)) {
        return res.status(400).json({
          success: false,
          message: `Invalid query parameter: ${key}`,
        });
      }
      // Reject duplicate parameters (?page=1&page=2 parses as array) or nested objects (NoSQL injection)
      if (typeof req.query[key] !== "string") {
        return res.status(400).json({
          success: false,
          message: `Query parameter '${key}' must be a single string`,
        });
      }
    }

    // 1. Validate pagination bounds
    let page = 1;
    if (req.query.page !== undefined) {
      const pageStr = req.query.page.trim();
      const pageNum = Number(pageStr);
      if (!/^\d+$/.test(pageStr) || !Number.isInteger(pageNum) || pageNum < 1) {
        return res.status(400).json({
          success: false,
          message: "Page must be a positive integer",
        });
      }
      page = pageNum;
    }

    let limit = 10;
    if (req.query.limit !== undefined) {
      const limitStr = req.query.limit.trim();
      const limitNum = Number(limitStr);
      if (!/^\d+$/.test(limitStr) || !Number.isInteger(limitNum) || limitNum < 1 || limitNum > 20) {
        return res.status(400).json({
          success: false,
          message: "Limit must be an integer between 1 and 20",
        });
      }
      limit = limitNum;
    }

    // 2. Derive allowed categories dynamically from Event model schema enum
    const allowedCategories = Event.schema.path("category")?.enumValues || [];
    let canonicalCategory = null;

    if (req.query.category !== undefined) {
      const categoryStr = req.query.category.trim();
      if (!categoryStr) {
        return res.status(400).json({
          success: false,
          message: "Category must be a non-empty string",
        });
      }

      canonicalCategory = allowedCategories.find(
        (c) => c.toLowerCase() === categoryStr.toLowerCase()
      );

      if (!canonicalCategory) {
        return res.status(400).json({
          success: false,
          message: `Invalid category. Allowed categories: ${allowedCategories.join(", ")}`,
        });
      }
    }

    // 3. In-memory cache lookup
    const isCacheActive = process.env.NODE_ENV !== "test" || cacheEnabledInTest;
    const cacheKey = `${page}:${limit}:${canonicalCategory || "all"}`;

    if (isCacheActive && publicEventsCache.has(cacheKey)) {
      const cached = publicEventsCache.get(cacheKey);
      if (Date.now() < cached.expiresAt) {
        res.setHeader("Cache-Control", "public, max-age=30, s-maxage=60");
        res.setHeader("ETag", cached.etag);

        if (req.headers["if-none-match"] === cached.etag) {
          return res.status(304).end();
        }

        return res.status(200).json(cached.payload);
      }
      // Expired entry
      publicEventsCache.delete(cacheKey);
    }

    // 4. Query construction: strictly upcoming, approved, non-archived events
    const now = new Date();
    const filter = {
      status: "approved",
      endTime: { $gt: now },
      archived: { $ne: true }, // Explicitly exclude archived events
    };

    if (canonicalCategory) {
      filter.category = canonicalCategory; // Exact stored value match, NO RegExp
    }

    // 5. Total count for pagination (consistent with filter, case-insensitive collation for legacy data)
    const total = await Event.countDocuments(filter).collation({ locale: "en", strength: 2 });
    const totalPages = Math.ceil(total / limit) || 1;

    // 6. Whitelisted database projection using .select(), .collation(), and .lean()
    const events = await Event.find(filter)
      .collation({ locale: "en", strength: 2 })
      .select(
        "title description category clubId venueId startTime endTime seatLimit registeredCount activityPoints skillsTagged posterUrl volunteerRecruitment approvedApplicationIds"
      )
      .populate({ path: "clubId", select: "name" })
      .populate({ path: "venueId", select: "name" })
      .sort({ startTime: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    // 7. Map to strict public presentation whitelist
    const mappedEvents = events.map((event) => mapPublicEvent(event, allowedCategories));

    const responsePayload = {
      success: true,
      data: {
        events: mappedEvents,
        pagination: {
          total,
          page,
          limit,
          totalPages,
        },
      },
    };

    // 8. Generate ETag and HTTP Caching headers
    const payloadString = JSON.stringify(responsePayload);
    const etag = `"${crypto.createHash("md5").update(payloadString).digest("hex")}"`;

    if (isCacheActive) {
      if (publicEventsCache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = publicEventsCache.keys().next().value;
        publicEventsCache.delete(oldestKey);
      }
      publicEventsCache.set(cacheKey, {
        payload: responsePayload,
        etag,
        expiresAt: Date.now() + CACHE_TTL_MS,
      });
    }

    res.setHeader("Cache-Control", "public, max-age=30, s-maxage=60");
    res.setHeader("ETag", etag);

    if (req.headers["if-none-match"] === etag) {
      return res.status(304).end();
    }

    return res.status(200).json(responsePayload);
  } catch (error) {
    logServerError("public.getPublicEvents", error);
    return res.status(500).json({
      success: false,
      message: "Internal Server Error",
    });
  }
}

const CALENDAR_LIMIT = 100;

/**
 * Public controller for browsing monthly events in a calendar grid.
 * Unauthenticated, rate-limited, and cached.
 *
 * Query parameters:
 *   month: "YYYY-MM" (required, bounded within current month - 24 to + 12 in Asia/Kolkata)
 */
export async function getPublicCalendar(req, res) {
  try {
    const allowedQueryKeys = ["month"];
    const queryKeys = Object.keys(req.query);

    // Reject unknown query parameters
    for (const key of queryKeys) {
      if (!allowedQueryKeys.includes(key)) {
        return res.status(400).json({
          success: false,
          message: `Invalid query parameter: ${key}`,
        });
      }
      if (typeof req.query[key] !== "string") {
        return res.status(400).json({
          success: false,
          message: `Query parameter '${key}' must be a single string`,
        });
      }
    }

    if (!req.query.month) {
      return res.status(400).json({
        success: false,
        message: "Query parameter 'month' is required (format: YYYY-MM)",
      });
    }

    const monthStr = req.query.month.trim();
    if (!MONTH_REGEX.test(monthStr)) {
      return res.status(400).json({
        success: false,
        message: "Invalid month format. Expected YYYY-MM (e.g. 2026-11)",
      });
    }

    const { year, month, monthStartUtc, monthEndUtc } = getIstMonthBounds(monthStr);

    if (!isMonthInAllowedWindow(year, month)) {
      return res.status(400).json({
        success: false,
        message: "Month must be between 24 months ago and 12 months ahead.",
      });
    }

    // Cache lookup
    const isCacheActive = process.env.NODE_ENV !== "test" || calendarCacheEnabledInTest;
    const cacheKey = `calendar:${monthStr}`;

    if (isCacheActive && publicCalendarCache.has(cacheKey)) {
      const cached = publicCalendarCache.get(cacheKey);
      if (Date.now() < cached.expiresAt) {
        res.setHeader("Cache-Control", "public, max-age=30, s-maxage=60");
        res.setHeader("ETag", cached.etag);

        if (req.headers["if-none-match"] === cached.etag) {
          return res.status(304).end();
        }

        return res.status(200).json(cached.payload);
      }
      publicCalendarCache.delete(cacheKey);
    }

    // Standard interval overlap: startTime < monthEndUtc AND endTime > monthStartUtc
    // Note: No .collation on this query as per rule 5.
    const filter = {
      status: "approved",
      archived: { $ne: true },
      startTime: { $lt: monthEndUtc },
      endTime: { $gt: monthStartUtc },
    };

    // Fetch limit + 1 to detect truncation
    const rawEvents = await Event.find(filter)
      .select(
        "title description category clubId venueId startTime endTime seatLimit registeredCount activityPoints skillsTagged posterUrl volunteerRecruitment approvedApplicationIds"
      )
      .populate({ path: "clubId", select: "name" })
      .populate({ path: "venueId", select: "name" })
      .sort({ startTime: 1 })
      .limit(CALENDAR_LIMIT + 1)
      .lean();

    let truncated = false;
    let eventsToMap = rawEvents;
    if (rawEvents.length > CALENDAR_LIMIT) {
      truncated = true;
      eventsToMap = rawEvents.slice(0, CALENDAR_LIMIT);
    }

    const allowedCategories = Event.schema.path("category")?.enumValues || [];
    const mappedEvents = eventsToMap.map((event) => mapPublicEvent(event, allowedCategories));

    const responsePayload = {
      success: true,
      data: {
        month: monthStr,
        events: mappedEvents,
        truncated,
      },
    };

    const payloadString = JSON.stringify(responsePayload);
    const etag = `"${crypto.createHash("md5").update(payloadString).digest("hex")}"`;

    if (isCacheActive) {
      if (publicCalendarCache.size >= MAX_CALENDAR_CACHE_ENTRIES) {
        const oldestKey = publicCalendarCache.keys().next().value;
        publicCalendarCache.delete(oldestKey);
      }
      publicCalendarCache.set(cacheKey, {
        payload: responsePayload,
        etag,
        expiresAt: Date.now() + CACHE_TTL_MS,
      });
    }

    res.setHeader("Cache-Control", "public, max-age=30, s-maxage=60");
    res.setHeader("ETag", etag);

    if (req.headers["if-none-match"] === etag) {
      return res.status(304).end();
    }

    return res.status(200).json(responsePayload);
  } catch (error) {
    logServerError("public.getPublicCalendar", error);
    return res.status(500).json({
      success: false,
      message: "Internal Server Error",
    });
  }
}

async function handleCachedPublicJson(req, res, cacheMap, cacheKey, buildPayload) {
  const isCacheActive = process.env.NODE_ENV !== "test" || statsClubsCacheEnabledInTest;
  if (isCacheActive && cacheMap.has(cacheKey)) {
    const cached = cacheMap.get(cacheKey);
    if (Date.now() < cached.expiresAt) {
      res.setHeader("Cache-Control", "public, max-age=60, s-maxage=60");
      res.setHeader("ETag", cached.etag);
      if (req.headers["if-none-match"] === cached.etag) {
        return res.status(304).end();
      }
      return res.status(200).json(cached.payload);
    }
    cacheMap.delete(cacheKey);
  }

  const responsePayload = {
    success: true,
    data: await buildPayload(),
  };

  const payloadString = JSON.stringify(responsePayload);
  const etag = `"${crypto.createHash("md5").update(payloadString).digest("hex")}"`;

  if (isCacheActive) {
    cacheMap.set(cacheKey, {
      payload: responsePayload,
      etag,
      expiresAt: Date.now() + STATS_CLUBS_CACHE_TTL_MS,
    });
  }

  res.setHeader("Cache-Control", "public, max-age=60, s-maxage=60");
  res.setHeader("ETag", etag);

  if (req.headers["if-none-match"] === etag) {
    return res.status(304).end();
  }

  return res.status(200).json(responsePayload);
}

/**
 * GET /api/public/stats
 * Returns aggregate public counts for landing page stat strip.
 */
export async function getPublicStats(req, res) {
  try {
    return await handleCachedPublicJson(req, res, publicStatsCache, "stats", async () => {
      const now = new Date();
      const [upcomingEvents, clubs, registrations, certificatesIssued] = await Promise.all([
        Event.countDocuments({
          status: "approved",
          archived: { $ne: true },
          endTime: { $gt: now },
        }),
        Club.countDocuments({}),
        Registration.countDocuments({
          status: { $ne: "cancelled" },
        }),
        Certificate.countDocuments({
          revokedAt: null,
        }),
      ]);

      return {
        upcomingEvents,
        clubs,
        registrations,
        certificatesIssued,
      };
    });
  } catch (error) {
    logServerError("public.getPublicStats", error);
    return res.status(500).json({
      success: false,
      message: "Internal Server Error",
    });
  }
}

/**
 * GET /api/public/clubs
 * Returns up to 50 clubs sorted alphabetically with zero personal or lead fields.
 */
export async function getPublicClubs(req, res) {
  try {
    return await handleCachedPublicJson(req, res, publicClubsCache, "clubs", async () => {
      const clubDocs = await Club.find({})
        .collation({ locale: "en", strength: 2 })
        .select("name logo description")
        .sort({ name: 1 })
        .limit(50)
        .lean();

      const clubs = clubDocs.map((club) => ({
        id: String(club._id),
        name: club.name || "",
        logo: club.logo || "",
        description: club.description || "",
      }));

      return { clubs };
    });
  } catch (error) {
    logServerError("public.getPublicClubs", error);
    return res.status(500).json({
      success: false,
      message: "Internal Server Error",
    });
  }
}
