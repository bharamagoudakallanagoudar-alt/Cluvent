/**
 * client/src/pages/student/StudentDayPage.jsx
 *
 * Dedicated Day Agenda Page (/student/calendar/:date).
 *
 * Features:
 * - Gradient date heading with weekday eyebrow in IST.
 * - Dynamic Day Timeline (hour range computed from events, min 08:00-18:00).
 * - Midnight crossing handling: clips at 24:00 with "continues next day", starts at 00:00 with "started previous day".
 * - Nearby events list (+/- 3 days) with quick jump.
 * - Event cards with category gradient banners, status pills, "Starts in N days" badge, and actions (View ticket, Add to calendar, View details).
 * - Empty day state with nearest upcoming event jump.
 * - Seamless theme consistency (inherits AMOLED black and glassmorphism from ThemeContext).
 */

import { useState, useMemo } from "react";
import { useParams, useNavigate, useSearchParams, Link } from "react-router-dom";
import { useCalendarMonth } from "../../hooks/useCalendarMonth.js";
import { useMyRegistrations } from "../../hooks/useMyRegistrations.js";
import {
  isValidCalendarDate,
  getAdjacentDays,
  findNextEventDate,
} from "../../utils/calendarNavigation.js";
import {
  bucketEventsByIstDay,
  formatIstMonthTitle,
  computeTimelineRange,
  processDayTimelineEvents,
  getNearbyEvents,
  formatIstTime,
  getIstRelativeDayLabel,
  resolveEventMeta,
} from "../../utils/calendarBucketing.js";
import {
  getCategoryTheme,
  getCategorySolidClass,
} from "../../utils/categories.js";
import AddToCalendar from "../../components/common/AddToCalendar.jsx";
import TicketModal from "../../components/student/TicketModal.jsx";
import EventDetailsModal from "../../components/home/EventDetailsModal.jsx";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  Clock,
  MapPin,
  Ticket,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
  Sparkles,
  Info,
  Check,
  CalendarDays,
} from "lucide-react";

export default function StudentDayPage() {
  const { date } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // Validate the :date parameter strictly
  const isDateValid = isValidCalendarDate(date);

  // Derive target month from URL or date parameter
  const targetMonth = useMemo(() => {
    const urlMonth = searchParams.get("month");
    if (urlMonth && /^\d{4}-(0[1-9]|1[0-2])$/.test(urlMonth)) {
      return urlMonth;
    }
    return isDateValid ? date.slice(0, 7) : null;
  }, [searchParams, date, isDateValid]);

  // Calendar month data hook (reuses in-memory cache and prefetched adjacent months)
  const {
    events,
    allVisibleEvents,
    truncated,
    loading,
    error,
    retry,
    updateEventSeats,
    invalidateMonth,
  } = useCalendarMonth(targetMonth || undefined);

  // Registrations hook
  const {
    registeredIds,
    getRegistration,
    upsertRegistration,
    refresh: refreshRegs,
  } = useMyRegistrations();

  // Modals state
  const [ticketEvent, setTicketEvent] = useState(null);
  const [selectedModalEvent, setSelectedModalEvent] = useState(null);

  // Compute adjacent days
  const { prevDate, nextDate } = useMemo(() => {
    return isDateValid ? getAdjacentDays(date) : { prevDate: null, nextDate: null };
  }, [date, isDateValid]);

  const eventsPool = useMemo(() => {
    return allVisibleEvents.length > 0 ? allVisibleEvents : events;
  }, [allVisibleEvents, events]);

  // Events bucketed for this day
  const dayEvents = useMemo(() => {
    if (!isDateValid || !Array.isArray(eventsPool)) return [];
    const buckets = bucketEventsByIstDay(eventsPool);
    return buckets[date] || [];
  }, [isDateValid, eventsPool, date]);

  // Process timeline events (handles midnight crossing)
  const timelineEvents = useMemo(() => {
    return processDayTimelineEvents(dayEvents, date);
  }, [dayEvents, date]);

  // Dynamic timeline visible hour range (min 8..18)
  const { startHour, endHour } = useMemo(() => {
    return computeTimelineRange(timelineEvents);
  }, [timelineEvents]);

  // Nearby events (+/- 3 days)
  const nearbyEvents = useMemo(() => {
    return getNearbyEvents(eventsPool, date, 3);
  }, [eventsPool, date]);

  // Next event date in loaded data for empty state
  const nextEventDate = useMemo(() => {
    if (!isDateValid || dayEvents.length > 0) return null;
    return findNextEventDate(date, eventsPool);
  }, [isDateValid, dayEvents.length, date, eventsPool]);

  // Count registered events on this day
  const userDayRegistered = useMemo(() => {
    return dayEvents.filter((ev) => {
      const id = (ev.id || ev._id)?.toString();
      return id && registeredIds?.has(id);
    }).length;
  }, [dayEvents, registeredIds]);

  // If date parameter is invalid, render clean 404 state
  if (!isDateValid) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-16 h-16 rounded-3xl bg-rose-500/10 border border-rose-500/20 text-rose-500 flex items-center justify-center mx-auto">
          <AlertCircle className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-black text-ink">Invalid Calendar Date</h1>
        <p className="text-sm text-muted max-w-md mx-auto">
          The requested date &ldquo;{date}&rdquo; does not exist in the calendar. Please return to the campus schedule.
        </p>
        <Link
          to="/student"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-accent text-white font-semibold text-xs shadow hover:opacity-95 transition-all"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Calendar</span>
        </Link>
      </div>
    );
  }

  // Format full date in Asia/Kolkata
  const [y, m, d] = date.split("-").map(Number);
  const dateObj = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const weekdayEyebrow = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
  }).format(dateObj).toUpperCase();

  const formattedDateTitle = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(dateObj);

  const monthTitle = formatIstMonthTitle(y, m);
  const backToCalendarUrl = `/student?month=${targetMonth || date.slice(0, 7)}`;

  const handlePrevDay = () => {
    if (!prevDate) return;
    const prevMonth = prevDate.slice(0, 7);
    navigate(`/student/calendar/${prevDate}?month=${prevMonth}`);
  };

  const handleNextDay = () => {
    if (!nextDate) return;
    const nextMonth = nextDate.slice(0, 7);
    navigate(`/student/calendar/${nextDate}?month=${nextMonth}`);
  };

  const timelineHours = [];
  for (let h = startHour; h <= endHour; h++) {
    timelineHours.push(h);
  }
  const totalRangeHours = Math.max(1, endHour - startHour);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-7 relative">
      {/* Top Navigation Row */}
      <div className="relative z-10 flex items-center justify-between gap-4">
        <Link
          to={backToCalendarUrl}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-line/80 bg-card/80 hover:border-accent/40 text-ink text-xs font-bold transition-all focus-visible:outline-2 focus-visible:outline-accent shadow-xs"
        >
          <ArrowLeft className="w-4 h-4 text-accent" />
          <span>Back to Calendar ({monthTitle})</span>
        </Link>

        {/* Day navigation buttons */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handlePrevDay}
            aria-label="Previous day"
            className="p-2 rounded-xl border border-line/80 bg-card/80 hover:border-accent/40 text-ink text-xs transition-all focus-visible:outline-2 focus-visible:outline-accent flex items-center gap-1 font-bold shadow-xs"
          >
            <ChevronLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Prev Day</span>
          </button>
          <button
            type="button"
            onClick={handleNextDay}
            aria-label="Next day"
            className="p-2 rounded-xl border border-line/80 bg-card/80 hover:border-accent/40 text-ink text-xs transition-all focus-visible:outline-2 focus-visible:outline-accent flex items-center gap-1 font-bold shadow-xs"
          >
            <span className="hidden sm:inline">Next Day</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Day Header Card */}
      <div className="relative z-10 calendar-glass-card rounded-3xl p-6 sm:p-8 overflow-hidden shadow-lg">
        {/* Static Aurora Glow behind content */}
        <div aria-hidden="true" className="aurora-bg-glow" />

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="text-[11px] font-black uppercase tracking-widest text-accent flex items-center gap-1.5">
              <CalendarIcon className="w-3.5 h-3.5" />
              <span>{weekdayEyebrow} • DAY AGENDA</span>
            </span>
            <h1 className="text-2xl sm:text-4xl font-black text-ink leading-tight tracking-tight">
              {formattedDateTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-center">
            {loading && dayEvents.length === 0 ? (
              <span
                data-testid="day-badge-loading"
                className="px-3 py-1 rounded-full text-xs font-semibold bg-line/40 text-muted animate-pulse flex items-center gap-1.5 border border-line/50"
              >
                <Loader2 className="w-3 h-3 animate-spin text-accent" />
                <span>Loading schedule...</span>
              </span>
            ) : (
              <>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-line/60 text-ink tabular-nums border border-line/60">
                  {dayEvents.length} {dayEvents.length === 1 ? "event" : "events"} on this day
                </span>
                {userDayRegistered > 0 && (
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-accent/15 text-accent border border-accent/30 flex items-center gap-1">
                    <Check className="w-3 h-3 stroke-[3]" />
                    <span>{userDayRegistered} registered by you</span>
                  </span>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Truncated notice banner */}
      {truncated && (
        <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 text-xs flex items-center gap-2 relative z-10">
          <Info className="w-4 h-4 shrink-0" />
          <span>Note: Monthly view is displaying the first 100 events scheduled.</span>
        </div>
      )}

      {/* Loading State: Timeline Skeleton */}
      {loading && dayEvents.length === 0 && (
        <div
          data-testid="day-loading-skeleton"
          className="calendar-glass-card rounded-3xl p-6 sm:p-8 space-y-6 border border-line bg-card/60 relative z-10 animate-pulse"
        >
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-line/50 shrink-0" />
            <div className="space-y-2 flex-1">
              <div className="h-4 w-44 rounded bg-line/60" />
              <div className="h-3 w-28 rounded bg-line/40" />
            </div>
          </div>
          <div className="space-y-3 pt-2">
            <div className="h-24 rounded-2xl bg-line/25 border border-line/40" />
            <div className="h-24 rounded-2xl bg-line/25 border border-line/40" />
          </div>
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <div className="p-8 rounded-3xl bg-rose-500/10 border border-rose-500/20 text-center space-y-3 relative z-10">
          <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
          <p className="text-sm font-semibold text-rose-700 dark:text-rose-400">{error}</p>
          <button
            type="button"
            onClick={retry}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-accent text-white text-xs font-semibold hover:opacity-95 shadow transition-all"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Day Events Section */}
      {!loading && !error && (
        <>
          {dayEvents.length === 0 ? (
            /* Empty Day State */
            <div className="calendar-glass-card rounded-3xl p-8 sm:p-12 border border-dashed border-line text-center space-y-4 bg-card/40 relative z-10">
              <div className="w-14 h-14 rounded-2xl bg-accent/10 border border-accent/20 text-accent flex items-center justify-center mx-auto shadow-xs">
                <Sparkles className="w-7 h-7 stroke-[1.5]" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base sm:text-lg font-bold text-ink">
                  No events scheduled on this day
                </h3>
                <p className="text-xs text-muted max-w-md mx-auto leading-relaxed">
                  Enjoy your free schedule, catch up on coursework, or check other days for club workshops and fests.
                </p>
              </div>

              {nextEventDate && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      const nextMonth = nextEventDate.slice(0, 7);
                      navigate(`/student/calendar/${nextEventDate}?month=${nextMonth}`);
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-accent text-white font-semibold text-xs shadow hover:opacity-95 transition-all focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    <span>Jump to next event ({nextEventDate})</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-8 relative z-10">
              
              {/* Event Cards */}
              <div className="space-y-5">
                {dayEvents.map((event) => {
                  const eventId = (event.id || event._id)?.toString();
                  const isRegistered = Boolean(eventId && registeredIds?.has(eventId));
                  const {
                    venueName,
                    clubName,
                    scheduleText,
                    hasSeats,
                    isFull,
                    activityPoints,
                  } = resolveEventMeta(event);
                  const categoryClass = getCategorySolidClass(event.category);
                  const theme = getCategoryTheme(event.category);
                  const relCountdown = getIstRelativeDayLabel(date, new Date());

                  const hasValidPoster =
                    Boolean(event.posterUrl) &&
                    typeof event.posterUrl === "string" &&
                    /^https:\/\//i.test(event.posterUrl.trim());

                  return (
                    <article
                      key={eventId || event.title}
                      className="calendar-glass-card rounded-3xl p-6 sm:p-7 border border-line bg-card/85 flex flex-col md:flex-row gap-6 hover:border-accent/40 transition-all shadow-md relative overflow-hidden"
                    >
                      {/* Category Gradient Top Accent Banner */}
                      <div
                        aria-hidden="true"
                        style={{
                          backgroundColor: theme.dotVar?.startsWith("var(")
                            ? theme.dotVar
                            : `var(${theme.dotVar})`,
                        }}
                        className="absolute inset-x-0 top-0 h-1.5 opacity-80"
                      />

                      {/* Poster Thumbnail */}
                      {hasValidPoster && (
                        <div className="w-full md:w-44 h-44 rounded-2xl overflow-hidden shrink-0 border border-line/80 bg-black/5 dark:bg-white/5">
                          <img
                            src={event.posterUrl}
                            alt={event.title || "Event poster"}
                            className="w-full h-full object-cover"
                            loading="lazy"
                          />
                        </div>
                      )}

                      {/* Event Details */}
                      <div className="flex-1 space-y-4 min-w-0">
                        {/* Meta Tags & Relative Countdown */}
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-accent">{clubName}</span>
                            <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-md shadow-xs ${categoryClass}`}>
                              {theme.name}
                            </span>
                            {isRegistered && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Registered as Participant</span>
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-line/60 text-ink border border-line/60">
                              {relCountdown}
                            </span>
                            {activityPoints > 0 && (
                              <span className="font-extrabold text-xs text-accent">
                                +{activityPoints} pts
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Title */}
                        <h2 className="text-xl sm:text-2xl font-black text-ink leading-snug tracking-tight">
                          {event.title || "Untitled Event"}
                        </h2>

                        {/* Info Grid: Time IST, Venue, Date, Status */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-muted pt-1">
                          <div className="flex items-center gap-2">
                            <Clock className="w-3.5 h-3.5 text-accent shrink-0" />
                            <span className="font-medium text-ink/90">{scheduleText}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <MapPin className="w-3.5 h-3.5 text-accent shrink-0" />
                            <span className="font-medium text-ink/90">{venueName}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <CalendarDays className="w-3.5 h-3.5 text-accent shrink-0" />
                            <span className="font-medium text-ink/90">{formattedDateTitle}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-ink/80">
                              {hasSeats ? (isFull ? "Event full (0 seats left)" : `${event.seatsLeft} seats left`) : "Open enrollment"}
                            </span>
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="pt-3 border-t border-line/60 flex items-center gap-3 flex-wrap">
                          {isRegistered && (
                            <button
                              type="button"
                              onClick={() => setTicketEvent(event)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-white font-bold text-xs shadow hover:opacity-95 transition-all focus-visible:outline-2 focus-visible:outline-accent"
                            >
                              <Ticket className="w-3.5 h-3.5" />
                              <span>View Ticket</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setSelectedModalEvent(event)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-line/80 bg-card hover:border-accent/40 text-ink font-bold text-xs transition-all focus-visible:outline-2 focus-visible:outline-accent shadow-xs"
                          >
                            <span>View Details</span>
                            <ArrowRight className="w-3.5 h-3.5 text-accent" />
                          </button>

                          {/* Add to Calendar Control */}
                          {isRegistered && (
                            <AddToCalendar event={event} isRegistered={true} className="ml-auto" />
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Day Timeline Section */}
              <div className="calendar-glass-card rounded-3xl p-6 sm:p-7 border border-line bg-card/75 space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-line/60">
                  <h3 className="text-sm font-black text-ink uppercase tracking-wider flex items-center gap-2">
                    <Clock className="w-4 h-4 text-accent" />
                    <span>Day Timeline ({String(startHour).padStart(2, "0")}:00 – {String(endHour).padStart(2, "0")}:00 IST)</span>
                  </h3>
                  <span className="text-[11px] font-bold text-muted">
                    {timelineEvents.length} scheduled {timelineEvents.length === 1 ? "block" : "blocks"}
                  </span>
                </div>

                {/* Timeline Axis & Event Blocks */}
                <div className="pt-2">
                  {/* Hour markers row */}
                  <div className="relative flex justify-between text-[10px] font-black text-muted pb-2 border-b border-line/50">
                    {timelineHours.map((hour) => (
                      <span key={hour} className="tabular-nums">
                        {String(hour).padStart(2, "0")}:00
                      </span>
                    ))}
                  </div>

                  {/* Visual Event Blocks */}
                  <div className="relative mt-4 space-y-3 min-h-[80px]">
                    {timelineEvents.map((ev) => {
                      const id = (ev.id || ev._id)?.toString();
                      const leftPercent = Math.max(0, ((ev.displayStartDecimal - startHour) / totalRangeHours) * 100);
                      const widthPercent = Math.min(100 - leftPercent, Math.max(8, (ev.durationHours / totalRangeHours) * 100));
                      const solidClass = getCategorySolidClass(ev.category);

                      return (
                        <div key={id || ev.title} className="relative w-full h-11 bg-card/30 rounded-xl overflow-hidden border border-line/40">
                          <div
                            style={{
                              left: `${leftPercent}%`,
                              width: `${widthPercent}%`,
                            }}
                            className={`absolute top-0 bottom-0 rounded-xl p-2 shadow-xs border border-white/15 flex items-center justify-between gap-2 overflow-hidden ${solidClass}`}
                            title={`${ev.title} (${formatIstTime(ev.startTime)} - ${formatIstTime(ev.endTime)})`}
                          >
                            <div className="flex items-center gap-1.5 truncate">
                              {ev.startedPreviousDay && (
                                <span className="text-[9px] font-black bg-black/30 px-1 py-0.5 rounded shrink-0">
                                  ← Started Yesterday
                                </span>
                              )}
                              <span className="text-[11px] font-bold truncate leading-none">
                                {ev.title}
                              </span>
                            </div>

                            <div className="flex items-center gap-1 text-[10px] font-bold shrink-0 opacity-95">
                              <span>{formatIstTime(ev.startTime)}</span>
                              {ev.continuesNextDay && (
                                <span className="text-[9px] font-black bg-black/30 px-1 py-0.5 rounded ml-1">
                                  Continues Tomorrow →
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Nearby Events Section (+/- 3 days) */}
              {nearbyEvents.length > 0 && (
                <div className="calendar-glass-card rounded-3xl p-6 sm:p-7 border border-line bg-card/75 space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-line/60">
                    <h3 className="text-sm font-black text-ink uppercase tracking-wider flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-accent" />
                      <span>Nearby Campus Events (±3 Days)</span>
                    </h3>
                    <span className="text-xs text-muted font-bold">
                      {nearbyEvents.length} nearby
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
                    {nearbyEvents.slice(0, 6).map((ev) => {
                      const id = (ev.id || ev._id)?.toString();
                      const isReg = id && registeredIds?.has(id);
                      const catTheme = getCategoryTheme(ev.category);
                      const relLabel = ev.diffDays === 1
                        ? "TOMORROW"
                        : ev.diffDays === -1
                        ? "YESTERDAY"
                        : ev.diffDays > 0
                        ? `IN ${ev.diffDays} DAYS`
                        : `${Math.abs(ev.diffDays)} DAYS AGO`;

                      return (
                        <div
                          key={id || ev.title}
                          onClick={() => {
                            const targetM = ev.nearbyDayKey.slice(0, 7);
                            navigate(`/student/calendar/${ev.nearbyDayKey}?month=${targetM}`);
                          }}
                          className="p-3.5 rounded-2xl border border-line/80 bg-card/60 hover:border-accent/40 hover:bg-card transition-all cursor-pointer shadow-xs space-y-2 group"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-accent/15 text-accent border border-accent/25">
                              {relLabel}
                            </span>
                            <span
                              style={{
                                backgroundColor: catTheme.dotVar?.startsWith("var(")
                                  ? catTheme.dotVar
                                  : `var(${catTheme.dotVar})`,
                              }}
                              className="w-2 h-2 rounded-full inline-block shrink-0"
                            />
                          </div>

                          <h4 className="text-xs font-bold text-ink truncate group-hover:text-accent transition-colors">
                            {ev.title}
                          </h4>

                          <div className="flex items-center justify-between text-[10px] text-muted">
                            <span>{formatIstTime(ev.startTime)}</span>
                            {isReg && <span className="font-bold text-emerald-500">Registered</span>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

            </div>
          )}
        </>
      )}

      {/* Ticket Modal */}
      {ticketEvent && (
        <TicketModal event={ticketEvent} onClose={() => setTicketEvent(null)} />
      )}

      {/* Event Details Modal */}
      {selectedModalEvent && (
        <EventDetailsModal
          event={selectedModalEvent}
          onClose={() => setSelectedModalEvent(null)}
          registration={getRegistration(selectedModalEvent._id || selectedModalEvent.id)}
          onRegistered={(eventId, remaining, reg) => {
            if (reg) {
              upsertRegistration(reg);
              if (reg.status === "cancelled") {
                refreshRegs();
                const mKey = selectedModalEvent?.startTime?.slice(0, 7);
                if (mKey) invalidateMonth(mKey);
              }
            }
            if (eventId) updateEventSeats(eventId, remaining);
          }}
          onCancelled={(eventId, remaining, reg) => {
            if (reg) upsertRegistration(reg);
            refreshRegs();
            if (eventId) updateEventSeats(eventId, remaining);
            const mKey = selectedModalEvent?.startTime?.slice(0, 7);
            if (mKey) invalidateMonth(mKey);
          }}
        />
      )}

    </div>
  );
}
