import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  getProctorStudent,
  verifyPointsLedger,
  verifyStudentProfile,
} from "../../api/proctor.js";
import {
  deriveCategoryProgress,
  getLedgerSourceLabel,
  getVolunteerHoursEvidence,
} from "../../utils/proctorPoints.js";
import {
  getLedgerStatusMeta,
  getProfileStatusMeta,
  getRejectedNote,
  isLedgerPending,
} from "../../utils/verification.js";
import {
  NOTE_MAX_LENGTH,
  validatePointsVerification,
  validateProfileVerification,
} from "../../utils/proctorValidators.js";
import { formatEventSchedule } from "../../utils/dateFormatter.js";
import VerificationBadge from "../../components/proctor/VerificationBadge.jsx";
import ModalDialog from "../../components/common/ModalDialog.jsx";
import {
  EmptyState,
  ErrorState,
  ListSkeleton,
  Skeleton,
} from "../../components/common/AsyncState.jsx";
import { SuccessCelebration } from "../../components/common/MotionHelpers.jsx";
import {
  ArrowLeft,
  Award,
  BadgeCheck,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  MapPin,
  XCircle,
} from "lucide-react";

function ProgressBar({ label, points, cap, percent }) {
  const safeCap = cap || 0;
  const safePercent = Math.min(100, Math.max(0, percent || 0));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-3 text-[11px]">
        <span className="font-semibold text-ink truncate">{label}</span>
        <span className="font-bold text-muted tabular-nums shrink-0">
          {points} / {safeCap}
        </span>
      </div>
      <div
        className="h-2 w-full rounded-full bg-line/60 overflow-hidden"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={safeCap}
        aria-valuenow={Math.min(points, safeCap)}
      >
        <div className="h-full rounded-full bg-accent" style={{ width: `${safePercent}%` }} />
      </div>
    </div>
  );
}

function SectionShell({ title, icon: Icon, children, action }) {
  return (
    <section className="rounded-3xl border border-line bg-card/60 p-5 sm:p-6 space-y-4">
      <div className="flex items-center justify-between gap-3 pb-2 border-b border-line">
        <div className="flex items-center gap-2">
          {Icon && <Icon className="w-4 h-4 text-accent" aria-hidden="true" />}
          <h2 className="text-sm font-extrabold text-ink">{title}</h2>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export default function ProctorStudentDetail() {
  const { studentId } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);

  const [profileAction, setProfileAction] = useState(null);
  const [profileDialogOpen, setProfileDialogOpen] = useState(false);
  const [profileNoteInput, setProfileNoteInput] = useState("");
  const [profileDialogError, setProfileDialogError] = useState(null);
  const [ledgerAction, setLedgerAction] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectNote, setRejectNote] = useState("");
  const [rejectError, setRejectError] = useState(null);
  const [celebration, setCelebration] = useState(null);
  const celebrationTimerRef = useRef(null);

  const triggerCelebration = useCallback((title, subtitle) => {
    if (celebrationTimerRef.current) clearTimeout(celebrationTimerRef.current);
    setCelebration({ id: Date.now(), title, subtitle });
    celebrationTimerRef.current = setTimeout(() => setCelebration(null), 3200);
  }, []);

  const abortRef = useRef(null);
  const requestRef = useRef(0);

  const loadStudent = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const requestId = ++requestRef.current;

    setLoading(true);
    setError(null);

    try {
      const res = await getProctorStudent(studentId, { signal: controller.signal });
      if (requestId !== requestRef.current || controller.signal.aborted) return;
      setData(res?.data ?? null);
    } catch (err) {
      if (requestId !== requestRef.current || controller.signal.aborted) return;
      setError(
        err?.status === 404
          ? "Student not found or outside your assigned sections."
          : err?.message ?? "Failed to load student"
      );
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    loadStudent();
    return () => abortRef.current?.abort();
  }, [loadStudent]);

  useEffect(() => () => {
    if (celebrationTimerRef.current) clearTimeout(celebrationTimerRef.current);
  }, []);

  const student = data?.student;
  const profileStatus = student?.profileVerification?.status || "unverified";
  const profileMeta = getProfileStatusMeta(profileStatus);
  const profileNote = student?.profileVerification?.note;
  const points = data?.points;
  const ledger = useMemo(() => data?.ledger || [], [data?.ledger]);
  const registrations = data?.registrations || [];
  const certificates = data?.certificates || [];

  const categories = useMemo(
    () => deriveCategoryProgress(points?.categoryBreakdown, ledger),
    [points?.categoryBreakdown, ledger]
  );

  const groupTallies = points?.groupTallies;
  const collegePoints = groupTallies?.collegeEvents?.points ?? 0;
  const collegeCap = groupTallies?.collegeEvents?.cap ?? 60;
  const ngoPoints = groupTallies?.ngoVolunteering?.points ?? 0;
  const ngoCap = groupTallies?.ngoVolunteering?.cap ?? 40;

  const handleVerifyProfile = async () => {
    setProfileAction("verified");
    setActionError(null);
    setNotice(null);
    try {
      await verifyStudentProfile(studentId, { status: "verified", note: null });
      setNotice("Student profile marked verified.");
      triggerCelebration("Profile verified!", `${student?.name || "Student"} record verified.`);
      await loadStudent();
    } catch (err) {
      setActionError(err?.message ?? "Failed to verify profile");
    } finally {
      setProfileAction(null);
    }
  };

  const handleProfileNeedsCorrection = async () => {
    const validation = validateProfileVerification({
      status: "needs_correction",
      note: profileNoteInput,
    });
    if (!validation.valid) {
      setProfileDialogError(validation.error);
      return;
    }

    setProfileAction("needs_correction");
    setProfileDialogError(null);
    setActionError(null);
    setNotice(null);
    try {
      await verifyStudentProfile(studentId, {
        status: "needs_correction",
        note: validation.value,
      });
      setProfileDialogOpen(false);
      setNotice("Student profile marked as needs correction.");
      await loadStudent();
    } catch (err) {
      setProfileDialogError(err?.message ?? "Failed to update profile verification");
    } finally {
      setProfileAction(null);
    }
  };

  const handleVerifyLedger = async (row) => {
    setLedgerAction({ id: row._id, status: "verified" });
    setActionError(null);
    setNotice(null);
    try {
      await verifyPointsLedger(row._id, { status: "verified" });
      setNotice("Points entry verified.");
      triggerCelebration("Points verified!", `${row.points ?? 0} points verified cleanly.`);
      await loadStudent();
    } catch (err) {
      if (err?.status === 409) {
        setNotice("This entry was already handled. The latest row has been reloaded.");
        await loadStudent();
      } else {
        setActionError(err?.message ?? "Failed to verify points entry");
      }
    } finally {
      setLedgerAction(null);
    }
  };

  const openRejectDialog = (row) => {
    setRejectTarget(row);
    setRejectNote("");
    setRejectError(null);
  };

  const handleRejectLedger = async () => {
    if (!rejectTarget) return;
    const validation = validatePointsVerification({
      status: "rejected",
      note: rejectNote,
    });
    if (!validation.valid) {
      setRejectError(validation.error);
      return;
    }

    setLedgerAction({ id: rejectTarget._id, status: "rejected" });
    setRejectError(null);
    setActionError(null);
    setNotice(null);
    try {
      await verifyPointsLedger(rejectTarget._id, {
        status: "rejected",
        note: validation.value,
      });
      setRejectTarget(null);
      setNotice("Points entry rejected and the points were revoked.");
      await loadStudent();
    } catch (err) {
      if (err?.status === 409) {
        setRejectTarget(null);
        setNotice("This entry was already handled. The latest row has been reloaded.");
        await loadStudent();
      } else {
        setRejectError(err?.message ?? "Failed to reject points entry");
      }
    } finally {
      setLedgerAction(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-4">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-10 w-72" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Skeleton className="h-52" />
          <Skeleton className="h-52" />
        </div>
        <ListSkeleton rows={4} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-4">
        <Link
          to="/proctor"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-accent rounded"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to dashboard
        </Link>
        <ErrorState message={error} onRetry={loadStudent} />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-5">
      <div>
        <Link
          to="/proctor"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-accent rounded"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to dashboard
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mt-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-accent">
              Student record
            </span>
            <h1 className="text-2xl sm:text-3xl font-black text-ink mt-0.5">
              {student?.name || "Student"}
            </h1>
            <div className="text-xs text-muted mt-1">
              {student?.rollNo || "No USN"} · {student?.branch || "--"} · Year{" "}
              {student?.year ?? "--"} · Sec {student?.section || "--"}
              {student?.email ? ` · ${student.email}` : ""}
            </div>
          </div>
          <VerificationBadge
            label={profileMeta.label}
            tone={profileMeta.tone}
            className="self-start sm:self-auto text-[11px] px-3 py-1"
          />
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
        >
          {notice}
        </div>
      )}
      {actionError && (
        <div role="alert" className="rounded-2xl border border-rose-500/25 bg-rose-500/10 p-3 text-xs font-semibold text-rose-700 dark:text-rose-300">
          {actionError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <SectionShell
          title="Profile verification"
          icon={BadgeCheck}
          action={<span className="text-[10px] text-muted">Max note 500 chars</span>}
        >
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <VerificationBadge label={profileMeta.label} tone={profileMeta.tone} />
              {student?.profileVerification?.verifiedAt && (
                <span className="text-[10px] text-muted">
                  Updated{" "}
                  {new Date(student.profileVerification.verifiedAt).toLocaleDateString("en-IN", {
                    timeZone: "Asia/Kolkata",
                  })}
                </span>
              )}
            </div>
            {profileNote && (
              <p className="rounded-xl border border-line bg-raised p-3 text-xs text-muted leading-relaxed">
                <span className="font-bold text-ink">Proctor note:</span> {profileNote}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleVerifyProfile}
                disabled={Boolean(profileAction) || loading}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:opacity-95 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
              >
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                {profileAction === "verified" ? "Verifying..." : "Verify profile"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileDialogOpen(true);
                  setProfileNoteInput("");
                  setProfileDialogError(null);
                }}
                disabled={Boolean(profileAction) || loading}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-bold hover:bg-amber-500/15 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
              >
                <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
                Needs correction
              </button>
            </div>
          </div>
        </SectionShell>

        <SectionShell title="Points by category" icon={Award}>
          <div className="flex items-baseline justify-between">
            <div>
              <span className="text-3xl font-black text-accent tabular-nums">
                {points?.pointsTotal ?? 0}
              </span>
              <span className="text-xs text-muted font-semibold ml-1">total points</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <ProgressBar
              label="College events"
              points={collegePoints}
              cap={collegeCap}
              percent={collegeCap ? Math.round((collegePoints / collegeCap) * 100) : 0}
            />
            <ProgressBar
              label="NGO & volunteering"
              points={ngoPoints}
              cap={ngoCap}
              percent={ngoCap ? Math.round((ngoPoints / ngoCap) * 100) : 0}
            />
          </div>

          <div className="space-y-3 pt-2 border-t border-line">
            {categories.length === 0 ? (
              <EmptyState title="No category points yet" message="Credited ledger rows will appear here." />
            ) : (
              categories.map((category) => (
                <ProgressBar
                  key={category.code}
                  label={category.label}
                  points={category.points}
                  cap={category.cap}
                  percent={category.percent}
                />
              ))
            )}
          </div>
        </SectionShell>
      </div>

      <SectionShell
        title="Points ledger"
        icon={ClipboardCheck}
        action={<span className="text-[10px] text-muted">{ledger.length} rows</span>}
      >
        {ledger.length === 0 ? (
          <EmptyState title="No points ledger rows" message="Nothing has been credited for this student yet." />
        ) : (
          <div className="space-y-3">
            {ledger.map((row) => {
              const statusMeta = getLedgerStatusMeta(row);
              const note = getRejectedNote(row);
              const pending = isLedgerPending(row);
              const sourceLabel = getLedgerSourceLabel(row);
              const volunteerHours = getVolunteerHoursEvidence(row);
              const isBusy = ledgerAction?.id === row._id;
              const event = row.eventId;
              const schedule = event?.startTime
                ? formatEventSchedule(event)
                : { primary: "Date unavailable", secondary: "" };
              return (
                <article key={row._id} className="rounded-2xl border border-line bg-card p-4 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <h3 className="text-sm font-bold text-ink leading-tight">
                        {event?.title || "Campus event"}
                      </h3>
                      <div className="text-[11px] text-muted">
                        {schedule.primary}
                        {schedule.secondary ? ` · ${schedule.secondary}` : ""}
                      </div>
                      <div className="text-[10px] text-muted font-mono">
                        {row.categoryCode || "Uncategorised"} · {row.status}
                      </div>
                      {sourceLabel && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <span className="inline-flex items-center rounded-full border border-accent/30 bg-raised px-2 py-0.5 text-[10px] font-bold text-accent">
                            {sourceLabel}
                          </span>
                          {volunteerHours && (
                            <span className="text-[11px] text-muted">
                              {volunteerHours} · evidence only; points use the fixed EVENT_VOLUNTEER option
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-sm font-black text-accent tabular-nums">
                        {row.points ?? 0} pts
                      </span>
                      <VerificationBadge label={statusMeta.label} tone={statusMeta.tone} />
                    </div>
                  </div>

                  {note && (
                    <p className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-2.5 text-[11px] text-rose-700 dark:text-rose-300">
                      <span className="font-bold">Proctor note:</span> {note}
                    </p>
                  )}

                  {pending && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleVerifyLedger(row)}
                        disabled={isBusy || loading}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
                      >
                        <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                        {isBusy && ledgerAction.status === "verified" ? "Verifying..." : "Verify"}
                      </button>
                      <button
                        type="button"
                        onClick={() => openRejectDialog(row)}
                        disabled={isBusy || loading}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-[11px] font-bold disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
                      >
                        <XCircle className="w-3 h-3" aria-hidden="true" />
                        Reject
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </SectionShell>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <SectionShell title="Attendance trail" icon={CalendarDays}>
          {registrations.length === 0 ? (
            <EmptyState title="No registrations yet" message="This student has not registered for an event." />
          ) : (
            <div className="space-y-2">
              {registrations.map((registration) => {
                const event = registration.eventId;
                const schedule = event?.startTime
                  ? formatEventSchedule(event)
                  : { primary: "Date unavailable", secondary: "" };
                return (
                  <div key={registration._id} className="rounded-xl border border-line bg-card p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-ink truncate">
                          {event?.title || "Campus event"}
                        </div>
                        <div className="text-[10px] text-muted mt-0.5">
                          {schedule.primary}
                          {schedule.secondary ? ` · ${schedule.secondary}` : ""}
                        </div>
                        {event?.venueId?.name && (
                          <div className="text-[10px] text-muted flex items-center gap-1 mt-1">
                            <MapPin className="w-3 h-3" aria-hidden="true" />
                            {event.venueId.name}
                          </div>
                        )}
                      </div>
                      <VerificationBadge
                        label={registration.attended ? "Attended" : registration.status}
                        tone={registration.attended ? "success" : "neutral"}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SectionShell>

        <SectionShell title="Certificates" icon={Award}>
          {certificates.length === 0 ? (
            <EmptyState title="No certificates issued" message="Certificates appear here after they are generated." />
          ) : (
            <div className="space-y-2">
              {certificates.map((certificate) => (
                <div
                  key={certificate._id || certificate.verificationId}
                  className="rounded-xl border border-line bg-card p-3"
                >
                  <div className="text-xs font-bold text-ink">{certificate.eventTitle || "Certificate"}</div>
                  <div className="text-[10px] text-muted font-mono mt-1">
                    {certificate.verificationId || "No verification id"}
                  </div>
                  {certificate.issuedAt && (
                    <div className="text-[10px] text-muted mt-1">
                      Issued {new Date(certificate.issuedAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </SectionShell>
      </div>

      <ModalDialog
        open={Boolean(rejectTarget)}
        title="Reject points entry"
        description="Rejecting this entry revokes the credited points. A note is required and will be shown to the student."
        onClose={() => setRejectTarget(null)}
        busy={Boolean(ledgerAction)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setRejectTarget(null)}
              disabled={Boolean(ledgerAction)}
              className="px-3 py-2 rounded-xl border border-line text-xs font-bold text-ink disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleRejectLedger}
              disabled={Boolean(ledgerAction)}
              className="px-3 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
            >
              {ledgerAction?.status === "rejected" ? "Rejecting..." : "Reject and revoke points"}
            </button>
          </>
        }
      >
        <label htmlFor="reject-note" className="block text-xs font-semibold text-ink">
          Rejection note
        </label>
        <textarea
          id="reject-note"
          value={rejectNote}
          onChange={(event) => setRejectNote(event.target.value)}
          maxLength={NOTE_MAX_LENGTH}
          rows={3}
          className="w-full px-3 py-2 rounded-xl border border-line bg-card text-xs text-ink focus-visible:outline-2 focus-visible:outline-accent"
          placeholder="Explain why this points entry is being rejected"
        />
        <div className="flex items-center justify-between text-[10px] text-muted">
          <span>Required</span>
          <span className="tabular-nums">{rejectNote.length}/{NOTE_MAX_LENGTH}</span>
        </div>
        {rejectError && (
          <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400">
            {rejectError}
          </p>
        )}
      </ModalDialog>

      <ModalDialog
        open={profileDialogOpen}
        title="Needs correction"
        description="Tell the student what must be fixed. This note is visible on their dashboard."
        onClose={() => setProfileDialogOpen(false)}
        busy={profileAction === "needs_correction"}
        footer={
          <>
            <button
              type="button"
              onClick={() => setProfileDialogOpen(false)}
              disabled={profileAction === "needs_correction"}
              className="px-3 py-2 rounded-xl border border-line text-xs font-bold text-ink disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleProfileNeedsCorrection}
              disabled={profileAction === "needs_correction"}
              className="px-3 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
            >
              {profileAction === "needs_correction" ? "Saving..." : "Mark needs correction"}
            </button>
          </>
        }
      >
        <label htmlFor="profile-note" className="block text-xs font-semibold text-ink">
          Correction note
        </label>
        <textarea
          id="profile-note"
          value={profileNoteInput}
          onChange={(event) => setProfileNoteInput(event.target.value)}
          maxLength={NOTE_MAX_LENGTH}
          rows={3}
          className="w-full px-3 py-2 rounded-xl border border-line bg-card text-xs text-ink focus-visible:outline-2 focus-visible:outline-accent"
          placeholder="Explain what the student needs to correct"
        />
        <div className="flex items-center justify-between text-[10px] text-muted">
          <span>Required</span>
          <span className="tabular-nums">{profileNoteInput.length}/{NOTE_MAX_LENGTH}</span>
        </div>
        {profileDialogError && (
          <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400">
            {profileDialogError}
          </p>
        )}
      </ModalDialog>
      <SuccessCelebration celebration={celebration} />
    </div>
  );
}
