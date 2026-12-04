import { useState, useEffect, useRef, useCallback } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api/client.js";
import { CATEGORY_CHIPS } from "../utils/categories.js";
import EventCard from "../components/home/EventCard.jsx";
import EventDetailsModal from "../components/home/EventDetailsModal.jsx";
import HeroMockup from "../components/home/HeroMockup.jsx";
import StatsStrip from "../components/home/StatsStrip.jsx";
import ClubsSection from "../components/home/ClubsSection.jsx";
import NewsSection from "../components/home/NewsSection.jsx";
import VerifySection from "../components/home/VerifySection.jsx";
import WhyCluvent from "../components/home/WhyCluvent.jsx";
import { useMyRegistrations } from "../hooks/useMyRegistrations.js";
import {
  Sparkles,
  Calendar,
  ArrowRight,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";

export default function Home() {
  const [events, setEvents] = useState([]);
  const [activeCategory, setActiveCategory] = useState("All");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorState, setErrorState] = useState(null);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [retryCountdown, setRetryCountdown] = useState(0);
  const [eventNotFound, setEventNotFound] = useState(false);

  const [searchParams, setSearchParams] = useSearchParams();
  const autoOpenEventId = searchParams.get("event");
  const autoOpenAttemptedRef = useRef(false);

  // Registrations hook — provides registered IDs and registration objects for the student
  const { registeredIds, getRegistration, upsertRegistration, refresh: refreshRegs } = useMyRegistrations();

  const abortControllerRef = useRef(null);

  // 429 Retry Countdown Timer
  useEffect(() => {
    if (retryCountdown <= 0) return;
    const interval = setInterval(() => {
      setRetryCountdown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [retryCountdown]);

  const fetchEvents = useCallback(async (targetCategory, targetPage, isAppend = false) => {
    // Abort in-flight request if any
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    if (isAppend) {
      setLoadingMore(true);
    } else {
      setLoadingInitial(true);
      setErrorState(null);
    }

    try {
      // Only documented query parameters: page, limit (max 20), category
      const params = new URLSearchParams();
      params.set("page", String(targetPage));
      params.set("limit", "12");
      if (targetCategory && targetCategory !== "All") {
        params.set("category", targetCategory);
      }

      const res = await api.get(`/public/events?${params.toString()}`, {
        skipAuth: true,
        signal: controller.signal,
      });

      const incomingEvents = Array.isArray(res.data?.events) ? res.data.events : [];
      const pagesCount = res.data?.pagination?.totalPages || 1;

      if (isAppend) {
        setEvents((prev) => {
          const existingIds = new Set(prev.map((e) => e.id || e._id));
          const newUnique = incomingEvents.filter((e) => !existingIds.has(e.id || e._id));
          return [...prev, ...newUnique];
        });
        setPage(targetPage);
        setTotalPages(pagesCount);
      } else {
        setEvents(incomingEvents);
        setPage(1);
        setTotalPages(pagesCount);
      }
      setErrorState(null);
    } catch (err) {
      if (err.name === "AbortError" || controller.signal.aborted) {
        return;
      }

      const isRateLimit = err.status === 429;
      let cooldown = 10;
      if (err.retryAfter) {
        const parsed = parseInt(err.retryAfter, 10);
        if (!isNaN(parsed) && parsed > 0) {
          cooldown = parsed;
        }
      }

      if (isRateLimit) {
        setRetryCountdown(cooldown);
        setErrorState({
          isRateLimit: true,
          message: "Too many requests, please try again in a minute.",
        });
      } else {
        setErrorState({
          isRateLimit: false,
          message: err.message || "Failed to load events. Please try again.",
        });
      }
    } finally {
      if (abortControllerRef.current === controller) {
        setLoadingInitial(false);
        setLoadingMore(false);
      }
    }
  }, []);

  // Trigger on Mount and when category chip changes
  useEffect(() => {
    fetchEvents(activeCategory, 1, false);
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [activeCategory, fetchEvents]);

  // ?event= auto-open: runs after the events list has loaded
  useEffect(() => {
    if (!autoOpenEventId || loadingInitial || autoOpenAttemptedRef.current) return;
    autoOpenAttemptedRef.current = true;

    const found = events.find(
      (e) => (e._id ?? e.id)?.toString() === autoOpenEventId
    );
    if (found) {
      setSelectedEvent(found);
      setEventNotFound(false);
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete("event");
        return next;
      }, { replace: true });
    } else {
      setEventNotFound(true);
    }
  }, [autoOpenEventId, events, loadingInitial, setSearchParams]);

  // Update seatsLeft on a card after a successful registration
  const handleRegistered = useCallback((eventId, remainingSeats, reg) => {
    if (!eventId) return;
    setEvents((prev) =>
      prev.map((e) => {
        const eid = (e._id ?? e.id)?.toString();
        if (eid !== eventId.toString()) return e;
        return typeof remainingSeats === "number"
          ? { ...e, seatsLeft: remainingSeats }
          : e;
      })
    );
    setSelectedEvent((prev) => {
      if (!prev) return prev;
      const eid = (prev._id ?? prev.id)?.toString();
      if (eid !== eventId.toString()) return prev;
      return typeof remainingSeats === "number"
        ? { ...prev, seatsLeft: remainingSeats }
        : prev;
    });
    if (reg) {
      upsertRegistration(reg);
      if (reg.status === "cancelled") {
        refreshRegs();
      }
    }
  }, [upsertRegistration, refreshRegs]);

  const handleCategorySelect = (cat) => {
    if (activeCategory === cat) return;
    setActiveCategory(cat);
    autoOpenAttemptedRef.current = false;
  };

  const handleLoadMore = () => {
    if (loadingMore || page >= totalPages) return;
    fetchEvents(activeCategory, page + 1, true);
  };

  const handleRetry = () => {
    if (retryCountdown > 0) return;
    fetchEvents(activeCategory, 1, false);
  };

  return (
    <div className="relative min-h-screen overflow-x-clip">
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12">
        {/* Hero Section */}
        <section className="cv-hero-shell rounded-3xl p-6 sm:p-10 lg:p-12 mb-8">
          <div className="cv-hero-mesh-layer" aria-hidden="true" />

          {/* Crisp Geometric Wireframe Accent (Zero backdrop-filter) */}
          <svg
            viewBox="0 0 280 280"
            className="hidden sm:block absolute -top-12 -right-10 w-64 h-64 pointer-events-none opacity-25"
            aria-hidden="true"
          >
            <circle cx="140" cy="140" r="110" fill="none" stroke="var(--accent)" strokeWidth="1" />
            <circle cx="140" cy="140" r="76" fill="none" stroke="var(--tint-violet)" strokeWidth="1" strokeDasharray="6 6" />
            <rect x="62" y="62" width="156" height="156" rx="28" fill="none" stroke="var(--tint-teal)" strokeWidth="1" transform="rotate(15 140 140)" />
          </svg>

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Left Content */}
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-small font-semibold cv-tint-accent">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Built for BMSCE students</span>
              </div>

              <h1 className="text-display text-ink">
                Every campus event. <span className="cv-hero-highlight">One place.</span>
              </h1>

              <p className="text-body text-muted max-w-[58ch]">
                Discover approved club events at BMSCE, reserve your seat with a tap, check in using your door QR, and collect verified certificates and activity points.
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-3">
                <a
                  href="#events"
                  className="px-6 py-3 rounded-2xl cv-btn-primary font-semibold text-small inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <span>Explore events</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </a>
                <a
                  href="#how-it-works"
                  className="px-6 py-3 rounded-2xl cv-btn-secondary font-semibold text-small focus-visible:outline-2 focus-visible:outline-accent"
                >
                  How it works
                </a>
              </div>
            </div>

            {/* Right Side: Clean Static Product Preview */}
            <div className="lg:col-span-5 relative mt-4 lg:mt-0 select-none">
              <HeroMockup />
            </div>
          </div>
        </section>

        {/* Live Public Stats Strip */}
        <StatsStrip />

        {/* 1. EVENTS SECTION */}
        <section id="events" className="py-6 scroll-mt-20">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 mb-6">
            <div>
              <span className="text-eyebrow text-accent block mb-1">Upcoming</span>
              <h2 className="text-h2 text-ink flex items-center gap-2">
                <Calendar className="w-7 h-7 text-accent" aria-hidden="true" />
                <span>What&apos;s happening on campus</span>
              </h2>
              <p className="text-small text-muted mt-1 max-w-[60ch]">
                Pick an event, check the venue and seats, and register.
              </p>
            </div>

            <div className="flex items-center gap-2">
              {events.length > 0 && (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium cv-pill-live px-2.5 py-0.5 rounded-full select-none">
                  <span className="w-1.5 h-1.5 rounded-full cv-live-dot shrink-0" aria-hidden="true" />
                  <span>Live campus events</span>
                </span>
              )}
            </div>
          </div>

          {/* Category Filter Chips */}
          <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-6">
            {CATEGORY_CHIPS.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => handleCategorySelect(cat)}
                className={`px-3.5 py-1.5 rounded-full text-small font-medium transition-colors focus-visible:outline-2 focus-visible:outline-accent shrink-0 ${
                  activeCategory === cat
                    ? "bg-accent text-white shadow-sm"
                    : "cv-chip-idle"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* 1. Skeletons State */}
          {loadingInitial ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-full cv-card rounded-3xl p-6 flex flex-col justify-between"
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="h-4 w-24 cv-skeleton rounded" />
                      <div className="w-12 h-12 cv-skeleton rounded-2xl" />
                    </div>
                    <div className="h-6 w-3/4 cv-skeleton rounded" />
                    <div className="h-10 w-full cv-skeleton rounded" />
                    <div className="h-4 w-1/2 cv-skeleton rounded" />
                  </div>
                  <div className="mt-auto pt-4 space-y-4">
                    <div className="h-2 w-full cv-skeleton rounded-full" />
                    <div className="h-10 w-full cv-skeleton rounded-2xl" />
                  </div>
                </div>
              ))}
            </div>
          ) : errorState ? (
            /* 2. Error / Rate Limit State */
            <div className="p-8 rounded-3xl cv-card text-center space-y-3">
              <div className="w-10 h-10 rounded-full cv-tint-accent mx-auto flex items-center justify-center">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="font-semibold text-ink text-base">
                {errorState.isRateLimit ? "Rate limit reached" : "Unable to load events"}
              </div>
              <p className="text-small text-muted max-w-[50ch] mx-auto">
                {errorState.message}
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  disabled={retryCountdown > 0}
                  onClick={handleRetry}
                  className="px-5 py-2.5 rounded-2xl cv-btn-primary font-semibold text-small disabled:opacity-50 inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {retryCountdown > 0 ? `Retry in ${retryCountdown}s` : "Retry"}
                  </span>
                </button>
              </div>
            </div>
          ) : events.length === 0 ? (
            /* 3. Friendly Empty State (no sample event injection) */
            <div className="cv-card rounded-3xl p-10 text-center space-y-3" data-testid="events-empty-state">
              <div className="w-11 h-11 rounded-2xl cv-tint-muted mx-auto flex items-center justify-center">
                <Calendar className="w-5 h-5" aria-hidden="true" />
              </div>
              <h3 className="text-h3 text-ink">
                {activeCategory === "All"
                  ? "No upcoming campus events right now"
                  : `No upcoming ${activeCategory} events right now`}
              </h3>
              <p className="text-small text-muted max-w-[52ch] mx-auto">
                Approved events organized by BMSCE clubs appear here as soon as halls and schedules are confirmed.
              </p>
              {activeCategory !== "All" && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => handleCategorySelect("All")}
                    className="px-4 py-2 rounded-xl cv-btn-secondary text-xs font-semibold focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    Show all categories
                  </button>
                </div>
              )}
            </div>
          ) : (
            /* 4. Events Grid */
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {events.map((ev) => {
                  const evId = (ev._id || ev.id)?.toString();
                  return (
                    <EventCard
                      key={ev.id || ev._id}
                      event={ev}
                      isRegistered={registeredIds.has(evId)}
                      onViewDetails={(e) => setSelectedEvent(e)}
                    />
                  );
                })}
              </div>

              {/* Load More Button */}
              {page < totalPages && (
                <div className="mt-8 text-center">
                  <button
                    type="button"
                    onClick={handleLoadMore}
                    disabled={loadingMore}
                    className="px-6 py-2.5 rounded-2xl cv-btn-secondary text-small font-semibold inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60"
                  >
                    {loadingMore ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin text-accent" aria-hidden="true" />
                        <span>Loading more events...</span>
                      </>
                    ) : (
                      <>
                        <span>Load more events</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        {/* 2. CLUBS SECTION */}
        <ClubsSection />

        {/* 3. NEWS SECTION */}
        <NewsSection />

        {/* 4. VERIFY CERTIFICATE SECTION */}
        <VerifySection />

        {/* 5. HOW IT WORKS + TRUST BAND */}
        <WhyCluvent />

        {/* CTA Band */}
        <section className="cv-hero-shell rounded-3xl p-8 sm:p-12 my-12 text-center">
          <div className="cv-hero-mesh-layer" aria-hidden="true" />
          <div className="relative z-10 max-w-xl mx-auto space-y-4">
            <h2 className="text-h2 text-ink">Ready to join the next event?</h2>
            <p className="text-body text-muted max-w-[60ch] mx-auto">
              Sign in with your BMSCE email to reserve seats, carry gate QR tickets, and track verified activity points.
            </p>
            <div className="pt-2">
              <Link
                to="/signup"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl cv-btn-primary font-semibold text-small focus-visible:outline-2 focus-visible:outline-accent"
              >
                <span>Sign up with your college email</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>
      </div>

      {/* Event Details Modal */}
      {selectedEvent && (
        <EventDetailsModal
          event={selectedEvent}
          onClose={() => setSelectedEvent(null)}
          registration={getRegistration(selectedEvent._id ?? selectedEvent.id)}
          onRegistered={handleRegistered}
          onCancelled={handleRegistered}
        />
      )}

      {/* ?event= not-found notice */}
      {eventNotFound && autoOpenEventId && !selectedEvent && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 px-5 py-3 rounded-2xl cv-card shadow-lg text-small text-muted flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" style={{ color: "var(--accent)" }} aria-hidden="true" />
          <span>Event not found on this page — it may be on a different page or have ended.</span>
          <button
            type="button"
            onClick={() => setEventNotFound(false)}
            className="ml-2 text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
            aria-label="Dismiss"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
