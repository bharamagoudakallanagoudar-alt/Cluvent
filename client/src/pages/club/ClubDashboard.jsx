/**
 * client/src/pages/club/ClubDashboard.jsx
 *
 * Club Lead Command Center (/club):
 * - 6 KPI cards (Pending, Approved, Rejected, Cancelled, Upcoming registrations, Attendance rate)
 * - Unassigned club guard state
 * - URL-synced status filter & paginated My Events list (table at >=640px, cards below)
 * - Create/Edit Event modal with IST schedule & live clash warning
 * - Cancel Event dialog matching real server quota/archive behavior
 * - Venue-Clash Calendar (reusing useCalendarMonth with scoped cache)
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import {
  cancelClubEvent,
  getActiveVenues,
  getActivityCategories,
  getClubEvents,
  getClubSummary,
} from "../../api/club.js";
import {
  CLUB_EVENT_FILTER_TABS,
  buildClubSearchParams,
  getEventStatusMeta,
  parseClubQuery,
} from "../../utils/clubHelpers.js";
import { formatIstChipTime, getIstDateParts } from "../../utils/calendarBucketing.js";
import VenueClashCalendar from "../../components/common/VenueClashCalendar.jsx";
import EventFormModal from "../../components/club/EventFormModal.jsx";
import CancelEventDialog from "../../components/club/CancelEventDialog.jsx";
import { CountUpValue, DashboardEmptyIllustration } from "../../components/common/MotionHelpers.jsx";
import {
  AlertCircle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  MapPin,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from "lucide-react";

function KpiCard({ label, value, suffix = "", hint, loading, index = 0 }) {
  return (
    <div
      className="rounded-2xl cv-card cv-card-interactive cv-stagger-item p-4 space-y-1.5"
      style={{ "--cv-stagger": index }}
    >
      <div className="text-[11px] font-semibold text-muted">{label}</div>
      {loading ? (
        <div className="h-7 w-14 rounded-lg cv-skeleton" />
      ) : (
        <div className="text-2xl font-black text-ink tabular-nums">
          {typeof value === "number" ? (
            <>
              <CountUpValue value={value} loading={loading} />
              {suffix}
            </>
          ) : (
            value
          )}
        </div>
      )}
      {hint && <div className="text-[10px] text-muted leading-tight">{hint}</div>}
    </div>
  );
}

export default function ClubDashboard() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryState = useMemo(() => parseClubQuery(searchParams), [searchParams]);

  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState(null);

  const [events, setEvents] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, pages: 1 });
  const [eventsLoading, setEventsLoading] = useState(true);
  const [eventsError, setEventsError] = useState(null);

  const [venues, setVenues] = useState([]);
  const [categories, setCategories] = useState([]);

  const [banner, setBanner] = useState(null);
  const [formState, setFormState] = useState({ open: false, mode: "create", event: null });
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState(null);

  const [calendarInvalidate, setCalendarInvalidate] = useState({ version: 0, month: null });

  const summaryAbortRef = useRef(null);
  const summaryReqRef = useRef(0);
  const eventsAbortRef = useRef(null);
  const eventsReqRef = useRef(0);
  const metaAbortRef = useRef(null);

  const updateQuery = useCallback(
    (patch) => {
      const next = {
        status: patch.status !== undefined ? patch.status : queryState.status,
        page: patch.page !== undefined ? patch.page : queryState.page,
      };
      setSearchParams(buildClubSearchParams(next), { replace: true });
    },
    [queryState.status, queryState.page, setSearchParams]
  );

  const loadSummary = useCallback(async () => {
    summaryAbortRef.current?.abort();
    const controller = new AbortController();
    summaryAbortRef.current = controller;
    const reqId = ++summaryReqRef.current;

    setSummaryLoading(true);
    setSummaryError(null);
    try {
      const res = await getClubSummary({ signal: controller.signal });
      if (reqId !== summaryReqRef.current || controller.signal.aborted) return;
      setSummary(res?.data ?? null);
    } catch (err) {
      if (controller.signal.aborted || reqId !== summaryReqRef.current) return;
      setSummaryError(err?.message ?? "Failed to load club summary.");
    } finally {
      if (reqId === summaryReqRef.current) setSummaryLoading(false);
    }
  }, []);

  const resolvedClubId = user?.clubId || summary?.club?.id || null;

  const loadEvents = useCallback(async () => {
    if (!resolvedClubId) {
      setEvents([]);
      setPagination({ total: 0, page: 1, limit: 10, pages: 1 });
      setEventsLoading(false);
      setEventsError(null);
      return;
    }

    eventsAbortRef.current?.abort();
    const controller = new AbortController();
    eventsAbortRef.current = controller;
    const reqId = ++eventsReqRef.current;

    setEventsLoading(true);
    setEventsError(null);

    try {
      const res = await getClubEvents(
        {
          clubId: resolvedClubId,
          status: queryState.status,
          page: queryState.page,
          limit: 10,
          includeArchived: true,
        },
        { signal: controller.signal }
      );
      if (reqId !== eventsReqRef.current || controller.signal.aborted) return;

      const list = Array.isArray(res?.data?.events) ? res.data.events : [];
      const pag = res?.data?.pagination ?? { total: 0, page: 1, limit: 10, pages: 1 };
      const maxPages = Math.max(1, pag.pages || 1);

      if (queryState.page > maxPages) {
        updateQuery({ page: maxPages });
        return;
      }

      setEvents(list);
      setPagination({
        total: pag.total ?? list.length,
        page: pag.page ?? queryState.page,
        limit: pag.limit ?? 10,
        pages: maxPages,
      });
    } catch (err) {
      if (controller.signal.aborted || reqId !== eventsReqRef.current) return;
      setEventsError(err?.message ?? "Failed to load club events.");
    } finally {
      if (reqId === eventsReqRef.current) setEventsLoading(false);
    }
  }, [resolvedClubId, queryState.status, queryState.page, updateQuery]);

  const loadFormMetadata = useCallback(async () => {
    metaAbortRef.current?.abort();
    const controller = new AbortController();
    metaAbortRef.current = controller;
    try {
      const [venRes, catRes] = await Promise.all([
        getActiveVenues({ signal: controller.signal }),
        getActivityCategories({ signal: controller.signal }),
      ]);
      if (controller.signal.aborted) return;
      setVenues(Array.isArray(venRes?.data?.venues) ? venRes.data.venues : []);
      setCategories(Array.isArray(catRes?.data?.categories) ? catRes.data.categories : []);
    } catch {
      // Non-fatal; EventFormModal handles empty lists gracefully
    }
  }, []);

  useEffect(() => {
    loadSummary();
    loadFormMetadata();
    return () => {
      summaryAbortRef.current?.abort();
      metaAbortRef.current?.abort();
    };
  }, [loadSummary, loadFormMetadata]);

  useEffect(() => {
    loadEvents();
    return () => eventsAbortRef.current?.abort();
  }, [loadEvents]);

  const bumpCalendarMonth = useCallback((isoDate) => {
    let targetMonth = null;
    if (isoDate) {
      const { year, month } = getIstDateParts(isoDate);
      if (!isNaN(year) && !isNaN(month)) {
        targetMonth = `${year}-${String(month).padStart(2, "0")}`;
      }
    }
    setCalendarInvalidate((prev) => ({ version: prev.version + 1, month: targetMonth }));
  }, []);

  const handleSavedEvent = useCallback(
    (savedEvent) => {
      setBanner(
        formState.mode === "edit"
          ? "Event updated successfully."
          : "Event proposal submitted for Admin review."
      );
      loadSummary();
      loadEvents();
      bumpCalendarMonth(savedEvent?.startTime);
    },
    [formState.mode, loadSummary, loadEvents, bumpCalendarMonth]
  );

  const handleConfirmCancel = useCallback(async () => {
    if (!cancelTarget || cancelBusy) return;
    const eid = cancelTarget._id || cancelTarget.id;
    setCancelBusy(true);
    setCancelError(null);
    try {
      await cancelClubEvent(eid);
      const startTime = cancelTarget.startTime;
      setCancelTarget(null);
      setBanner(`Cancelled "${cancelTarget.title}".`);
      await Promise.all([loadSummary(), loadEvents()]);
      bumpCalendarMonth(startTime);
    } catch (err) {
      setCancelError(err?.data?.message || err?.message || "Failed to cancel event.");
    } finally {
      setCancelBusy(false);
    }
  }, [cancelTarget, cancelBusy, loadSummary, loadEvents, bumpCalendarMonth]);

  const counts = summary?.countsByStatus || {
    pending: 0,
    approved: 0,
    rejected: 0,
    cancelled: 0,
  };
  const hasAssignedClub = summaryLoading ? Boolean(user?.clubId) : Boolean(summary?.club || user?.clubId);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="rounded-3xl border border-line bg-card p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-accent">
            Club Leadership Portal
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-ink tracking-tight">
            {summary?.club?.name || "Club Dashboard"}
          </h1>
          <p className="text-xs text-muted max-w-2xl">
            Propose campus events, track registrations and attendance, scan door QR passes, and
            submit activity points for Proctor verification.
          </p>
        </div>

        <button
          type="button"
          disabled={!hasAssignedClub || summaryLoading}
          onClick={() => setFormState({ open: true, mode: "create", event: null })}
          className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-accent text-onaccent text-xs font-bold hover:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-accent"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Create Event</span>
        </button>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          role="status"
          className="rounded-2xl border tone-success p-3.5 text-xs font-semibold flex items-center justify-between gap-2"
        >
          <span>{banner}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="underline text-[11px] font-bold focus-visible:outline-2 focus-visible:outline-accent"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Unassigned Club State */}
      {!summaryLoading && !summaryError && !hasAssignedClub && (
        <div
          role="status"
          data-testid="unassigned-club-banner"
          className="rounded-2xl border tone-warning p-5 flex items-start gap-3"
        >
          <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="text-sm font-extrabold">No club assigned to your account yet</h2>
            <p className="text-xs leading-relaxed">
              Your Club Lead account does not currently hold an assigned club. Contact a Faculty
              Administrator to assign your club before creating or managing events.
            </p>
          </div>
        </div>
      )}

      {/* Summary Error or KPI Cards */}
      {summaryError ? (
        <div
          role="alert"
          className="rounded-2xl border tone-danger p-4 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 text-xs font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{summaryError}</span>
          </div>
          <button
            type="button"
            onClick={loadSummary}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-accent text-onaccent text-xs font-bold focus-visible:outline-2 focus-visible:outline-accent"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      ) : (
        <div
          data-testid="club-kpi-grid"
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3"
        >
          <KpiCard index={0} label="Pending" value={counts.pending ?? 0} hint="Awaiting Admin" loading={summaryLoading} />
          <KpiCard index={1} label="Approved" value={counts.approved ?? 0} hint="Live / completed" loading={summaryLoading} />
          <KpiCard index={2} label="Rejected" value={counts.rejected ?? 0} hint="Needs revision" loading={summaryLoading} />
          <KpiCard index={3} label="Cancelled" value={counts.cancelled ?? 0} hint="Archived events" loading={summaryLoading} />
          <KpiCard
            index={4}
            label="Upcoming registrations"
            value={summary?.upcomingRegistrations ?? 0}
            hint="Active seats filled"
            loading={summaryLoading}
          />
          <KpiCard
            index={5}
            label="Attendance rate"
            value={summary?.attendanceRate ?? 0}
            suffix="%"
            hint="Ended approved events"
            loading={summaryLoading}
          />
        </div>
      )}

      {/* My Events Section */}
      {hasAssignedClub && (
        <section
          aria-label="My Club Events"
          className="rounded-3xl border border-line bg-card p-5 sm:p-7 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-line">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-accent" aria-hidden="true" />
              <h2 className="text-base font-extrabold text-ink">My Club Events</h2>
              {!eventsLoading && (
                <span className="text-[11px] font-semibold text-muted tabular-nums">
                  ({pagination.total})
                </span>
              )}
            </div>

            {/* Filter Chips */}
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by status">
              {CLUB_EVENT_FILTER_TABS.map((tab) => {
                const active = queryState.status === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => updateQuery({ status: tab.key, page: 1 })}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                      active
                        ? "bg-accent text-onaccent border-accent"
                        : "bg-raised text-ink border-line hover:border-accent"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {eventsError ? (
            <div
              role="alert"
              className="rounded-2xl border tone-danger p-4 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2 text-xs font-semibold">
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{eventsError}</span>
              </div>
              <button
                type="button"
                onClick={loadEvents}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-accent text-onaccent text-xs font-bold focus-visible:outline-2 focus-visible:outline-accent"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          ) : eventsLoading ? (
            <div role="status" aria-label="Loading events" className="space-y-3">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="rounded-2xl border border-line bg-raised p-4 space-y-2">
                  <div className="h-4 w-1/3 rounded cv-skeleton" />
                  <div className="h-3 w-2/3 rounded cv-skeleton" />
                </div>
              ))}
            </div>
          ) : events.length === 0 ? (
            <div
              role="status"
              className="rounded-2xl border border-dashed border-line cv-empty-state p-8 text-center space-y-2"
            >
              <DashboardEmptyIllustration variant="events" />
              <p className="text-sm font-bold text-ink">
                No {queryState.status === "all" ? "" : `${queryState.status} `}events found
              </p>
              <p className="text-xs text-muted">
                {queryState.status === "all"
                  ? "Create your first event proposal to book a campus venue."
                  : "Try switching status filters or proposing a new event."}
              </p>
            </div>
          ) : (
            <>
              {/* Desktop Table (>= 640px) */}
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-line text-[11px] uppercase tracking-wider text-muted">
                      <th className="py-2.5 pr-4 font-bold">Event &amp; Status</th>
                      <th className="py-2.5 pr-4 font-bold">Venue &amp; Schedule (IST)</th>
                      <th className="py-2.5 pr-4 font-bold">Registrations</th>
                      <th className="py-2.5 text-right font-bold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {events.map((ev) => {
                      const eid = (ev._id || ev.id)?.toString();
                      const meta = getEventStatusMeta(ev.status);
                      const venueName = ev.venueId?.name || ev.venueName || "Venue TBA";
                      const schedule = formatIstChipTime(ev.startTime, ev.endTime);
                      const canEdit = ["pending", "approved", "rejected", "draft"].includes(ev.status);
                      const canCancel = ["pending", "approved"].includes(ev.status);
                      const isApproved = ev.status === "approved";

                      return (
                        <tr key={eid} className="align-top">
                          <td className="py-3.5 pr-4 space-y-1.5 max-w-xs">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.chipClass}`}
                              >
                                {meta.label}
                              </span>
                              <span className="text-[11px] text-muted font-semibold">
                                {ev.category}
                              </span>
                            </div>
                            <div className="font-bold text-sm text-ink break-words">
                              {ev.title}
                            </div>
                            {ev.status === "rejected" && ev.rejectionReason && (
                              <div className="rounded-xl border tone-danger px-2.5 py-1.5 text-[11px]">
                                <strong>Admin reason:</strong> {ev.rejectionReason}
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 pr-4 space-y-1 text-muted tabular-nums">
                            <div className="font-semibold text-ink">{venueName}</div>
                            <div>
                              {getIstDateParts(ev.startTime).dateStr} · {schedule}
                            </div>
                          </td>

                          <td className="py-3.5 pr-4 tabular-nums font-semibold text-ink">
                            {ev.registeredCount ?? 0}
                            {typeof ev.seatLimit === "number" ? ` / ${ev.seatLimit}` : " (open)"}
                          </td>

                          <td className="py-3.5 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                              <Link
                                to={`/club/events/${eid}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-line bg-raised text-ink text-[11px] font-bold hover:border-accent focus-visible:outline-2 focus-visible:outline-accent"
                              >
                                <ExternalLink className="w-3 h-3" aria-hidden="true" />
                                <span>Details</span>
                              </Link>
                              {isApproved && (
                                <Link
                                  to={`/club/events/${eid}/scan`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-accent text-onaccent text-[11px] font-bold hover:opacity-95 focus-visible:outline-2 focus-visible:outline-accent"
                                >
                                  <QrCode className="w-3 h-3" aria-hidden="true" />
                                  <span>Door Scan</span>
                                </Link>
                              )}
                              {canEdit && (
                                <button
                                  type="button"
                                  onClick={() => setFormState({ open: true, mode: "edit", event: ev })}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-line bg-raised text-ink text-[11px] font-bold hover:border-accent focus-visible:outline-2 focus-visible:outline-accent"
                                >
                                  <Pencil className="w-3 h-3" aria-hidden="true" />
                                  <span>Edit</span>
                                </button>
                              )}
                              {canCancel && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCancelError(null);
                                    setCancelTarget(ev);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border tone-danger text-[11px] font-bold focus-visible:outline-2 focus-visible:outline-accent"
                                >
                                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                                  <span>Cancel</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked Cards (< 640px) */}
              <div className="sm:hidden space-y-3">
                {events.map((ev) => {
                  const eid = (ev._id || ev.id)?.toString();
                  const meta = getEventStatusMeta(ev.status);
                  const venueName = ev.venueId?.name || ev.venueName || "Venue TBA";
                  const schedule = formatIstChipTime(ev.startTime, ev.endTime);
                  const canEdit = ["pending", "approved", "rejected", "draft"].includes(ev.status);
                  const canCancel = ["pending", "approved"].includes(ev.status);
                  const isApproved = ev.status === "approved";

                  return (
                    <article
                      key={eid}
                      className="rounded-2xl border border-line bg-raised p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.chipClass}`}
                        >
                          {meta.label}
                        </span>
                        <span className="text-[11px] font-semibold text-muted tabular-nums">
                          {ev.registeredCount ?? 0}
                          {typeof ev.seatLimit === "number" ? ` / ${ev.seatLimit}` : " open"} seats
                        </span>
                      </div>

                      <h3 className="text-sm font-extrabold text-ink break-words">{ev.title}</h3>

                      <div className="text-[11px] text-muted space-y-1 tabular-nums">
                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
                          <span>{venueName}</span>
                        </div>
                        <div>
                          {getIstDateParts(ev.startTime).dateStr} · {schedule}
                        </div>
                      </div>

                      {ev.status === "rejected" && ev.rejectionReason && (
                        <div className="rounded-xl border tone-danger p-2.5 text-[11px]">
                          <strong>Admin reason:</strong> {ev.rejectionReason}
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2 pt-1">
                        <Link
                          to={`/club/events/${eid}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-line bg-card text-ink text-xs font-bold focus-visible:outline-2 focus-visible:outline-accent"
                        >
                          Details
                        </Link>
                        {isApproved && (
                          <Link
                            to={`/club/events/${eid}/scan`}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-accent text-onaccent text-xs font-bold focus-visible:outline-2 focus-visible:outline-accent"
                          >
                            Door Scan
                          </Link>
                        )}
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => setFormState({ open: true, mode: "edit", event: ev })}
                            className="px-3 py-1.5 rounded-lg border border-line bg-card text-ink text-xs font-bold focus-visible:outline-2 focus-visible:outline-accent"
                          >
                            Edit
                          </button>
                        )}
                        {canCancel && (
                          <button
                            type="button"
                            onClick={() => {
                              setCancelError(null);
                              setCancelTarget(ev);
                            }}
                            className="px-3 py-1.5 rounded-lg border tone-danger text-xs font-bold focus-visible:outline-2 focus-visible:outline-accent"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Pagination */}
              {pagination.pages > 1 && (
                <div className="flex items-center justify-between gap-3 pt-3 border-t border-line text-xs">
                  <span className="text-muted font-semibold tabular-nums">
                    Page {pagination.page} of {pagination.pages}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={pagination.page <= 1}
                      onClick={() => updateQuery({ page: pagination.page - 1 })}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-line bg-raised text-ink font-bold disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Previous</span>
                    </button>
                    <button
                      type="button"
                      disabled={pagination.page >= pagination.pages}
                      onClick={() => updateQuery({ page: pagination.page + 1 })}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-line bg-raised text-ink font-bold disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
                    >
                      <span>Next</span>
                      <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* Venue-Clash Calendar */}
      <VenueClashCalendar
        venues={venues}
        invalidateVersion={calendarInvalidate.version}
        invalidateTargetMonth={calendarInvalidate.month}
      />

      {/* Create / Edit Event Modal */}
      <EventFormModal
        open={formState.open}
        mode={formState.mode}
        event={formState.event}
        venues={venues}
        categories={categories}
        onClose={() => setFormState({ open: false, mode: "create", event: null })}
        onSaved={handleSavedEvent}
      />

      {/* Cancel Event Dialog */}
      <CancelEventDialog
        open={Boolean(cancelTarget)}
        event={cancelTarget}
        busy={cancelBusy}
        errorMessage={cancelError}
        onConfirm={handleConfirmCancel}
        onClose={() => {
          if (!cancelBusy) {
            setCancelTarget(null);
            setCancelError(null);
          }
        }}
      />
    </div>
  );
}
