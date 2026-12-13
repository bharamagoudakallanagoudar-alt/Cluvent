import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api/client.js";
import { CATEGORY_CHIPS } from "../utils/categories.js";
import { SAMPLE_FALLBACK_EVENTS } from "../mock/sampleData.js";
import EventCard from "../components/home/EventCard.jsx";
import EventDetailsModal from "../components/home/EventDetailsModal.jsx";
import StatsStrip from "../components/home/StatsStrip.jsx";
import ClubsSection from "../components/home/ClubsSection.jsx";
import NewsSection from "../components/home/NewsSection.jsx";
import VerifySection from "../components/home/VerifySection.jsx";
import WhyCluvent from "../components/home/WhyCluvent.jsx";
import { useMyRegistrations } from "../hooks/useMyRegistrations.js";
import { getTrendingEvents, getUpcomingWeekendEvents, groupEventsByIstMonth } from "../utils/eventSections.js";
import {
  Sparkles,
  Calendar,
  ArrowRight,
  QrCode,
  Award,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  MapPin,
} from "lucide-react";

const SHOW_SAMPLE_FALLBACK =
  import.meta.env.VITE_SHOW_SAMPLE_FALLBACK !== undefined
    ? import.meta.env.VITE_SHOW_SAMPLE_FALLBACK === "true"
    : false;

export default function Home() {
  const [events, setEvents] = useState([]);
  const [activeCategory, setActiveCategory] = useState("All");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [isSampleFallback, setIsSampleFallback] = useState(false);
  const [errorState, setErrorState] = useState(null);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [retryCountdown, setRetryCountdown] = useState(0);
  const [eventNotFound, setEventNotFound] = useState(false);

  const [searchParams, setSearchParams] = useSearchParams();
  const autoOpenEventId = searchParams.get("event");
  const autoOpenAttemptedRef = useRef(false);

  // Registrations hook — provides registered IDs and registration objects for the student
  const { registeredIds, getRegistration, upsertRegistration, refresh: refreshRegs } = useMyRegistrations();

  const eventMonthGroups = useMemo(() => groupEventsByIstMonth(events), [events]);
  const weekendEvents = useMemo(() => getUpcomingWeekendEvents(events), [events]);
  const trendingEvents = useMemo(() => getTrendingEvents(events), [events]);
  const hasRankableEvents = events.some((event) =>
    Number.isFinite(event?.capacity) && event.capacity > 0 && Number.isFinite(event?.seatsLeft)
  );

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
        if (incomingEvents.length === 0 && targetCategory === "All" && SHOW_SAMPLE_FALLBACK) {
          setEvents(SAMPLE_FALLBACK_EVENTS);
          setIsSampleFallback(true);
          setPage(1);
          setTotalPages(1);
        } else {
          setEvents(incomingEvents);
          setIsSampleFallback(false);
          setPage(1);
          setTotalPages(pagesCount);
        }
      }
      setErrorState(null);
    } catch (err) {
      // Quietly ignore aborted requests without setting error state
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
        if (targetCategory === "All" && SHOW_SAMPLE_FALLBACK && !isAppend) {
          setEvents(SAMPLE_FALLBACK_EVENTS);
          setIsSampleFallback(true);
          setPage(1);
          setTotalPages(1);
          setErrorState(null);
        } else {
          setErrorState({
            isRateLimit: false,
            message: err.message || "Failed to load events. Please try again.",
          });
        }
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

  // ?event= auto-open: runs after the events list has loaded (spec item 4)
  // Only attempts once per param to avoid infinite re-runs.
  useEffect(() => {
    if (!autoOpenEventId || loadingInitial || autoOpenAttemptedRef.current) return;
    autoOpenAttemptedRef.current = true;

    const found = events.find(
      (e) => (e._id ?? e.id)?.toString() === autoOpenEventId
    );
    if (found) {
      setSelectedEvent(found);
      setEventNotFound(false);
      // Remove the param so refreshing the page doesn't re-open it
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete("event");
        return next;
      }, { replace: true });
    } else {
      setEventNotFound(true);
    }
  }, [autoOpenEventId, events, loadingInitial, setSearchParams]);

  // Update seatsLeft on a card after a successful registration (spec item 5)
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
    // Also update the currently-open selectedEvent so the modal tile refreshes
    setSelectedEvent((prev) => {
      if (!prev) return prev;
      const eid = (prev._id ?? prev.id)?.toString();
      if (eid !== eventId.toString()) return prev;
      return typeof remainingSeats === "number"
        ? { ...prev, seatsLeft: remainingSeats }
        : prev;
    });
    // Update the hook's registrations list if a registration object was returned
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
    autoOpenAttemptedRef.current = false; // allow re-attempt after category change
  };

  const handleLoadMore = () => {
    if (loadingMore || page >= totalPages || isSampleFallback) return;
    fetchEvents(activeCategory, page + 1, true);
  };

  const handleRetry = () => {
    if (retryCountdown > 0) return;
    fetchEvents(activeCategory, 1, false);
  };

  return (
    <div className="relative min-h-screen overflow-x-hidden">
      
      {/* Soft Blurred Accent Light Blobs (Visible Through Real Glass) */}
      <div
        className="accent-blob bg-accent w-[34rem] h-[34rem] -top-32 -left-32"
        aria-hidden="true"
      ></div>
      <div
        className="accent-blob bg-tint-teal w-[28rem] h-[28rem] top-1/3 -right-28"
        aria-hidden="true"
      ></div>
      <div
        className="accent-blob bg-tint-violet w-[30rem] h-[30rem] bottom-1/4 left-1/4"
        aria-hidden="true"
      ></div>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12">
        
        {/* Hero Section */}
        <div className="home-hero hero-glass rounded-3xl p-8 sm:p-12 mb-16 relative overflow-hidden reveal-on-scroll">
          <div className="home-hero-glow" aria-hidden="true" />
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-center relative z-10">
            
            {/* Left Content */}
            <div className="home-hero-copy min-w-0 xl:col-span-7 space-y-4">
              <div className="home-hero-enter inline-flex items-center gap-2 px-3 py-1 rounded-full text-small font-semibold bg-accent/10 border border-accent/20 text-accent">
                <span className="home-hero-live-dot" aria-hidden="true" />
                <Sparkles className="w-3.5 h-3.5" />
                <span>Built for BMSCE students</span>
              </div>
              
              <h1 className="home-hero-enter text-display text-ink">
                Every campus event. <span className="text-accent-gradient">One place.</span>
              </h1>
              
              <p className="home-hero-enter text-body text-muted max-w-[60ch]">
                Find club events at BMSCE, register in a tap, walk in with a QR ticket, and collect certificates and activity points. No more hunting through group chats.
              </p>

              <div className="home-hero-enter pt-2 flex flex-wrap items-center gap-3">
                <a
                  href="#events"
                  className="px-5 py-2.5 rounded-2xl bg-accent text-white font-semibold text-small shadow hover:opacity-95 transition-opacity focus-visible:outline-2 focus-visible:outline-accent"
                >
                  Explore events
                </a>
                <a
                  href="#how-it-works"
                  className="px-5 py-2.5 rounded-2xl border border-line bg-glass text-ink font-semibold text-small hover:border-accent transition-colors focus-visible:outline-2 focus-visible:outline-accent"
                >
                  How it works
                </a>
              </div>
            </div>

            {/* Right Side: Straight, aligned campus activity preview */}
            <div className="home-hero-visual min-w-0 xl:col-span-5 relative mt-8 xl:mt-0 select-none">
              <div className="home-hero-dashboard w-full max-w-md mx-auto">
                <div className="home-hero-dashboard-header">
                  <div>
                    <div className="home-hero-dashboard-eyebrow">STUDENT DASHBOARD</div>
                    <div className="text-sm font-semibold text-ink mt-1">Your campus activity</div>
                  </div>
                  <span className="home-hero-dashboard-status">
                    <span className="home-hero-live-dot" aria-hidden="true" />
                    Sample view
                  </span>
                </div>

                {/* Featured event card */}
                <div className="home-hero-featured-card home-hero-preview-item rounded-2xl p-4 sm:p-5">
                  <div className="home-hero-poster-glow" aria-hidden="true" />
                  <div className="relative z-10">
                    <div className="flex items-center justify-between gap-2 mb-4">
                      <span className="text-[9px] font-bold uppercase tracking-[0.16em] text-blue-100/80">
                        Campus spotlight · Sample
                      </span>
                      <span className="home-hero-poster-club">Protocol Club</span>
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="home-hero-poster-title">Hack Night</div>
                        <div className="home-hero-poster-subtitle">Turn ideas into something real.</div>
                      </div>
                      <div className="home-hero-poster-date">
                        <span>DEC</span>
                        <strong>18</strong>
                      </div>
                    </div>
                    <div className="home-hero-poster-meta mt-4">
                      <span><Calendar className="w-3.5 h-3.5" /> Evening meetup</span>
                      <span><MapPin className="w-3.5 h-3.5" /> BMSCE campus</span>
                    </div>
                    <div className="home-hero-poster-bottom mt-4">
                      <span>Discover · Build · Share</span>
                      <span className="inline-flex items-center gap-1">Explore <ArrowRight className="w-3.5 h-3.5" /></span>
                    </div>
                  </div>
                </div>

                <div className="home-hero-detail-grid">
                  <div className="home-hero-detail-card home-hero-preview-item">
                    <div className="home-hero-detail-icon home-hero-ticket-icon">
                      <QrCode className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <div className="home-hero-detail-label">DOOR CHECK-IN</div>
                      <div className="home-hero-detail-title">QR ticket</div>
                      <div className="home-hero-detail-copy">Seat 42 · Ready to scan</div>
                    </div>
                    <CheckCircle2 className="home-hero-detail-check" aria-hidden="true" />
                  </div>

                  <div className="home-hero-detail-card home-hero-preview-item">
                    <div className="home-hero-detail-icon home-hero-award-icon">
                      <Award className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <div className="home-hero-detail-label">YOUR ACHIEVEMENT</div>
                      <div className="home-hero-detail-title">Certificate</div>
                      <div className="home-hero-detail-copy">+40 activity points</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

          </div>
        </div>

        <StatsStrip />

        {/* 1. EVENTS SECTION */}
        <section id="events" className="py-6 scroll-mt-20 reveal-on-scroll">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 mb-6">
            <div>
              <span className="text-eyebrow text-accent block mb-1">Upcoming</span>
              <h2 className="text-h2 text-ink flex items-center gap-2">
                <Calendar className="w-7 h-7 text-accent" />
                <span>What&apos;s happening on campus</span>
              </h2>
              <p className="text-small text-muted mt-1 max-w-[60ch]">
                Pick an event, check the venue and seats, and register.
              </p>
            </div>

            <div className="flex items-center gap-2">
              {isSampleFallback ? (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted bg-muted/10 border border-line px-2.5 py-0.5 rounded-full select-none">
                  <span className="w-1.5 h-1.5 rounded-full bg-muted/60 shrink-0" aria-hidden="true" />
                  <span>Sample events</span>
                </span>
              ) : events.length > 0 ? (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 rounded-full select-none">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
                  <span>Live campus events</span>
                </span>
              ) : null}
            </div>
          </div>

          {/* Category Filter Chips */}
          <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-6 scrollbar-none">
            {CATEGORY_CHIPS.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => handleCategorySelect(cat)}
                className={`px-3.5 py-1.5 rounded-full text-small font-medium transition-all focus-visible:outline-2 focus-visible:outline-accent shrink-0 ${
                  activeCategory === cat
                    ? "bg-accent text-white shadow-sm"
                    : "bg-card border border-line text-muted hover:text-ink hover:border-accent/40"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {loadingInitial ? (
            <section aria-label="This weekend" aria-busy="true" className="mb-7 rounded-2xl border border-line bg-card p-4">
              <div className="h-5 w-36 animate-pulse rounded bg-faint" />
              <p className="mt-2 text-small text-muted">Loading weekend events…</p>
            </section>
          ) : errorState ? (
            <section aria-label="This weekend" role="status" className="mb-7 rounded-2xl border border-line bg-card p-4 text-small text-muted">
              Weekend events could not be loaded.
            </section>
          ) : weekendEvents.length > 0 ? (
            <section data-testid="weekend-events" aria-labelledby="weekend-events-heading" className="mb-8 min-w-0">
              <div className="mb-3 flex items-end justify-between gap-3">
                <div>
                  <span className="text-eyebrow text-accent">Friday – Sunday · IST</span>
                  <h3 id="weekend-events-heading" className="mt-1 text-lg font-semibold text-ink">This weekend</h3>
                </div>
                <span className="shrink-0 text-xs text-muted">{weekendEvents.length} {weekendEvents.length === 1 ? "event" : "events"}</span>
              </div>
              <div className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-3 scrollbar-none">
                {weekendEvents.map((event) => {
                  const eventId = event.id || event._id;
                  return (
                    <div key={`weekend-${eventId}`} className="w-[min(84vw,320px)] shrink-0 snap-start">
                      <EventCard
                        event={event}
                        isRegistered={registeredIds.has(String(eventId))}
                        onViewDetails={(selected) => setSelectedEvent(selected)}
                      />
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}

          <section data-testid="trending-events" aria-labelledby="trending-events-heading" className="mb-8 min-w-0">
            <div className="mb-3 flex items-end justify-between gap-3">
              <div>
                <span className="text-eyebrow text-accent">Most registrations</span>
                <h3 id="trending-events-heading" className="mt-1 text-lg font-semibold text-ink">Trending</h3>
              </div>
            </div>
            {loadingInitial ? (
              <div role="status" className="rounded-2xl border border-line bg-card p-4 text-small text-muted">Loading event rankings…</div>
            ) : errorState ? (
              <p role="status" className="rounded-2xl border border-line bg-card p-4 text-small text-muted">Event rankings could not be loaded.</p>
            ) : trendingEvents.length > 0 ? (
              <div className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-3 scrollbar-none">
                {trendingEvents.map(({ event, registrationCount }) => {
                  const eventId = event.id || event._id;
                  return (
                    <div key={`trending-${eventId}`} className="w-[min(84vw,320px)] shrink-0 snap-start">
                      <EventCard
                        event={event}
                        detailLabel={`${registrationCount} registered`}
                        isRegistered={registeredIds.has(String(eventId))}
                        onViewDetails={(selected) => setSelectedEvent(selected)}
                      />
                    </div>
                  );
                })}
              </div>
            ) : (
              <p data-testid="trending-empty-state" className="rounded-2xl border border-line bg-card p-4 text-small text-muted">
                {events.length === 0
                  ? "No events to rank yet."
                  : hasRankableEvents
                    ? "No event registrations to rank yet."
                    : "Registration totals are unavailable for these events."}
              </p>
            )}
          </section>

          {/* 1. Skeletons State */}
          {loadingInitial ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-full glass-panel rounded-3xl p-6 border border-line animate-pulse flex flex-col justify-between"
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="h-4 w-24 bg-muted/20 rounded" />
                      <div className="w-12 h-12 bg-muted/20 rounded-2xl" />
                    </div>
                    <div className="h-6 w-3/4 bg-muted/20 rounded" />
                    <div className="h-10 w-full bg-muted/10 rounded" />
                    <div className="h-4 w-1/2 bg-muted/20 rounded" />
                  </div>
                  <div className="mt-auto pt-4 space-y-4">
                    <div className="h-2 w-full bg-muted/20 rounded-full" />
                    <div className="h-10 w-full bg-muted/20 rounded-2xl" />
                  </div>
                </div>
              ))}
            </div>
          ) : errorState ? (
            /* 2. Error / Rate Limit State */
            <div className="p-8 rounded-3xl bg-card border border-line text-center space-y-3">
              <div className="w-10 h-10 rounded-full bg-accent/10 text-accent mx-auto flex items-center justify-center">
                {errorState.isRateLimit ? (
                  <AlertTriangle className="w-5 h-5 text-amber-500" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-rose-500" />
                )}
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
                  className="px-5 py-2.5 rounded-2xl bg-accent text-white font-semibold text-small disabled:opacity-50 inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>
                    {retryCountdown > 0 ? `Retry in ${retryCountdown}s` : "Retry"}
                  </span>
                </button>
              </div>
            </div>
          ) : events.length === 0 ? (
            /* 3. Empty State */
            <div data-testid="events-empty-state" className="text-center py-12 text-muted text-small bg-card rounded-3xl border border-line p-8">
              {activeCategory === "All"
                ? "No upcoming campus events right now. Check back soon."
                : `No ${activeCategory} events right now.`}
            </div>
          ) : (
            /* 4. Events Grid */
            <>
              <div data-testid="event-month-groups" className="space-y-8">
                {eventMonthGroups.map((group) => (
                  <section key={group.key} aria-labelledby={`events-month-${group.key}`}>
                    <div className="mb-4 flex items-baseline justify-between gap-3 border-b border-line pb-3">
                      <h3 id={`events-month-${group.key}`} className="text-lg font-semibold text-ink">{group.label}</h3>
                      <span className="shrink-0 text-xs text-muted">{group.events.length} {group.events.length === 1 ? "event" : "events"}</span>
                    </div>
                    <div className="grid min-w-0 grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                      {group.events.map((event) => {
                        const eventId = (event._id || event.id)?.toString();
                        return (
                          <EventCard
                            key={eventId}
                            event={event}
                            isRegistered={registeredIds.has(eventId)}
                            onViewDetails={(selected) => setSelectedEvent(selected)}
                          />
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>

              {/* Load More Button */}
              {!isSampleFallback && page < totalPages && (
                <div className="mt-8 text-center">
                  <button
                    type="button"
                    onClick={handleLoadMore}
                    disabled={loadingMore}
                    className="px-6 py-2.5 rounded-2xl bg-card hover:bg-glass border border-line text-small font-semibold text-ink shadow-sm hover:border-accent transition-all inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60"
                  >
                    {loadingMore ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin text-accent" />
                        <span>Loading more events...</span>
                      </>
                    ) : (
                      <>
                        <span>Load more events</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        {/* 2. CLUBS SECTION */}
        <div className="reveal-on-scroll">
          <ClubsSection />
        </div>

        {/* 3. NEWS SECTION */}
        <div className="reveal-on-scroll">
          <NewsSection />
        </div>

        {/* 4. VERIFY CERTIFICATE SECTION */}
        <div className="reveal-on-scroll">
          <VerifySection />
        </div>

        {/* 5. WHY CLUVENT SECTION */}
        <div className="reveal-on-scroll">
          <WhyCluvent />
        </div>

        {/* CTA Band */}
        <div className="hero-glass rounded-3xl p-8 sm:p-12 my-12 text-center relative overflow-hidden reveal-on-scroll">
          <div className="max-w-xl mx-auto space-y-4">
            <h2 className="text-h2 text-ink">Ready to join the next event?</h2>
            <p className="text-body text-muted max-w-[60ch] mx-auto">
              Sign in to save seats, download passes, and track all your club activities in one verified trail.
            </p>
            <div className="pt-2">
              <Link
                to="/signup"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-accent text-white font-semibold text-small shadow hover:opacity-95 transition-opacity focus-visible:outline-2 focus-visible:outline-accent"
              >
                <span>Sign up with your college email</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>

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
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 px-5 py-3 rounded-2xl bg-card border border-line shadow-lg text-small text-muted flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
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
