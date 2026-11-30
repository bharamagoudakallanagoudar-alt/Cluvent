/**
 * client/src/hooks/useMyRegistrations.js
 *
 * Loads the authenticated student's registrations once after login.
 * Provides:
 *   - registrations: full array (populated with event details)
 *   - registeredIds: Set<string> of event IDs the student is actively registered for
 *   - getRegistration(eventId): returns the registration object for an event, or null
 *   - loading: boolean
 *   - error: string | null
 *   - refresh(): re-fetches from the server
 *
 * Only fetches when the user is authenticated and has role "student".
 * Silently clears state on logout (user becomes null).
 */
import { useState, useEffect, useCallback, useRef } from "react";
import { useAuth } from "../context/AuthContext.jsx";
import { getMyRegistrations } from "../api/registrations.js";

export function useMyRegistrations() {
  const { user, isAuthenticated } = useAuth();
  const [registrations, setRegistrations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const fetchedForRef = useRef(null); // tracks which userId we last fetched for

  const isStudent = isAuthenticated && user?.role === "student";

  const fetchAll = useCallback(async () => {
    if (!isStudent) {
      setRegistrations([]);
      fetchedForRef.current = null;
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Fetch all active registrations in one call (limit=50 covers most students)
      const res = await getMyRegistrations({ limit: 50, status: "all" });
      const list = res?.data?.registrations ?? [];
      setRegistrations(list);
      fetchedForRef.current = user.id;
    } catch (err) {
      // 401 is handled globally by AuthContext; ignore it here
      if (err?.status !== 401) {
        setError(err?.message ?? "Failed to load registrations");
      }
    } finally {
      setLoading(false);
    }
  }, [isStudent, user?.id]);

  // Fetch on mount and whenever the authenticated user changes
  useEffect(() => {
    if (!isStudent) {
      setRegistrations([]);
      setError(null);
      fetchedForRef.current = null;
      return;
    }
    // Avoid re-fetching if we already have data for this user
    if (fetchedForRef.current === user?.id && registrations.length > 0) return;
    fetchAll();
  }, [isStudent, user?.id, fetchAll, registrations.length]);

  // Build a Set of actively registered event IDs for O(1) lookup
  const registeredIds = new Set(
    registrations
      .filter(
        (r) =>
          r.status === "registered" ||
          r.status === "waitlisted" ||
          r.status === "offered"
      )
      .map((r) => {
        const ev = r.eventId;
        return (typeof ev === "object" ? ev?._id : ev)?.toString();
      })
      .filter(Boolean)
  );

  /** Returns the registration object for a given event ID, or null. */
  const getRegistration = useCallback(
    (eventId) => {
      if (!eventId) return null;
      const idStr = eventId.toString();
      return (
        registrations.find((r) => {
          const ev = r.eventId;
          const rEventId =
            typeof ev === "object" ? ev?._id?.toString() : ev?.toString();
          return rEventId === idStr;
        }) ?? null
      );
    },
    [registrations]
  );

  /**
   * Update or insert a single registration (called after successful POST /register or DELETE /register).
   * Also updates the registeredIds Set reactively.
   */
  const upsertRegistration = useCallback((reg) => {
    if (!reg) return;
    const targetEventId = (typeof reg.eventId === "object" ? reg.eventId?._id : reg.eventId)?.toString();
    setRegistrations((prev) => {
      const idx = prev.findIndex((r) => {
        if (reg._id && r._id?.toString() === reg._id?.toString()) return true;
        if (targetEventId) {
          const rEventId = (typeof r.eventId === "object" ? r.eventId?._id : r.eventId)?.toString();
          return rEventId === targetEventId;
        }
        return false;
      });
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], ...reg };
        return next;
      }
      return [reg, ...prev];
    });
  }, []);

  return {
    registrations,
    registeredIds,
    getRegistration,
    upsertRegistration,
    loading,
    error,
    refresh: fetchAll,
  };
}
