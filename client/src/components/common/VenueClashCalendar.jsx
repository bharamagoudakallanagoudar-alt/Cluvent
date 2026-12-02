/**
 * client/src/components/common/VenueClashCalendar.jsx
 *
 * Venue-Clash Calendar component reusing useCalendarMonth and IST calendarBucketing utilities.
 * - Supports venue filtering (All venues or a specific venue) with scoped month caching.
 * - Club Lead view: own club events show title + status; other clubs' bookings show strictly "Booked",
 *   venue name, and IST time (never exposing or guessing foreign titles, clubs, or organizers).
 * - Inline selected-day panel (no navigation to student routes).
 * - Explicit solid navy CSS-variable tokens, no glass/backdrop-filter, no dark: or CSS-var opacity modifiers.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { useCalendarMonth } from "../../hooks/useCalendarMonth.js";
import {
  WEEKDAYS,
  bucketEventsByIstDay,
  formatIstChipTime,
  formatIstMonthTitle,
  generateMonthGrid,
  getIstDateKey,
} from "../../utils/calendarBucketing.js";
import { getEventStatusMeta } from "../../utils/clubHelpers.js";
import { resolveVenueCalendarBooking } from "../../utils/adminHelpers.js";
import {
  AlertCircle,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Info,
  MapPin,
  RefreshCw,
} from "lucide-react";

export default function VenueClashCalendar({
  venues = [],
  initialMonth,
  invalidateVersion = 0,
  invalidateTargetMonth = null,
  adminMode = false,
}) {
  const [selectedVenueId, setSelectedVenueId] = useState("");
  const [selectedDate, setSelectedDate] = useState(() => getIstDateKey(new Date()));

  const {
    month,
    year,
    monthNum,
    events: bookings,
    truncated,
    loading,
    error,
    retry,
    nextMonth,
    prevMonth,
    goToToday,
    canNext,
    canPrev,
    invalidateMonth,
  } = useCalendarMonth(initialMonth, {
    endpoint: "/venues/bookings",
    skipAuth: false,
    venueId: selectedVenueId,
    dataKey: "bookings",
  });

  const prevVersionRef = useRef(invalidateVersion);
  useEffect(() => {
    if (invalidateVersion !== prevVersionRef.current) {
      prevVersionRef.current = invalidateVersion;
      invalidateMonth(invalidateTargetMonth || undefined);
    }
  }, [invalidateVersion, invalidateTargetMonth, invalidateMonth]);

  const now = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => getIstDateKey(now), [now]);
  const cells = useMemo(() => generateMonthGrid(year, monthNum, now), [year, monthNum, now]);

  const dayBuckets = useMemo(() => bucketEventsByIstDay(bookings), [bookings]);

  const selectedDayBookings = useMemo(
    () => (selectedDate ? dayBuckets[selectedDate] || [] : []),
    [dayBuckets, selectedDate]
  );

  const monthTitle = formatIstMonthTitle(year, monthNum);
  const isCurrentMonthActive = todayKey.startsWith(month);

  return (
    <section
      data-testid="venue-clash-calendar"
      aria-label="Venue Clash Calendar"
      className="rounded-3xl border border-line bg-card p-5 sm:p-7 space-y-5"
    >
      {/* Header + Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-line">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-2xl border border-line bg-raised text-accent shrink-0">
            <CalendarIcon className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-bold uppercase tracking-wider text-accent">
                Venue Availability
              </span>
              <span className="text-muted text-xs" aria-hidden="true">
                •
              </span>
              <span className="text-xs text-muted font-semibold tabular-nums">
                {loading ? "Loading bookings..." : `${bookings.length} ${bookings.length === 1 ? "booking" : "bookings"} this month`}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-ink tracking-tight mt-0.5">
              {monthTitle}
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Venue filter */}
          <label htmlFor="venue-calendar-filter" className="sr-only">
            Filter by venue
          </label>
          <select
            id="venue-calendar-filter"
            value={selectedVenueId}
            onChange={(e) => setSelectedVenueId(e.target.value)}
            className="px-3 py-2 rounded-xl border border-line bg-raised text-xs font-semibold text-ink focus-visible:outline-2 focus-visible:outline-accent"
          >
            <option value="">All active venues</option>
            {venues.map((v) => {
              const vid = (v._id || v.id)?.toString();
              return (
                <option key={vid} value={vid}>
                  {v.name} ({v.capacity} cap)
                </option>
              );
            })}
          </select>

          <button
            type="button"
            onClick={goToToday}
            disabled={isCurrentMonthActive}
            className="px-3 py-2 rounded-xl border border-line bg-raised text-xs font-bold text-ink hover:border-accent disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-accent"
          >
            Today
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={prevMonth}
              disabled={!canPrev}
              aria-label="Previous month"
              className="p-2 rounded-xl border border-line bg-raised text-ink hover:border-accent disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-accent"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={nextMonth}
              disabled={!canNext}
              aria-label="Next month"
              className="p-2 rounded-xl border border-line bg-raised text-ink hover:border-accent disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-accent"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-[11px] font-semibold text-muted">
        {adminMode ? (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3 h-3 rounded booking-own-chip" aria-hidden="true" />
              <span>Scheduled club events (pending / approved)</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3 h-3 rounded booking-other-chip" aria-hidden="true" />
              <span>Booked (unattributed fallback)</span>
            </span>
          </>
        ) : (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3 h-3 rounded booking-own-chip" aria-hidden="true" />
              <span>Your club event (pending / approved)</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3 h-3 rounded booking-other-chip" aria-hidden="true" />
              <span>Booked (another club)</span>
            </span>
          </>
        )}
      </div>

      {/* Truncated banner */}
      {truncated && (
        <div
          role="status"
          className="p-3 rounded-2xl border tone-warning text-xs font-semibold flex items-center gap-2"
        >
          <Info className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Showing the first 200 venue bookings for this month. Filter by venue to narrow results.</span>
        </div>
      )}

      {/* Error state */}
      {error && !loading && (
        <div
          role="alert"
          className="p-4 rounded-2xl border tone-danger flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 text-xs font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={retry}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-accent text-onaccent text-xs font-bold focus-visible:outline-2 focus-visible:outline-accent"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Loading skeletons vs Calendar Grid */}
      {loading ? (
        <div role="status" aria-label="Loading venue calendar" className="grid grid-cols-7 gap-2">
          {Array.from({ length: 14 }).map((_, idx) => (
            <div key={idx} className="h-20 rounded-2xl border border-line bg-card p-2">
              <div className="h-3 w-5 rounded cv-skeleton animate-pulse mb-2" />
              <div className="h-4 w-full rounded cv-skeleton animate-pulse" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Month Grid */}
          <div className="lg:col-span-8">
            <div className="grid grid-cols-7 gap-1.5 mb-1.5">
              {WEEKDAYS.map((day) => (
                <div
                  key={day}
                  className="text-center text-[11px] font-bold uppercase tracking-wider text-muted py-1"
                >
                  {day}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {cells.map((cell) => {
                const dayList = dayBuckets[cell.dateStr] || [];
                const isSelected = selectedDate === cell.dateStr;
                const visibleSlice = dayList.slice(0, 2);
                const overflowCount = Math.max(0, dayList.length - visibleSlice.length);

                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => setSelectedDate(cell.dateStr)}
                    aria-label={`${cell.dateStr}, ${dayList.length} bookings`}
                    aria-pressed={isSelected}
                    className={`min-h-[76px] sm:min-h-[90px] rounded-xl p-1.5 text-left flex flex-col gap-1 border transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                      !cell.isCurrentMonth
                        ? "border-dashed border-line bg-bg opacity-55"
                        : isSelected
                        ? "border-accent bg-raised"
                        : "border-line bg-panel hover:border-accent"
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span
                        className={`text-[11px] font-bold tabular-nums px-1.5 py-0.5 rounded-md ${
                          cell.isToday
                            ? "bg-accent text-onaccent"
                            : "text-ink"
                        }`}
                      >
                        {cell.dayNumber}
                      </span>
                      {dayList.length > 0 && (
                        <span className="text-[10px] font-bold text-muted tabular-nums">
                          {dayList.length}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col gap-1 w-full overflow-hidden">
                      {visibleSlice.map((b, idx) => {
                        const view = resolveVenueCalendarBooking(b, adminMode);
                        return (
                          <div
                            key={`${b.id || b.venueId || "b"}-${b.startTime}-${idx}`}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold truncate ${
                              view.isOwn ? "booking-own-chip" : "booking-other-chip"
                            }`}
                            title={view.label}
                          >
                            {view.label}
                          </div>
                        );
                      })}
                      {overflowCount > 0 && (
                        <span className="text-[10px] font-semibold text-muted px-1">
                          +{overflowCount} more
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Inline Selected Day Panel */}
          <div className="lg:col-span-4 rounded-2xl border border-line bg-raised p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-line">
              <h3 className="text-sm font-extrabold text-ink">
                {selectedDate || "Select a day"}
              </h3>
              <span className="text-[11px] font-semibold text-muted tabular-nums">
                {selectedDayBookings.length}{" "}
                {selectedDayBookings.length === 1 ? "slot" : "slots"}
              </span>
            </div>

            {selectedDayBookings.length === 0 ? (
              <div
                role="status"
                className="rounded-xl border border-dashed border-line bg-card p-5 text-center space-y-1"
              >
                <p className="text-xs font-bold text-ink">No venue bookings</p>
                <p className="text-[11px] text-muted">
                  All matching venues are open on this date.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                {selectedDayBookings.map((booking, idx) => {
                  const view = resolveVenueCalendarBooking(booking, adminMode);
                  const statusMeta =
                    !view.isMasked && booking.status ? getEventStatusMeta(booking.status) : null;
                  const timeRange = formatIstChipTime(booking.startTime, booking.endTime);

                  return (
                    <div
                      key={`${booking.id || booking.venueId || "slot"}-${booking.startTime}-${idx}`}
                      className="rounded-xl border border-line bg-card p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            view.isOwn ? "booking-own-chip" : "booking-other-chip"
                          }`}
                        >
                          {view.chipText}
                        </span>
                        {statusMeta && (
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusMeta.chipClass}`}
                          >
                            {statusMeta.label}
                          </span>
                        )}
                      </div>

                      <div className="text-xs font-bold text-ink">
                        {view.label}
                      </div>

                      <div className="flex flex-col gap-1 text-[11px] text-muted tabular-nums">
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 shrink-0 text-accent" aria-hidden="true" />
                          <span>{booking.venueName || "Venue"}</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 shrink-0 text-accent" aria-hidden="true" />
                          <span>{timeRange}</span>
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
