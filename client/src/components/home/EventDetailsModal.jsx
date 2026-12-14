import { useEffect, useRef, useState, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { SAMPLE_SAMPLE_QUERIES } from "../../mock/sampleData.js";
import { getCategoryChipClass } from "../../utils/categories.js";
import { formatEventSchedule } from "../../utils/dateFormatter.js";
import { getRegisterState, REGISTER_STATE, REGISTER_LABELS } from "../../utils/registerState.js";
import { registerForEvent, cancelRegistration, getEventQr } from "../../api/registrations.js";
import { mapRegistrationError } from "../../utils/registrationErrors.js";
import { api } from "../../api/client.js";
import { getVolunteerSlotsAvailable, getVolunteerStatusLabel, mapVolunteerError } from "../../utils/volunteerHelpers.js";
import TicketModal from "../student/TicketModal.jsx";
import AddToCalendar from "../common/AddToCalendar.jsx";
import CancelConfirmDialog from "../common/CancelConfirmDialog.jsx";
import {
  Calendar, MapPin, Users, Award, X, MessageSquare,
  ArrowRight, ShieldCheck, Loader2, CheckCircle2, AlertCircle,
} from "lucide-react";

export default function EventDetailsModal({ event, onClose, registration, onRegistered, onCancelled }) {
  const modalRef = useRef(null);
  const [posterFailed, setPosterFailed] = useState(false);
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Local mutable seats (updated optimistically after register)
  const [localSeatsLeft, setLocalSeatsLeft] = useState(
    typeof event?.seatsLeft === "number" ? event.seatsLeft : null
  );

  // Keep local seats in sync when the event prop changes (e.g. parent updates grid card)
  useEffect(() => {
    setLocalSeatsLeft(typeof event?.seatsLeft === "number" ? event.seatsLeft : null);
  }, [event?.seatsLeft]);

  // Merge event with local seats for state derivation
  const eventWithLocalSeats = localSeatsLeft !== null
    ? { ...event, seatsLeft: localSeatsLeft }
    : event;

  const isStudent = isAuthenticated && user?.role === "student";
  const isGuest = !isAuthenticated;
  const eventId = event?._id ?? event?.id;

  // --- Registration state machine ---
  // regStatus: "idle" | "registering" | "registered" | "error"
  const [regStatus, setRegStatus] = useState(() =>
    registration ? "registered" : "idle"
  );
  const [regError, setRegError] = useState(null);
  const [isLimitReached, setIsLimitReached] = useState(false);
  const [retryCountdown, setRetryCountdown] = useState(0);
  const isRegisteringRef = useRef(false); // double-click guard (ref, not state)

  // Cancel registration state & double-click guard
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelError, setCancelError] = useState(null);
  const isCancellingRef = useRef(false);

  // Ticket modal
  const [showTicket, setShowTicket] = useState(false);
  const [volunteerApplication, setVolunteerApplication] = useState(null);
  const [volunteerRole, setVolunteerRole] = useState("");
  const [volunteerBusy, setVolunteerBusy] = useState(false);
  const [volunteerError, setVolunteerError] = useState(null);
  const [volunteerLoading, setVolunteerLoading] = useState(false);

  // Sync regStatus when registration prop changes (e.g. parent loaded it after mount)
  useEffect(() => {
    if (registration && regStatus === "idle") setRegStatus("registered");
  }, [registration, regStatus]);

  const volunteerAvailability = getVolunteerSlotsAvailable(event?.volunteerRecruitment);
  const volunteerOpen = Boolean(event?.volunteerRecruitment?.enabled && volunteerAvailability.reason !== "closed");

  useEffect(() => {
    setVolunteerApplication(null);
    setVolunteerRole(event?.volunteerRecruitment?.roles?.[0] || "Volunteer");
    setVolunteerError(null);
    if (!isStudent || !volunteerOpen || !eventId) return;
    let active = true;
    setVolunteerLoading(true);
    api.get("/me/volunteer-applications")
      .then((response) => {
        if (!active) return;
        const found = response?.data?.applications?.find((item) => String(item.eventId?._id || item.eventId) === String(eventId));
        setVolunteerApplication(found || null);
      })
      .catch(() => { if (active) setVolunteerError("Couldn’t load your application status."); })
      .finally(() => { if (active) setVolunteerLoading(false); });
    return () => { active = false; };
  }, [eventId, isStudent, volunteerOpen, event?.volunteerRecruitment?.roles]);

  const handleVolunteerApply = async () => {
    if (!isAuthenticated) {
      navigate(eventId ? `/login?event=${encodeURIComponent(eventId)}` : "/login", { state: { from: location } });
      return;
    }
    if (!isStudent || volunteerBusy || volunteerApplication || !volunteerAvailability.open) return;
    setVolunteerBusy(true);
    setVolunteerError(null);
    try {
      const result = await api.post(`/events/${eventId}/volunteer-applications`, { role: volunteerRole });
      setVolunteerApplication(result?.data?.application || { role: volunteerRole, status: "pending" });
    } catch (error) {
      setVolunteerError(mapVolunteerError(error));
      if (error?.data?.code === "VOLUNTEER_SLOTS_FULL_OR_CLOSED") {
        setVolunteerApplication({ status: "full", role: volunteerRole });
      }
    } finally { setVolunteerBusy(false); }
  };

  // 429 countdown — clear on unmount (spec item 7)
  useEffect(() => {
    if (retryCountdown <= 0) return;
    const timer = setInterval(() => {
      setRetryCountdown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [retryCountdown]);

  // Escape key + focus trap
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === "Escape") { onClose(); return; }
      if (e.key === "Tab" && modalRef.current) {
        const focusables = modalRef.current.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault(); last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault(); first?.focus();
        }
      }
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    const closeBtn = modalRef.current?.querySelector("button");
    if (closeBtn) closeBtn.focus();
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  // Handle register click
  const handleRegister = useCallback(async () => {
    if (isRegisteringRef.current || !eventId) return; // double-click guard
    isRegisteringRef.current = true;
    setRegStatus("registering");
    setRegError(null);
    setIsLimitReached(false);

    try {
      const res = await registerForEvent(eventId);
      const reg = res?.data?.registration;
      const remaining = res?.data?.remainingSeats;

      if (typeof remaining === "number") {
        setLocalSeatsLeft(remaining);
        onRegistered?.(eventId, remaining); // update grid card
      }
      setRegStatus("registered");
      if (reg) onRegistered?.(eventId, remaining, reg);
    } catch (err) {
      const mapped = mapRegistrationError(err);

      if (mapped.isLimitReached) {
        setRegStatus("idle");
        setRegError(mapped.message);
        setIsLimitReached(true);
      } else if (mapped.isRateLimited) {
        const cooldown = mapped.retryAfter || (() => {
          const parsed = parseInt(err?.retryAfter, 10);
          return !isNaN(parsed) && parsed > 0 ? parsed : 60;
        })();
        setRetryCountdown(cooldown);
        setRegStatus("idle");
        setRegError(null);
      } else if (err?.status === 401) {
        // Preserve ?event= when 401 sends the student to login (spec item 7)
        navigate(`/login?event=${encodeURIComponent(eventId)}`);
      } else if (err?.status === 409) {
        // Disambiguate: already registered vs event full
        // spec item 2: confirm via getEventQr
        try {
          await getEventQr(eventId);
          // QR exists → already registered
          setRegStatus("registered");
          onRegistered?.(eventId, null, null);
        } catch (qrErr) {
          if (qrErr?.status === 404) {
            // No QR → event is full
            setRegStatus("idle");
            setRegError("This event is now full.");
            setLocalSeatsLeft(0);
            onRegistered?.(eventId, 0, null);
          } else {
            setRegStatus("idle");
            setRegError(err?.message ?? "Registration failed. Please try again.");
          }
        }
      } else {
        setRegStatus("idle");
        setRegError(err?.message ?? "Registration failed. Please try again.");
      }
    } finally {
      isRegisteringRef.current = false;
    }
  }, [eventId, navigate, onRegistered]);

  // Handle cancel registration
  const handleConfirmCancel = useCallback(async () => {
    if (isCancellingRef.current || !eventId) return;
    isCancellingRef.current = true;
    setIsCancelling(true);
    setCancelError(null);

    try {
      const res = await cancelRegistration(eventId);
      const cancelledReg = res?.data?.registration ?? { eventId, status: "cancelled" };

      const newSeats = typeof localSeatsLeft === "number" ? localSeatsLeft + 1 : null;
      setLocalSeatsLeft(newSeats);
      setRegStatus("idle");
      setShowCancelDialog(false);

      onRegistered?.(eventId, newSeats, cancelledReg);
      onCancelled?.(eventId, newSeats, cancelledReg);
    } catch (err) {
      const mapped = mapRegistrationError(err);
      if (mapped.isAlreadyStarted) {
        setCancelError(mapped.message || "Registration cannot be cancelled after the event has started");
        onRegistered?.(eventId, localSeatsLeft, null);
      } else {
        setCancelError(mapped.message || "Failed to cancel registration. Please try again.");
      }
    } finally {
      setIsCancelling(false);
      isCancellingRef.current = false;
    }
  }, [eventId, localSeatsLeft, onRegistered, onCancelled]);

  if (!event) return null;

  const schedule = formatEventSchedule(event);
  const clubName = event.clubName ?? event.clubId?.name ?? "BMSCE Club";
  const venueName = event.venueName ?? event.venueId?.name ?? "Campus Venue";

  const capacity = typeof event.capacity === "number"
    ? event.capacity
    : typeof event.seatLimit === "number"
    ? event.seatLimit
    : null;

  const displaySeatsLeft = localSeatsLeft;
  const hasSeatNumbers = capacity !== null && displaySeatsLeft !== null;
  const registeredCount = hasSeatNumbers
    ? Math.max(0, capacity - displaySeatsLeft)
    : null;

  const hasValidHttpsPoster =
    Boolean(event.posterUrl) &&
    typeof event.posterUrl === "string" &&
    /^https:\/\//i.test(event.posterUrl.trim()) &&
    !posterFailed;

  // Derive current state using pure function
  const now = new Date();
  const derivedState = getRegisterState(eventWithLocalSeats, registration, user, now);

  // Build the bottom action bar based on role + derived state
  const renderActionBar = () => {
    if (isGuest) {
      // Preserve event in login redirect (spec item 3)
      const loginTo = eventId
        ? `/login?event=${encodeURIComponent(eventId)}`
        : "/login";
      return (
        <div>
          <button
            type="button"
            onClick={() => navigate(loginTo, { state: { from: location } })}
            className="w-full py-3.5 px-4 rounded-2xl bg-accent text-white font-semibold text-small flex items-center justify-center gap-2 shadow hover:opacity-95 transition-all focus-visible:outline-2 focus-visible:outline-accent"
          >
            <span>Log in to register</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <div className="text-center mt-2.5 text-small text-muted">
            <span>New here? </span>
            <button
              type="button"
              onClick={() => navigate("/signup")}
              className="text-accent font-semibold hover:underline"
            >
              Sign up
            </button>
          </div>
        </div>
      );
    }

    if (user?.role === "club_lead" || user?.role === "admin") {
      return (
        <div className="text-center py-3 text-small text-muted font-medium bg-card rounded-2xl border border-line">
          Registration is for students.
        </div>
      );
    }

    // Student — Participant card only (Volunteer card removed from render, code preserved below)
    const isRegistering = regStatus === "registering";
    const isRegistered = regStatus === "registered" || derivedState === REGISTER_STATE.REGISTERED;
    const isEventStarted = event?.startTime ? new Date(event.startTime) <= new Date() : false;

    // Determine button label and disabled state
    let btnLabel = REGISTER_LABELS.IDLE;
    let btnDisabled = false;
    let btnClass =
      "w-full py-2 rounded-xl text-small font-semibold bg-accent text-white hover:opacity-95 transition-opacity focus-visible:outline-2 focus-visible:outline-accent";

    if (event.isSample) {
      btnLabel = REGISTER_LABELS.SAMPLE;
      btnDisabled = true;
      btnClass = "w-full py-2 rounded-xl text-small font-medium bg-line text-muted cursor-not-allowed";
    } else if (isRegistering) {
      btnLabel = REGISTER_LABELS.REGISTERING;
      btnDisabled = true;
    } else if (retryCountdown > 0) {
      btnLabel = `Try again in ${retryCountdown}s`;
      btnDisabled = true;
    } else if (derivedState === REGISTER_STATE.STARTED) {
      btnLabel = REGISTER_LABELS.STARTED;
      btnDisabled = true;
      btnClass = "w-full py-2 rounded-xl text-small font-medium bg-line text-muted cursor-not-allowed";
    } else if (derivedState === REGISTER_STATE.ENDED) {
      btnLabel = REGISTER_LABELS.ENDED;
      btnDisabled = true;
      btnClass = "w-full py-2 rounded-xl text-small font-medium bg-line text-muted cursor-not-allowed";
    } else if (derivedState === REGISTER_STATE.FULL || (localSeatsLeft !== null && localSeatsLeft <= 0 && !isRegistered)) {
      btnLabel = REGISTER_LABELS.FULL;
      btnDisabled = true;
      btnClass = "w-full py-2 rounded-xl text-small font-medium bg-line text-muted cursor-not-allowed";
    }

    return (
      <div>
        <div className="p-3.5 rounded-2xl border border-line bg-card">
          <div className="font-semibold text-small text-ink mb-0.5">Register as Participant</div>
          <p className="text-[11px] text-muted leading-tight mb-3">
            Attend sessions, earn verified points &amp; participant certificate.
          </p>

          {isRegistered ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2 py-2 px-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 text-small font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>{REGISTER_LABELS.REGISTERED}</span>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={() => setShowTicket(true)}
                  className="flex-1 py-2 rounded-xl text-small font-semibold bg-accent text-white hover:opacity-95 transition-opacity focus-visible:outline-2 focus-visible:outline-accent flex items-center justify-center gap-1.5"
                >
                  View ticket →
                </button>
                <AddToCalendar event={event} isRegistered={true} />
              </div>
              {!isEventStarted && (
                <button
                  type="button"
                  onClick={() => {
                    setCancelError(null);
                    setShowCancelDialog(true);
                  }}
                  className="w-full py-2 rounded-xl text-small font-semibold border border-line bg-card hover:bg-panel text-rose-600 transition-colors focus-visible:outline-2 focus-visible:outline-rose-500 flex items-center justify-center gap-1.5"
                >
                  Cancel registration
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              disabled={btnDisabled}
              onClick={handleRegister}
              className={`${btnClass} flex items-center justify-center gap-2`}
            >
              {isRegistering && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{btnLabel}</span>
            </button>
          )}

          {regError && (
            <div className="mt-2.5 p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600 text-small space-y-1.5">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span className="leading-snug">{regError}</span>
              </div>
              {isLimitReached && (
                <div className="pl-6 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      navigate("/student");
                    }}
                    className="inline-flex items-center gap-1 font-semibold text-accent hover:underline text-[12px]"
                  >
                    <span>View My Registrations</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

          {event.isSample && (
            <p className="text-[11px] text-muted mt-2 text-center">
              Sample event — log in to see live registerable events
            </p>
          )}
        </div>

      </div>
    );
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-event-title"
      >
        <div
          ref={modalRef}
          className="modal-panel w-full max-w-2xl rounded-3xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl transition-colors duration-200"
        >
          {/* Accent Strip */}
          <div className="h-1.5 w-full bg-gradient-to-r from-accent via-tint-violet to-tint-teal shrink-0" />

          {/* Modal Header */}
          <div className="p-6 sm:p-8 pb-4 border-b border-line shrink-0">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-small font-semibold text-accent">{clubName}</span>
                  <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${getCategoryChipClass(event.category)}`}>
                    {event.category || "General"}
                  </span>
                  {event.isSample && (
                    <span className="text-small px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 font-medium border border-amber-500/20">
                      Sample Event
                    </span>
                  )}
                </div>
                <h2 id="modal-event-title" className="text-h2 text-ink mt-2">
                  {event.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close event details"
                className="p-2 rounded-xl text-muted hover:text-ink hover:bg-glass border border-line focus-visible:outline-2 focus-visible:outline-accent transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Scrollable Content Body */}
          <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-6">
            {hasValidHttpsPoster && (
              <div className="relative w-full h-48 sm:h-56 rounded-2xl overflow-hidden bg-muted/10 border border-line">
                <img
                  src={event.posterUrl.trim()}
                  alt={event.title}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  onError={() => setPosterFailed(true)}
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            {/* Info Tiles */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-small tabular-nums min-w-0">
              {/* Date & Time */}
              <div className="p-4 rounded-2xl bg-card border border-line min-w-0 flex flex-col sm:flex-col md:flex-row items-start gap-2.5 md:gap-3">
                <div className="w-8 h-8 md:w-9 md:h-9 rounded-xl bg-accent/10 border border-accent/20 text-accent flex items-center justify-center shrink-0">
                  <Calendar className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1 w-full">
                  <span className="text-muted block text-[11px] font-medium mb-0.5">Date &amp; Time</span>
                  <div className="font-semibold text-ink leading-snug break-words">{schedule.primary}</div>
                  <div className="text-[11px] text-muted mt-0.5 break-words">{schedule.secondary}</div>
                </div>
              </div>

              {/* Venue */}
              <div className="p-4 rounded-2xl bg-card border border-line min-w-0 flex flex-col sm:flex-col md:flex-row items-start gap-2.5 md:gap-3">
                <div className="w-8 h-8 md:w-9 md:h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1 w-full">
                  <span className="text-muted block text-[11px] font-medium mb-0.5">Venue</span>
                  <div className="font-semibold text-ink leading-snug break-words">{venueName}</div>
                  <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium mt-1 flex items-start gap-1 leading-tight">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span className="break-words">Venue availability confirmed</span>
                  </div>
                </div>
              </div>

              {/* Capacity */}
              <div className="p-4 rounded-2xl bg-card border border-line min-w-0 flex flex-col sm:flex-col md:flex-row items-start gap-2.5 md:gap-3">
                <div className="w-8 h-8 md:w-9 md:h-9 rounded-xl bg-accent/10 border border-accent/20 text-accent flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1 w-full">
                  <span className="text-muted block text-[11px] font-medium mb-0.5">Capacity</span>
                  <div className="font-semibold text-ink leading-snug break-words">
                    {hasSeatNumbers
                      ? `${displaySeatsLeft} seats left`
                      : displaySeatsLeft !== null
                      ? `${displaySeatsLeft} seats left`
                      : "Open attendance"}
                  </div>
                  <div className="text-[11px] text-muted mt-0.5 break-words">
                    {hasSeatNumbers ? `${registeredCount}/${capacity} registered` : "No seat limit"}
                  </div>
                  <div className="text-[11px] text-accent font-semibold mt-1 break-words">
                    {event.activityPoints ? `${event.activityPoints} Activity Points` : "Activity Points eligible"}
                  </div>
                </div>
              </div>
            </div>

            <div className="border-t border-line" />

            {/* Description */}
            <div>
              <span className="text-eyebrow text-muted block mb-2">Overview</span>
              <p className="text-body text-ink/85 leading-relaxed max-w-[60ch]">
                {event.description || "Campus event organized at BMSCE."}
              </p>
            </div>

            {/* Skills */}
            {Array.isArray(event.skillsTagged) && event.skillsTagged.length > 0 && (
              <div>
                <span className="text-eyebrow text-muted block mb-2">What you&apos;ll learn</span>
                <div className="flex flex-wrap gap-2">
                  {event.skillsTagged.map((skill) => (
                    <span
                      key={skill}
                      className="px-3 py-1.5 rounded-xl text-small font-medium bg-card text-ink border border-line flex items-center gap-1.5"
                    >
                      <Award className="w-3.5 h-3.5 text-accent" />
                      <span>{skill}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Guest prompt */}
            {isGuest && (
              <div className="pt-4 border-t border-line text-small text-muted flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span>Have questions about this event?</span>
                <button
                  type="button"
                  onClick={() => navigate("/login")}
                  className="text-accent font-semibold hover:underline inline-flex items-center gap-1"
                >
                  <span>Log in to ask the organisers a question</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Queries section — sample data, badge removed */}
            {!isGuest && (
              <div className="border-t border-line pt-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-h3 flex items-center gap-2 text-ink">
                    <MessageSquare className="w-4 h-4 text-accent" />
                    <span>Event Queries</span>
                  </h3>
                </div>

                {isStudent && (
                  <form onSubmit={(e) => e.preventDefault()} className="flex gap-2 mb-4">
                    <input
                      type="text"
                      disabled
                      placeholder="Ask a question about seats, requirements, or schedule..."
                      className="flex-1 px-4 py-2.5 rounded-xl text-small border border-line bg-card text-muted cursor-not-allowed"
                    />
                    <button
                      type="button"
                      disabled
                      className="px-4 py-2 rounded-xl bg-line text-muted font-semibold text-small cursor-not-allowed"
                    >
                      Post
                    </button>
                  </form>
                )}

                <div className="space-y-3">
                  {SAMPLE_SAMPLE_QUERIES.map((q) => (
                    <div key={q.id} className="p-3.5 rounded-2xl border border-line bg-card/60 text-small space-y-1.5">
                      <div className="flex justify-between text-muted text-[11px] tabular-nums">
                        <span className="font-semibold text-ink">{q.author}</span>
                        <span>{q.time}</span>
                      </div>
                      <div className="text-ink font-medium">&ldquo;{q.text}&rdquo;</div>
                      {q.reply && (
                        <div className="mt-2 pl-3 border-l-2 border-accent bg-accent/5 p-2 rounded-r-xl">
                          <span className="text-[10px] font-bold text-accent uppercase block">
                            Organising Club Response
                          </span>
                          <p className="text-small text-ink/90 mt-0.5">{q.reply}</p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Sticky Bottom Actions Bar */}
          <div className="sticky bottom-0 z-10 p-4 sm:p-5 bg-raised border-t border-line shrink-0">
            {volunteerOpen && (
              <div className="mb-3 rounded-2xl border border-accent bg-card p-3.5 space-y-2.5" data-testid="volunteer-application-card">
                <div className="flex items-start justify-between gap-3"><div><h3 className="text-sm font-bold text-ink">Volunteer for this event</h3><p className="text-[11px] text-muted">{volunteerAvailability.slots} slots left{event.volunteerRecruitment.deadline ? ` · Apply by ${new Date(event.volunteerRecruitment.deadline).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })} IST` : ""}</p></div></div>
                {isStudent && !volunteerApplication && volunteerAvailability.slots > 0 && Array.isArray(event.volunteerRecruitment.roles) && event.volunteerRecruitment.roles.length > 0 && <label className="block text-xs text-muted">Volunteer role<select value={volunteerRole} onChange={(e) => setVolunteerRole(e.target.value)} className="mt-1 w-full rounded-xl border border-line bg-raised px-3 py-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-accent">{event.volunteerRecruitment.roles.map((role) => <option key={role} value={role}>{role}</option>)}</select></label>}
                {volunteerLoading && <p className="text-xs text-muted" role="status">Checking application…</p>}
                {volunteerApplication && <p className="rounded-xl border border-line bg-glass px-3 py-2 text-sm font-semibold text-ink" role="status">{volunteerApplication.status === "full" ? "Slots full" : getVolunteerStatusLabel(volunteerApplication.status)}</p>}
                {!volunteerApplication && volunteerAvailability.slots === 0 && <p className="rounded-xl border border-line bg-glass px-3 py-2 text-sm font-semibold text-muted" role="status">Slots full</p>}
                {volunteerError && <p className="text-xs text-rose-600" role="alert">{volunteerError}</p>}
                {!volunteerApplication && volunteerAvailability.slots > 0 && <button type="button" disabled={volunteerBusy || volunteerLoading} onClick={handleVolunteerApply} className="w-full rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-accent">{volunteerBusy ? "Applying…" : isGuest ? "Log in to volunteer" : "Apply to volunteer"}</button>}
              </div>
            )}
            {renderActionBar()}
          </div>
        </div>
      </div>

      {/* Ticket modal — rendered on top of event modal */}
      {showTicket && (
        <TicketModal event={event} onClose={() => setShowTicket(false)} />
      )}

      {/* Cancel confirmation dialog */}
      <CancelConfirmDialog
        isOpen={showCancelDialog}
        eventTitle={event.title}
        eventSchedule={schedule?.primary ? `${schedule.primary} · ${schedule.secondary}` : null}
        isCancelling={isCancelling}
        errorMessage={cancelError}
        onConfirm={handleConfirmCancel}
        onClose={() => {
          if (!isCancelling) {
            setShowCancelDialog(false);
            setCancelError(null);
          }
        }}
      />
    </>
  );
}
