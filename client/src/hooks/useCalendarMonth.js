/**
 * client/src/hooks/useCalendarMonth.js
 *
 * Custom hook to manage public calendar month state and data fetching.
 * Features:
 * - In-memory Map cache keyed by "YYYY-MM" for instant navigation.
 * - Stale response guard (monotonic request ID) + AbortController.
 * - Silent background prefetch of adjacent months for padding day events and Coming Up rail.
 * - Optimistic seatsLeft updates.
 * - Direction-aware navigation ("left" | "right").
 * - Replay animation trigger.
 */

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { api } from "../api/client.js";
import {
  getIstDateParts,
  isMonthInAllowedWindow,
} from "../utils/calendarBucketing.js";
import {
  buildCalendarCacheKey,
  buildCalendarRequestUrl,
  collectScopedCacheEvents,
} from "../utils/calendarCacheKey.js";

export function useCalendarMonth(initialMonth, options = {}) {
  const {
    endpoint = "/public/calendar",
    skipAuth = true,
    venueId = "",
    dataKey = "events",
  } = options || {};
  const scopeVenueId = venueId ? String(venueId) : "";
  // Default to current month in Asia/Kolkata
  const [month, setMonthState] = useState(() => {
    if (initialMonth && /^\d{4}-(0[1-9]|1[0-2])$/.test(initialMonth)) {
      return initialMonth;
    }
    const { year, month: m } = getIstDateParts(new Date());
    return `${year}-${String(m).padStart(2, "0")}`;
  });

  const [events, setEvents] = useState([]);
  const [truncated, setTruncated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [slideDirection, setSlideDirection] = useState("none"); // "left" | "right" | "none"
  const [animKey, setAnimKey] = useState(0);
  const [cacheVersion, setCacheVersion] = useState(0);

  // In-memory multi-month cache: Map<"YYYY-MM", { events: Array, truncated: boolean }>
  const cacheRef = useRef(new Map());
  const abortControllerRef = useRef(null);
  const requestIdRef = useRef(0);
  const prevInitialMonthRef = useRef(initialMonth);

  useEffect(() => {
    // Only synchronize if initialMonth changed externally (e.g. browser back/forward or prop change)
    if (initialMonth && initialMonth !== prevInitialMonthRef.current) {
      prevInitialMonthRef.current = initialMonth;
      if (/^\d{4}-(0[1-9]|1[0-2])$/.test(initialMonth)) {
        const [y, m] = initialMonth.split("-").map(Number);
        if (isMonthInAllowedWindow(y, m)) {
          setMonthState(initialMonth);
        }
      }
    }
  }, [initialMonth]);

  const [year, mNum] = month.split("-").map(Number);
  const canPrev = isMonthInAllowedWindow(mNum === 1 ? year - 1 : year, mNum === 1 ? 12 : mNum - 1);
  const canNext = isMonthInAllowedWindow(mNum === 12 ? year + 1 : year, mNum === 12 ? 1 : mNum + 1);

  // Compute adjacent month keys
  const prevMonthKey = useMemo(() => {
    const py = mNum === 1 ? year - 1 : year;
    const pm = mNum === 1 ? 12 : mNum - 1;
    return isMonthInAllowedWindow(py, pm) ? `${py}-${String(pm).padStart(2, "0")}` : null;
  }, [year, mNum]);

  const nextMonthKey = useMemo(() => {
    const ny = mNum === 12 ? year + 1 : year;
    const nm = mNum === 12 ? 1 : mNum + 1;
    return isMonthInAllowedWindow(ny, nm) ? `${ny}-${String(nm).padStart(2, "0")}` : null;
  }, [year, mNum]);

  // Silent background prefetch of adjacent months (never bumps requestId, populates multi-month cache)
  const prefetchAdjacent = useCallback(async (pKey, nKey) => {
    const targets = [pKey, nKey].filter(Boolean);
    let cacheUpdated = false;

    await Promise.allSettled(
      targets.map(async (target) => {
        const targetKey = buildCalendarCacheKey({
          endpoint,
          venueId: scopeVenueId,
          month: target,
        });
        if (cacheRef.current.has(targetKey)) {
          return;
        }

        try {
          const url = buildCalendarRequestUrl({
            endpoint,
            venueId: scopeVenueId,
            month: target,
          });
          const res = await api.get(url, { skipAuth });
          const rawList = res?.data?.[dataKey] ?? res?.data?.events;
          const fetched = Array.isArray(rawList) ? rawList : [];
          const isTrunc = Boolean(res?.data?.truncated);
          cacheRef.current.set(targetKey, { events: fetched, truncated: isTrunc });
          cacheUpdated = true;
        } catch {
          // Silently ignore prefetch failures (e.g. out-of-window or offline)
        }
      })
    );

    if (cacheUpdated) {
      setCacheVersion((v) => v + 1);
    }
  }, [endpoint, scopeVenueId, skipAuth, dataKey]);

  const fetchMonth = useCallback(async (targetMonth, pKey, nKey) => {
    const currentRequestId = ++requestIdRef.current;
    const targetCacheKey = buildCalendarCacheKey({
      endpoint,
      venueId: scopeVenueId,
      month: targetMonth,
    });

    // 1. Check in-memory multi-month cache for instant render
    if (cacheRef.current.has(targetCacheKey)) {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      const cached = cacheRef.current.get(targetCacheKey);
      setEvents(cached.events);
      setTruncated(cached.truncated);
      setLoading(false);
      setError(null);
      prefetchAdjacent(pKey, nKey);
      return;
    }

    // 2. Abort any previous in-flight request and clear stale events from another venue/month
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setEvents([]);
    setTruncated(false);
    setLoading(true);
    setError(null);

    try {
      const url = buildCalendarRequestUrl({
        endpoint,
        venueId: scopeVenueId,
        month: targetMonth,
      });
      const res = await api.get(url, {
        signal: controller.signal,
        skipAuth,
      });

      // Guard against stale responses from fast month/venue switching
      if (currentRequestId !== requestIdRef.current) {
        return;
      }

      const data = res?.data ?? {};
      const rawList = data[dataKey] ?? data.events;
      const fetchedEvents = Array.isArray(rawList) ? rawList : [];
      const isTruncated = Boolean(data.truncated);

      cacheRef.current.set(targetCacheKey, {
        events: fetchedEvents,
        truncated: isTruncated,
      });
      setCacheVersion((v) => v + 1);

      setEvents(fetchedEvents);
      setTruncated(isTruncated);
      prefetchAdjacent(pKey, nKey);
    } catch (err) {
      if (err.name === "AbortError" || err.code === "ERR_CANCELED") {
        return; // Ignore aborted requests
      }
      if (currentRequestId !== requestIdRef.current) {
        return;
      }
      setError(err?.message ?? "Failed to load events for this month. Please retry.");
      setEvents([]);
      setTruncated(false);
    } finally {
      if (currentRequestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [prefetchAdjacent, endpoint, scopeVenueId, skipAuth, dataKey]);

  useEffect(() => {
    fetchMonth(month, prevMonthKey, nextMonthKey);
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [month, prevMonthKey, nextMonthKey, fetchMonth]);

  const changeMonth = useCallback((targetMonth, direction = "none") => {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(targetMonth)) return;
    const [y, m] = targetMonth.split("-").map(Number);
    if (!isMonthInAllowedWindow(y, m)) return;

    setSlideDirection(direction);
    setMonthState(targetMonth);
  }, []);

  const nextMonth = useCallback(() => {
    const nextY = mNum === 12 ? year + 1 : year;
    const nextM = mNum === 12 ? 1 : mNum + 1;
    changeMonth(`${nextY}-${String(nextM).padStart(2, "0")}`, "left");
  }, [year, mNum, changeMonth]);

  const prevMonth = useCallback(() => {
    const prevY = mNum === 1 ? year - 1 : year;
    const prevM = mNum === 1 ? 12 : mNum - 1;
    changeMonth(`${prevY}-${String(prevM).padStart(2, "0")}`, "right");
  }, [year, mNum, changeMonth]);

  const goToToday = useCallback(() => {
    const { year: curY, month: curM } = getIstDateParts(new Date());
    const todayMonth = `${curY}-${String(curM).padStart(2, "0")}`;
    if (todayMonth === month) return;
    const dir = todayMonth > month ? "left" : "right";
    changeMonth(todayMonth, dir);
  }, [month, changeMonth]);

  const replayAnimation = useCallback(() => {
    setAnimKey((prev) => prev + 1);
  }, []);

  /**
   * Optimistically updates seatsLeft in memory and in the cache for an event
   */
  const updateEventSeats = useCallback((eventId, remainingSeats) => {
    if (!eventId) return;
    const idStr = eventId.toString();

    setEvents((prev) => {
      const updated = prev.map((ev) => {
        const evId = ev.id || ev._id;
        if (evId?.toString() === idStr) {
          const newSeats = typeof remainingSeats === "number"
            ? remainingSeats
            : typeof ev.seatsLeft === "number"
            ? Math.max(0, ev.seatsLeft - 1)
            : ev.seatsLeft;
          return { ...ev, seatsLeft: newSeats };
        }
        return ev;
      });

      const monthCacheKey = buildCalendarCacheKey({
        endpoint,
        venueId: scopeVenueId,
        month,
      });
      if (cacheRef.current.has(monthCacheKey)) {
        const cached = cacheRef.current.get(monthCacheKey);
        cacheRef.current.set(monthCacheKey, { ...cached, events: updated });
      }

      return updated;
    });
    setCacheVersion((v) => v + 1);
  }, [month, endpoint, scopeVenueId]);

  /**
   * Invalidate cached month(s) for the active endpoint across all venue filters
   * and re-fetch if the current month is affected.
   */
  const invalidateMonth = useCallback(
    (targetMonth) => {
      const endpointPrefix = `${endpoint || "/public/calendar"}::`;
      if (targetMonth) {
        for (const key of cacheRef.current.keys()) {
          if (key.startsWith(endpointPrefix) && key.endsWith(`::${targetMonth}`)) {
            cacheRef.current.delete(key);
          }
        }
        if (targetMonth === month) {
          fetchMonth(month, prevMonthKey, nextMonthKey);
        }
      } else {
        for (const key of cacheRef.current.keys()) {
          if (key.startsWith(endpointPrefix)) {
            cacheRef.current.delete(key);
          }
        }
        fetchMonth(month, prevMonthKey, nextMonthKey);
      }
      setCacheVersion((v) => v + 1);
    },
    [month, prevMonthKey, nextMonthKey, fetchMonth, endpoint]
  );

  // Combined allVisibleEvents (strictly scoped to current endpoint + venueId)
  const allVisibleEvents = useMemo(() => {
    if (cacheVersion < 0) return [];
    return collectScopedCacheEvents(cacheRef.current, {
      endpoint,
      venueId: scopeVenueId,
      currentEvents: events,
    });
  }, [events, cacheVersion, endpoint, scopeVenueId]);

  return {
    month,
    year,
    monthNum: mNum,
    events,
    allVisibleEvents,
    truncated,
    loading,
    error,
    retry: () => fetchMonth(month, prevMonthKey, nextMonthKey),
    nextMonth,
    prevMonth,
    goToToday,
    canNext,
    canPrev,
    changeMonth,
    slideDirection,
    setSlideDirection,
    animKey,
    replayAnimation,
    updateEventSeats,
    invalidateMonth,
  };
}
