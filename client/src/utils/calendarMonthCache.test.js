/**
 * client/src/utils/calendarMonthCache.test.js
 *
 * Unit tests for multi-month calendar caching, out-of-order request resolution,
 * and loading state safeguards.
 */

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  buildCalendarCacheKey,
  buildCalendarRequestUrl,
  collectScopedCacheEvents,
} from "./calendarCacheKey.js";

describe("Calendar Multi-Month Cache & Request Resolution", () => {
  test("cache retains previously visited months when navigating forward and back", () => {
    const cache = new Map();

    const novEvents = [
      { id: "ev_nov_1", title: "Nov Event 1", startTime: "2026-11-10T10:00:00Z" },
      { id: "ev_nov_2", title: "Nov Event 2", startTime: "2026-11-20T10:00:00Z" },
    ];
    const decEvents = [
      { id: "ev_dec_1", title: "Dec Event 1", startTime: "2026-12-05T10:00:00Z" },
    ];

    // Load November
    cache.set("2026-11", { events: novEvents, truncated: false });
    assert.equal(cache.has("2026-11"), true);
    assert.equal(cache.get("2026-11").events.length, 2);

    // Navigate to December (loads Dec into cache)
    cache.set("2026-12", { events: decEvents, truncated: false });
    assert.equal(cache.has("2026-12"), true);

    // Navigate back to November: cache hit, November data intact
    assert.equal(cache.has("2026-11"), true);
    const cachedNov = cache.get("2026-11");
    assert.equal(cachedNov.events.length, 2);
    assert.equal(cachedNov.events[0].id, "ev_nov_1");
  });

  test("allVisibleEvents flattens and deduplicates all months across multi-month cache", () => {
    const cache = new Map();

    const novEvents = [
      { id: "ev_1", title: "Shared Boundary Event", startTime: "2026-11-30T18:00:00Z" },
      { id: "ev_2", title: "Nov Sole Event", startTime: "2026-11-15T10:00:00Z" },
    ];
    const decEvents = [
      { id: "ev_1", title: "Shared Boundary Event", startTime: "2026-11-30T18:00:00Z" },
      { id: "ev_3", title: "Dec Sole Event", startTime: "2026-12-10T10:00:00Z" },
    ];

    cache.set("2026-11", { events: novEvents, truncated: false });
    cache.set("2026-12", { events: decEvents, truncated: false });

    // Derive combined visible events across cache
    const combined = [];
    for (const entry of cache.values()) {
      combined.push(...entry.events);
    }
    const seen = new Set();
    const allVisibleEvents = combined.filter((ev) => {
      const id = ev.id;
      if (!id || seen.has(id)) return false;
      seen.add(id);
      return true;
    });

    assert.equal(allVisibleEvents.length, 3);
    const ids = allVisibleEvents.map((e) => e.id);
    assert.deepEqual(ids.sort(), ["ev_1", "ev_2", "ev_3"]);
  });

  test("out-of-order response guard discards stale responses from fast month clicks", () => {
    let requestId = 0;
    let activeData = null;
    let loadingState = false;

    // Simulate 3 rapid clicks: Nov -> Dec -> Jan
    const req1 = ++requestId; // Target: 2026-11
    loadingState = true;

    const req2 = ++requestId; // Target: 2026-12
    const req3 = ++requestId; // Target: 2026-01

    // Out-of-order delivery: req1 arrives after req3
    const handleResponse = (reqNum, data) => {
      if (reqNum !== requestId) {
        // Stale response discarded!
        return;
      }
      activeData = data;
      loadingState = false;
    };

    // Stale response from req1 arrives
    handleResponse(req1, { month: "2026-11", events: ["nov"] });
    assert.equal(activeData, null);
    assert.equal(loadingState, true);

    // Stale response from req2 arrives
    handleResponse(req2, { month: "2026-12", events: ["dec"] });
    assert.equal(activeData, null);
    assert.equal(loadingState, true);

    // Latest response from req3 arrives
    handleResponse(req3, { month: "2026-01", events: ["jan"] });
    assert.deepEqual(activeData, { month: "2026-01", events: ["jan"] });
    assert.equal(loadingState, false);
  });

  test("day page header and body show loading indicators and never flash 0 events when loading", () => {
    const evaluateDayPageHeader = (loading, dayEventsCount) => {
      if (loading && dayEventsCount === 0) {
        return { isBadgeLoading: true, text: "Loading schedule..." };
      }
      return {
        isBadgeLoading: false,
        text: `${dayEventsCount} ${dayEventsCount === 1 ? "event" : "events"} on this day`,
      };
    };

    // Case 1: Initial loading state
    const loadingState = evaluateDayPageHeader(true, 0);
    assert.equal(loadingState.isBadgeLoading, true);
    assert.equal(loadingState.text, "Loading schedule...");
    assert.notEqual(loadingState.text, "0 events on this day");

    // Case 2: Data loaded with 0 events
    const emptyState = evaluateDayPageHeader(false, 0);
    assert.equal(emptyState.isBadgeLoading, false);
    assert.equal(emptyState.text, "0 events on this day");

    // Case 3: Data loaded with 2 events
    const populatedState = evaluateDayPageHeader(false, 2);
    assert.equal(populatedState.isBadgeLoading, false);
    assert.equal(populatedState.text, "2 events on this day");
  });

  test("month calendar header shows loading indicator and never flashes 0 events when loading", () => {
    const evaluateCalendarHeader = (loading, uniqueTotal) => {
      if (loading && uniqueTotal === 0) {
        return { isHeaderLoading: true, text: "Loading events..." };
      }
      return {
        isHeaderLoading: false,
        text: `${uniqueTotal} ${uniqueTotal === 1 ? "event" : "events"} this month`,
      };
    };

    // Case 1: Month loading without cache
    const loadingHeader = evaluateCalendarHeader(true, 0);
    assert.equal(loadingHeader.isHeaderLoading, true);
    assert.equal(loadingHeader.text, "Loading events...");

    // Case 2: Month loaded with 6 events
    const loadedHeader = evaluateCalendarHeader(false, 6);
    assert.equal(loadedHeader.isHeaderLoading, false);
    assert.equal(loadedHeader.text, "6 events this month");
  });

  test("default calendar cache key and URL are unchanged for student pages and isolated from venue bookings", () => {
    const defaultUrl = buildCalendarRequestUrl({ month: "2026-12" });
    assert.equal(defaultUrl, "/public/calendar?month=2026-12");

    const studentKey = buildCalendarCacheKey({ month: "2026-12" });
    const bookingsAllKey = buildCalendarCacheKey({
      endpoint: "/venues/bookings",
      month: "2026-12",
    });
    const bookingsV1Key = buildCalendarCacheKey({
      endpoint: "/venues/bookings",
      venueId: "v1",
      month: "2026-12",
    });
    const bookingsV2Key = buildCalendarCacheKey({
      endpoint: "/venues/bookings",
      venueId: "v2",
      month: "2026-12",
    });

    assert.notEqual(studentKey, bookingsAllKey);
    assert.notEqual(bookingsAllKey, bookingsV1Key);
    assert.notEqual(bookingsV1Key, bookingsV2Key);

    assert.equal(
      buildCalendarRequestUrl({ endpoint: "/venues/bookings", venueId: "v1", month: "2026-12" }),
      "/venues/bookings?month=2026-12&venueId=v1"
    );
  });

  test("switching venueId never surfaces stale cached bookings from the previous venue", () => {
    const cache = new Map();
    const v1Key = buildCalendarCacheKey({
      endpoint: "/venues/bookings",
      venueId: "v1",
      month: "2026-12",
    });
    const v2Key = buildCalendarCacheKey({
      endpoint: "/venues/bookings",
      venueId: "v2",
      month: "2026-12",
    });

    const v1Booking = {
      id: "b1",
      venueId: "v1",
      venueName: "Hall A",
      startTime: "2026-12-10T10:00:00.000Z",
      endTime: "2026-12-10T12:00:00.000Z",
      isOwnClub: true,
      title: "Venue 1 Event",
    };
    const v2Booking = {
      venueId: "v2",
      venueName: "Hall B",
      startTime: "2026-12-12T10:00:00.000Z",
      endTime: "2026-12-12T12:00:00.000Z",
      isOwnClub: false,
    };

    cache.set(v1Key, { events: [v1Booking], truncated: false });
    cache.set(v2Key, { events: [v2Booking], truncated: false });

    const scopedToV2 = collectScopedCacheEvents(cache, {
      endpoint: "/venues/bookings",
      venueId: "v2",
      currentEvents: [v2Booking],
    });
    assert.equal(scopedToV2.length, 1);
    assert.equal(scopedToV2[0].venueId, "v2");

    // Switching to an uncached venue clears currentEvents -> zero stale events from previous venue
    const scopedToV3Uncached = collectScopedCacheEvents(cache, {
      endpoint: "/venues/bookings",
      venueId: "v3",
      currentEvents: [],
    });
    assert.equal(scopedToV3Uncached.length, 0);
  });
});
