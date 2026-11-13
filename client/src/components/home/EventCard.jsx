import { Calendar, MapPin } from "lucide-react";

export default function EventCard({ event, onViewDetails }) {
  const clubName = event.clubId?.name || event.clubName || "BMSCE Club";
  const venueName = event.venueId?.name || event.venueName || "Campus Venue";
  const seatCapacity = event.seatLimit || 100;
  const registeredCount = event.registeredCount || 0;
  const seatsLeft = Math.max(0, seatCapacity - registeredCount);
  const fillPercentage = Math.min(100, Math.round((registeredCount / seatCapacity) * 100));

  const formattedDate = event.startTime
    ? new Date(event.startTime).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
      })
    : event.date || "Upcoming";

  return (
    <article className="glass-panel rounded-3xl p-6 flex flex-col justify-between hover:border-accent/40 transition-all duration-200">
      <div>
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-xs font-bold text-accent truncate">{clubName}</span>
          <span className="text-[10px] uppercase font-semibold px-2 py-0.5 rounded-full bg-muted/10 text-muted border border-line shrink-0">
            {event.category || "General"}
          </span>
        </div>

        <h3 className="text-lg font-bold text-ink mb-1.5 line-clamp-1">{event.title}</h3>
        <p className="text-xs text-muted line-clamp-2 mb-4">
          {event.description || "Campus event organized at BMSCE."}
        </p>

        <div className="space-y-1.5 text-xs text-muted mb-4 font-mono">
          <div className="flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-accent" />
            <span>{formattedDate}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-accent" />
            <span className="truncate">{venueName}</span>
          </div>
        </div>
      </div>

      <div>
        {/* Seat Gauge */}
        <div className="mb-4">
          <div className="flex justify-between text-[11px] text-muted mb-1 font-mono">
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
          className="w-full py-2.5 rounded-2xl bg-glass hover:border-accent border border-line text-xs font-bold text-ink transition-colors focus-visible:outline-2 focus-visible:outline-accent"
        >
          View details →
        </button>
      </div>
    </article>
  );
}

