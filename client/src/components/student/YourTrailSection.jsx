/**
 * client/src/components/student/YourTrailSection.jsx
 *
 * Section 5: Your Trail.
 * Chronological timeline of attended events with points and skills.
 * Merges GET /me/points ledger with attended registrations:
 * - Attended with points: shows points, verification badge, category badge, and skills
 * - Rejected points: shows the revoked points, rejection badge, and the proctor note
 * - Attended without points: shows "Attended" without points line
 * - Hidden if trail has 0 items (never shows empty placeholders)
 */

import { Sparkles, Award } from "lucide-react";
import { formatEventSchedule } from "../../utils/dateFormatter.js";
import VerificationBadge from "../proctor/VerificationBadge.jsx";
import { getLedgerStatusMeta, getRejectedNote } from "../../utils/verification.js";

export default function YourTrailSection({ trail = [] }) {
  if (!trail || trail.length === 0) {
    return null; // Per specification: hide if no real data
  }

  return (
    <div className="glass-panel rounded-3xl p-6 sm:p-7 border border-line bg-card/60 space-y-5">
      <div className="flex items-center gap-2 pb-2 border-b border-line">
        <Sparkles className="w-4 h-4 text-accent" />
        <h2 className="text-base font-extrabold text-ink">Your Trail</h2>
        <span className="text-xs text-muted font-medium">• History</span>
      </div>

      <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-line">
        {trail.map((item) => {
          const schedule = formatEventSchedule({ startTime: item.date });
          const rejected = item.status === "points_rejected";
          const verificationMeta = item.verification ? getLedgerStatusMeta(item) : null;
          const rejectedNote = rejected ? getRejectedNote(item) : null;

          return (
            <div key={item.id} className="relative group">
              {/* Timeline Dot */}
              <div className="absolute -left-6 top-1.5 w-3 h-3 rounded-full bg-accent ring-4 ring-bg border border-accent" />

              <div className="p-4 rounded-2xl bg-card border border-line space-y-2 hover:border-accent/30 transition-colors">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-bold text-muted tabular-nums">
                    {schedule.primary}
                  </span>

                  <div className="flex items-center gap-1.5 flex-wrap justify-end">
                    {verificationMeta && (
                      <VerificationBadge
                        label={verificationMeta.label}
                        tone={verificationMeta.tone}
                      />
                    )}
                    {item.points !== null ? (
                      <span
                        title={rejected ? "Points revoked" : undefined}
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border tabular-nums ${
                          rejected
                            ? "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25 line-through"
                            : "bg-accent/10 text-accent border-accent/20"
                        }`}
                      >
                        +{item.points} pts
                      </span>
                    ) : (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                        Attended
                      </span>
                    )}
                  </div>
                </div>

                <h3 className="text-sm font-bold text-ink leading-tight">
                  {item.title}
                </h3>

                {rejectedNote && (
                  <p className="text-[11px] text-rose-700 dark:text-rose-300 bg-rose-500/5 border border-rose-500/20 rounded-lg px-2.5 py-1.5">
                    <span className="font-bold">Proctor note:</span> {rejectedNote}
                  </p>
                )}

                {item.skills && item.skills.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {item.skills.map((skill) => (
                      <span
                        key={skill}
                        className="text-[10px] font-medium px-2 py-0.5 rounded-lg bg-glass border border-line text-muted flex items-center gap-1"
                      >
                        <Award className="w-3 h-3 text-accent" />
                        <span>{skill}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
