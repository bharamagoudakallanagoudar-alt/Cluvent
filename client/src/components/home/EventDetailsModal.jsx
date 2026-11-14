import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { SAMPLE_SAMPLE_QUERIES } from "../../mock/sampleData.js";
import { getCategoryChipClass } from "../../utils/categories.js";
import { formatEventSchedule } from "../../utils/dateFormatter.js";
import { Calendar, MapPin, Users, Award, X, MessageSquare, AlertCircle, ArrowRight, ShieldCheck } from "lucide-react";

export default function EventDetailsModal({ event, onClose }) {
  const modalRef = useRef(null);
  const [posterFailed, setPosterFailed] = useState(false);
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const isStudent = isAuthenticated && user?.role === "student";
  const isLeadOrAdmin = isAuthenticated && (user?.role === "club_lead" || user?.role === "admin");
  const isGuest = !isAuthenticated;

  // Escape key handler & focus trap
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === "Escape") {
        onClose();
      }

      if (e.key === "Tab" && modalRef.current) {
        const focusables = modalRef.current.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    // Focus the first action on mount
    const closeBtn = modalRef.current?.querySelector("button");
    if (closeBtn) closeBtn.focus();

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  if (!event) return null;

  const schedule = formatEventSchedule(event);

  const clubName = event.clubName || event.clubId?.name || "BMSCE Club";
  const venueName = event.venueName || event.venueId?.name || "Campus Venue";

  // Capacity & seats computation - strictly avoids NaN or negative values
  const capacity =
    typeof event.capacity === "number"
      ? event.capacity
      : typeof event.seatLimit === "number"
      ? event.seatLimit
      : null;

  const seatsLeft =
    typeof event.seatsLeft === "number"
      ? event.seatsLeft
      : null;

  const hasSeatNumbers = capacity !== null && seatsLeft !== null;
  const registeredCount = hasSeatNumbers ? Math.max(0, capacity - seatsLeft) : null;

  const hasValidHttpsPoster =
    Boolean(event.posterUrl) &&
    typeof event.posterUrl === "string" &&
    /^https:\/\//i.test(event.posterUrl.trim()) &&
    !posterFailed;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto"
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
          {/* Optional Poster Image with lazy loading & fallback */}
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

          {/* Info Tiles with Icon Chips */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-small tabular-nums min-w-0">
            {/* Date & Time Tile */}
            <div className="p-4 rounded-2xl bg-card border border-line min-w-0 flex flex-col sm:flex-col md:flex-row items-start gap-2.5 md:gap-3">
              <div className="w-8 h-8 md:w-9 md:h-9 rounded-xl bg-accent/10 border border-accent/20 text-accent flex items-center justify-center shrink-0">
                <Calendar className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1 w-full">
                <span className="text-muted block text-[11px] font-medium mb-0.5">Date & Time</span>
                <div className="font-semibold text-ink leading-snug break-words">{schedule.primary}</div>
                <div className="text-[11px] text-muted mt-0.5 break-words">{schedule.secondary}</div>
              </div>
            </div>

            {/* Venue Tile */}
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

            {/* Capacity Tile */}
            <div className="p-4 rounded-2xl bg-card border border-line min-w-0 flex flex-col sm:flex-col md:flex-row items-start gap-2.5 md:gap-3">
              <div className="w-8 h-8 md:w-9 md:h-9 rounded-xl bg-accent/10 border border-accent/20 text-accent flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1 w-full">
                <span className="text-muted block text-[11px] font-medium mb-0.5">Capacity</span>
                <div className="font-semibold text-ink leading-snug break-words">
                  {hasSeatNumbers
                    ? `${seatsLeft} seats left`
                    : seatsLeft !== null
                    ? `${seatsLeft} seats left`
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

          {/* Divider */}
          <div className="border-t border-line" />

          {/* Description */}
          <div>
            <span className="text-eyebrow text-muted block mb-2">Overview</span>
            <p className="text-body text-ink/85 leading-relaxed max-w-[60ch]">
              {event.description || "Campus event organized at BMSCE."}
            </p>
          </div>

          {/* What you'll learn */}
          {Array.isArray(event.skillsTagged) && event.skillsTagged.length > 0 && (
            <div>
              <span className="text-eyebrow text-muted block mb-2">
                What you&apos;ll learn
              </span>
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

          {/* Guest Questions Notice (Shown Only for Guests) */}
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

          {/* Logged-In Queries Area (Shown for Logged-In Students & Organizers) */}
          {!isGuest && (
            <div className="border-t border-line pt-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-h3 flex items-center gap-2 text-ink">
                  <MessageSquare className="w-4 h-4 text-accent" />
                  <span>Event Queries</span>
                </h3>
                <span className="text-small px-2.5 py-0.5 rounded-full bg-muted/10 text-muted font-medium">
                  Sample preview
                </span>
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
        <div className="sticky bottom-0 z-10 p-4 sm:p-5 bg-raised/95 backdrop-blur-md border-t border-line shrink-0">
          {/* Guest: One Primary Button + Small Sign up Link */}
          {isGuest && (
            <div>
              <button
                type="button"
                onClick={() => navigate("/login")}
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
          )}

          {/* Logged-In Student: Two Register Cards (Disabled, "Coming soon") */}
          {isStudent && (
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-eyebrow text-muted">Registration Options</span>
                <span className="text-small font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>Coming soon</span>
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl border border-line bg-card opacity-80 cursor-not-allowed">
                  <div className="font-semibold text-small text-ink mb-0.5">Register as Participant</div>
                  <p className="text-[11px] text-muted leading-tight mb-2">
                    Attend sessions, earn verified points & participant certificate.
                  </p>
                  <button
                    type="button"
                    disabled
                    className="w-full py-2 rounded-xl text-small font-medium bg-line text-muted cursor-not-allowed"
                  >
                    Participant (Coming soon)
                  </button>
                </div>

                <div className="p-3.5 rounded-2xl border border-line bg-card opacity-80 cursor-not-allowed">
                  <div className="font-semibold text-small text-ink mb-0.5">Register as Volunteer</div>
                  <p className="text-[11px] text-muted leading-tight mb-2">
                    Assist organisers with check-in and venue coordination.
                  </p>
                  <button
                    type="button"
                    disabled
                    className="w-full py-2 rounded-xl text-small font-medium bg-line text-muted cursor-not-allowed"
                  >
                    Volunteer (Coming soon)
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Logged-In Lead / Admin */}
          {isLeadOrAdmin && (
            <div className="text-center py-3 text-small text-muted font-medium bg-card rounded-2xl border border-line">
              Registration is for students.
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
