import { useState } from "react";
import { Calendar, MapPin } from "lucide-react";
import { getCategoryChipClass } from "../../utils/categories.js";
import { formatEventSchedule, getIstDateBadge } from "../../utils/dateFormatter.js";

export default function EventCard({ event, onViewDetails, isRegistered = false }) {
  const [imgFailed, setImgFailed] = useState(false);

  const clubName = event.clubName || event.clubId?.name || "BMSCE Club";
  const venueName = event.venueName || event.venueId?.name || "Campus Venue";

  // Capacity & seats computation - strictly avoids NaN or negative values
  const capacity =
    typeof event.capacity === "number"
      ? event.capacity
      : typeof event.seatLimit === "number"
      ? event.seatLimit
      : null;

  const seatsLeft =
    typeof event.seatsLeft === "number"
      ? event.seatsLeft
      : null;

  const hasSeatNumbers = capacity !== null && seatsLeft !== null;
  const registeredCount = hasSeatNumbers ? Math.max(0, capacity - seatsLeft) : null;
  const fillPercentage =
    hasSeatNumbers && capacity > 0
      ? Math.min(100, Math.max(0, Math.round((registeredCount / capacity) * 100)))
      : null;

  const schedule = formatEventSchedule(event);
  const dateBadge = getIstDateBadge(event.startTime);
  const chipClass = getCategoryChipClass(event.category);

  const hasValidHttpsPoster =
    Boolean(event.posterUrl) &&
    typeof event.posterUrl === "string" &&
    /^https:\/\//i.test(event.posterUrl.trim()) &&
    !imgFailed;

  return (
    <article className="h-full glass-panel rounded-3xl p-6 flex flex-col justify-between hover:-translate-y-1.5 hover:shadow-xl transition-all duration-200 border border-line">
      <div className="flex-1 flex flex-col">
        {/* Optional Poster Image with lazy loading & fallback */}
        {hasValidHttpsPoster && (
          <div className="relative w-full h-36 rounded-2xl overflow-hidden mb-4 bg-muted/10 border border-line shrink-0">
            <img
              src={event.posterUrl.trim()}
              alt={event.title}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover transition-transform duration-300 hover:scale-105"
            />
          </div>
        )}

        {/* Top Header Row with Club, Category & Date Badge */}
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="space-y-1.5 min-w-0 flex-1">
            <span
              className="text-[12px] sm:text-small font-semibold text-accent block line-clamp-2 leading-tight break-words"
              title={clubName}
            >
              {clubName}
            </span>
            <span className={`inline-block text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${chipClass}`}>
              {event.category || "General"}
            </span>
          </div>

          {/* Date Badge strictly computed in Asia/Kolkata */}
          <div className="w-12 h-12 rounded-2xl bg-accent/10 border border-accent/20 flex flex-col items-center justify-center text-center shrink-0 tabular-nums shadow-sm">
            <span className="text-[10px] font-bold text-accent uppercase leading-none">{dateBadge.month}</span>
            <span className="text-base font-extrabold text-ink leading-tight">{dateBadge.day}</span>
          </div>
        </div>

        <h3 className="text-h3 text-ink mb-1.5 line-clamp-2" title={event.title}>{event.title}</h3>
        <p className="text-small text-muted line-clamp-2 mb-4 max-w-[60ch]">
          {event.shortDescription || event.description || "Campus event organized at BMSCE."}
        </p>

        <div className="space-y-2 text-small text-muted mb-4 tabular-nums mt-auto">
          <div className="flex items-start gap-2">
            <Calendar className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5" />
            <div className="min-w-0 leading-tight">
              <span className="text-ink font-medium block">{schedule.primary}</span>
              <span className="text-[11px] text-muted block mt-0.5">{schedule.secondary}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <MapPin className="w-3.5 h-3.5 text-accent shrink-0" />
            <span className="truncate">{venueName}</span>
          </div>
        </div>
      </div>

      <div className="mt-auto pt-2">
        {/* Seat Gauge */}
        <div className="mb-4">
          <div className="flex justify-between text-[11px] text-muted mb-1 tabular-nums font-medium">
            {hasSeatNumbers ? (
              <>
                <span>{seatsLeft} seats left</span>
                <span>{registeredCount}/{capacity}</span>
              </>
            ) : seatsLeft !== null ? (
              <>
                <span>{seatsLeft} seats left</span>
                <span>Open capacity</span>
              </>
            ) : (
              <>
                <span>Seats open</span>
                <span>No limit</span>
              </>
            )}
          </div>
          <div className="w-full bg-muted/20 rounded-full h-1.5 overflow-hidden">
            <div
              className="bg-accent h-full rounded-full transition-all duration-300"
              style={{ width: `${fillPercentage !== null ? fillPercentage : 0}%` }}
            ></div>
          </div>
        </div>

        {/* Action: "View details" (NOT "Register") */}
        <button
          type="button"
          onClick={() => onViewDetails(event)}
          className={`w-full py-2.5 rounded-2xl border text-small font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-accent flex items-center justify-center gap-1.5 ${
            isRegistered
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20"
              : "bg-glass hover:border-accent border-line text-ink"
          }`}
        >
          {isRegistered ? "Registered · View details →" : "View details →"}
        </button>
      </div>
    </article>
  );
}

