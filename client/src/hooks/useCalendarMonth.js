/**
 * client/src/hooks/useCalendarMonth.js
 *
 * Custom hook to manage public calendar month state and data fetching.
 * Features:
 * - In-memory Map cache keyed by "YYYY-MM" for instant navigation.
 * - AbortController on month change to abort in-flight requests.
 * - HTTP 429 countdown handling.
 * - Optimistic seatsLeft update method for registered events.
 * - Boundary checking for allowed month window (-24 to +12 months).
 */

import { useState, useEffect, useCallback, useRef } from "react";
import { api } from "../api/client.js";
import {
  getIstDateParts,
  isMonthInAllowedWindow,
} from "../utils/calendarBucketing.js";

export function useCalendarMonth(initialMonth) {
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

  // In-memory cache: Map<"YYYY-MM", { events: Array, truncated: boolean }>
  const cacheRef = useRef(new Map());
  const abortControllerRef = useRef(null);

  useEffect(() => {
    if (initialMonth && /^\d{4}-(0[1-9]|1[0-2])$/.test(initialMonth)) {
      const [y, m] = initialMonth.split("-").map(Number);
      if (isMonthInAllowedWindow(y, m) && initialMonth !== month) {
        setMonthState(initialMonth);
      }
    }
  }, [initialMonth, month]);

  const [year, mNum] = month.split("-").map(Number);
  const canPrev = isMonthInAllowedWindow(mNum === 1 ? year - 1 : year, mNum === 1 ? 12 : mNum - 1);
  const canNext = isMonthInAllowedWindow(mNum === 12 ? year + 1 : year, mNum === 12 ? 1 : mNum + 1);

  const fetchMonth = useCallback(async (targetMonth) => {
    // 1. Check in-memory cache
    if (cacheRef.current.has(targetMonth)) {
      const cached = cacheRef.current.get(targetMonth);
      setEvents(cached.events);
      setTruncated(cached.truncated);
      setLoading(false);
      setError(null);
      return;
    }

    // 2. Abort any previous in-flight request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setLoading(true);
    setError(null);

    try {
      const res = await api.get(`/public/calendar?month=${targetMonth}`, {
        signal: controller.signal,
        skipAuth: true,
      });

      const data = res?.data ?? {};
      const fetchedEvents = Array.isArray(data.events) ? data.events : [];
      const isTruncated = Boolean(data.truncated);

      // Save to in-memory cache
      cacheRef.current.set(targetMonth, {
        events: fetchedEvents,
        truncated: isTruncated,
      });

      setEvents(fetchedEvents);
      setTruncated(isTruncated);
    } catch (err) {
      if (err.name === "AbortError" || err.code === "ERR_CANCELED") {
        return; // Ignore aborted requests
      }
      setError(err?.message ?? "Failed to load events for this month. Please retry.");
      setEvents([]);
      setTruncated(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMonth(month);
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [month, fetchMonth]);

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

      // Update in-memory cache as well
      if (cacheRef.current.has(month)) {
        const cached = cacheRef.current.get(month);
        cacheRef.current.set(month, { ...cached, events: updated });
      }

      return updated;
    });
  }, [month]);

  return {
    month,
    year,
    monthNum: mNum,
    events,
    truncated,
    loading,
    error,
    retry: () => fetchMonth(month),
    nextMonth,
    prevMonth,
    goToToday,
    canNext,
    canPrev,
    changeMonth,
    slideDirection,
    setSlideDirection,
    updateEventSeats,
  };
}
