/**
 * client/src/pages/student/StudentDashboard.jsx
 *
 * Redesigned Student Dashboard (T18).
 * Answers: "What do I do next, and how am I doing?"
 *
 * Structure:
 * 1. Mobile-first single column, 2-column on desktop (7/12 & 5/12).
 * 2. Next Up Section at the very top (nearest active/upcoming event + countdown + ticket button).
 * 3. Joined Summary (Registered + Attended counts).
 * 4. Activity Points Progress (Total vs 100/75, College vs NGO split, 20-pt cap notice).
 * 5. My Registrations (Compact tabbed list: Upcoming / Past).
 * 6. Your Trail (Attended timeline with points & skills; hidden if 0).
 * 7. Certificates (Verifiable credentials; hidden if 0).
 * 8. What's Next For You (Smart recommendations from public events).
 *
 * Rules:
 * - No redundant Back to Home or Sign Out buttons (navbar already has them).
 * - No big hero banner, no fake stats.
 * - Every section manages its loading/error/empty states.
 * - Strict IST timezone display.
 */

import { useState, useEffect, useCallback, useMemo } from "react";
import { useAuth } from "../../context/AuthContext.jsx";
import { useMyRegistrations } from "../../hooks/useMyRegistrations.js";
import { api } from "../../api/client.js";
import {
  splitRegistrationsByTime,
  filterSuggestedEvents,
  mergeYourTrail,
} from "../../utils/dashboardLogic.js";

// Modular Student Dashboard Sections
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

export default function StudentDashboard() {
  const { user } = useAuth();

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
  } = useCalendarMonth();

  // Modals state
  const [ticketEvent, setTicketEvent] = useState(null);
  const [selectedEventModal, setSelectedEventModal] = useState(null);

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
      // Non-critical; fallback to empty list
      setPublicEvents([]);
    }
  }, []);

  useEffect(() => {
    fetchPoints();
    fetchCertificates();
    fetchPublicEvents();
  }, [fetchPoints, fetchCertificates, fetchPublicEvents]);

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
        <div className="text-xs text-muted font-medium tabular-nums">
          {user?.branch && `${user.branch} • Year ${user.year}`}
          {user?.rollNo && ` • ${user.rollNo}`}
        </div>
      </div>

      {/* 2. NEXT UP (Highest priority: nearest upcoming or active event) */}
      <NextUpSection
        activeItem={activeNextUp}
        onOpenTicket={(ev) => setTicketEvent(ev)}
      />

      {/* 3. Main Dashboard Responsive Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Main Column (Desktop 7 cols, Mobile single column) */}
        <div className="lg:col-span-7 space-y-6">
          
          {/* Section 2: Joined Summary (Real metrics) */}
          <JoinedSummarySection
            registeredCount={registeredCount}
            attendedCount={attendedCount}
            loading={regsLoading}
            error={regsError}
            onRetry={refreshRegs}
          />

          {/* Section 4: My Registrations (Upcoming & Past tabs) */}
          <RegistrationsList
            upcoming={upcoming}
            happeningNow={happeningNow}
            past={past}
            loading={regsLoading}
            error={regsError}
            onRetry={refreshRegs}
            onOpenTicket={(ev) => setTicketEvent(ev)}
          />

          {/* Monthly Campus Calendar (T18c) */}
          <MonthCalendar
            month={calMonth}
            year={calYear}
            monthNum={calMonthNum}
            events={calEvents}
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
            onViewDetails={(ev) => setSelectedEventModal(ev)}
            onViewTicket={(ev) => setTicketEvent(ev)}
          />

          {/* Section 5: Your Trail (Timeline of attended events & skills; hidden if empty) */}
          <YourTrailSection trail={yourTrail} />

        </div>

        {/* Sidebar Column (Desktop 5 cols, Mobile single column) */}
        <div className="lg:col-span-5 space-y-6">
          
          {/* Section 3: Points Progress (Target, Groups 60/40, Category Caps) */}
          <PointsProgressSection
            pointsData={pointsData}
            loading={pointsLoading}
            error={pointsError}
            onRetry={fetchPoints}
          />

          {/* Section 7: Certificates (Hidden if 0) */}
          <CertificatesSection
            certificates={certificates}
            loading={certsLoading}
            error={certsError}
            onRetry={fetchCertificates}
          />

          {/* Section 6: What's Next For You (Smart recommendations) */}
          <SuggestedEventsSection
            suggestedEvents={suggestedEvents}
            onSelectEvent={(ev) => setSelectedEventModal(ev)}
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
            if (reg) upsertRegistration(reg);
            if (eventId) updateCalSeats(eventId, remaining);
            fetchPoints();
          }}
        />
      )}

    </div>
  );
}
