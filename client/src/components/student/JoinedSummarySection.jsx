/**
 * client/src/components/student/JoinedSummarySection.jsx
 *
 * Section 2: Real counts of registered events and attended events.
 * Shows true numbers from useMyRegistrations.
 * No fake placeholders, no unverified claims.
 */

import { Calendar, CheckCircle2 } from "lucide-react";

export default function JoinedSummarySection({ registeredCount, attendedCount, loading, error, onRetry }) {
  if (error) {
    return (
      <div className="glass-panel p-4 rounded-2xl border border-rose-500/20 bg-rose-500/5 flex items-center justify-between text-xs text-rose-600 dark:text-rose-400">
        <span>Couldn&apos;t load summary.</span>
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

  return (
    <div className="grid grid-cols-2 gap-4">
      {/* 1. Registered Events */}
      <div className="glass-panel p-5 rounded-2xl border border-line bg-card/60">
        <div className="flex items-center justify-between text-muted text-xs font-semibold">
          <span>Registered Events</span>
          <Calendar className="w-4 h-4 text-accent" />
        </div>
        <div className="text-3xl font-black text-ink mt-2 tabular-nums">
          {loading ? (
            <span className="inline-block w-8 h-8 rounded-lg bg-line/60 animate-pulse" />
          ) : (
            registeredCount
          )}
        </div>
        <div className="text-[11px] text-muted mt-1">Upcoming or active sessions</div>
      </div>

      {/* 2. Attended Events */}
      <div className="glass-panel p-5 rounded-2xl border border-line bg-card/60">
        <div className="flex items-center justify-between text-muted text-xs font-semibold">
          <span>Attended</span>
          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
        </div>
        <div className="text-3xl font-black text-ink mt-2 tabular-nums">
          {loading ? (
            <span className="inline-block w-8 h-8 rounded-lg bg-line/60 animate-pulse" />
          ) : (
            attendedCount
          )}
        </div>
        <div className="text-[11px] text-muted mt-1">Door check-in confirmed</div>
      </div>
    </div>
  );
}
