import { Award, AlertCircle, Users, HeartHandshake } from "lucide-react";
import { summarizeVolunteerSources } from "../../utils/volunteerHelpers.js";

export default function PointsProgressSection({ pointsData, loading, error, onRetry }) {
  if (error) return (
      <div className="glass-panel p-5 rounded-3xl border border-rose-500/20 bg-rose-500/5 text-xs text-rose-600 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" /><span>Couldn&apos;t load points progress.</span></div>
      <button type="button" onClick={onRetry} className="font-bold underline">Retry</button>
    </div>
  );

  const total = pointsData?.pointsTotal ?? 0;
  const verified = pointsData?.pointsVerified ?? 0;
  const pending = pointsData?.pointsPendingVerification ?? 0;
  const target = pointsData?.degreeTarget ?? 100;
  const percent = Math.min(100, Math.round((total / (target || 100)) * 100));
  const college = pointsData?.groupTallies?.collegeEvents || { points: 0, cap: 60 };
  const ngo = pointsData?.groupTallies?.ngoVolunteering || { points: 0, cap: 40 };
  const sources = summarizeVolunteerSources(pointsData?.sourceTallies);
  const categories = Object.entries(pointsData?.categoryBreakdown || {});

  return (
    <section className="glass-panel p-5 sm:p-7 rounded-3xl border border-accent bg-card space-y-5" aria-labelledby="activity-points-title">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-card border border-accent flex items-center justify-center text-accent shrink-0"><Award className="w-5 h-5" aria-hidden="true" /></div>
          <div className="min-w-0"><h2 id="activity-points-title" className="text-lg font-extrabold text-ink leading-tight">Activity Points</h2><p className="text-xs text-muted">Progress toward your degree requirement</p></div>
        </div>
        {pointsData?.isLateralEntry && <span className="text-[10px] font-bold px-2 py-1 rounded-full bg-line text-muted uppercase shrink-0">Lateral Entry</span>}
      </div>

      <div className="rounded-2xl border border-line bg-glass p-4 sm:p-5 space-y-3">
        <div className="flex items-end justify-between gap-3"><div><span className="block text-[11px] uppercase tracking-wide text-muted">Total points</span><strong className="text-4xl sm:text-5xl font-black tracking-tight text-accent tabular-nums">{loading ? "--" : total}</strong><span className="ml-2 text-sm font-bold text-muted">/ {target} pts</span></div><span className="text-sm font-bold text-ink tabular-nums">{loading ? "" : `${percent}%`}</span></div>
        <div className="h-3 w-full rounded-full bg-line overflow-hidden" role="progressbar" aria-label="Degree points progress" aria-valuenow={loading ? 0 : percent} aria-valuemin="0" aria-valuemax="100"><div className="h-full rounded-full bg-accent transition-all duration-500" style={{ width: `${loading ? 0 : percent}%` }} /></div>
        <div className="grid grid-cols-2 gap-2 text-xs tabular-nums"><div className="rounded-xl border border-line p-3"><span className="text-muted block">Verified</span><strong className="text-ink">{loading ? "--" : verified} pts</strong></div><div className="rounded-xl border border-line p-3"><span className="text-muted block">Pending verification</span><strong className="text-ink">{loading ? "--" : pending} pts</strong></div></div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs tabular-nums">
        <div className="p-3 rounded-2xl bg-glass border border-line space-y-1"><div className="font-semibold text-muted">College Events</div><div className="text-base font-bold text-ink">{loading ? "--" : college.points} <span className="text-[11px] text-muted font-medium">/ {college.cap} max</span></div></div>
        <div className="p-3 rounded-2xl bg-glass border border-line space-y-1"><div className="font-semibold text-muted">NGO &amp; Volunteering</div><div className="text-base font-bold text-ink">{loading ? "--" : ngo.points} <span className="text-[11px] text-muted font-medium">/ {ngo.cap} max</span></div></div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs tabular-nums">
        <div className="rounded-2xl border border-line bg-glass p-3 space-y-2"><h3 className="inline-flex items-center gap-2 text-sm font-bold text-ink"><Users className="h-4 w-4 text-accent" aria-hidden="true" />Attendee points</h3><div className="font-semibold text-ink">{loading ? "--" : sources.attendee.total} total</div><p className="text-muted">{loading ? "--" : sources.attendee.verified} verified · {loading ? "--" : sources.attendee.pending} pending</p></div>
        <div className="rounded-2xl border border-line bg-glass p-3 space-y-2"><h3 className="inline-flex items-center gap-2 text-sm font-bold text-ink"><HeartHandshake className="h-4 w-4 text-accent" aria-hidden="true" />Volunteer points</h3><div className="font-semibold text-ink">{loading ? "--" : sources.volunteer.total} total</div><p className="text-muted">{loading ? "--" : sources.volunteer.verified} verified · {loading ? "--" : sources.volunteer.pending} pending</p></div>
      </div>

      {categories.length > 0 && <div className="border-t border-line pt-4"><h3 className="text-xs font-bold uppercase tracking-wide text-muted mb-2">Category breakdown · 20 point cap each</h3><ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">{categories.map(([code, value]) => <li key={code} className="flex min-w-0 justify-between gap-3 rounded-xl border border-line bg-glass px-3 py-2"><span className="truncate text-muted">{code.replaceAll("_", " ")}</span><strong className="shrink-0 text-ink">{loading ? "--" : value} / 20</strong></li>)}</ul></div>}
      <p className="text-[10px] text-muted leading-tight">Pending points are included in the displayed total while Proctor verification is pending.</p>
    </section>
  );
}
