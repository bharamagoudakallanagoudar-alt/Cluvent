/**
 * client/src/pages/student/StudentDayPage.jsx
 *
 * Dedicated Day Agenda Page (/student/calendar/:date).
 *
 * Features:
 * - Validates :date parameter with format & Gregorian calendar checks.
 * - Prev / Next day navigation across month and year boundaries.
 * - "Back to calendar" returns to the specific month viewed (?month=YYYY-MM).
 * - Rich event cards with posters, IST time ranges, venue, club, category chips,
 *   seats left, activity points, Registered as Participant badge.
 * - Reuses EventDetailsModal, TicketModal, and AddToCalendar (zero duplicate registration logic).
 * - Empty day state with optional "Jump to next event" button.
 * - Reuses useCalendarMonth hook with shared in-memory caching.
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
import { bucketEventsByIstDay, formatIstMonthTitle } from "../../utils/calendarBucketing.js";
import { formatEventSchedule } from "../../utils/dateFormatter.js";
import { getCategoryChipClass } from "../../utils/categories.js";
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
  QrCode,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
  Sparkles,
  Info,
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

  // Calendar month data hook (reuses in-memory cache)
  const {
    events,
    truncated,
    loading,
    error,
    retry,
    updateEventSeats,
  } = useCalendarMonth(targetMonth || undefined);

  // Registrations hook
  const {
    registeredIds,
    getRegistration,
    upsertRegistration,
  } = useMyRegistrations();

  // Modals state
  const [ticketEvent, setTicketEvent] = useState(null);
  const [selectedModalEvent, setSelectedModalEvent] = useState(null);

  // Compute adjacent days
  const { prevDate, nextDate } = useMemo(() => {
    return isDateValid ? getAdjacentDays(date) : { prevDate: null, nextDate: null };
  }, [date, isDateValid]);

  // Events bucketed for this day
  const dayEvents = useMemo(() => {
    if (!isDateValid || !Array.isArray(events)) return [];
    const buckets = bucketEventsByIstDay(events);
    return buckets[date] || [];
  }, [isDateValid, events, date]);

  // Next event date in loaded data for empty state
  const nextEventDate = useMemo(() => {
    if (!isDateValid || dayEvents.length > 0) return null;
    return findNextEventDate(date, events);
  }, [isDateValid, dayEvents.length, date, events]);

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
  const fullDateHeading = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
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

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Top Navigation Row */}
      <div className="flex items-center justify-between gap-4">
        <Link
          to={backToCalendarUrl}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-line bg-card hover:border-accent/40 text-ink text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-accent"
        >
          <ArrowLeft className="w-4 h-4 text-accent" />
          <span>Back to Calendar ({monthTitle})</span>
        </Link>

        {/* Day navigation arrows */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handlePrevDay}
            aria-label="Previous day"
            className="p-2 rounded-xl border border-line bg-card hover:border-accent/40 text-ink text-xs transition-colors focus-visible:outline-2 focus-visible:outline-accent flex items-center gap-1 font-semibold"
          >
            <ChevronLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Prev Day</span>
          </button>
          <button
            type="button"
            onClick={handleNextDay}
            aria-label="Next day"
            className="p-2 rounded-xl border border-line bg-card hover:border-accent/40 text-ink text-xs transition-colors focus-visible:outline-2 focus-visible:outline-accent flex items-center gap-1 font-semibold"
          >
            <span className="hidden sm:inline">Next Day</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Day Header Card */}
      <div className="glass-panel rounded-3xl p-6 sm:p-8 border border-line bg-card/75 relative overflow-hidden shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-accent flex items-center gap-1.5">
              <CalendarIcon className="w-3.5 h-3.5" />
              <span>Day Agenda</span>
            </span>
            <h1 className="text-2xl sm:text-3xl font-black text-ink leading-tight">
              {fullDateHeading}
            </h1>
          </div>
          <span className="self-start sm:self-center px-3 py-1 rounded-full text-xs font-bold bg-line/60 text-ink tabular-nums">
            {dayEvents.length} {dayEvents.length === 1 ? "event" : "events"} scheduled
          </span>
        </div>
      </div>

      {/* Truncated notice if month had > 100 events */}
      {truncated && (
        <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 text-xs flex items-center gap-2">
          <Info className="w-4 h-4 shrink-0" />
          <span>Note: Monthly view is displaying the first 100 events scheduled.</span>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="py-16 text-center space-y-3">
          <Loader2 className="w-8 h-8 text-accent animate-spin mx-auto" />
          <p className="text-xs text-muted">Loading schedule for {date}…</p>
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <div className="p-8 rounded-3xl bg-rose-500/10 border border-rose-500/20 text-center space-y-3">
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

      {/* Day's Event Cards or Empty State */}
      {!loading && !error && (
        <>
          {dayEvents.length === 0 ? (
            <div className="glass-panel rounded-3xl p-8 sm:p-12 border border-dashed border-line text-center space-y-4 bg-card/40">
              <div className="w-14 h-14 rounded-2xl bg-accent/10 border border-accent/20 text-accent flex items-center justify-center mx-auto">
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

              {/* Requirement 5: "Jump to next event" only if a next event exists */}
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
            <div className="space-y-4">
              {dayEvents.map((event) => {
                const eventId = (event.id || event._id)?.toString();
                const isRegistered = Boolean(eventId && registeredIds?.has(eventId));
                const schedule = formatEventSchedule(event);
                const venueName = event.venueName || event.venueId?.name || "Campus Venue";
                const clubName = event.clubName || event.clubId?.name || "BMSCE Club";
                const categoryClass = getCategoryChipClass(event.category);

                const hasSeats = typeof event.seatsLeft === "number";
                const isFull = hasSeats && event.seatsLeft <= 0;

                const hasValidPoster =
                  Boolean(event.posterUrl) &&
                  typeof event.posterUrl === "string" &&
                  /^https:\/\//i.test(event.posterUrl.trim());

                return (
                  <div
                    key={eventId}
                    className="glass-panel rounded-3xl p-5 sm:p-6 border border-line bg-card/85 flex flex-col md:flex-row gap-5 hover:border-accent/40 transition-all shadow-md"
                  >
                    {/* Poster thumbnail if present */}
                    {hasValidPoster && (
                      <div className="w-full md:w-36 h-36 rounded-2xl overflow-hidden shrink-0 border border-line bg-black/5 dark:bg-white/5">
                        <img
                          src={event.posterUrl}
                          alt={event.title}
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                      </div>
                    )}

                    {/* Event Info */}
                    <div className="flex-1 space-y-3 min-w-0">
                      {/* Meta badges */}
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-accent">{clubName}</span>
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${categoryClass}`}
                          >
                            {event.category || "General"}
                          </span>
                          {isRegistered && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Registered as Participant</span>
                            </span>
                          )}
                        </div>

                        {/* Seats and points */}
                        <div className="flex items-center gap-3 text-xs text-muted tabular-nums ml-auto">
                          {hasSeats && (
                            <span className={isFull ? "text-rose-500 font-semibold" : ""}>
                              {isFull ? "Event full" : `${event.seatsLeft} seats left`}
                            </span>
                          )}
                          {event.activityPoints > 0 && (
                            <span className="font-bold text-accent">
                              +{event.activityPoints} pts
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Title */}
                      <h2 className="text-lg sm:text-xl font-black text-ink leading-snug">
                        {event.title}
                      </h2>

                      {/* Description snippet */}
                      {event.shortDescription && (
                        <p className="text-xs text-muted line-clamp-2 leading-relaxed">
                          {event.shortDescription}
                        </p>
                      )}

                      {/* Time and Venue */}
                      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-muted tabular-nums pt-1">
                        <span className="flex items-center gap-1.5 font-medium text-ink">
                          <Clock className="w-4 h-4 text-accent shrink-0" />
                          <span>{schedule.secondary}</span>
                        </span>
                        <span className="flex items-center gap-1.5">
                          <MapPin className="w-4 h-4 text-emerald-500 shrink-0" />
                          <span className="truncate max-w-[24ch]">{venueName}</span>
                        </span>
                      </div>

                      {/* Actions row (reuses existing modals and AddToCalendar) */}
                      <div className="pt-3 border-t border-line/60 flex items-center justify-between gap-3 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setSelectedModalEvent(event)}
                            className="px-4 py-2 rounded-xl border border-line bg-card hover:border-accent/40 text-ink text-xs font-semibold flex items-center gap-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-accent"
                          >
                            <span>View details</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>

                          {isRegistered ? (
                            <button
                              type="button"
                              onClick={() => setTicketEvent(event)}
                              className="px-4 py-2 rounded-xl bg-accent text-white text-xs font-bold flex items-center gap-1.5 hover:opacity-95 shadow-sm transition-opacity focus-visible:outline-2 focus-visible:outline-accent"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                              <span>View ticket</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setSelectedModalEvent(event)}
                              disabled={isFull}
                              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all focus-visible:outline-2 focus-visible:outline-accent ${
                                isFull
                                  ? "bg-line text-muted cursor-not-allowed"
                                  : "bg-accent text-white hover:opacity-95 shadow-sm"
                              }`}
                            >
                              <span>{isFull ? "Event full" : "Register as Participant"}</span>
                            </button>
                          )}
                        </div>

                        <AddToCalendar
                          event={event}
                          isRegistered={isRegistered}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Ticket Modal */}
      {ticketEvent && (
        <TicketModal event={ticketEvent} onClose={() => setTicketEvent(null)} />
      )}

      {/* Event Details Modal (handles registration atomically via existing controller) */}
      {selectedModalEvent && (
        <EventDetailsModal
          event={selectedModalEvent}
          onClose={() => setSelectedModalEvent(null)}
          registration={getRegistration(selectedModalEvent._id || selectedModalEvent.id)}
          onRegistered={(eventId, remaining, reg) => {
            if (reg) upsertRegistration(reg);
            if (eventId) updateEventSeats(eventId, remaining);
          }}
        />
      )}
    </div>
  );
}
