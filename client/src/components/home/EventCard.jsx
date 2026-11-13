import { Calendar, MapPin } from "lucide-react";
import { getCategoryChipClass } from "../../utils/categories.js";
import { formatEventSchedule } from "../../utils/dateFormatter.js";

export default function EventCard({ event, onViewDetails }) {
  const clubName = event.clubId?.name || event.clubName || "BMSCE Club";
  const venueName = event.venueId?.name || event.venueName || "Campus Venue";
  const seatCapacity = event.seatLimit || 100;
  const registeredCount = event.registeredCount || 0;
  const seatsLeft = Math.max(0, seatCapacity - registeredCount);
  const fillPercentage = Math.min(100, Math.round((registeredCount / seatCapacity) * 100));

  const schedule = formatEventSchedule(event);

  const dateObj = event.startTime ? new Date(event.startTime) : null;
  const day = dateObj
    ? dateObj.toLocaleDateString("en-IN", { day: "numeric" })
    : "14";
  const month = dateObj
    ? dateObj.toLocaleDateString("en-IN", { month: "short" }).toUpperCase()
    : "NOV";

  const chipClass = getCategoryChipClass(event.category);

  return (
    <article className="glass-panel rounded-3xl p-6 flex flex-col justify-between hover:-translate-y-1.5 hover:shadow-xl transition-all duration-200 border border-line">
      <div>
        {/* Top Header Row with Club, Category & Date Badge */}
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="space-y-1.5 min-w-0">
            <span className="text-small font-semibold text-accent block truncate">{clubName}</span>
            <span className={`inline-block text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${chipClass}`}>
              {event.category || "General"}
            </span>
          </div>

          {/* Date Badge */}
          <div className="w-12 h-12 rounded-2xl bg-accent/10 border border-accent/20 flex flex-col items-center justify-center text-center shrink-0 tabular-nums shadow-sm">
            <span className="text-[10px] font-bold text-accent uppercase leading-none">{month}</span>
            <span className="text-base font-extrabold text-ink leading-tight">{day}</span>
          </div>
        </div>

        <h3 className="text-h3 text-ink mb-1.5 line-clamp-1">{event.title}</h3>
        <p className="text-small text-muted line-clamp-2 mb-4 max-w-[60ch]">
          {event.description || "Campus event organized at BMSCE."}
        </p>

        <div className="space-y-2 text-small text-muted mb-4 tabular-nums">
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

      <div>
        {/* Seat Gauge */}
        <div className="mb-4">
          <div className="flex justify-between text-[11px] text-muted mb-1 tabular-nums font-medium">
            <span>{seatsLeft} seats left</span>
            <span>{registeredCount}/{seatCapacity}</span>
          </div>
          <div className="w-full bg-muted/20 rounded-full h-1.5 overflow-hidden">
            <div
              className="bg-accent h-full rounded-full transition-all duration-300"
              style={{ width: `${fillPercentage}%` }}
            ></div>
          </div>
        </div>

        {/* Action: "View details" (NOT "Register") */}
        <button
          type="button"
          onClick={() => onViewDetails(event)}
          className="w-full py-2.5 rounded-2xl bg-glass hover:border-accent border border-line text-small font-semibold text-ink transition-colors focus-visible:outline-2 focus-visible:outline-accent"
        >
          View details →
        </button>
      </div>
    </article>
  );
}
