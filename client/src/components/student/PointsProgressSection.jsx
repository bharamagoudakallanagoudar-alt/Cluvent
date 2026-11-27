/**
 * client/src/components/student/PointsProgressSection.jsx
 *
 * Section 3: Institutional Activity Points Progress.
 * - Total points vs target (100 or 75 for lateral entry)
 * - College Events group (max 60)
 * - NGO / Volunteering group (max 40)
 * - Per-category degree cap notice (20 pts)
 * - No fake "Annual Target", no fake "Verified" wording.
 */

import { Award, AlertCircle } from "lucide-react";

export default function PointsProgressSection({ pointsData, loading, error, onRetry }) {
  if (error) {
    return (
      <div className="glass-panel p-5 rounded-3xl border border-rose-500/20 bg-rose-500/5 text-xs text-rose-600 dark:text-rose-400 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>Couldn&apos;t load points progress.</span>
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

  const pointsTotal = pointsData?.pointsTotal ?? 0;
  const pointsVerified = pointsData?.pointsVerified ?? 0;
  const pointsPending = pointsData?.pointsPendingVerification ?? 0;
  const degreeTarget = pointsData?.degreeTarget ?? 100;
  const percentage = Math.min(100, Math.round((pointsTotal / (degreeTarget || 100)) * 100));

  const collegePts = pointsData?.groupTallies?.collegeEvents?.points ?? 0;
  const collegeCap = pointsData?.groupTallies?.collegeEvents?.cap ?? 60;

  const ngoPts = pointsData?.groupTallies?.ngoVolunteering?.points ?? 0;
  const ngoCap = pointsData?.groupTallies?.ngoVolunteering?.cap ?? 40;

  return (
    <div className="glass-panel p-6 sm:p-7 rounded-3xl border border-line bg-card/60 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-accent/10 border border-accent/20 flex items-center justify-center text-accent">
            <Award className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-ink leading-tight">Activity Points</h2>
            <span className="text-[11px] text-muted">
              Institutional AICTE degree requirement
            </span>
          </div>
        </div>

        {pointsData?.isLateralEntry && (
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-line text-muted uppercase">
            Lateral Entry
          </span>
        )}
      </div>

      {/* Main Meter */}
      <div className="space-y-2">
        <div className="flex items-baseline justify-between text-xs font-semibold tabular-nums">
          <div className="text-ink">
            <span className="text-2xl font-black text-accent">{loading ? "--" : pointsTotal}</span>
            <span className="text-muted text-sm font-bold"> / {degreeTarget} pts</span>
          </div>
          <span className="text-muted font-bold">{loading ? "" : `${percentage}%`}</span>
        </div>

        <div className="w-full h-2.5 rounded-full bg-line/60 overflow-hidden">
          <div
            className="h-full rounded-full bg-accent transition-all duration-500 ease-out"
            style={{ width: `${loading ? 0 : percentage}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted tabular-nums pt-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />
            Verified: <strong className="text-ink font-bold">{loading ? "--" : pointsVerified}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-500" aria-hidden="true" />
            Pending verification: <strong className="text-ink font-bold">{loading ? "--" : pointsPending}</strong>
          </span>
        </div>
      </div>

      {/* Group Split (College 60, NGO 40) */}
      <div className="grid grid-cols-2 gap-3 pt-2 border-t border-line text-xs tabular-nums">
        <div className="p-3 rounded-2xl bg-glass border border-line space-y-1">
          <div className="text-[11px] font-semibold text-muted">College Events</div>
          <div className="text-base font-bold text-ink">
            {loading ? "--" : collegePts} <span className="text-[11px] text-muted font-medium">/ {collegeCap} max</span>
          </div>
        </div>

        <div className="p-3 rounded-2xl bg-glass border border-line space-y-1">
          <div className="text-[11px] font-semibold text-muted">NGO &amp; Volunteering</div>
          <div className="text-base font-bold text-ink">
            {loading ? "--" : ngoPts} <span className="text-[11px] text-muted font-medium">/ {ngoCap} max</span>
          </div>
        </div>
      </div>

      <div className="text-[10px] text-muted leading-tight">
        * Category rule: Maximum 20 points credited per activity category under BMSCE guidelines.
      </div>
    </div>
  );
}
