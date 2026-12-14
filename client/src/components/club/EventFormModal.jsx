/**
 * client/src/components/club/EventFormModal.jsx
 *
 * Accessible modal for creating or editing a club event.
 * - Enforces exact server updateEvent rules per event status.
 * - Inputs/displays schedule in IST (Asia/Kolkata, +05:30) regardless of device TZ.
 * - Live venue-clash banner via debounced POST /api/events/check-conflict (AbortController + requestId).
 * - Server stays the authority on submit (409/400 rendered inline).
 */

import { useEffect, useMemo, useRef, useState } from "react";
import ModalDialog from "../common/ModalDialog.jsx";
import { checkEventConflict, createClubEvent, updateClubEvent } from "../../api/club.js";
import { EVENT_CATEGORIES } from "../../utils/categories.js";
import { formatIstChipTime } from "../../utils/calendarBucketing.js";
import {
  buildVolunteerRecruitmentPayload,
  fromIstFieldsToIso,
  toIstDateTimeFields,
  validateClubEventForm,
} from "../../utils/clubHelpers.js";
import { AlertTriangle, Info, Loader2 } from "lucide-react";

function buildInitialValues(mode, event, venues) {
  if (mode === "edit" && event) {
    const s = toIstDateTimeFields(event.startTime);
    const e = toIstDateTimeFields(event.endTime);
    const d = toIstDateTimeFields(event.registrationDeadline || event.startTime);
    const volunteerDeadline = toIstDateTimeFields(
      event.volunteerRecruitment?.deadline || event.startTime
    );
    return {
      title: event.title || "",
      description: event.description || "",
      category: event.category || EVENT_CATEGORIES[0],
      venueId:
        (typeof event.venueId === "object" ? event.venueId?._id : event.venueId)?.toString() || "",
      startDate: s.dateStr,
      startTime: s.timeStr,
      endDate: e.dateStr,
      endTime: e.timeStr,
      deadlineDate: d.dateStr,
      deadlineTime: d.timeStr,
      seatLimit: typeof event.seatLimit === "number" ? String(event.seatLimit) : "",
      posterUrl: event.posterUrl || "",
      skillsText: Array.isArray(event.skillsTagged) ? event.skillsTagged.join(", ") : "",
      activityCategoryId: event.activityCategorySnapshot?.categoryId?.toString() || "",
      activityOptionKey: event.activityCategorySnapshot?.defaultOptionKey || "",
      volunteerEnabled: Boolean(event.volunteerRecruitment?.enabled),
      volunteerRequired: String(event.volunteerRecruitment?.required ?? 0),
      volunteerRolesText: Array.isArray(event.volunteerRecruitment?.roles)
        ? event.volunteerRecruitment.roles.join(", ")
        : "",
      volunteerDeadlineDate: volunteerDeadline.dateStr,
      volunteerDeadlineTime: volunteerDeadline.timeStr,
    };
  }

  const tomorrow = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
  const { dateStr: defaultDate } = toIstDateTimeFields(tomorrow);
  const firstVenueId = venues[0]?._id?.toString() || venues[0]?.id?.toString() || "";

  return {
    title: "",
    description: "",
    category: EVENT_CATEGORIES[0],
    venueId: firstVenueId,
    startDate: defaultDate,
    startTime: "10:00",
    endDate: defaultDate,
    endTime: "12:00",
    deadlineDate: defaultDate,
    deadlineTime: "09:00",
    seatLimit: "",
    posterUrl: "",
    skillsText: "",
    activityCategoryId: "",
    activityOptionKey: "",
    volunteerEnabled: false,
    volunteerRequired: "0",
    volunteerRolesText: "",
    volunteerDeadlineDate: defaultDate,
    volunteerDeadlineTime: "09:00",
  };
}

export default function EventFormModal({
  open,
  mode = "create",
  event = null,
  venues = [],
  categories = [],
  onClose,
  onSaved,
}) {
  const [values, setValues] = useState(() => buildInitialValues(mode, event, venues));
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  const [conflictState, setConflictState] = useState({
    checking: false,
    conflict: false,
    conflictingEvent: null,
    error: null,
  });

  const conflictAbortRef = useRef(null);
  const conflictReqIdRef = useRef(0);

  const isEdit = mode === "edit";
  const eventStatus = event?.status || "pending";
  const isApprovedEdit = isEdit && eventStatus === "approved";
  const isRejectedEdit = isEdit && eventStatus === "rejected";
  const eventId = event?._id || event?.id || null;

  useEffect(() => {
    if (open) {
      setValues(buildInitialValues(mode, event, venues));
      setSubmitError(null);
      setConflictState({ checking: false, conflict: false, conflictingEvent: null, error: null });
    } else {
      conflictAbortRef.current?.abort();
    }
  }, [open, mode, event, venues]);

  // Selected activity category for option selection
  const selectedActCategory = useMemo(
    () =>
      categories.find(
        (c) => (c._id || c.id)?.toString() === String(values.activityCategoryId)
      ) || null,
    [categories, values.activityCategoryId]
  );
  const activityOptions = isApprovedEdit
    ? event?.activityCategorySnapshot?.options || []
    : selectedActCategory?.options || [];
  const hasVolunteerOption = activityOptions.some(
    (option) => option.optionKey === "EVENT_VOLUNTEER"
  );

  // Live venue clash detection (skipped when venue/time locked on approved edit)
  useEffect(() => {
    if (!open || isApprovedEdit) return undefined;

    const startIso = fromIstFieldsToIso(values.startDate, values.startTime);
    const endIso = fromIstFieldsToIso(values.endDate, values.endTime);

    if (!values.venueId || !startIso || !endIso) {
      setConflictState({ checking: false, conflict: false, conflictingEvent: null, error: null });
      return undefined;
    }

    if (new Date(endIso).getTime() <= new Date(startIso).getTime()) {
      setConflictState({ checking: false, conflict: false, conflictingEvent: null, error: null });
      return undefined;
    }

    const reqId = ++conflictReqIdRef.current;
    const timer = setTimeout(async () => {
      conflictAbortRef.current?.abort();
      const controller = new AbortController();
      conflictAbortRef.current = controller;

      setConflictState((prev) => ({ ...prev, checking: true, error: null }));
      try {
        const body = {
          venueId: values.venueId,
          startTime: startIso,
          endTime: endIso,
        };
        if (isEdit && eventId) body.excludeEventId = String(eventId);

        const res = await checkEventConflict(body, { signal: controller.signal });
        if (reqId !== conflictReqIdRef.current || controller.signal.aborted) return;

        setConflictState({
          checking: false,
          conflict: Boolean(res?.data?.conflict),
          conflictingEvent: res?.data?.conflictingEvent || null,
          error: null,
        });
      } catch {
        if (controller.signal.aborted || reqId !== conflictReqIdRef.current) return;
        setConflictState({
          checking: false,
          conflict: false,
          conflictingEvent: null,
          error: null,
        });
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      conflictAbortRef.current?.abort();
    };
  }, [
    open,
    isApprovedEdit,
    isEdit,
    eventId,
    values.venueId,
    values.startDate,
    values.startTime,
    values.endDate,
    values.endTime,
  ]);

  const handleField = (name, value) => {
    setValues((prev) => ({ ...prev, [name]: value }));
  };

  const handleActivityCategoryChange = (catId) => {
    const matched = categories.find((c) => (c._id || c.id)?.toString() === catId);
    const defaultOpt = matched?.options?.[0]?.optionKey || "";
    setValues((prev) => ({
      ...prev,
      activityCategoryId: catId,
      activityOptionKey: catId ? defaultOpt : "",
      volunteerEnabled: catId && matched?.options?.some(
        (option) => option.optionKey === "EVENT_VOLUNTEER"
      ) ? prev.volunteerEnabled : false,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    const validation = validateClubEventForm(values, {
      mode,
      status: eventStatus,
      venues,
    });
    if (!validation.valid) {
      setSubmitError(validation.error);
      return;
    }

    const volunteerRecruitment = buildVolunteerRecruitmentPayload(values, {
      hasVolunteerOption,
    });
    if (!volunteerRecruitment.valid) {
      setSubmitError(volunteerRecruitment.error);
      return;
    }
    validation.payload.volunteerRecruitment = volunteerRecruitment.payload;

    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = isEdit
        ? await updateClubEvent(eventId, validation.payload)
        : await createClubEvent(validation.payload);
      onSaved?.(res?.data?.event || null, values);
      onClose?.();
    } catch (err) {
      setSubmitError(err?.data?.message || err?.message || "Failed to save event.");
    } finally {
      setSubmitting(false);
    }
  };

  const formId = "club-event-form";

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      busy={submitting}
      sizeClass="max-w-2xl"
      title={isEdit ? `Edit Event (${eventStatus})` : "Create New Event"}
      description={
        isEdit
          ? "All dates and times use IST (Asia/Kolkata, UTC+05:30)."
          : "New events enter Admin approval queue as Pending. Schedule uses IST (UTC+05:30)."
      }
      footer={
        <>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-line bg-card text-ink text-xs font-bold hover:border-accent disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
          >
            Cancel
          </button>
          <button
            type="submit"
            form={formId}
            disabled={submitting}
            className="px-5 py-2 rounded-xl bg-accent text-onaccent text-xs font-bold hover:opacity-95 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent inline-flex items-center gap-1.5"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
            <span>
              {submitting
                ? isEdit
                  ? "Saving..."
                  : "Creating..."
                : isEdit
                ? "Save Changes"
                : "Submit Proposal"}
            </span>
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        {isApprovedEdit && (
          <div className="rounded-xl border tone-info p-3 text-xs flex items-start gap-2">
            <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              This event is <strong>Approved</strong>. Venue, schedule times, registration
              deadline, and activity points category are locked by server rules. Cancel and recreate
              the event to change those fields.
            </span>
          </div>
        )}

        {isRejectedEdit && (
          <div className="rounded-xl border tone-warning p-3 text-xs flex items-start gap-2">
            <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Editing a <strong>Rejected</strong> event updates its saved details; its status
              remains Rejected under current server rules.
            </span>
          </div>
        )}

        {/* Title & Category */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label htmlFor="ev-title" className="block text-[11px] font-semibold text-ink mb-1">
              Event title
            </label>
            <input
              id="ev-title"
              type="text"
              maxLength={100}
              disabled={submitting}
              value={values.title}
              onChange={(e) => handleField("title", e.target.value)}
              placeholder="Cloud Native Workshop"
              className="w-full px-3 py-2 rounded-xl border border-line bg-card text-xs text-ink focus-visible:outline-2 focus-visible:outline-accent"
            />
          </div>

          <div>
            <label htmlFor="ev-category" className="block text-[11px] font-semibold text-ink mb-1">
              Category
            </label>
            <select
              id="ev-category"
              disabled={submitting}
              value={values.category}
              onChange={(e) => handleField("category", e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-line bg-card text-xs text-ink focus-visible:outline-2 focus-visible:outline-accent"
            >
              {EVENT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Venue & Seat limit */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label htmlFor="ev-venue" className="block text-[11px] font-semibold text-ink mb-1">
              Venue {isApprovedEdit && <span className="text-muted">(Locked)</span>}
            </label>
            <select
              id="ev-venue"
              disabled={submitting || isApprovedEdit}
              value={values.venueId}
              onChange={(e) => handleField("venueId", e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-line bg-card text-xs text-ink disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-accent"
            >
              <option value="">Select venue</option>
              {venues.map((v) => {
                const vid = (v._id || v.id)?.toString();
                return (
                  <option key={vid} value={vid}>
                    {v.name} (max {v.capacity})
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label htmlFor="ev-seats" className="block text-[11px] font-semibold text-ink mb-1">
              Seat limit (optional)
            </label>
            <input
              id="ev-seats"
              type="number"
              min={1}
              step={1}
              disabled={submitting}
              value={values.seatLimit}
              onChange={(e) => handleField("seatLimit", e.target.value)}
              placeholder="Open"
              className="w-full px-3 py-2 rounded-xl border border-line bg-card text-xs text-ink tabular-nums focus-visible:outline-2 focus-visible:outline-accent"
            />
          </div>
        </div>

        {/* IST Schedule */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-2xl border border-line bg-card p-3 space-y-2">
            <div className="text-[11px] font-bold text-ink">
              Start (IST) {isApprovedEdit && <span className="text-muted">(Locked)</span>}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="ev-start-date" className="sr-only">
                  Start date (IST)
                </label>
                <input
                  id="ev-start-date"
                  type="date"
                  disabled={submitting || isApprovedEdit}
                  value={values.startDate}
                  onChange={(e) => handleField("startDate", e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-raised text-xs text-ink disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-accent"
                />
              </div>
              <div>
                <label htmlFor="ev-start-time" className="sr-only">
                  Start time (IST)
                </label>
                <input
                  id="ev-start-time"
                  type="time"
                  disabled={submitting || isApprovedEdit}
                  value={values.startTime}
                  onChange={(e) => handleField("startTime", e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-raised text-xs text-ink disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-accent"
                />
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-line bg-card p-3 space-y-2">
            <div className="text-[11px] font-bold text-ink">
              End (IST) {isApprovedEdit && <span className="text-muted">(Locked)</span>}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="ev-end-date" className="sr-only">
                  End date (IST)
                </label>
                <input
                  id="ev-end-date"
                  type="date"
                  disabled={submitting || isApprovedEdit}
                  value={values.endDate}
                  onChange={(e) => handleField("endDate", e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-raised text-xs text-ink disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-accent"
                />
              </div>
              <div>
                <label htmlFor="ev-end-time" className="sr-only">
                  End time (IST)
                </label>
                <input
                  id="ev-end-time"
                  type="time"
                  disabled={submitting || isApprovedEdit}
                  value={values.endTime}
                  onChange={(e) => handleField("endTime", e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-raised text-xs text-ink disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-accent"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Live Venue Clash Banner */}
        {!isApprovedEdit && conflictState.checking && (
          <div className="text-[11px] text-muted flex items-center gap-1.5">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" aria-hidden="true" />
            <span>Checking venue availability...</span>
          </div>
        )}
        {!isApprovedEdit && conflictState.conflict && (
          <div
            role="status"
            data-testid="live-clash-warning"
            className="rounded-xl border tone-warning p-3 text-xs flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <span className="font-bold">Venue clash warning:</span> This hall has an overlapping
              booking (
              {conflictState.conflictingEvent
                ? formatIstChipTime(
                    conflictState.conflictingEvent.startTime,
                    conflictState.conflictingEvent.endTime
                  )
                : "same slot"}
              ). The server will reject overlapping bookings on submit.
            </div>
          </div>
        )}

        {/* Registration Deadline (create only; read-only in edit per server updateEvent) */}
        <div className="rounded-2xl border border-line bg-card p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-ink">
              Registration Deadline (IST)
            </span>
            {isEdit && (
              <span className="text-[10px] text-muted">
                Read-only after creation (server updateEvent ignores deadline changes)
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2 max-w-xs">
            <input
              id="ev-deadline-date"
              aria-label="Registration deadline date (IST)"
              type="date"
              disabled={submitting || isEdit}
              value={values.deadlineDate}
              onChange={(e) => handleField("deadlineDate", e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-raised text-xs text-ink disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-accent"
            />
            <input
              id="ev-deadline-time"
              aria-label="Registration deadline time (IST)"
              type="time"
              disabled={submitting || isEdit}
              value={values.deadlineTime}
              onChange={(e) => handleField("deadlineTime", e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-raised text-xs text-ink disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-accent"
            />
          </div>
        </div>

        {/* Description */}
        <div>
          <label htmlFor="ev-desc" className="block text-[11px] font-semibold text-ink mb-1">
            Description
          </label>
          <textarea
            id="ev-desc"
            rows={3}
            maxLength={2000}
            disabled={submitting}
            value={values.description}
            onChange={(e) => handleField("description", e.target.value)}
            placeholder="Agenda, prerequisites, and key takeaways..."
            className="w-full px-3 py-2 rounded-xl border border-line bg-card text-xs text-ink focus-visible:outline-2 focus-visible:outline-accent"
          />
        </div>

        {/* Activity Category & Role Option */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="ev-act-cat" className="block text-[11px] font-semibold text-ink mb-1">
              Activity Points Category {isApprovedEdit && <span className="text-muted">(Locked)</span>}
            </label>
            <select
              id="ev-act-cat"
              disabled={submitting || isApprovedEdit}
              value={values.activityCategoryId}
              onChange={(e) => handleActivityCategoryChange(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-line bg-card text-xs text-ink disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-accent"
            >
              <option value="">None (No activity points)</option>
              {categories.map((cat) => {
                const cid = (cat._id || cat.id)?.toString();
                return (
                  <option key={cid} value={cid}>
                    {cat.name} (max {cat.maxPointsPerCategory} pts)
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label htmlFor="ev-act-opt" className="block text-[11px] font-semibold text-ink mb-1">
              Default Points Role
            </label>
            <select
              id="ev-act-opt"
              disabled={submitting || isApprovedEdit || !values.activityCategoryId}
              value={values.activityOptionKey}
              onChange={(e) => handleField("activityOptionKey", e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-line bg-card text-xs text-ink disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-accent"
            >
              <option value="">Select role</option>
              {(selectedActCategory?.options || []).map((opt) => (
                <option key={opt.optionKey} value={opt.optionKey}>
                  {opt.name} ({opt.points} pts)
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Volunteer recruitment */}
        <section
          aria-labelledby="ev-volunteer-heading"
          className="rounded-2xl border border-line bg-card p-4 space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div className="min-w-0">
              <h3 id="ev-volunteer-heading" className="text-sm font-bold text-ink">
                Volunteer recruitment
              </h3>
              <p className="text-[11px] text-muted mt-1">
                Set volunteer roles and an application deadline for this event.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-ink shrink-0">
              <input
                id="ev-volunteer-enabled"
                type="checkbox"
                checked={values.volunteerEnabled}
                disabled={submitting || !hasVolunteerOption}
                onChange={(e) => handleField("volunteerEnabled", e.target.checked)}
                className="h-4 w-4 rounded border-line text-accent focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60"
              />
              Enable recruitment
            </label>
          </div>

          {!hasVolunteerOption && (
            <p role="status" className="rounded-xl border tone-info p-3 text-[11px]">
              Choose an activity category with an EVENT_VOLUNTEER option to enable volunteer
              recruitment.
            </p>
          )}

          <fieldset
            disabled={submitting || !hasVolunteerOption}
            className="grid grid-cols-1 sm:grid-cols-2 gap-3 disabled:opacity-60"
          >
            <div>
              <label htmlFor="ev-volunteer-required" className="block text-[11px] font-semibold text-ink mb-1">
                Volunteer slots
              </label>
              <input
                id="ev-volunteer-required"
                type="number"
                min={0}
                max={500}
                step={1}
                value={values.volunteerRequired}
                onChange={(e) => handleField("volunteerRequired", e.target.value)}
                className="w-full min-w-0 px-3 py-2 rounded-xl border border-line bg-raised text-xs text-ink tabular-nums focus-visible:outline-2 focus-visible:outline-accent"
              />
            </div>
            <div>
              <label htmlFor="ev-volunteer-roles" className="block text-[11px] font-semibold text-ink mb-1">
                Volunteer roles (comma separated)
              </label>
              <input
                id="ev-volunteer-roles"
                type="text"
                maxLength={1600}
                value={values.volunteerRolesText}
                onChange={(e) => handleField("volunteerRolesText", e.target.value)}
                placeholder="Setup, Registration desk"
                className="w-full min-w-0 px-3 py-2 rounded-xl border border-line bg-raised text-xs text-ink focus-visible:outline-2 focus-visible:outline-accent"
              />
            </div>
            <div className="sm:col-span-2">
              <span className="block text-[11px] font-semibold text-ink mb-1">
                Volunteer application deadline (IST)
              </span>
              <div className="grid grid-cols-2 gap-2 max-w-sm">
                <input
                  id="ev-volunteer-deadline-date"
                  aria-label="Volunteer application deadline date (IST)"
                  type="date"
                  value={values.volunteerDeadlineDate}
                  onChange={(e) => handleField("volunteerDeadlineDate", e.target.value)}
                  className="w-full min-w-0 px-2.5 py-1.5 rounded-lg border border-line bg-raised text-xs text-ink focus-visible:outline-2 focus-visible:outline-accent"
                />
                <input
                  id="ev-volunteer-deadline-time"
                  aria-label="Volunteer application deadline time (IST)"
                  type="time"
                  value={values.volunteerDeadlineTime}
                  onChange={(e) => handleField("volunteerDeadlineTime", e.target.value)}
                  className="w-full min-w-0 px-2.5 py-1.5 rounded-lg border border-line bg-raised text-xs text-ink focus-visible:outline-2 focus-visible:outline-accent"
                />
              </div>
            </div>
          </fieldset>
        </section>

        {/* Skills & Poster */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="ev-skills" className="block text-[11px] font-semibold text-ink mb-1">
              Skills tagged (comma separated)
            </label>
            <input
              id="ev-skills"
              type="text"
              disabled={submitting}
              value={values.skillsText}
              onChange={(e) => handleField("skillsText", e.target.value)}
              placeholder="React, Docker, System Design"
              className="w-full px-3 py-2 rounded-xl border border-line bg-card text-xs text-ink focus-visible:outline-2 focus-visible:outline-accent"
            />
          </div>

          <div>
            <label htmlFor="ev-poster" className="block text-[11px] font-semibold text-ink mb-1">
              Poster URL (https:// optional)
            </label>
            <input
              id="ev-poster"
              type="url"
              disabled={submitting}
              value={values.posterUrl}
              onChange={(e) => handleField("posterUrl", e.target.value)}
              placeholder="https://example.com/poster.jpg"
              className="w-full px-3 py-2 rounded-xl border border-line bg-card text-xs text-ink focus-visible:outline-2 focus-visible:outline-accent"
            />
          </div>
        </div>

        {submitError && (
          <div role="alert" className="rounded-xl border tone-danger p-3 text-xs font-semibold">
            {submitError}
          </div>
        )}
      </form>
    </ModalDialog>
  );
}
