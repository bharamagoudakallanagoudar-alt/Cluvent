/**
 * client/src/components/student/NextUpSection.jsx
 *
 * Section 1: "Next Up" / "Happening now"
 * Shows the nearest upcoming or currently active event.
 * Has a dynamic countdown:
 * - ticks once a minute (or every second if under 1 hour)
 * - shows only within 48h (otherwise date/time schedule)
 * - cleans up interval on unmount
 * - "Show Check-in Pass & QR" button to view ticket
 * - If no upcoming event, shows a clean, single-action CTA to browse campus events.
 */

import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { formatCountdown } from "../../utils/dashboardLogic.js";
import { formatEventSchedule } from "../../utils/dateFormatter.js";
import AddToCalendar from "../common/AddToCalendar.jsx";
import { DashboardEmptyIllustration } from "../common/MotionHelpers.jsx";
import { QrCode, MapPin, Calendar, Clock, ArrowRight, Radio } from "lucide-react";

export default function NextUpSection({ activeItem, onOpenTicket }) {
  const [now, setNow] = useState(() => new Date());

  const event = activeItem?.eventId;
  const isHappeningNow = activeItem?.isHappeningNow;

  useEffect(() => {
    if (!event || !event.startTime) return;

    // Check difference to determine interval frequency
    const getIntervalMs = () => {
      const diff = new Date(event.startTime).getTime() - Date.now();
      if (diff > 0 && diff < 3600000) {
        return 1000; // < 1 hour: tick every second
      }
      return 60000; // > 1 hour or happening now: tick every minute
    };

    let timer = setInterval(() => {
      setNow(new Date());
    }, getIntervalMs());

    return () => clearInterval(timer);
  }, [event]);

  if (!activeItem || !event) {
    return (
      <div className="cv-card rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6">
        <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
          <div className="shrink-0">
            <DashboardEmptyIllustration variant="events" />
          </div>
          <div className="space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-accent block">
              Next Up
            </span>
            <h2 className="text-lg sm:text-xl font-extrabold text-ink">
              No upcoming events on your schedule
            </h2>
            <p className="text-xs text-muted max-w-md">
              Explore club workshops, hackathons, and activities across BMSCE to secure your seat and earn activity points.
            </p>
          </div>
        </div>
        <Link
          to="/"
          className="shrink-0 px-5 py-2.5 rounded-2xl cv-btn-primary cv-pressable font-semibold text-xs flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-accent"
        >
          <span>Browse Campus Events</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    );
  }

  const schedule = formatEventSchedule(event);
  const countdownText = formatCountdown(event, now);
  const venueName = event.venueId?.name || event.venueName || "Campus Venue";
  const clubName = event.clubId?.name || event.clubName || "BMSCE Club";

  return (
    <div className="cv-card cv-card-interactive rounded-3xl p-6 sm:p-7 relative overflow-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-line">
        <div className="flex items-center gap-2">
          {isHappeningNow ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border cv-badge-success cv-badge-pop-once uppercase tracking-wide">
              <Radio className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Happening now</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold cv-tint-accent uppercase tracking-wide">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Next Up</span>
            </span>
          )}
          <span className="text-xs text-muted font-medium">• {clubName}</span>
        </div>

        <div className="text-xs font-bold text-accent tabular-nums flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>{countdownText}</span>
        </div>
      </div>

      <div className="pt-4 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2 flex-1 min-w-0">
          <h2 className="text-xl sm:text-2xl font-black text-ink leading-snug break-words">
            {event.title}
          </h2>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted tabular-nums">
            <span className="flex items-center gap-1.5 text-ink font-medium">
              <Calendar className="w-4 h-4 text-accent shrink-0" />
              <span>{schedule.primary} · {schedule.secondary}</span>
            </span>
            <span className="flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-emerald-500 shrink-0" />
              <span className="truncate">{venueName}</span>
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
          <AddToCalendar event={event} isRegistered={activeItem?.status !== "cancelled"} />
          <button
            type="button"
            onClick={() => onOpenTicket(event)}
            className="px-6 py-3 rounded-2xl cv-btn-primary cv-pressable font-bold text-xs flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-accent"
          >
            <QrCode className="w-4 h-4" />
            <span>Show Check-in Pass &amp; QR</span>
          </button>
        </div>
      </div>
    </div>
  );
}
