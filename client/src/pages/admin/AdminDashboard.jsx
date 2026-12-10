/**
 * client/src/pages/admin/AdminDashboard.jsx
 *
 * Institutional Admin Governance Console (/admin):
 * - 4 summary KPI cards (Pending approvals, Approved this month, Upcoming events, Venues in use) + link to /admin/proctors
 * - Event Approval Queue with URL-synced filter tabs (Pending, Approved, Rejected, All) & pagination
 *   including venue conflict flags, per-row busy locks, Approve/Reject actions, and 409 refresh handling
 * - Club Lead Approvals with requested club preselection, claimed-club warning, confirm modal,
 *   per-row busy locks, reject reason modal, and 409 refresh handling
 * - Reused VenueClashCalendar in adminMode (full details with safe masked fallback)
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import {
  approveAdminEvent,
  approveClubLead,
  getAdminClubs,
  getAdminEventsQueue,
  getAdminSummary,
  getAdminVenues,
  getPendingClubLeads,
  rejectAdminEvent,
  rejectClubLead,
} from "../../api/admin.js";
import {
  ADMIN_EVENT_QUEUE_TABS,
  buildAdminQueueSearchParams,
  parseAdminQueueQuery,
  resolveLeadClubSelection,
} from "../../utils/adminHelpers.js";
import {
  formatIstDateTimeReadable,
  getEventStatusMeta,
} from "../../utils/clubHelpers.js";
import { formatIstChipTime, getIstDateParts } from "../../utils/calendarBucketing.js";
import RejectReasonModal from "../../components/admin/RejectReasonModal.jsx";
import ModalDialog from "../../components/common/ModalDialog.jsx";
import VenueClashCalendar from "../../components/common/VenueClashCalendar.jsx";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  RefreshCw,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";

const PAGE_LIMIT = 10;

function AdminKpiCard({ label, value, hint, loading }) {
  return (
    <div className="rounded-2xl border border-line bg-card p-4 sm:p-5 space-y-1.5">
      <div className="text-[11px] font-semibold text-muted">{label}</div>
      {loading ? (
        <div className="h-7 w-16 rounded-lg cv-skeleton animate-pulse" />
      ) : (
        <div className="text-2xl font-black text-ink tabular-nums">{value}</div>
      )}
      {hint && <div className="text-[11px] text-muted leading-tight">{hint}</div>}
    </div>
  );
}

export default function AdminDashboard() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryState = useMemo(() => parseAdminQueueQuery(searchParams), [searchParams]);

  // Summary state
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState(null);

  // Event Queue state
  const [events, setEvents] = useState([]);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: PAGE_LIMIT,
    pages: 1,
  });
  const [queueLoading, setQueueLoading] = useState(true);
  const [queueError, setQueueError] = useState(null);

  // Club leads & clubs state
  const [pendingLeads, setPendingLeads] = useState([]);
  const [clubs, setClubs] = useState([]);
  const [leadsLoading, setLeadsLoading] = useState(true);
  const [leadsError, setLeadsError] = useState(null);
  const [selectedClubByLead, setSelectedClubByLead] = useState({});

  // Venues for calendar
  const [venues, setVenues] = useState([]);
  const [calendarInvalidate, setCalendarInvalidate] = useState({ version: 0, month: null });

  // Global feedback banner & per-row busy maps
  const [banner, setBanner] = useState(null);
  const [busyEventIds, setBusyEventIds] = useState({});
  const [busyLeadIds, setBusyLeadIds] = useState({});

  // Modals
  const [rejectModal, setRejectModal] = useState({
    open: false,
    kind: null, // "event" | "lead"
    target: null,
    busy: false,
    error: null,
  });
  const [approveLeadModal, setApproveLeadModal] = useState({
    open: false,
    lead: null,
    club: null,
    busy: false,
  });

  // Stale-response guards & AbortControllers
  const summaryAbortRef = useRef(null);
  const summaryReqRef = useRef(0);
  const queueAbortRef = useRef(null);
  const queueReqRef = useRef(0);
  const leadsAbortRef = useRef(null);
  const leadsReqRef = useRef(0);
  const venuesAbortRef = useRef(null);

  const updateQueueQuery = useCallback(
    (patch) => {
      const next = {
        status: patch.status ?? queryState.status,
        page: patch.page ?? queryState.page,
      };
      setSearchParams(buildAdminQueueSearchParams(next), { replace: true });
    },
    [queryState.status, queryState.page, setSearchParams]
  );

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

  const loadSummary = useCallback(async ({ silent = false } = {}) => {
    summaryAbortRef.current?.abort();
    const controller = new AbortController();
    summaryAbortRef.current = controller;
    const reqId = ++summaryReqRef.current;

    if (!silent) {
      setSummaryLoading(true);
      setSummaryError(null);
    }

    try {
      const res = await getAdminSummary({ signal: controller.signal });
      if (reqId !== summaryReqRef.current || controller.signal.aborted) return;
      setSummary(res?.data || null);
    } catch (err) {
      if (controller.signal.aborted || reqId !== summaryReqRef.current) return;
      setSummaryError(err?.data?.message || err?.message || "Failed to load admin summary.");
    } finally {
      if (reqId === summaryReqRef.current) setSummaryLoading(false);
    }
  }, []);

  const loadEventQueue = useCallback(
    async ({ silent = false } = {}) => {
      queueAbortRef.current?.abort();
      const controller = new AbortController();
      queueAbortRef.current = controller;
      const reqId = ++queueReqRef.current;

      if (!silent) {
        setQueueLoading(true);
        setQueueError(null);
      }

      try {
        const res = await getAdminEventsQueue(
          { status: queryState.status, page: queryState.page, limit: PAGE_LIMIT },
          { signal: controller.signal }
        );
        if (reqId !== queueReqRef.current || controller.signal.aborted) return;

        const data = res?.data || {};
        const list = Array.isArray(data.events) ? data.events : [];
        const pag = data.pagination || {};
        const maxPages = Math.max(1, Number(pag.pages) || 1);

        if (queryState.page > maxPages) {
          updateQueueQuery({ page: maxPages });
          return;
        }

        setEvents(list);
        setPagination({
          total: pag.total ?? list.length,
          page: pag.page ?? queryState.page,
          limit: pag.limit ?? PAGE_LIMIT,
          pages: maxPages,
        });
      } catch (err) {
        if (controller.signal.aborted || reqId !== queueReqRef.current) return;
        setQueueError(
          err?.data?.message || err?.message || "Failed to load event approval queue."
        );
      } finally {
        if (reqId === queueReqRef.current) setQueueLoading(false);
      }
    },
    [queryState.status, queryState.page, updateQueueQuery]
  );

  const loadLeadsAndClubs = useCallback(async ({ silent = false } = {}) => {
    leadsAbortRef.current?.abort();
    const controller = new AbortController();
    leadsAbortRef.current = controller;
    const reqId = ++leadsReqRef.current;

    if (!silent) {
      setLeadsLoading(true);
      setLeadsError(null);
    }

    try {
      const [leadsRes, clubsRes] = await Promise.all([
        getPendingClubLeads({ signal: controller.signal }),
        getAdminClubs({ signal: controller.signal }),
      ]);
      if (reqId !== leadsReqRef.current || controller.signal.aborted) return;

      const leadsList = Array.isArray(leadsRes?.data) ? leadsRes.data : [];
      const clubsList = Array.isArray(clubsRes?.data?.clubs) ? clubsRes.data.clubs : [];
      setPendingLeads(leadsList);
      setClubs(clubsList);

      // Recompute safe selection map without preserving claimed clubs
      setSelectedClubByLead((prev) => {
        const next = {};
        for (const lead of leadsList) {
          const sel = resolveLeadClubSelection(lead, clubsList);
          const prevVal = prev[lead.id];
          const prevStillAvailable =
            prevVal && sel.unassignedClubs.some((c) => String(c.id || c._id) === String(prevVal));
          next[lead.id] = prevStillAvailable ? String(prevVal) : sel.initialClubId;
        }
        return next;
      });
    } catch (err) {
      if (controller.signal.aborted || reqId !== leadsReqRef.current) return;
      setLeadsError(
        err?.data?.message || err?.message || "Failed to load pending Club Lead requests."
      );
    } finally {
      if (reqId === leadsReqRef.current) setLeadsLoading(false);
    }
  }, []);

  const loadVenues = useCallback(async () => {
    venuesAbortRef.current?.abort();
    const controller = new AbortController();
    venuesAbortRef.current = controller;
    try {
      const res = await getAdminVenues({ signal: controller.signal });
      if (controller.signal.aborted) return;
      setVenues(Array.isArray(res?.data?.venues) ? res.data.venues : []);
    } catch {
      // Non-fatal; calendar still shows all venues without dropdown items
    }
  }, []);

  useEffect(() => {
    loadSummary();
    loadLeadsAndClubs();
    loadVenues();
    return () => {
      summaryAbortRef.current?.abort();
      leadsAbortRef.current?.abort();
      venuesAbortRef.current?.abort();
    };
  }, [loadSummary, loadLeadsAndClubs, loadVenues]);

  useEffect(() => {
    loadEventQueue();
    return () => queueAbortRef.current?.abort();
  }, [loadEventQueue]);

  // Event Approve / Reject handlers
  const handleApproveEvent = async (ev) => {
    const eid = ev?._id || ev?.id;
    if (!eid || busyEventIds[eid]) return;

    setBusyEventIds((prev) => ({ ...prev, [eid]: true }));
    try {
      const res = await approveAdminEvent(eid);
      setBanner({
        tone: "tone-success",
        text: res?.message || `Approved "${ev.title}".`,
      });
      await Promise.all([loadSummary({ silent: true }), loadEventQueue({ silent: true })]);
      bumpCalendarMonth(ev.startTime);
    } catch (err) {
      setBanner({
        tone: "tone-danger",
        text: err?.data?.message || err?.message || "Could not approve event.",
      });
      if (err?.status === 409) {
        await Promise.all([loadSummary({ silent: true }), loadEventQueue({ silent: true })]);
        bumpCalendarMonth(ev.startTime);
      }
    } finally {
      setBusyEventIds((prev) => {
        const next = { ...prev };
        delete next[eid];
        return next;
      });
    }
  };

  const openRejectEventModal = (ev) => {
    setRejectModal({
      open: true,
      kind: "event",
      target: ev,
      busy: false,
      error: null,
    });
  };

  const openRejectLeadModal = (lead) => {
    setRejectModal({
      open: true,
      kind: "lead",
      target: lead,
      busy: false,
      error: null,
    });
  };

  const handleConfirmRejectModal = async (trimmedReason) => {
    const { kind, target, busy } = rejectModal;
    if (!kind || !target || busy) return;

    const id = target._id || target.id;
    setRejectModal((prev) => ({ ...prev, busy: true, error: null }));

    if (kind === "event") {
      setBusyEventIds((prev) => ({ ...prev, [id]: true }));
      try {
        const res = await rejectAdminEvent(id, trimmedReason);
        setRejectModal({ open: false, kind: null, target: null, busy: false, error: null });
        setBanner({
          tone: "tone-success",
          text: res?.message || `Rejected "${target.title}".`,
        });
        await Promise.all([loadSummary({ silent: true }), loadEventQueue({ silent: true })]);
        bumpCalendarMonth(target.startTime);
      } catch (err) {
        const msg = err?.data?.message || err?.message || "Could not reject event.";
        if (err?.status === 409) {
          setRejectModal({ open: false, kind: null, target: null, busy: false, error: null });
          setBanner({ tone: "tone-danger", text: msg });
          await Promise.all([loadSummary({ silent: true }), loadEventQueue({ silent: true })]);
          bumpCalendarMonth(target.startTime);
        } else {
          setRejectModal((prev) => ({ ...prev, busy: false, error: msg }));
        }
      } finally {
        setBusyEventIds((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
      }
      return;
    }

    // kind === "lead"
    setBusyLeadIds((prev) => ({ ...prev, [id]: true }));
    try {
      const res = await rejectClubLead(id, trimmedReason);
      setRejectModal({ open: false, kind: null, target: null, busy: false, error: null });
      setBanner({
        tone: "tone-success",
        text: res?.data?.message || `Rejected Club Lead request from ${target.name}.`,
      });
      await Promise.all([loadSummary({ silent: true }), loadLeadsAndClubs({ silent: true })]);
    } catch (err) {
      const msg = err?.data?.message || err?.message || "Could not reject Club Lead.";
      if (err?.status === 409) {
        setRejectModal({ open: false, kind: null, target: null, busy: false, error: null });
        setBanner({ tone: "tone-danger", text: msg });
        await Promise.all([loadSummary({ silent: true }), loadLeadsAndClubs({ silent: true })]);
      } else {
        setRejectModal((prev) => ({ ...prev, busy: false, error: msg }));
      }
    } finally {
      setBusyLeadIds((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }
  };

  // Club Lead Approve confirmation + execution
  const openApproveLeadConfirm = (lead) => {
    const clubId = selectedClubByLead[lead.id] || "";
    const club = clubs.find((c) => String(c.id || c._id) === String(clubId) && c.leadId === null);
    if (!club) return;
    setApproveLeadModal({ open: true, lead, club, busy: false });
  };

  const handleConfirmApproveLead = async () => {
    const { lead, club, busy } = approveLeadModal;
    if (!lead || !club || busy) return;

    const leadId = lead.id;
    const clubId = club.id || club._id;
    setApproveLeadModal((prev) => ({ ...prev, busy: true }));
    setBusyLeadIds((prev) => ({ ...prev, [leadId]: true }));

    try {
      const res = await approveClubLead(leadId, clubId);
      setApproveLeadModal({ open: false, lead: null, club: null, busy: false });
      setBanner({
        tone: "tone-success",
        text:
          res?.data?.message ||
          `Approved ${lead.name} as Club Lead for ${club.name}.`,
      });
      await Promise.all([loadSummary({ silent: true }), loadLeadsAndClubs({ silent: true })]);
    } catch (err) {
      const msg = err?.data?.message || err?.message || "Could not approve Club Lead.";
      setApproveLeadModal({ open: false, lead: null, club: null, busy: false });
      setBanner({ tone: "tone-danger", text: msg });
      if (err?.status === 409) {
        await Promise.all([loadSummary({ silent: true }), loadLeadsAndClubs({ silent: true })]);
      }
    } finally {
      setBusyLeadIds((prev) => {
        const next = { ...prev };
        delete next[leadId];
        return next;
      });
    }
  };

  const totalPendingApprovals =
    (summary?.pendingEvents ?? 0) + (summary?.pendingClubLeads ?? 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="rounded-3xl border border-line bg-card p-5 sm:p-7 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-muted hover:text-ink font-semibold focus-visible:outline-2 focus-visible:outline-accent rounded-lg"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Back to Home</span>
            </Link>
            <span className="text-muted" aria-hidden="true">
              /
            </span>
            <span className="text-[11px] font-bold uppercase tracking-wider text-accent">
              Faculty Administration Portal
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-ink tracking-tight">
            Admin Governance Console
          </h1>
          <p className="text-xs text-muted max-w-2xl leading-relaxed">
            Review event proposals with venue conflict re-verification, approve Club Lead accounts,
            and monitor campus-wide venue availability.
          </p>
        </div>

        <div className="flex flex-col sm:items-end gap-2 shrink-0">
          <div className="text-xs text-muted sm:text-right">
            <span className="font-bold text-ink">{user?.name || "Faculty Admin"}</span>
            {user?.email ? ` • ${user.email}` : ""}
          </div>
          <Link
            to="/admin/proctors"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-line bg-raised text-ink text-xs font-bold hover:border-accent focus-visible:outline-2 focus-visible:outline-accent"
          >
            <ShieldCheck className="w-4 h-4 text-accent" aria-hidden="true" />
            <span>Manage Proctors</span>
          </Link>
          <Link
            to="/admin/catalog"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-line bg-raised text-ink text-xs font-bold hover:border-accent focus-visible:outline-2 focus-visible:outline-accent"
          >
            <span>Venues &amp; Categories</span>
          </Link>
        </div>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          role="status"
          className={`rounded-2xl border p-3.5 text-xs font-semibold flex items-center justify-between gap-3 ${banner.tone}`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="underline text-[11px] font-bold shrink-0 focus-visible:outline-2 focus-visible:outline-accent"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 4 Summary KPI Cards */}
      {summaryError ? (
        <div
          role="alert"
          className="rounded-2xl border cv-error-state p-4 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 text-xs font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{summaryError}</span>
          </div>
          <button
            type="button"
            onClick={() => loadSummary()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold cv-error-retry focus-visible:outline-2 focus-visible:outline-accent"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      ) : (
        <section
          aria-label="Admin summary metrics"
          data-testid="admin-kpi-grid"
          className="grid grid-cols-2 lg:grid-cols-4 gap-3"
        >
          <AdminKpiCard
            label="Pending approvals"
            value={totalPendingApprovals}
            hint={
              summary
                ? `${summary.pendingEvents ?? 0} events • ${summary.pendingClubLeads ?? 0} leads`
                : "Events + club leads"
            }
            loading={summaryLoading}
          />
          <AdminKpiCard
            label="Approved this month"
            value={summary?.approvedThisMonth ?? 0}
            hint="Current IST month"
            loading={summaryLoading}
          />
          <AdminKpiCard
            label="Upcoming events"
            value={summary?.upcomingEvents ?? 0}
            hint="Approved future schedule"
            loading={summaryLoading}
          />
          <AdminKpiCard
            label="Venues in use"
            value={`${summary?.venuesInUse ?? 0} / ${summary?.activeVenuesTotal ?? 0}`}
            hint={`${summary?.activeVenuesTotal ?? 0} active halls total`}
            loading={summaryLoading}
          />
        </section>
      )}

      {/* Event Approval Queue */}
      <section
        aria-label="Event Approval Queue"
        className="rounded-3xl border border-line bg-card p-5 sm:p-7 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-line">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-accent" aria-hidden="true" />
            <h2 className="text-base font-extrabold text-ink">Event Approval Queue</h2>
            {!queueLoading && (
              <span className="text-[11px] font-semibold text-muted tabular-nums">
                ({pagination.total})
              </span>
            )}
          </div>

          <div
            role="group"
            aria-label="Filter event queue by status"
            className="flex flex-wrap items-center gap-1.5"
          >
            {ADMIN_EVENT_QUEUE_TABS.map((tab) => {
              const active = queryState.status === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => updateQueueQuery({ status: tab.key, page: 1 })}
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

        {queueError ? (
          <div
            role="alert"
            className="rounded-2xl border cv-error-state p-4 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 text-xs font-semibold">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{queueError}</span>
            </div>
            <button
              type="button"
              onClick={() => loadEventQueue()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold cv-error-retry focus-visible:outline-2 focus-visible:outline-accent"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        ) : queueLoading ? (
          <div className="space-y-2.5" aria-busy="true">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-16 rounded-2xl cv-skeleton animate-pulse" />
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="rounded-2xl border cv-empty-state p-8 text-center space-y-1.5">
            <Calendar className="w-6 h-6 text-muted mx-auto" aria-hidden="true" />
            <p className="text-xs font-bold text-ink">No events in this queue view</p>
            <p className="text-[11px] text-muted">
              Switch status filter above or check back when club proposals arrive.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table (>= 640px) */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-line text-[11px] uppercase tracking-wider text-muted">
                    <th className="py-2.5 pr-4 font-bold">Event &amp; Club</th>
                    <th className="py-2.5 pr-4 font-bold">Venue &amp; Schedule (IST)</th>
                    <th className="py-2.5 pr-4 font-bold">Seats</th>
                    <th className="py-2.5 pr-4 font-bold">Checks</th>
                    <th className="py-2.5 text-right font-bold">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {events.map((ev) => {
                    const eid = ev._id || ev.id;
                    const meta = getEventStatusMeta(ev.status);
                    const isPending = ev.status === "pending";
                    const rowBusy = Boolean(busyEventIds[eid]);
                    const hasConflict = Boolean(ev.venueConflict?.conflict);
                    const datePart = getIstDateParts(ev.startTime).dateStr;
                    const timeRange = formatIstChipTime(ev.startTime, ev.endTime);

                    return (
                      <tr key={eid} className="align-top">
                        <td className="py-3.5 pr-4 space-y-1 max-w-xs">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.chipClass}`}
                            >
                              {meta.label}
                            </span>
                            {ev.category && (
                              <span className="text-[11px] font-semibold text-muted">
                                {ev.category}
                              </span>
                            )}
                          </div>
                          <div className="font-bold text-sm text-ink break-words">{ev.title}</div>
                          <div className="text-[11px] text-muted font-semibold">
                            {ev.clubId?.name || "Club"}
                          </div>
                          {ev.status === "rejected" && ev.rejectionReason && (
                            <div className="rounded-xl border tone-danger px-2.5 py-1.5 text-[11px]">
                              <strong>Reason:</strong> {ev.rejectionReason}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 pr-4 space-y-1 text-muted tabular-nums">
                          <div className="font-semibold text-ink">
                            {ev.venueId?.name || "Venue TBA"}
                          </div>
                          <div>
                            {datePart} • {timeRange}
                          </div>
                        </td>

                        <td className="py-3.5 pr-4 font-semibold text-ink tabular-nums">
                          {ev.registeredCount ?? 0}
                          {typeof ev.seatLimit === "number" ? ` / ${ev.seatLimit}` : " (open)"}
                        </td>

                        <td className="py-3.5 pr-4">
                          {hasConflict ? (
                            <div className="inline-flex flex-col gap-0.5 rounded-xl border tone-warning px-2.5 py-1.5 text-[11px]">
                              <span className="inline-flex items-center gap-1 font-bold">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                Venue conflict
                              </span>
                              {ev.venueConflict?.conflictingEvent && (
                                <span className="text-[10px] tabular-nums">
                                  {formatIstChipTime(
                                    ev.venueConflict.conflictingEvent.startTime,
                                    ev.venueConflict.conflictingEvent.endTime
                                  )}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full border tone-success px-2.5 py-0.5 text-[10px] font-bold">
                              No conflict
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 text-right">
                          {isPending ? (
                            <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                              <button
                                type="button"
                                disabled={rowBusy}
                                onClick={() => handleApproveEvent(ev)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-accent text-onaccent text-[11px] font-bold hover:opacity-95 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
                              >
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{rowBusy ? "Working..." : "Approve"}</span>
                              </button>
                              <button
                                type="button"
                                disabled={rowBusy}
                                onClick={() => openRejectEventModal(ev)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border tone-danger text-[11px] font-bold disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
                              >
                                <X className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Reject</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-muted font-semibold">Decided</span>
                          )}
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
                const eid = ev._id || ev.id;
                const meta = getEventStatusMeta(ev.status);
                const isPending = ev.status === "pending";
                const rowBusy = Boolean(busyEventIds[eid]);
                const hasConflict = Boolean(ev.venueConflict?.conflict);
                const datePart = getIstDateParts(ev.startTime).dateStr;
                const timeRange = formatIstChipTime(ev.startTime, ev.endTime);

                return (
                  <article
                    key={eid}
                    className="rounded-2xl border border-line bg-raised p-4 space-y-2.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.chipClass}`}
                      >
                        {meta.label}
                      </span>
                      {hasConflict ? (
                        <span className="inline-flex items-center gap-1 rounded-full border tone-warning px-2 py-0.5 text-[10px] font-bold">
                          <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                          Venue conflict
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full border tone-success px-2 py-0.5 text-[10px] font-bold">
                          Clear
                        </span>
                      )}
                    </div>

                    <div>
                      <h3 className="text-sm font-bold text-ink">{ev.title}</h3>
                      <div className="text-[11px] text-muted font-semibold mt-0.5">
                        {ev.clubId?.name || "Club"} • {ev.venueId?.name || "Venue TBA"}
                      </div>
                      <div className="text-[11px] text-muted tabular-nums mt-0.5">
                        {datePart} • {timeRange} •{" "}
                        {typeof ev.seatLimit === "number"
                          ? `${ev.registeredCount ?? 0} / ${ev.seatLimit} seats`
                          : "Open seats"}
                      </div>
                    </div>

                    {ev.status === "rejected" && ev.rejectionReason && (
                      <div className="rounded-xl border tone-danger px-2.5 py-1.5 text-[11px]">
                        <strong>Reason:</strong> {ev.rejectionReason}
                      </div>
                    )}

                    {isPending && (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={rowBusy}
                          onClick={() => handleApproveEvent(ev)}
                          className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-accent text-onaccent text-[11px] font-bold disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{rowBusy ? "Working..." : "Approve"}</span>
                        </button>
                        <button
                          type="button"
                          disabled={rowBusy}
                          onClick={() => openRejectEventModal(ev)}
                          className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl border tone-danger text-[11px] font-bold disabled:opacity-50"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Reject</span>
                        </button>
                      </div>
                    )}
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
                    onClick={() => updateQueueQuery({ page: pagination.page - 1 })}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-line bg-raised text-ink font-bold disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Previous</span>
                  </button>
                  <button
                    type="button"
                    disabled={pagination.page >= pagination.pages}
                    onClick={() => updateQueueQuery({ page: pagination.page + 1 })}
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

      {/* Club Lead Approvals */}
      <section
        aria-label="Club Lead Approvals"
        className="rounded-3xl border border-line bg-card p-5 sm:p-7 space-y-5"
      >
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-line">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-accent" aria-hidden="true" />
            <h2 className="text-base font-extrabold text-ink">Club Lead Approvals</h2>
            {!leadsLoading && (
              <span className="text-[11px] font-semibold text-muted tabular-nums">
                ({pendingLeads.length})
              </span>
            )}
          </div>
          <span className="text-[11px] text-muted font-semibold">
            Only unassigned clubs available
          </span>
        </div>

        {leadsError ? (
          <div
            role="alert"
            className="rounded-2xl border cv-error-state p-4 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 text-xs font-semibold">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{leadsError}</span>
            </div>
            <button
              type="button"
              onClick={() => loadLeadsAndClubs()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold cv-error-retry focus-visible:outline-2 focus-visible:outline-accent"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        ) : leadsLoading ? (
          <div className="space-y-2.5" aria-busy="true">
            {Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className="h-20 rounded-2xl cv-skeleton animate-pulse" />
            ))}
          </div>
        ) : pendingLeads.length === 0 ? (
          <div className="rounded-2xl border cv-empty-state p-8 text-center space-y-1.5">
            <Users className="w-6 h-6 text-muted mx-auto" aria-hidden="true" />
            <p className="text-xs font-bold text-ink">No pending Club Lead applicants</p>
            <p className="text-[11px] text-muted">
              New coordinator signups awaiting faculty verification will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {pendingLeads.map((lead) => {
              const selection = resolveLeadClubSelection(lead, clubs);
              const selectedClubId = selectedClubByLead[lead.id] || "";
              const rowBusy = Boolean(busyLeadIds[lead.id]);
              const noUnassigned = selection.unassignedClubs.length === 0;

              return (
                <article
                  key={lead.id}
                  data-testid={`pending-lead-${lead.id}`}
                  className="rounded-2xl border border-line bg-raised p-4 space-y-3 text-xs"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <div className="text-sm font-bold text-ink">{lead.name}</div>
                      <div className="text-[11px] text-muted break-all">
                        {lead.email}
                        {lead.rollNo ? ` • ${lead.rollNo}` : ""}
                        {lead.branch ? ` • ${lead.branch}` : ""}
                        {lead.year ? ` • Year ${lead.year}` : ""}
                      </div>
                      {lead.createdAt && (
                        <div className="text-[10px] text-muted">
                          Requested: {formatIstDateTimeReadable(lead.createdAt)}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                      <div className="sm:w-56">
                        <label htmlFor={`lead-club-${lead.id}`} className="sr-only">
                          Assign club for {lead.name}
                        </label>
                        <select
                          id={`lead-club-${lead.id}`}
                          disabled={rowBusy || noUnassigned}
                          value={selectedClubId}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSelectedClubByLead((prev) => ({ ...prev, [lead.id]: val }));
                          }}
                          className="w-full px-3 py-2 rounded-xl border border-line bg-card text-ink text-xs font-semibold disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-accent"
                        >
                          <option value="">
                            {noUnassigned ? "No unassigned clubs" : "Select unassigned club"}
                          </option>
                          {selection.unassignedClubs.map((club) => {
                            const cid = String(club.id || club._id);
                            return (
                              <option key={cid} value={cid}>
                                {club.name}
                              </option>
                            );
                          })}
                        </select>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={rowBusy || !selectedClubId || noUnassigned}
                          onClick={() => openApproveLeadConfirm(lead)}
                          className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 px-3.5 py-2 rounded-xl bg-accent text-onaccent text-[11px] font-bold whitespace-nowrap hover:opacity-95 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{rowBusy ? "Working..." : "Approve and assign"}</span>
                        </button>
                        <button
                          type="button"
                          disabled={rowBusy}
                          onClick={() => openRejectLeadModal(lead)}
                          className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl border tone-danger text-[11px] font-bold disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {selection.requestedClubClaimed && (
                    <div role="status" className="rounded-xl border tone-warning p-3 text-[11px] flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        Requested club <strong>{selection.requestedClubName}</strong> already has an
                        active lead (<strong>{selection.claimedByName}</strong>). Choose another
                        unassigned club before approving.
                      </span>
                    </div>
                  )}

                  {noUnassigned && !selection.requestedClubClaimed && (
                    <div role="status" className="rounded-xl border tone-warning p-3 text-[11px]">
                      All clubs currently have active leads assigned. Free a club lead assignment
                      before approving.
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Admin Venue Calendar (full details with safe Booked fallback) */}
      <VenueClashCalendar
        adminMode
        venues={venues}
        invalidateVersion={calendarInvalidate.version}
        invalidateTargetMonth={calendarInvalidate.month}
      />

      {/* Reject Reason Modal (shared for Events and Club Leads) */}
      <RejectReasonModal
        open={rejectModal.open}
        busy={rejectModal.busy}
        errorMessage={rejectModal.error}
        title={
          rejectModal.kind === "lead" ? "Reject Club Lead Request" : "Reject Event Proposal"
        }
        description={
          rejectModal.kind === "lead"
            ? `Reject Club Lead application for ${rejectModal.target?.name || "applicant"}.`
            : `Reject "${rejectModal.target?.title || "this event"}".`
        }
        confirmLabel={rejectModal.kind === "lead" ? "Reject Applicant" : "Reject Event"}
        onConfirm={handleConfirmRejectModal}
        onClose={() => {
          if (!rejectModal.busy) {
            setRejectModal({ open: false, kind: null, target: null, busy: false, error: null });
          }
        }}
      />

      {/* Club Lead Approve & Assign Confirmation Dialog */}
      <ModalDialog
        open={approveLeadModal.open}
        busy={approveLeadModal.busy}
        onClose={() => {
          if (!approveLeadModal.busy) {
            setApproveLeadModal({ open: false, lead: null, club: null, busy: false });
          }
        }}
        title="Approve and Assign Club Lead?"
        description="Confirm granting active Club Lead privileges."
        footer={
          <>
            <button
              type="button"
              disabled={approveLeadModal.busy}
              onClick={() =>
                setApproveLeadModal({ open: false, lead: null, club: null, busy: false })
              }
              className="px-4 py-2 rounded-xl border border-line bg-card text-ink text-xs font-bold hover:border-accent disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={approveLeadModal.busy}
              onClick={handleConfirmApproveLead}
              className="px-4 py-2 rounded-xl bg-accent text-onaccent text-xs font-bold hover:opacity-95 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
            >
              {approveLeadModal.busy ? "Approving..." : "Confirm Approve & Assign"}
            </button>
          </>
        }
      >
        <div className="rounded-2xl border tone-info p-3.5 text-xs space-y-2 leading-relaxed">
          <p>
            Approve <strong>{approveLeadModal.lead?.name}</strong> (
            {approveLeadModal.lead?.email}) and assign them as the active lead for{" "}
            <strong>{approveLeadModal.club?.name}</strong>?
          </p>
          <p className="text-[11px] text-muted">
            This activates their Club Lead account, grants the Club Lead role permissions for{" "}
            {approveLeadModal.club?.name}, and allows them to create events, scan attendance, and
            propose activity points.
          </p>
        </div>
      </ModalDialog>
    </div>
  );
}
