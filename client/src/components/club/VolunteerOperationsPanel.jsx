import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Check, Clock3, HeartHandshake, Loader2, RefreshCw, X } from "lucide-react";
import {
  getEventVolunteerApplications,
  proposeVolunteerPoints,
  reviewVolunteerApplication,
  updateVolunteerAttendance,
} from "../../api/club.js";
import {
  getClubVolunteerStatusLabel,
  getVolunteerPointsStatusLabel,
  mapVolunteerManagementError,
} from "../../utils/volunteerHelpers.js";

function applicantName(application) {
  return application.userId?.name || "Student";
}

function applicantRollNumber(application) {
  return application.userId?.rollNo || "Roll number unavailable";
}

export default function VolunteerOperationsPanel({ eventId, event }) {
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busyIds, setBusyIds] = useState({});
  const [attendanceDrafts, setAttendanceDrafts] = useState({});
  const [hoursDrafts, setHoursDrafts] = useState({});

  const loadApplications = useCallback(async ({ silent = false, signal } = {}) => {
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    try {
      const response = await getEventVolunteerApplications(eventId, { signal });
      const rows = Array.isArray(response?.data?.applications) ? response.data.applications : [];
      setApplications(rows);
      setAttendanceDrafts((previous) => {
        const next = { ...previous };
        for (const application of rows) {
          const id = String(application._id);
          if (!(id in next)) next[id] = application.attendanceStatus || "unmarked";
        }
        return next;
      });
      setHoursDrafts((previous) => {
        const next = { ...previous };
        for (const application of rows) {
          const id = String(application._id);
          if (!(id in next)) next[id] = application.hoursWorked ?? "";
        }
        return next;
      });
      setError(null);
    } catch (requestError) {
      if (requestError?.name === "AbortError" || requestError?.code === "ERR_CANCELED") return;
      setError(requestError?.data?.message || requestError?.message || "Couldn’t load volunteer applications.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    const controller = new AbortController();
    loadApplications({ signal: controller.signal });
    return () => controller.abort();
  }, [loadApplications]);

  const eventEnded = Number.isFinite(new Date(event?.endTime).getTime()) &&
    new Date(event.endTime).getTime() <= Date.now();
  const recruitmentEnabled = Boolean(event?.volunteerRecruitment?.enabled);

  const runAction = async (applicationId, action, successMessage) => {
    const id = String(applicationId);
    if (busyIds[id]) return;
    setBusyIds((previous) => ({ ...previous, [id]: true }));
    setActionError(null);
    setNotice(null);
    try {
      await action();
      setNotice(successMessage);
      await loadApplications({ silent: true });
    } catch (requestError) {
      setActionError(mapVolunteerManagementError(requestError));
    } finally {
      setBusyIds((previous) => {
        const next = { ...previous };
        delete next[id];
        return next;
      });
    }
  };

  const handleAttendance = (application) => {
    const id = String(application._id);
    const attendanceStatus = attendanceDrafts[id] || "unmarked";
    const hoursValue = hoursDrafts[id];
    if (attendanceStatus === "unmarked") {
      setActionError("Choose present or absent before saving attendance.");
      return;
    }
    if (attendanceStatus === "attended" && (hoursValue === "" || !Number.isFinite(Number(hoursValue)) || Number(hoursValue) < 0 || Number(hoursValue) > 24)) {
      setActionError("Enter volunteer hours from 0 to 24.");
      return;
    }
    runAction(
      application._id,
      () => updateVolunteerAttendance(
        eventId,
        application._id,
        attendanceStatus,
        attendanceStatus === "attended" ? Number(hoursValue) : undefined
      ),
      "Volunteer attendance saved."
    );
  };

  return (
    <section
      className="min-w-0 rounded-2xl border border-line bg-card p-4 sm:p-5 space-y-4"
      aria-labelledby="volunteer-operations-heading"
      data-testid="volunteer-operations"
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <HeartHandshake className="h-5 w-5 text-accent shrink-0" aria-hidden="true" />
            <h2 id="volunteer-operations-heading" className="text-lg font-black text-ink">
              Volunteers
            </h2>
          </div>
          <p className="mt-1 text-xs text-muted">
            {recruitmentEnabled
              ? `${event?.volunteerRecruitment?.required ?? 0} volunteer slots configured`
              : "Volunteer recruitment is not enabled for this event."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadApplications()}
          disabled={loading}
          className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-raised px-3 py-2 text-xs font-bold text-ink hover:border-accent disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-accent"
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
          Refresh
        </button>
      </div>

      {actionError && (
        <div role="alert" className="rounded-xl border tone-danger p-3 text-xs font-semibold">
          <AlertCircle className="mr-2 inline h-4 w-4 align-text-bottom" aria-hidden="true" />
          {actionError}
        </div>
      )}
      {notice && <div role="status" className="rounded-xl border tone-success p-3 text-xs font-semibold">{notice}</div>}

      {loading ? (
        <div role="status" className="rounded-xl border border-line bg-raised p-5 text-center text-xs text-muted">
          <Loader2 className="mr-2 inline h-4 w-4 animate-spin align-text-bottom" aria-hidden="true" />
          Loading volunteer applications…
        </div>
      ) : error ? (
        <div className="rounded-xl border tone-danger p-4 space-y-3 text-xs">
          <p role="alert">{error}</p>
          <button
            type="button"
            onClick={() => loadApplications()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line bg-card px-3 py-2 font-bold text-ink hover:border-accent focus-visible:outline-2 focus-visible:outline-accent"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Try again
          </button>
        </div>
      ) : applications.length === 0 ? (
        <div className="rounded-xl border cv-empty-state p-5 text-center text-xs">
          No volunteer applications yet.
        </div>
      ) : (
        <ul className="min-w-0 space-y-3">
          {applications.map((application) => {
            const id = String(application._id);
            const busy = Boolean(busyIds[id]);
            const attendanceStatus = attendanceDrafts[id] || application.attendanceStatus || "unmarked";
            const pointsStatus = application.pointsVerificationStatus || (application.pointsLedgerId ? "pending" : "not_proposed");
            const canReview = application.status === "pending";
            const canMarkAttendance = eventEnded && application.status === "approved";
            const canProposePoints = canMarkAttendance && application.attendanceStatus === "attended" && pointsStatus === "not_proposed";

            return (
              <li key={id} className="min-w-0 rounded-xl border border-line bg-raised p-3 sm:p-4 space-y-3" data-testid={`volunteer-row-${id}`}>
                <div className="flex min-w-0 flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <h3 className="break-words text-sm font-bold text-ink">{applicantName(application)}</h3>
                    <p className="break-words text-[11px] text-muted">
                      {applicantRollNumber(application)} <span aria-hidden="true">·</span> {application.role || "Volunteer"}
                    </p>
                  </div>
                  <div className="flex min-w-0 flex-wrap gap-1.5 text-[10px] font-bold">
                    <span className="rounded-full border border-line bg-card px-2.5 py-1 text-ink">{getClubVolunteerStatusLabel(application.status)}</span>
                    {application.attendanceStatus === "attended" && <span className="rounded-full border tone-success px-2.5 py-1">Attended</span>}
                    {application.attendanceStatus === "absent" && <span className="rounded-full border tone-warning px-2.5 py-1">Absent</span>}
                    {application.attendanceStatus !== "attended" && application.attendanceStatus !== "absent" && <span className="rounded-full border border-line bg-card px-2.5 py-1 text-muted">Attendance not marked</span>}
                    <span className="rounded-full border border-line bg-card px-2.5 py-1 text-ink">{getVolunteerPointsStatusLabel(pointsStatus)}</span>
                  </div>
                </div>

                {application.attendanceStatus === "attended" && application.hoursWorked !== null && application.hoursWorked !== undefined && (
                  <p className="text-[11px] text-muted">Hours recorded: <strong className="text-ink">{application.hoursWorked}</strong></p>
                )}

                <div className="flex min-w-0 flex-col sm:flex-row sm:items-center gap-2">
                  {canReview && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => runAction(id, () => reviewVolunteerApplication(eventId, id, "approve"), "Volunteer application approved.")}
                        className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-accent px-3 py-2 text-xs font-bold text-onaccent disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-accent"
                      >
                        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => runAction(id, () => reviewVolunteerApplication(eventId, id, "reject"), "Volunteer application rejected.")}
                        className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-card px-3 py-2 text-xs font-bold text-ink hover:border-rose-500 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-accent"
                      >
                        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <X className="h-3.5 w-3.5" aria-hidden="true" />}
                        Reject
                      </button>
                    </div>
                  )}

                  {canMarkAttendance && (
                    <div className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-end gap-2">
                      <div className="grid min-w-0 flex-1 grid-cols-1 sm:grid-cols-2 gap-2">
                        <div className="min-w-0">
                          <label htmlFor={`volunteer-attendance-${id}`} className="mb-1 block text-[10px] font-semibold text-muted">Attendance</label>
                          <select
                            id={`volunteer-attendance-${id}`}
                            value={attendanceStatus}
                            disabled={busy}
                            onChange={(e) => setAttendanceDrafts((previous) => ({ ...previous, [id]: e.target.value }))}
                            className="min-h-10 w-full min-w-0 rounded-xl border border-line bg-card px-3 py-2 text-xs text-ink focus-visible:outline-2 focus-visible:outline-accent"
                          >
                            <option value="unmarked">Choose status</option>
                            <option value="attended">Present</option>
                            <option value="absent">Absent</option>
                          </select>
                        </div>
                        {attendanceStatus === "attended" && (
                          <div className="min-w-0">
                            <label htmlFor={`volunteer-hours-${id}`} className="mb-1 block text-[10px] font-semibold text-muted">Hours worked</label>
                            <input
                              id={`volunteer-hours-${id}`}
                              type="number"
                              min={0}
                              max={24}
                              step="0.5"
                              value={hoursDrafts[id] ?? ""}
                              disabled={busy}
                              onChange={(e) => setHoursDrafts((previous) => ({ ...previous, [id]: e.target.value }))}
                              className="min-h-10 w-full min-w-0 rounded-xl border border-line bg-card px-3 py-2 text-xs text-ink tabular-nums focus-visible:outline-2 focus-visible:outline-accent"
                            />
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={busy || attendanceStatus === "unmarked"}
                        onClick={() => handleAttendance(application)}
                        className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-line bg-card px-3 py-2 text-xs font-bold text-ink hover:border-accent disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-accent"
                      >
                        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />}
                        Save attendance
                      </button>
                    </div>
                  )}

                  {!eventEnded && application.status === "approved" && (
                    <p className="text-[11px] text-muted">Attendance and points actions unlock after the event ends.</p>
                  )}

                  {canProposePoints && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => runAction(id, () => proposeVolunteerPoints(eventId, id), "Points proposed to the Proctor for verification.")}
                      className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-accent bg-card px-3 py-2 text-xs font-bold text-accent hover:bg-raised disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-accent"
                    >
                      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                      Propose points
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
