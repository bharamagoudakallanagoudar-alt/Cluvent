/**
 * client/src/components/student/SuggestedEventsSection.jsx
 *
 * Section 6: "What's Next For You"
 * Smart recommendations using only true public API data (category, skillsTagged).
 * Does not claim point groups (College, NGO) as they are not on the public API.
 * Hides completely if 0 suggestions match.
 */

import { Compass, Calendar, ArrowRight, Award } from "lucide-react";
import { formatEventSchedule } from "../../utils/dateFormatter.js";
import { getCategoryChipClass } from "../../utils/categories.js";

export default function SuggestedEventsSection({ suggestedEvents = [], onSelectEvent }) {
  if (!suggestedEvents || suggestedEvents.length === 0) {
    return null; // Per specification: hide if nothing matches
  }

  return (
    <div className="glass-panel rounded-3xl p-6 sm:p-7 border border-line bg-card/60 space-y-4">
      <div className="flex items-center justify-between pb-2 border-b border-line">
        <div className="flex items-center gap-2">
          <Compass className="w-4 h-4 text-accent" />
          <h2 className="text-base font-extrabold text-ink">What&apos;s Next For You</h2>
        </div>
        <span className="text-[11px] text-muted font-medium">Recommended</span>
      </div>

      <div className="space-y-3">
        {suggestedEvents.map((ev) => {
          const schedule = formatEventSchedule(ev);
          const clubName = ev.clubName || ev.clubId?.name || "BMSCE Club";
          const chipClass = getCategoryChipClass(ev.category);

          return (
            <div
              key={ev._id || ev.id}
              className="p-4 rounded-2xl border border-line bg-card hover:border-accent/40 transition-all space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] font-semibold text-accent">{clubName}</span>
                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${chipClass}`}>
                  {ev.category || "General"}
                </span>
              </div>

              <h3 className="text-sm font-bold text-ink leading-tight line-clamp-1" title={ev.title}>
                {ev.title}
              </h3>

              <div className="flex items-center justify-between text-xs text-muted tabular-nums pt-1">
                <span className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-accent shrink-0" />
                  <span>{schedule.primary}</span>
                </span>

                <button
                  type="button"
                  onClick={() => onSelectEvent(ev)}
                  className="font-semibold text-accent hover:underline inline-flex items-center gap-1 text-xs focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <span>Details</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {Array.isArray(ev.skillsTagged) && ev.skillsTagged.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {ev.skillsTagged.slice(0, 2).map((skill) => (
                    <span
                      key={skill}
                      className="text-[10px] px-2 py-0.5 rounded-md bg-glass border border-line text-muted flex items-center gap-1"
                    >
                      <Award className="w-3 h-3 text-accent" />
                      <span>{skill}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
