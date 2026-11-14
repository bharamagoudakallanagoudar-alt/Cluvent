import crypto from "crypto";
import Event from "../models/Event.js";

// In-memory cache for public events list (TTL 30s, max 100 entries)
const publicEventsCache = new Map();
const CACHE_TTL_MS = 30 * 1000;
const MAX_CACHE_ENTRIES = 100;
let cacheEnabledInTest = false;

export function clearPublicEventsCache() {
  publicEventsCache.clear();
}

export function setPublicEventsCacheEnabledInTest(enabled) {
  cacheEnabledInTest = Boolean(enabled);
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
        "title description category clubId venueId startTime endTime seatLimit registeredCount activityPoints skillsTagged posterUrl"
      )
      .populate({ path: "clubId", select: "name" })
      .populate({ path: "venueId", select: "name" })
      .sort({ startTime: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    // 7. Map to strict public presentation whitelist
    const mappedEvents = events.map((event) => {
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
      };
    });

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
  } catch {
    return res.status(500).json({
      success: false,
      message: "Internal Server Error",
    });
  }
}
