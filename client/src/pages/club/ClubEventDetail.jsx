/**
 * client/src/pages/club/ClubEventDetail.jsx
 *
 * Club Lead Event Detail page (/club/events/:eventId):
 * - Overview KPIs (active & cancelled registrations, attendance, certificates issued, points summary)
 * - Quick actions: Door Scan link (approved), Edit Event modal, Cancel Event dialog
 * - Attendees list (no student emails) with idempotent per-attendee Certificate Issuance
 * - Points Proposal roster editor (Save / Discard) + Proctor verification submission modal
 *   handling one-time finality, 5-min partial-failure retry lease, HTTP 200 partial errors, and 409s
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  cancelClubEvent,
  confirmEventPoints,
  getActiveVenues,
  getActivityCategories,
  getEventAttendance,
  getEventOverview,
  getEventPointsRoster,
  issueEventCertificate,
  updateEventPointsRoster,
} from "../../api/club.js";
import {
  formatIstDateTimeReadable,
  getEventStatusMeta,
  getPointsConfirmEligibility,
} from "../../utils/clubHelpers.js";
import EventFormModal from "../../components/club/EventFormModal.jsx";
import CancelEventDialog from "../../components/club/CancelEventDialog.jsx";
import ModalDialog from "../../components/common/ModalDialog.jsx";
import { CountUpValue } from "../../components/common/MotionHelpers.jsx";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Award,
  Calendar,
  CheckCircle2,
  MapPin,
  Pencil,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Trash2,
  Users,
} from "lucide-react";

function StatTile({ label, value, hint, loading, index = 0 }) {
  return (
    <div
      className="rounded-2xl cv-card cv-card-interactive cv-stagger-item p-4 space-y-1"
      style={{ "--cv-stagger": index }}
    >
      <div className="text-[11px] font-semibold text-muted">{label}</div>
      {loading ? (
        <div className="h-7 w-14 rounded-lg cv-skeleton" />
      ) : (
        <div className="text-2xl font-black text-ink tabular-nums">
          {typeof value === "number" ? <CountUpValue value={value} loading={loading} /> : value}
        </div>
      )}
      {hint && <div className="text-[10px] text-muted leading-tight">{hint}</div>}
    </div>
  );
}

export default function ClubEventDetail() {
  const { eventId } = useParams();

  const [overview, setOverview] = useState(null);
  const [attendanceData, setAttendanceData] = useState(null);
  const [rosterData, setRosterData] = useState(null);
  const [venues, setVenues] = useState([]);
  const [categories, setCategories] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [banner, setBanner] = useState(null);

  const [editOpen, setEditOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState(null);

  // Per-attendee certificate issuance tracking
  const [issuingCertIds, setIssuingCertIds] = useState({});
  const [issuedCerts, setIssuedCerts] = useState({});

  // Points roster draft roles keyed by registrationId
  const [savedRoles, setSavedRoles] = useState({});
  const [draftRoles, setDraftRoles] = useState({});
  const [savingRoster, setSavingRoster] = useState(false);
  const [rosterNotice, setRosterNotice] = useState(null);

  // Points confirmation modal & result state
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmResult, setConfirmResult] = useState(null);

  const abortRef = useRef(null);
  const reqIdRef = useRef(0);

  const loadAll = useCallback(
    async ({ silent = false } = {}) => {
      if (!eventId) return;
      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const reqId = ++reqIdRef.current;

      if (!silent) {
        setLoading(true);
        setError(null);
      }

      try {
        const [ovRes, attRes, rosRes, venRes, catRes] = await Promise.all([
          getEventOverview(eventId, { signal: controller.signal }),
          getEventAttendance(eventId, { signal: controller.signal }),
          getEventPointsRoster(eventId, { signal: controller.signal }),
          getActiveVenues({ signal: controller.signal }).catch(() => null),
          getActivityCategories({ signal: controller.signal }).catch(() => null),
        ]);

        if (reqId !== reqIdRef.current) return;

        setOverview(ovRes?.data || null);
        setAttendanceData(attRes?.data || null);
        const rData = rosRes?.data || null;
        setRosterData(rData);

        const initialRoles = {};
        if (Array.isArray(rData?.roster)) {
          for (const row of rData.roster) {
            if (row?.registrationId) {
              initialRoles[String(row.registrationId)] = row.role || "";
            }
          }
        }
        setSavedRoles(initialRoles);
        setDraftRoles(initialRoles);

        if (venRes?.data) {
          setVenues(Array.isArray(venRes.data) ? venRes.data : venRes.data.venues || []);
        }
        if (catRes?.data) {
          setCategories(Array.isArray(catRes.data) ? catRes.data : catRes.data.categories || []);
        }
      } catch (err) {
        if (err?.name === "AbortError" || err?.code === "ERR_CANCELED") return;
        if (reqId !== reqIdRef.current) return;
        setError(err?.data?.message || err?.message || "Failed to load event details.");
      } finally {
        if (reqId === reqIdRef.current) {
          setLoading(false);
        }
      }
    },
    [eventId]
  );

  useEffect(() => {
    loadAll();
    return () => {
      if (abortRef.current) abortRef.current.abort();
    };
  }, [loadAll]);

  const event = overview?.event || null;
  const stats = overview?.stats || null;
  const rosterEvent = rosterData?.event || event;
  const rosterRows = useMemo(() => rosterData?.roster || [], [rosterData]);
  const attendedRosterRows = useMemo(
    () => rosterRows.filter((row) => row.attended),
    [rosterRows]
  );
  const categoryOptions = useMemo(
    () => rosterEvent?.activityCategorySnapshot?.options || [],
    [rosterEvent]
  );

  const hasUnsavedChanges = useMemo(() => {
    return rosterRows.some((row) => {
      const id = String(row.registrationId);
      return (draftRoles[id] || "") !== (savedRoles[id] || "");
    });
  }, [rosterRows, draftRoles, savedRoles]);

  const pointsStatus = rosterEvent?.pointsStatus || event?.pointsStatus || "none";
  const rosterLocked = pointsStatus === "credited" || pointsStatus === "crediting";

  const confirmEligibility = useMemo(
    () =>
      getPointsConfirmEligibility(rosterEvent || event, {
        attendanceCount: attendedRosterRows.length,
        hasUnsavedChanges,
      }),
    [rosterEvent, event, attendedRosterRows.length, hasUnsavedChanges]
  );

  const isEventMutable =
    Boolean(event) &&
    !event.archived &&
    event.status !== "cancelled" &&
    event.status !== "completed";

  const handleSavedEvent = () => {
    setEditOpen(false);
    setBanner({ tone: "tone-success", text: "Event updated successfully." });
    loadAll({ silent: true });
  };

  const handleConfirmCancel = async () => {
    setCancelBusy(true);
    setCancelError(null);
    try {
      await cancelClubEvent(eventId);
      setCancelOpen(false);
      setBanner({
        tone: "tone-success",
        text: "Event cancelled and archived. Its venue slot and quota reservations have been released.",
      });
      await loadAll({ silent: true });
    } catch (err) {
      setCancelError(err?.data?.message || err?.message || "Failed to cancel event.");
    } finally {
      setCancelBusy(false);
    }
  };

  const handleIssueCertificate = async (registrationId) => {
    const regKey = String(registrationId);
    if (issuingCertIds[regKey]) return;

    setIssuingCertIds((prev) => ({ ...prev, [regKey]: true }));
    try {
      const res = await issueEventCertificate(eventId, registrationId);
      const cert = res?.data || {};
      const already = /already/i.test(res?.message || "");
      setIssuedCerts((prev) => ({
        ...prev,
        [regKey]: {
          verificationId: cert.verificationId || null,
          statusText: already ? "Already issued" : "Issued",
        },
      }));
      setBanner({
        tone: "tone-success",
        text: cert.verificationId
          ? `${res?.message || "Certificate issued."} Verification ID: ${cert.verificationId}`
          : res?.message || "Certificate issued successfully.",
      });
      // Refresh overview stats so certificatesIssuedCount stays accurate
      getEventOverview(eventId)
        .then((ovRes) => {
          if (ovRes?.data) setOverview(ovRes.data);
        })
        .catch(() => {});
    } catch (err) {
      setBanner({
        tone: "tone-danger",
        text: err?.data?.message || err?.message || "Could not issue certificate.",
      });
    } finally {
      setIssuingCertIds((prev) => {
        const next = { ...prev };
        delete next[regKey];
        return next;
      });
    }
  };

  const handleSaveRoster = async () => {
    if (rosterLocked || savingRoster || !hasUnsavedChanges) return;
    setSavingRoster(true);
    setRosterNotice(null);
    try {
      const payload = attendedRosterRows
        .filter((row) => draftRoles[String(row.registrationId)])
        .map((row) => ({
          registrationId: row.registrationId,
          role: draftRoles[String(row.registrationId)],
        }));

      const res = await updateEventPointsRoster(eventId, payload);
      setSavedRoles({ ...draftRoles });
      setRosterNotice({
        tone: "tone-success",
        text: res?.message || `Saved role assignments for ${payload.length} attendee(s).`,
      });
    } catch (err) {
      setRosterNotice({
        tone: "tone-danger",
        text: err?.data?.message || err?.message || "Failed to save roster roles.",
      });
    } finally {
      setSavingRoster(false);
    }
  };

  const handleDiscardRoster = () => {
    setDraftRoles({ ...savedRoles });
    setRosterNotice(null);
  };

  const handleConfirmPoints = async () => {
    if (confirmBusy) return;
    setConfirmBusy(true);
    setConfirmResult(null);
    try {
      const res = await confirmEventPoints(eventId);
      const data = res?.data || {};
      // Server can return HTTP 200 with success: false for partial failures
      if (res?.success === false || Number(data.failedCount || 0) > 0) {
        setConfirmResult({
          tone: "tone-warning",
          title: "Partial points submission",
          message:
            res?.message ||
            "Some attendees could not be credited. Already-credited entries are preserved.",
          data,
        });
      } else {
        setConfirmResult({
          tone: "tone-success",
          title: "Submitted for Proctor verification",
          message:
            res?.message ||
            "Activity points submitted for Proctor verification successfully.",
          data,
        });
      }
      setConfirmOpen(false);
      await loadAll({ silent: true });
    } catch (err) {
      setConfirmOpen(false);
      setConfirmResult({
        tone: "tone-danger",
        title: "Submission failed",
        message: err?.data?.message || err?.message || "Failed to submit activity points.",
        data: err?.data?.data || null,
      });
      await loadAll({ silent: true });
    } finally {
      setConfirmBusy(false);
    }
  };

  if (loading && !overview) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="h-8 w-56 rounded-xl cv-skeleton animate-pulse" />
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-24 rounded-2xl cv-skeleton animate-pulse" />
          ))}
        </div>
        <div className="h-64 rounded-2xl cv-skeleton animate-pulse" />
      </div>
    );
  }

  if (error && !overview) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
        <div className="rounded-2xl border cv-error-state p-6 space-y-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <h1 className="text-base font-black">Unable to load event</h1>
              <p className="text-xs leading-relaxed">{error}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => loadAll()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold cv-error-retry focus-visible:outline-2 focus-visible:outline-accent"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
            <Link
              to="/club"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-line bg-card text-ink text-xs font-bold hover:border-accent"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Back to Club Dashboard</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const statusMeta = getEventStatusMeta(event?.status);
  const attendees = attendanceData?.attendees || [];
  const pointsSummary = stats?.pointsSummary || {
    status: "not_submitted",
    pendingVerificationCount: 0,
    verifiedCount: 0,
    rejectedCount: 0,
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Top breadcrumb + header */}
      <div className="space-y-4">
        <Link
          to="/club"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-muted hover:text-ink transition-colors focus-visible:outline-2 focus-visible:outline-accent rounded-lg"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to Club Dashboard</span>
        </Link>

        <div className="rounded-2xl border border-line bg-card p-5 sm:p-6 flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${statusMeta.chipClass}`}
              >
                {statusMeta.label}
              </span>
              {event?.archived && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full border status-cancelled text-[11px] font-bold">
                  Archived
                </span>
              )}
              {event?.category && (
                <span className="text-xs font-semibold text-muted">{event.category}</span>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-black text-ink tracking-tight break-words">
              {event?.title}
            </h1>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-muted">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {formatIstDateTimeReadable(event?.startTime)} —{" "}
                  {formatIstDateTimeReadable(event?.endTime)}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {event?.venueId?.name || "Venue TBA"}
                  {event?.venueId?.capacity ? ` (cap ${event.venueId.capacity})` : ""}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Seats:{" "}
                  {event?.seatLimit
                    ? `${stats?.registrationsCount ?? event?.registeredCount ?? 0} / ${event.seatLimit}`
                    : `${stats?.registrationsCount ?? event?.registeredCount ?? 0} (Unlimited)`}
                </span>
              </span>
            </div>

            {event?.description && (
              <p className="text-xs text-muted leading-relaxed max-w-3xl pt-1">
                {event.description}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {event?.status === "approved" && !event?.archived && (
              <Link
                to={`/club/events/${encodeURIComponent(eventId)}/scan`}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-accent text-onaccent text-xs font-bold hover:opacity-90 transition-opacity focus-visible:outline-2 focus-visible:outline-accent"
              >
                <QrCode className="w-4 h-4" aria-hidden="true" />
                <span>Door Scan</span>
              </Link>
            )}
            <button
              type="button"
              disabled={!isEventMutable}
              onClick={() => setEditOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-line bg-raised text-ink text-xs font-bold hover:border-accent disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              disabled={!isEventMutable}
              onClick={() => {
                setCancelError(null);
                setCancelOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border tone-danger text-xs font-bold disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Cancel Event</span>
            </button>
          </div>
        </div>
      </div>

      {/* Rejection reason banner */}
      {event?.status === "rejected" && event?.rejectionReason && (
        <div role="alert" className="rounded-2xl border tone-danger p-4 text-xs flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <div className="font-bold">Admin Rejection Reason</div>
            <div className="mt-0.5 leading-relaxed">{event.rejectionReason}</div>
          </div>
        </div>
      )}

      {/* Action feedback banner */}
      {banner && (
        <div
          role="status"
          className={`rounded-2xl border p-3.5 text-xs font-medium flex items-center justify-between gap-3 ${banner.tone}`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="underline font-bold shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Overview Stats */}
      <section aria-label="Event overview statistics" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <StatTile
          index={0}
          label="Active Registrations"
          value={stats?.registrationsCount ?? 0}
          hint={event?.seatLimit ? `Seat limit ${event.seatLimit}` : "No fixed seat cap"}
          loading={loading}
        />
        <StatTile
          index={1}
          label="Cancelled Registrations"
          value={stats?.cancelledRegistrationsCount ?? 0}
          loading={loading}
        />
        <StatTile
          index={2}
          label="Attendance Checked In"
          value={stats?.attendanceCount ?? 0}
          hint={
            attendanceData
              ? `${attendanceData.totalPresent ?? 0} present • ${attendanceData.totalAbsent ?? 0} absent`
              : undefined
          }
          loading={loading}
        />
        <StatTile
          index={3}
          label="Certificates Issued"
          value={stats?.certificatesIssuedCount ?? 0}
          loading={loading}
        />
        <div
          className="rounded-2xl cv-card cv-card-interactive cv-stagger-item p-4 space-y-1.5 col-span-2 sm:col-span-1"
          style={{ "--cv-stagger": 4 }}
        >
          <div className="text-[11px] font-semibold text-muted">Proctor Points Summary</div>
          <div className="text-sm font-black text-ink">
            {pointsSummary.status === "submitted" ? "Submitted" : "Not submitted"}
          </div>
          <div className="text-[11px] text-muted leading-snug tabular-nums">
            {pointsSummary.pendingVerificationCount} pending • {pointsSummary.verifiedCount} verified •{" "}
            {pointsSummary.rejectedCount} rejected
          </div>
        </div>
      </section>

      {/* Attendees & Certificates */}
      <section className="rounded-2xl border border-line bg-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-black text-ink">Attendees &amp; Certificates</h2>
            <p className="text-xs text-muted">
              {attendanceData?.totalRegistered ?? 0} registered •{" "}
              {attendanceData?.totalPresent ?? 0} checked in •{" "}
              {attendanceData?.totalAbsent ?? 0} absent •{" "}
              {attendanceData?.totalCancelled ?? 0} cancelled
            </p>
          </div>
        </div>

        {attendees.length === 0 ? (
          <div className="rounded-2xl border cv-empty-state p-6 text-center text-xs">
            No registrations recorded for this event yet.
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-line text-[11px] text-muted uppercase tracking-wider">
                    <th className="py-2.5 pr-3 font-bold">Student</th>
                    <th className="py-2.5 px-3 font-bold">USN</th>
                    <th className="py-2.5 px-3 font-bold">Branch / Year</th>
                    <th className="py-2.5 px-3 font-bold">Registration</th>
                    <th className="py-2.5 px-3 font-bold">Attendance</th>
                    <th className="py-2.5 pl-3 text-right font-bold">Certificate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {attendees.map((row) => {
                    const regId = String(row.registrationId);
                    const certInfo = issuedCerts[regId];
                    const busy = Boolean(issuingCertIds[regId]);
                    return (
                      <tr key={regId} className="hover:bg-raised/40">
                        <td className="py-3 pr-3 font-bold text-ink">
                          {row.user?.name || "Student"}
                        </td>
                        <td className="py-3 px-3 text-muted font-mono">
                          {row.user?.rollNo || "—"}
                        </td>
                        <td className="py-3 px-3 text-muted">
                          {[row.user?.branch, row.user?.year ? `Year ${row.user.year}` : null]
                            .filter(Boolean)
                            .join(" • ") || "—"}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                              row.status === "cancelled" ? "status-cancelled" : "status-approved"
                            }`}
                          >
                            {row.status}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          {row.attended ? (
                            <div className="space-y-0.5">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border tone-success text-[10px] font-bold">
                                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                                Present
                              </span>
                              {row.attendedAt && (
                                <div className="text-[10px] text-muted">
                                  {formatIstDateTimeReadable(row.attendedAt)}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-muted">Not checked in</span>
                          )}
                        </td>
                        <td className="py-3 pl-3 text-right">
                          {row.attended ? (
                            <div className="inline-flex flex-col items-end gap-1">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleIssueCertificate(row.registrationId)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-line bg-raised text-ink text-[11px] font-bold hover:border-accent disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
                              >
                                <Award className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>
                                  {busy
                                    ? "Issuing..."
                                    : certInfo
                                    ? "Re-check Certificate"
                                    : "Issue Certificate"}
                                </span>
                              </button>
                              {certInfo?.verificationId && (
                                <span className="text-[10px] font-mono text-muted">
                                  {certInfo.statusText}: {certInfo.verificationId}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] text-muted">Requires check-in</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="sm:hidden space-y-2.5">
              {attendees.map((row) => {
                const regId = String(row.registrationId);
                const certInfo = issuedCerts[regId];
                const busy = Boolean(issuingCertIds[regId]);
                return (
                  <div
                    key={regId}
                    className="rounded-xl border border-line bg-raised p-3.5 space-y-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-ink">{row.user?.name || "Student"}</div>
                        <div className="text-[11px] text-muted font-mono">
                          {row.user?.rollNo || "—"} • {row.user?.branch || "—"}
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                          row.attended ? "tone-success" : "status-cancelled"
                        }`}
                      >
                        {row.attended ? "Present" : row.status}
                      </span>
                    </div>

                    {row.attended && (
                      <div className="pt-1 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleIssueCertificate(row.registrationId)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-line bg-card text-ink text-[11px] font-bold hover:border-accent disabled:opacity-50"
                        >
                          <Award className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{busy ? "Issuing..." : "Issue Certificate"}</span>
                        </button>
                        {certInfo?.verificationId && (
                          <span className="text-[10px] font-mono text-muted truncate">
                            {certInfo.verificationId}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* Activity Points Proposal & Proctor Verification */}
      <section className="rounded-2xl border border-line bg-card p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-black text-ink">Activity Points Roster &amp; Submission</h2>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${
                  pointsStatus === "credited"
                    ? "tone-success"
                    : pointsStatus === "crediting"
                    ? "tone-warning"
                    : "status-draft"
                }`}
              >
                {pointsStatus === "credited"
                  ? "Submitted to Proctor"
                  : pointsStatus === "crediting"
                  ? "Submission in progress / partial"
                  : "Draft / Not submitted"}
              </span>
            </div>
            {rosterEvent?.activityCategorySnapshot?.categoryCode ? (
              <p className="text-xs text-muted">
                Category:{" "}
                <strong className="text-ink">
                  {rosterEvent.activityCategorySnapshot.categoryName} (
                  {rosterEvent.activityCategorySnapshot.categoryCode})
                </strong>{" "}
                — {rosterEvent.activityCategorySnapshot.groupName}
              </p>
            ) : (
              <p className="text-xs text-muted">
                No AICTE activity category is configured on this event.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={rosterLocked || savingRoster || !hasUnsavedChanges}
              onClick={handleDiscardRoster}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-line bg-raised text-ink text-xs font-bold hover:border-accent disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Discard Changes</span>
            </button>
            <button
              type="button"
              disabled={rosterLocked || savingRoster || !hasUnsavedChanges}
              onClick={handleSaveRoster}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-line bg-raised text-ink text-xs font-bold hover:border-accent disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{savingRoster ? "Saving..." : "Save Roster Roles"}</span>
            </button>
            <button
              type="button"
              disabled={!confirmEligibility.allowed || confirmBusy}
              onClick={() => setConfirmOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-onaccent text-xs font-bold hover:opacity-90 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {confirmBusy ? "Submitting..." : "Submit points for Proctor verification"}
              </span>
            </button>
          </div>
        </div>

        {/* Unsaved changes warning */}
        {hasUnsavedChanges && (
          <div role="status" className="rounded-xl border tone-warning p-3 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              You have unsaved role edits. Save or discard roster role changes before submitting
              points for Proctor verification.
            </span>
          </div>
        )}

        {/* Eligibility explanation when disabled */}
        {!confirmEligibility.allowed && !hasUnsavedChanges && (
          <div className="rounded-xl border tone-info p-3 text-xs">
            {confirmEligibility.reason}
          </div>
        )}

        {/* Save roster feedback */}
        {rosterNotice && (
          <div role="status" className={`rounded-xl border p-3 text-xs font-medium ${rosterNotice.tone}`}>
            {rosterNotice.text}
          </div>
        )}

        {/* Confirm / partial failure result feedback */}
        {confirmResult && (
          <div role="alert" className={`rounded-2xl border p-4 text-xs space-y-2 ${confirmResult.tone}`}>
            <div className="font-bold">{confirmResult.title}</div>
            <p className="leading-relaxed">{confirmResult.message}</p>
            {confirmResult.data && (
              <div className="text-[11px] tabular-nums">
                Credited: {confirmResult.data.creditedCount ?? 0} • Skipped:{" "}
                {confirmResult.data.skippedCount ?? 0} • Failed:{" "}
                {confirmResult.data.failedCount ?? 0}
              </div>
            )}
            {Array.isArray(confirmResult.data?.failedStudents) &&
              confirmResult.data.failedStudents.length > 0 && (
                <ul className="list-disc pl-5 space-y-1 text-[11px]">
                  {confirmResult.data.failedStudents.map((fs, idx) => {
                    const matched = rosterRows.find(
                      (r) => String(r.registrationId) === String(fs.registrationId)
                    );
                    const label = matched
                      ? `${matched.name} (${matched.rollNo || matched.registrationId})`
                      : fs.registrationId || fs.userId;
                    return (
                      <li key={String(fs.registrationId || idx)}>
                        <span className="font-bold">{label}:</span> {fs.reason}
                      </li>
                    );
                  })}
                </ul>
              )}
          </div>
        )}

        {/* Roster list */}
        {attendedRosterRows.length === 0 ? (
          <div className="rounded-2xl border cv-empty-state p-6 text-center text-xs">
            No checked-in attendees yet. Students appear here for activity points once scanned in.
          </div>
        ) : (
          <div className="space-y-2.5">
            {attendedRosterRows.map((row) => {
              const regId = String(row.registrationId);
              const selectedKey = draftRoles[regId] || "";
              const matchedOpt = categoryOptions.find((o) => o.optionKey === selectedKey);
              return (
                <div
                  key={regId}
                  className="rounded-xl border border-line bg-raised p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-xs font-bold text-ink">{row.name}</div>
                    <div className="text-[11px] text-muted">
                      <span className="font-mono">{row.rollNo || "No USN"}</span> •{" "}
                      {row.branch || "—"} • Year {row.year || "—"}
                      {row.isLateralEntry ? " • Lateral entry" : ""}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="w-56">
                      <label htmlFor={`role-${regId}`} className="sr-only">
                        Activity role for {row.name}
                      </label>
                      <select
                        id={`role-${regId}`}
                        disabled={rosterLocked || savingRoster || categoryOptions.length === 0}
                        value={selectedKey}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraftRoles((prev) => ({ ...prev, [regId]: val }));
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-line bg-card text-ink text-xs font-semibold disabled:opacity-60 focus:outline-none focus:border-accent"
                      >
                        {categoryOptions.length === 0 ? (
                          <option value="">No category options</option>
                        ) : (
                          categoryOptions.map((opt) => (
                            <option key={opt.optionKey} value={opt.optionKey}>
                              {opt.name} ({opt.points} pts)
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                    {matchedOpt && (
                      <span className="text-xs font-black text-ink tabular-nums w-14 text-right">
                        {matchedOpt.points} pts
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Edit Event Modal */}
      <EventFormModal
        open={editOpen}
        mode="edit"
        event={event}
        venues={venues}
        categories={categories}
        onClose={() => setEditOpen(false)}
        onSaved={handleSavedEvent}
      />

      {/* Cancel Event Dialog */}
      <CancelEventDialog
        open={cancelOpen}
        event={event}
        activeRegistrationsCount={stats?.registrationsCount}
        busy={cancelBusy}
        errorMessage={cancelError}
        onConfirm={handleConfirmCancel}
        onClose={() => {
          if (!cancelBusy) {
            setCancelOpen(false);
            setCancelError(null);
          }
        }}
      />

      {/* Submit Points Confirmation Modal */}
      <ModalDialog
        open={confirmOpen}
        onClose={() => {
          if (!confirmBusy) setConfirmOpen(false);
        }}
        busy={confirmBusy}
        title="Submit Points for Proctor Verification?"
        description={`Confirm points submission for ${attendedRosterRows.length} attended student(s).`}
        footer={
          <>
            <button
              type="button"
              disabled={confirmBusy}
              onClick={() => setConfirmOpen(false)}
              className="px-4 py-2 rounded-xl border border-line bg-card text-ink text-xs font-bold hover:border-accent disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={confirmBusy}
              onClick={handleConfirmPoints}
              className="px-4 py-2 rounded-xl bg-accent text-onaccent text-xs font-bold hover:opacity-90 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
            >
              {confirmBusy ? "Submitting..." : "Confirm Submit Points"}
            </button>
          </>
        }
      >
        <div className="rounded-2xl border tone-warning p-3.5 text-xs space-y-2">
          <div className="font-bold">Please confirm before submitting:</div>
          <ul className="list-disc pl-5 space-y-1 text-[11px] leading-relaxed">
            <li>
              Creates pending Proctor verification records for{" "}
              <strong>{attendedRosterRows.length}</strong> checked-in student(s) using the saved
              roster roles.
            </li>
            <li>
              When all attendees succeed, submission is locked permanently and cannot be repeated.
            </li>
            <li>
              If any student fails due to profile/category limits, already-credited students are
              preserved idempotently and remaining failures can be retried after the 5-minute
              server lease expires.
            </li>
          </ul>
        </div>
      </ModalDialog>
    </div>
  );
}
