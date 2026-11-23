/**
 * client/src/components/common/DayAgendaPanel.jsx
 *
 * Agenda list for a selected date in the MonthCalendar component.
 * Features:
 * - Displays all events scheduled on that day sorted by startTime.
 * - Shows IST schedule, club name, venue, category chip, seats left, and Participant badge.
 * - Actions: View details, View ticket (registered only), Add to calendar.
 * - Empty state when no events exist on the selected day.
 */

import { formatEventSchedule } from "../../utils/dateFormatter.js";
import { getCategoryChipClass } from "../../utils/categories.js";
import AddToCalendar from "./AddToCalendar.jsx";
import {
  Calendar as CalendarIcon,
  Clock,
  MapPin,
  QrCode,
  ArrowRight,
  CheckCircle2,
  Sparkles,
} from "lucide-react";

export default function DayAgendaPanel({
  selectedDate,
  events = [],
  registeredIds = new Set(),
  onViewDetails,
  onViewTicket,
}) {
  if (!selectedDate) {
    return (
      <div className="py-8 text-center text-xs text-muted border-t border-line mt-4">
        Select a date on the calendar above to view its agenda.
      </div>
    );
  }

  // Format date header in Asia/Kolkata
  const [y, m, d] = selectedDate.split("-").map(Number);
  const dateObj = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const formattedDayTitle = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(dateObj);

  return (
    <div className="pt-4 border-t border-line space-y-4 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <CalendarIcon className="w-4 h-4 text-accent" />
          <h3 className="text-sm font-bold text-ink">{formattedDayTitle}</h3>
        </div>
        <span className="text-[11px] font-semibold text-muted bg-line/60 px-2 py-0.5 rounded-full tabular-nums">
          {events.length} {events.length === 1 ? "event" : "events"}
        </span>
      </div>

      {/* Events list or empty state */}
      {events.length === 0 ? (
        <div className="py-8 px-4 rounded-2xl border border-dashed border-line bg-card/40 text-center space-y-1.5">
          <Sparkles className="w-6 h-6 text-muted mx-auto stroke-[1.5]" />
          <p className="text-xs font-semibold text-ink">No events on this day</p>
          <p className="text-[11px] text-muted max-w-sm mx-auto">
            Enjoy your free schedule, catch up on studies, or check other days for club workshops and fests.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {events.map((event) => {
            const eventId = (event.id || event._id)?.toString();
            const isRegistered = Boolean(eventId && registeredIds?.has(eventId));
            const schedule = formatEventSchedule(event);
            const venueName = event.venueName || event.venueId?.name || "Campus Venue";
            const clubName = event.clubName || event.clubId?.name || "BMSCE Club";
            const categoryClass = getCategoryChipClass(event.category);

            const hasSeats = typeof event.seatsLeft === "number";
            const isFull = hasSeats && event.seatsLeft <= 0;

            return (
              <div
                key={eventId}
                className="p-4 rounded-2xl border border-line bg-card flex flex-col gap-3 hover:border-accent/40 transition-colors shadow-sm"
              >
                {/* Meta badges */}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-bold text-accent">{clubName}</span>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${categoryClass}`}
                    >
                      {event.category || "General"}
                    </span>
                    {isRegistered && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Registered as Participant</span>
                      </span>
                    )}
                  </div>

                  {/* Seat count or points */}
                  <div className="flex items-center gap-2 text-[11px] text-muted tabular-nums ml-auto">
                    {hasSeats && (
                      <span className={isFull ? "text-rose-500 font-semibold" : ""}>
                        {isFull ? "Event full" : `${event.seatsLeft} seats left`}
                      </span>
                    )}
                    {event.activityPoints > 0 && (
                      <span className="font-semibold text-accent">
                        +{event.activityPoints} pts
                      </span>
                    )}
                  </div>
                </div>

                {/* Event title */}
                <h4 className="text-sm font-extrabold text-ink leading-snug">
                  {event.title}
                </h4>

                {/* Time & Venue */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted tabular-nums">
                  <span className="flex items-center gap-1.5 font-medium text-ink">
                    <Clock className="w-3.5 h-3.5 text-accent shrink-0" />
                    <span>{schedule.secondary}</span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span className="truncate max-w-[20ch]">{venueName}</span>
                  </span>
                </div>

                {/* Actions row */}
                <div className="pt-2 border-t border-line/60 flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => onViewDetails?.(event)}
                      className="px-3 py-1.5 rounded-xl border border-line bg-card hover:border-accent/40 text-ink text-xs font-semibold flex items-center gap-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-accent"
                    >
                      <span>View details</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>

                    {isRegistered && (
                      <button
                        type="button"
                        onClick={() => onViewTicket?.(event)}
                        className="px-3 py-1.5 rounded-xl bg-accent text-white text-xs font-bold flex items-center gap-1.5 hover:opacity-95 shadow-sm transition-opacity focus-visible:outline-2 focus-visible:outline-accent"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>View ticket</span>
                      </button>
                    )}
                  </div>

                  <AddToCalendar
                    event={event}
                    isRegistered={isRegistered}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
