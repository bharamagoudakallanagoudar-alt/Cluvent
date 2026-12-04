/**
 * client/src/components/student/PointsProgressSection.jsx
 *
 * Section 3: Institutional Activity Points Progress.
 * First-mount bar & ring fill animation and first-mount count-up without re-animating on refetch.
 */

import { useEffect, useRef, useState } from "react";
import { Award, AlertCircle } from "lucide-react";
import { CountUpValue } from "../common/MotionHelpers.jsx";
import { shouldAnimateMotion } from "../../utils/dashboardMotion.js";

export default function PointsProgressSection({ pointsData, loading, error, onRetry }) {
  const percentage = Math.min(
    100,
    Math.round(((pointsData?.pointsTotal ?? 0) / (pointsData?.degreeTarget || 100)) * 100)
  );

  const [barPercent, setBarPercent] = useState(() => (loading ? 0 : percentage));
  const hasFilledOnceRef = useRef(false);

  useEffect(() => {
    if (loading) return undefined;

    if (hasFilledOnceRef.current || !shouldAnimateMotion()) {
      hasFilledOnceRef.current = true;
      setBarPercent(percentage);
      return undefined;
    }

    hasFilledOnceRef.current = true;
    setBarPercent(0);
    const rafId = window.requestAnimationFrame(() => {
      setBarPercent(percentage);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [loading, percentage]);

  if (error) {
    return (
      <div className="p-5 rounded-3xl border cv-error-state text-xs flex items-center justify-between">
        <div className="flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Couldn&apos;t load points progress.</span>
        </div>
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

  const pointsTotal = pointsData?.pointsTotal ?? 0;
  const pointsVerified = pointsData?.pointsVerified ?? 0;
  const pointsPending = pointsData?.pointsPendingVerification ?? 0;
  const degreeTarget = pointsData?.degreeTarget ?? 100;

  const collegePts = pointsData?.groupTallies?.collegeEvents?.points ?? 0;
  const collegeCap = pointsData?.groupTallies?.collegeEvents?.cap ?? 60;

  const ngoPts = pointsData?.groupTallies?.ngoVolunteering?.points ?? 0;
  const ngoCap = pointsData?.groupTallies?.ngoVolunteering?.cap ?? 40;

  const ringCircumference = 2 * Math.PI * 18;
  const ringOffset = ringCircumference * (1 - barPercent / 100);

  return (
    <div className="cv-card p-6 sm:p-7 rounded-3xl space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="relative w-11 h-11 flex items-center justify-center shrink-0" aria-hidden="true">
            <svg viewBox="0 0 44 44" className="w-11 h-11 -rotate-90">
              <circle
                cx="22"
                cy="22"
                r="18"
                fill="none"
                stroke="var(--line)"
                strokeWidth="3.5"
              />
              <circle
                cx="22"
                cy="22"
                r="18"
                fill="none"
                stroke="var(--accent)"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={loading ? ringCircumference : ringOffset}
                className="cv-progress-fill"
              />
            </svg>
            <Award className="w-4 h-4 text-accent absolute" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-ink leading-tight">Activity Points</h2>
            <span className="text-[11px] text-muted">
              Institutional AICTE degree requirement
            </span>
          </div>
        </div>

        {pointsData?.isLateralEntry && (
          <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full cv-tint-muted uppercase">
            Lateral Entry
          </span>
        )}
      </div>

      {/* Main Meter */}
      <div className="space-y-2">
        <div className="flex items-baseline justify-between text-xs font-semibold tabular-nums">
          <div className="text-ink">
            <span className="text-2xl font-black text-accent">
              {loading ? "--" : <CountUpValue value={pointsTotal} loading={loading} />}
            </span>
            <span className="text-muted text-sm font-bold"> / {degreeTarget} pts</span>
          </div>
          <span className="text-muted font-bold">{loading ? "" : `${percentage}%`}</span>
        </div>

        <div className="w-full h-2.5 rounded-full cv-progress-track overflow-hidden">
          <div
            className="h-full rounded-full bg-accent cv-progress-fill"
            style={{ width: `${loading ? 0 : barPercent}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted tabular-nums pt-1">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: "var(--cat-social-dot)" }}
              aria-hidden="true"
            />
            Verified:{" "}
            <strong className="text-ink font-bold">
              {loading ? "--" : <CountUpValue value={pointsVerified} loading={loading} />}
            </strong>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: "var(--cat-sports-dot)" }}
              aria-hidden="true"
            />
            Pending verification:{" "}
            <strong className="text-ink font-bold">
              {loading ? "--" : <CountUpValue value={pointsPending} loading={loading} />}
            </strong>
          </span>
        </div>
      </div>

      {/* Group Split (College 60, NGO 40) */}
      <div className="grid grid-cols-2 gap-3 pt-2 border-t border-line text-xs tabular-nums">
        <div className="p-3 rounded-2xl cv-surface-panel space-y-1">
          <div className="text-[11px] font-semibold text-muted">College Events</div>
          <div className="text-base font-bold text-ink">
            {loading ? "--" : <CountUpValue value={collegePts} loading={loading} />}{" "}
            <span className="text-[11px] text-muted font-medium">/ {collegeCap} max</span>
          </div>
        </div>

        <div className="p-3 rounded-2xl cv-surface-panel space-y-1">
          <div className="text-[11px] font-semibold text-muted">NGO &amp; Volunteering</div>
          <div className="text-base font-bold text-ink">
            {loading ? "--" : <CountUpValue value={ngoPts} loading={loading} />}{" "}
            <span className="text-[11px] text-muted font-medium">/ {ngoCap} max</span>
          </div>
        </div>
      </div>

      <div className="text-[10px] text-muted leading-tight">
        * Category rule: Maximum 20 points credited per activity category under BMSCE guidelines.
      </div>
    </div>
  );
}
