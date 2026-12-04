/**
 * client/src/components/student/JoinedSummarySection.jsx
 *
 * Section 2: Real counts of registered events and attended events.
 * Shows true numbers from useMyRegistrations with first-mount count-up.
 */

import { Calendar, CheckCircle2 } from "lucide-react";
import { CountUpValue } from "../common/MotionHelpers.jsx";

export default function JoinedSummarySection({ registeredCount, attendedCount, loading, error, onRetry }) {
  if (error) {
    return (
      <div className="rounded-2xl border cv-error-state p-4 flex items-center justify-between text-xs">
        <span>Couldn&apos;t load summary.</span>
        <button
          type="button"
          onClick={onRetry}
          className="px-3 py-1 rounded-lg border cv-error-retry font-bold cv-pressable"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-4">
      {/* 1. Registered Events */}
      <div className="cv-card cv-card-interactive p-5 rounded-2xl">
        <div className="flex items-center justify-between text-muted text-xs font-semibold">
          <span>Registered Events</span>
          <Calendar className="w-4 h-4 text-accent" aria-hidden="true" />
        </div>
        <div className="text-3xl font-black text-ink mt-2 tabular-nums">
          {loading ? (
            <span className="inline-block w-8 h-8 rounded-lg cv-skeleton" />
          ) : (
            <CountUpValue value={registeredCount} loading={loading} />
          )}
        </div>
        <div className="text-[11px] text-muted mt-1">Upcoming or active sessions</div>
      </div>

      {/* 2. Attended Events */}
      <div className="cv-card cv-card-interactive p-5 rounded-2xl">
        <div className="flex items-center justify-between text-muted text-xs font-semibold">
          <span>Attended</span>
          <CheckCircle2 className="w-4 h-4" style={{ color: "var(--cat-social-dot)" }} aria-hidden="true" />
        </div>
        <div className="text-3xl font-black text-ink mt-2 tabular-nums">
          {loading ? (
            <span className="inline-block w-8 h-8 rounded-lg cv-skeleton" />
          ) : (
            <CountUpValue value={attendedCount} loading={loading} />
          )}
        </div>
        <div className="text-[11px] text-muted mt-1">Door check-in confirmed</div>
      </div>
    </div>
  );
}
