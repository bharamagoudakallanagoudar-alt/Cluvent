/**
 * client/src/components/student/RegistrationsList.jsx
 *
 * Section 4: My Registrations.
 * Compact list with Upcoming and Past tabs.
 * Each item has:
 * - title, IST date/time, venue
 * - role chip (Participant)
 * - status chip (Registered, Attended, Cancelled)
 * - "View ticket" action (for non-cancelled events)
 */

import { useState } from "react";
import { Link } from "react-router-dom";
import { formatEventSchedule } from "../../utils/dateFormatter.js";
import { Calendar, Clock, MapPin, QrCode, AlertCircle, Loader2 } from "lucide-react";

export default function RegistrationsList({
  upcoming = [],
  happeningNow = [],
  past = [],
  loading,
  error,
  onRetry,
  onOpenTicket,
}) {
  const [tab, setTab] = useState("upcoming");

  if (error) {
    return (
      <div className="glass-panel p-6 rounded-3xl border border-rose-500/20 bg-rose-500/5 text-xs text-rose-600 dark:text-rose-400 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>Couldn&apos;t load your registrations.</span>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className="font-bold underline hover:opacity-80"
        >
          Retry
        </button>
      </div>
    );
  }

  // Active items for upcoming tab include currently happeningNow events
  const activeUpcoming = [...happeningNow, ...upcoming];
  const currentList = tab === "upcoming" ? activeUpcoming : past;

  return (
    <div className="glass-panel rounded-3xl p-6 sm:p-7 border border-line bg-card/60 space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-line">
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-accent" />
          <h2 className="text-base font-extrabold text-ink">My Registrations</h2>
        </div>

        <div className="flex items-center gap-1.5 p-1 bg-line/40 rounded-xl self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setTab("upcoming")}
            className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
              tab === "upcoming"
                ? "bg-accent text-white shadow-sm"
                : "text-muted hover:text-ink"
            }`}
          >
            Upcoming ({activeUpcoming.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("past")}
            className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
              tab === "past"
                ? "bg-accent text-white shadow-sm"
                : "text-muted hover:text-ink"
            }`}
          >
            Past ({past.length})
          </button>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="py-12 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-6 h-6 animate-spin text-accent" />
          <span className="text-xs text-muted">Loading registrations...</span>
        </div>
      ) : currentList.length === 0 ? (
        <div className="p-8 text-center rounded-2xl border border-dashed border-line bg-glass/30">
          <Calendar className="w-8 h-8 text-muted mx-auto mb-2 opacity-50" />
          <p className="text-xs font-bold text-ink">
            {tab === "upcoming" ? "No upcoming registrations" : "No past event registrations"}
          </p>
          <p className="text-[11px] text-muted max-w-sm mx-auto mt-1">
            {tab === "upcoming"
              ? "Browse through club events on campus and register to secure your seat."
              : "Events you attended or that concluded will be recorded here."}
          </p>
          {tab === "upcoming" && (
            <Link
              to="/"
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-white text-xs font-semibold hover:opacity-95 shadow transition-all"
            >
              Browse Campus Events
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {currentList.map((reg) => {
            const ev = reg.eventId;
            if (!ev) return null;

            const schedule = formatEventSchedule(ev);
            const venueName = ev.venueId?.name || ev.venueName || "Campus Venue";
            const clubName = ev.clubId?.name || ev.clubName || "BMSCE Club";

            return (
              <div
                key={reg._id}
                className="p-4 rounded-2xl border border-line bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-accent/40 transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-semibold text-accent">{clubName}</span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-line text-muted">
                      Participant
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                        reg.attended
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                          : reg.status === "cancelled"
                          ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20"
                          : "bg-accent/10 text-accent border-accent/20"
                      }`}
                    >
                      {reg.attended ? "Attended" : reg.status}
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-ink leading-tight truncate" title={ev.title}>
                    {ev.title}
                  </h3>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted tabular-nums pt-0.5">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3 text-accent shrink-0" />
                      <span>{schedule.primary} · {schedule.secondary}</span>
                    </span>
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-muted shrink-0" />
                      <span className="truncate max-w-[15ch]">{venueName}</span>
                    </span>
                  </div>
                </div>

                {reg.status !== "cancelled" && (
                  <button
                    type="button"
                    onClick={() => onOpenTicket(ev)}
                    className="shrink-0 px-3.5 py-2 rounded-xl bg-accent text-white text-xs font-semibold hover:opacity-95 shadow transition-all flex items-center justify-center gap-1.5 focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>View ticket</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
