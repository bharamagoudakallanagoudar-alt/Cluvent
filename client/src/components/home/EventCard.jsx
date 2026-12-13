import { useState } from "react";
import { ArrowRight, Calendar, MapPin } from "lucide-react";
import { getCategoryChipClass } from "../../utils/categories.js";
import { formatEventSchedule } from "../../utils/dateFormatter.js";

const CATEGORY_POSTERS = {
  technical: "/images/events/technical.jpg",
  workshop: "/images/events/workshop.jpg",
  hackathon: "/images/events/hackathon.jpg",
  cultural: "/images/events/cultural.jpg",
  sports: "/images/events/sports.jpg",
  social: "/images/events/social.jpg",
  general: "/images/events/general.jpg",
};

function getCategoryPoster(category) {
  const value = String(category || "").toLowerCase();
  const match = Object.keys(CATEGORY_POSTERS).find((key) => value.includes(key));
  return CATEGORY_POSTERS[match || "general"];
}

export default function EventCard({ event, onViewDetails, isRegistered = false, detailLabel = "" }) {
  const [posterFailed, setPosterFailed] = useState(false);
  const [categoryPosterFailed, setCategoryPosterFailed] = useState(false);

  const category = event.category || "General";
  const categoryInitial = category.trim().charAt(0).toUpperCase() || "E";
  const clubName = event.clubName || event.clubId?.name || "Club";
  const venueName = event.venueName || event.venueId?.name || "Venue TBA";
  const capacity = typeof event.capacity === "number"
    ? event.capacity
    : typeof event.seatLimit === "number"
      ? event.seatLimit
      : null;
  const seatsLeft = typeof event.seatsLeft === "number"
    ? event.seatsLeft
    : capacity !== null && typeof event.registeredCount === "number"
      ? Math.max(0, capacity - event.registeredCount)
      : null;
  const hasSeatNumbers = capacity !== null && seatsLeft !== null && capacity > 0;
  const fillPercentage = hasSeatNumbers
    ? Math.min(100, Math.max(0, Math.round(((capacity - seatsLeft) / capacity) * 100)))
    : null;
  const schedule = formatEventSchedule(event);
  const chipClass = getCategoryChipClass(category);
  const isValidPoster = typeof event.posterUrl === "string" && /^https:\/\//i.test(event.posterUrl.trim());
  const categoryPoster = getCategoryPoster(category);
  const imageSource = isValidPoster && !posterFailed
    ? event.posterUrl.trim()
    : !categoryPosterFailed
      ? categoryPoster
      : null;

  const handleImageError = () => {
    if (isValidPoster && !posterFailed) setPosterFailed(true);
    else setCategoryPosterFailed(true);
  };

  return (
    <article
      data-testid="event-card"
      className="group flex h-full min-w-0 flex-col overflow-hidden rounded-3xl border border-line bg-card motion-safe:transition-transform motion-safe:duration-[180ms] motion-safe:hover:-translate-y-0.5"
    >
      <div className="aspect-[4/3] w-full shrink-0 overflow-hidden bg-raised">
        {imageSource ? (
          <img
            src={imageSource}
            alt={`${event.title} event poster`}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={handleImageError}
            className="h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-[180ms] motion-safe:group-hover:scale-[1.03]"
          />
        ) : (
          <div
            role="img"
            aria-label={`${event.title} poster placeholder, ${category}`}
            className="flex h-full w-full items-center justify-center bg-raised text-5xl font-semibold text-muted"
          >
            {categoryInitial}
          </div>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col p-5">
        <div className="mb-3 flex min-w-0 items-center justify-between gap-2">
          <span className={`inline-block max-w-full truncate rounded-full px-2.5 py-1 text-[11px] font-semibold ${chipClass}`}>
            {category}
          </span>
          <span className="shrink-0 text-[11px] font-medium text-muted">{clubName}</span>
        </div>

        <h3 className="mb-3 line-clamp-2 text-h3 text-ink" title={event.title}>{event.title}</h3>

        <div className="mb-4 min-w-0 space-y-2 text-small text-muted">
          <div className="flex min-w-0 items-start gap-2">
            <Calendar aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
            <div className="min-w-0 leading-tight">
              <span className="block text-ink">{schedule.primary}</span>
              <span className="mt-0.5 block text-[11px]">{schedule.secondary} IST</span>
            </div>
          </div>
          <div className="flex min-w-0 items-center gap-2">
            <MapPin aria-hidden="true" className="h-4 w-4 shrink-0 text-accent" />
            <span className="truncate">{venueName}</span>
          </div>
          {detailLabel && <p className="pl-6 text-[11px] font-medium text-muted">{detailLabel}</p>}
        </div>

        <div className="mt-auto">
          <div className="mb-3">
            <div className="mb-1.5 flex min-w-0 justify-between gap-2 text-[11px] font-medium tabular-nums text-muted">
              <span>
                {hasSeatNumbers
                  ? `${Math.max(0, seatsLeft)} of ${capacity} seats left`
                  : capacity === null
                    ? "No seat limit"
                    : "Seat availability unavailable"}
              </span>
              {hasSeatNumbers && <span>{fillPercentage}% full</span>}
            </div>
            {hasSeatNumbers && (
              <div
                role="progressbar"
                aria-label="Event seats filled"
                aria-valuemin="0"
                aria-valuemax="100"
                aria-valuenow={fillPercentage}
                className="h-1.5 w-full overflow-hidden rounded-full bg-faint"
              >
                <div className="h-full rounded-full bg-accent" style={{ width: `${fillPercentage}%` }} />
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onViewDetails(event)}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-line px-3 text-small font-semibold text-ink focus-visible:outline-2 focus-visible:outline-accent"
          >
            {isRegistered ? "Registered · View details" : "View details"}
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
      </div>
    </article>
  );
}
