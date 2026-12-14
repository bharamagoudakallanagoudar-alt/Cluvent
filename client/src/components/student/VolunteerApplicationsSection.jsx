import { useMemo } from "react";
import { HeartHandshake, RefreshCw } from "lucide-react";
import { getVolunteerPointsVerification, getVolunteerStatusLabel } from "../../utils/volunteerHelpers.js";

export default function VolunteerApplicationsSection({ applications = [], ledger = [], loading, error, onRetry }) {
  const rows = useMemo(() => applications.map((application) => ({
    ...application,
    event: application.eventId && typeof application.eventId === "object" ? application.eventId : null,
    statusLabel: getVolunteerStatusLabel(application.status),
    pointsStatus: getVolunteerPointsVerification(application, ledger),
  })), [applications, ledger]);

  return (
    <section className="glass-panel rounded-3xl border border-line bg-card/60 p-5 sm:p-6 space-y-4" data-testid="volunteer-applications-section">
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-2xl bg-accent/10 border border-accent/20 text-accent flex items-center justify-center"><HeartHandshake className="h-5 w-5" aria-hidden="true" /></div>
        <div><h2 className="text-base font-extrabold text-ink">My volunteer applications</h2><p className="text-xs text-muted">Your event assignments and points review.</p></div>
      </div>
      {loading ? <p className="text-sm text-muted" role="status">Loading your applications…</p> : null}
      {!loading && error ? <div className="flex items-center justify-between gap-3 text-sm text-muted" role="alert"><span>Couldn’t load volunteer applications.</span><button type="button" onClick={onRetry} className="inline-flex items-center gap-1 text-accent font-semibold"><RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Retry</button></div> : null}
      {!loading && !error && rows.length === 0 ? <p className="rounded-2xl border border-line bg-glass p-4 text-sm text-muted">No volunteer applications yet.</p> : null}
      {!loading && !error && rows.length > 0 ? <div className="grid gap-3">{rows.map((row) => (
        <article key={row._id || row.id} className="min-w-0 rounded-2xl border border-line bg-glass p-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="min-w-0"><p className="text-[11px] uppercase tracking-wide text-muted">Event</p><p className="font-semibold text-ink break-words">{row.event?.title || "Event"}</p></div>
          <div><p className="text-[11px] uppercase tracking-wide text-muted">Role and status</p><p className="font-semibold text-ink">{row.role || "Volunteer"} · {row.statusLabel}</p></div>
          <div><p className="text-[11px] uppercase tracking-wide text-muted">Hours</p><p className="font-semibold text-ink">{row.hoursWorked == null ? "Not recorded" : `${row.hoursWorked} hours`}</p></div>
          <div><p className="text-[11px] uppercase tracking-wide text-muted">Points review</p><p className="font-semibold text-ink">{row.pointsStatus}</p></div>
        </article>
      ))}</div> : null}
    </section>
  );
}
