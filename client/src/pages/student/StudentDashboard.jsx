/**
 * client/src/pages/student/StudentDashboard.jsx
 *
 * Redesigned Student Dashboard (T18, T18c, T18c.1).
 * Answers: "What do I do next, and how am I doing?"
 *
 * Structure:
 * 1. Showcase Monthly Campus Calendar at the very top (full width, rich interaction).
 * 2. Mobile-first single column, 2-column on desktop (7/12 & 5/12).
 *    Left: Next Up Section, Joined Summary, My Registrations, Your Trail.
 *    Right: Points Progress, Certificates, What's Next For You.
 * 3. Strict IST timezone display and accurate real numbers.
 */

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { useMyRegistrations } from "../../hooks/useMyRegistrations.js";
import { api } from "../../api/client.js";
import {
  splitRegistrationsByTime,
  filterSuggestedEvents,
  mergeYourTrail,
} from "../../utils/dashboardLogic.js";
import { isValidMonthParam } from "../../utils/calendarNavigation.js";
import { DASHBOARD_SECTION_ORDER } from "../../utils/dashboardConstants.js";
export { DASHBOARD_SECTION_ORDER };
import NextUpSection from "../../components/student/NextUpSection.jsx";
import JoinedSummarySection from "../../components/student/JoinedSummarySection.jsx";
import PointsProgressSection from "../../components/student/PointsProgressSection.jsx";
import RegistrationsList from "../../components/student/RegistrationsList.jsx";
import MonthCalendar from "../../components/common/MonthCalendar.jsx";
import YourTrailSection from "../../components/student/YourTrailSection.jsx";
import SuggestedEventsSection from "../../components/student/SuggestedEventsSection.jsx";
import CertificatesSection from "../../components/student/CertificatesSection.jsx";
import TicketModal from "../../components/student/TicketModal.jsx";
import EventDetailsModal from "../../components/home/EventDetailsModal.jsx";
import { useCalendarMonth } from "../../hooks/useCalendarMonth.js";
import VerificationBadge from "../../components/proctor/VerificationBadge.jsx";
import { getProfileStatusMeta } from "../../utils/verification.js";
import { SuccessCelebration } from "../../components/common/MotionHelpers.jsx";
import VolunteerApplicationsSection from "../../components/student/VolunteerApplicationsSection.jsx";

// Modular Student Dashboard Sections

export default function StudentDashboard() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const urlMonth = searchParams.get("month");
  const initialMonth = isValidMonthParam(urlMonth) ? urlMonth : undefined;

  // 1. Registrations data from hook (reused, no refetching)
  const {
    registrations,
    registeredIds,
    loading: regsLoading,
    error: regsError,
    refresh: refreshRegs,
    upsertRegistration,
    getRegistration,
  } = useMyRegistrations();

  // 2. Points data state
  const [pointsData, setPointsData] = useState(null);
  const [pointsLoading, setPointsLoading] = useState(true);
  const [pointsError, setPointsError] = useState(null);
  const [volunteerApplications, setVolunteerApplications] = useState([]);
  const [volunteerLoading, setVolunteerLoading] = useState(true);
  const [volunteerError, setVolunteerError] = useState(null);

  // 3. Certificates state
  const [certificates, setCertificates] = useState([]);
  const [certsLoading, setCertsLoading] = useState(true);
  const [certsError, setCertsError] = useState(null);

  // 4. Public events for recommendations
  const [publicEvents, setPublicEvents] = useState([]);

  // 5. Monthly Calendar hook
  const {
    month: calMonth,
    year: calYear,
    monthNum: calMonthNum,
    events: calEvents,
    allVisibleEvents: calAllVisibleEvents,
    animKey: calAnimKey,
    replayAnimation: replayCalAnim,
    truncated: calTruncated,
    loading: calLoading,
    error: calError,
    retry: retryCal,
    nextMonth: nextCalMonth,
    prevMonth: prevCalMonth,
    goToToday: goCalToday,
    canNext: canNextCal,
    canPrev: canPrevCal,
    slideDirection: calSlideDir,
    updateEventSeats: updateCalSeats,
    invalidateMonth: invalidateCalMonth,
  } = useCalendarMonth(initialMonth);

  // Keep URL query param synced with active calendar month
  useEffect(() => {
    if (calMonth && calMonth !== urlMonth) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set("month", calMonth);
          return next;
        },
        { replace: true }
      );
    }
  }, [calMonth, urlMonth, setSearchParams]);

  // Modals state
  const [ticketEvent, setTicketEvent] = useState(null);
  const [selectedEventModal, setSelectedEventModal] = useState(null);
  const [celebration, setCelebration] = useState(null);
  const celebrationTimerRef = useRef(null);

  const triggerCelebration = useCallback((title, subtitle) => {
    if (celebrationTimerRef.current) clearTimeout(celebrationTimerRef.current);
    setCelebration({ id: Date.now(), title, subtitle });
    celebrationTimerRef.current = setTimeout(() => setCelebration(null), 3200);
  }, []);

  useEffect(() => () => {
    if (celebrationTimerRef.current) clearTimeout(celebrationTimerRef.current);
  }, []);

  // Fetch points from /api/me/points
  const fetchPoints = useCallback(async () => {
    setPointsLoading(true);
    setPointsError(null);
    try {
      const res = await api.get("/me/points");
      setPointsData(res?.data ?? null);
    } catch (err) {
      setPointsError(err?.message ?? "Failed to load points");
    } finally {
      setPointsLoading(false);
    }
  }, []);

  const fetchVolunteerApplications = useCallback(async () => {
    setVolunteerLoading(true);
    setVolunteerError(null);
    try {
      const res = await api.get("/me/volunteer-applications");
      setVolunteerApplications(res?.data?.applications || []);
    } catch (err) {
      setVolunteerError(err?.message || "Failed to load volunteer applications");
    } finally {
      setVolunteerLoading(false);
    }
  }, []);

  // Fetch certificates from /api/me/certificates
  const fetchCertificates = useCallback(async () => {
    setCertsLoading(true);
    setCertsError(null);
    try {
      const res = await api.get("/me/certificates?limit=20");
      setCertificates(res?.data?.certificates ?? []);
    } catch (err) {
      setCertsError(err?.message ?? "Failed to load certificates");
    } finally {
      setCertsLoading(false);
    }
  }, []);

  // Fetch public events for "What's Next For You"
  const fetchPublicEvents = useCallback(async () => {
    try {
      const res = await api.get("/public/events?limit=20", { skipAuth: true });
      setPublicEvents(Array.isArray(res?.data?.events) ? res.data.events : []);
    } catch {
      setPublicEvents([]);
    }
  }, []);

  useEffect(() => {
    fetchPoints();
    fetchVolunteerApplications();
    fetchCertificates();
    fetchPublicEvents();
  }, [fetchPoints, fetchVolunteerApplications, fetchCertificates, fetchPublicEvents]);

  // Pure logic calculations
  const now = useMemo(() => new Date(), []);

  const { upcoming, happeningNow, past, registeredCount, attendedCount } = useMemo(() => {
    return splitRegistrationsByTime(registrations, now);
  }, [registrations, now]);

  // Nearest event for Next Up
  const activeNextUp = useMemo(() => {
    if (happeningNow.length > 0) {
      return { ...happeningNow[0], isHappeningNow: true };
    }
    if (upcoming.length > 0) {
      return { ...upcoming[0], isHappeningNow: false };
    }
    return null;
  }, [happeningNow, upcoming]);

  // Suggested events
  const suggestedEvents = useMemo(() => {
    return filterSuggestedEvents(
      publicEvents,
      registeredIds,
      user?.skillsEarned || {},
      now,
      3
    );
  }, [publicEvents, registeredIds, user?.skillsEarned, now]);

  // Your Trail merged history
  const yourTrail = useMemo(() => {
    return mergeYourTrail(pointsData?.ledger || [], registrations);
  }, [pointsData?.ledger, registrations]);

  const profileStatus = pointsData?.profileVerification?.status;
  const profileMeta = profileStatus ? getProfileStatusMeta(profileStatus) : null;
  const profileNote = pointsData?.profileVerification?.note;

  const handleRegistrationCancelled = useCallback(
    (cancelledReg, apiRegistration) => {
      const reg = apiRegistration || (cancelledReg ? { ...cancelledReg, status: "cancelled" } : null);
      if (reg) {
        upsertRegistration(reg);
      }
      refreshRegs();
      fetchPoints();

      // Invalidate calendar month cache for affected event
      const ev = cancelledReg?.eventId || cancelledReg;
      const startTime = ev?.startTime;
      if (startTime) {
        const monthKey = startTime.slice(0, 7);
        invalidateCalMonth(monthKey);
      } else {
        invalidateCalMonth();
      }
    },
    [upsertRegistration, refreshRegs, fetchPoints, invalidateCalMonth]
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      
      {/* 1. Header (Student identity & academic info - no redundant back/signout) */}
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 pb-4 border-b border-line">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-accent">
            Student Portal
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-ink mt-0.5">
            {user?.name || "Student"}
          </h1>
        </div>
        <div className="flex flex-col sm:items-end gap-1.5">
          <div data-testid="student-identity-meta" className="text-xs text-muted font-medium tabular-nums">
            {user?.branch && user?.year && user?.section
              ? `${user.branch} - Year ${user.year} - Sec ${user.section}`
              : user?.branch && `${user.branch} • Year ${user.year}`}
            {user?.rollNo && ` • ${user.rollNo}`}
          </div>
          {profileMeta && (
            <div data-testid="profile-verification-chip" className="flex flex-col sm:items-end gap-1">
              <VerificationBadge label={profileMeta.label} tone={profileMeta.tone} />
              {profileStatus === "needs_correction" && profileNote && (
                <p className="max-w-xs text-[11px] text-rose-700 dark:text-rose-300 sm:text-right">
                  <span className="font-bold">Proctor note:</span> {profileNote}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 2. SHOWCASE: Monthly Campus Calendar (Full Width at Top) */}
      <MonthCalendar
        month={calMonth}
        year={calYear}
        monthNum={calMonthNum}
        events={calEvents}
        allVisibleEvents={calAllVisibleEvents}
        animKey={calAnimKey}
        onReplayAnimation={replayCalAnim}
        truncated={calTruncated}
        loading={calLoading}
        error={calError}
        onRetry={retryCal}
        onNextMonth={nextCalMonth}
        onPrevMonth={prevCalMonth}
        onGoToToday={goCalToday}
        canNext={canNextCal}
        canPrev={canPrevCal}
        slideDirection={calSlideDir}
        registeredIds={registeredIds}
        nextUpEvent={activeNextUp?.eventId}
        onViewTicket={(ev) => setTicketEvent(ev)}
      />

      {/* 3. Section: Next Up (Nearest upcoming or active event) */}
      <div data-testid="section-next-up">
        <NextUpSection
          activeItem={activeNextUp}
          onOpenTicket={(ev) => setTicketEvent(ev)}
        />
      </div>

      {/* 4 & 5. Row: Joined Summary & Points Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <div data-testid="section-joined-summary">
          <JoinedSummarySection
            registeredCount={registeredCount}
            attendedCount={attendedCount}
            loading={regsLoading}
            error={regsError}
            onRetry={refreshRegs}
          />
        </div>
        <div data-testid="section-points-progress">
          <PointsProgressSection
            pointsData={pointsData}
            loading={pointsLoading}
            error={pointsError}
            onRetry={fetchPoints}
          />
        </div>
      </div>

      <VolunteerApplicationsSection applications={volunteerApplications} ledger={pointsData?.ledger || []} loading={volunteerLoading} error={volunteerError} onRetry={fetchVolunteerApplications} />

      {/* 6. Section: My Registrations (Upcoming & Past tabs) */}
      <div data-testid="section-my-registrations">
        <RegistrationsList
          upcoming={upcoming}
          happeningNow={happeningNow}
          past={past}
          loading={regsLoading}
          error={regsError}
          onRetry={refreshRegs}
          onOpenTicket={(ev) => setTicketEvent(ev)}
          onCancelled={handleRegistrationCancelled}
        />
      </div>

      {/* 7. Section: Your Trail (Timeline of attended events & skills; hidden inner if empty) */}
      <div data-testid="section-your-trail">
        <YourTrailSection trail={yourTrail} />
      </div>

      {/* 8 & 9. Row: Suggested Events & Certificates */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <div data-testid="section-suggested-events">
          <SuggestedEventsSection
            suggestedEvents={suggestedEvents}
            onSelectEvent={(ev) => setSelectedEventModal(ev)}
          />
        </div>
        <div data-testid="section-certificates">
          <CertificatesSection
            certificates={certificates}
            loading={certsLoading}
            error={certsError}
            onRetry={fetchCertificates}
          />
        </div>
      </div>

      {/* Ticket Modal */}
      {ticketEvent && (
        <TicketModal event={ticketEvent} onClose={() => setTicketEvent(null)} />
      )}

      {/* Event Details Modal (when opening suggested event or calendar event) */}
      {selectedEventModal && (
        <EventDetailsModal
          event={selectedEventModal}
          onClose={() => setSelectedEventModal(null)}
          registration={getRegistration(selectedEventModal._id || selectedEventModal.id)}
          onRegistered={(eventId, remaining, reg) => {
            if (reg) {
              upsertRegistration(reg);
              if (reg.status === "cancelled") {
                handleRegistrationCancelled(reg, reg);
              } else {
                triggerCelebration("Seat confirmed!", "Your gate QR ticket is ready.");
              }
            }
            if (eventId) updateCalSeats(eventId, remaining);
            fetchPoints();
          }}
          onCancelled={(eventId, remaining, reg) => {
            handleRegistrationCancelled({ _id: eventId, eventId: selectedEventModal }, reg);
          }}
        />
      )}

      <SuccessCelebration celebration={celebration} />

    </div>
  );
}
