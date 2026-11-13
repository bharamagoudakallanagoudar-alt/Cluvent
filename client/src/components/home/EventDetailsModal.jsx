import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { SAMPLE_SAMPLE_QUERIES } from "../../mock/sampleData.js";
import { getCategoryChipClass } from "../../utils/categories.js";
import { Calendar, MapPin, Users, Award, X, MessageSquare, AlertCircle } from "lucide-react";

export default function EventDetailsModal({ event, onClose }) {
  const modalRef = useRef(null);
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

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

  const handleRegisterClick = () => {
    if (!isAuthenticated) {
      navigate("/login");
    }
  };

  const formattedDate = event.startTime
    ? new Date(event.startTime).toLocaleDateString("en-IN", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : event.date || "Date TBA";

  const formattedTime = event.startTime
    ? `${new Date(event.startTime).toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
      })} - ${new Date(event.endTime).toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
      })}`
    : event.time || "Time TBA";

  const clubName = event.clubId?.name || event.clubName || "BMSCE Club";
  const venueName = event.venueId?.name || event.venueName || "Campus Venue";
  const seatCapacity = event.seatLimit || 100;
  const registeredCount = event.registeredCount || 0;
  const seatsLeft = Math.max(0, seatCapacity - registeredCount);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-event-title"
    >
      <div
        ref={modalRef}
        className="modal-panel w-full max-w-2xl rounded-3xl p-6 sm:p-8 max-h-[90vh] overflow-y-auto shadow-2xl transition-colors duration-200"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-line pb-4">
          <div>
            <div className="flex items-center gap-2">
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
            <h2 id="modal-event-title" className="text-h2 text-ink mt-1">
              {event.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close event details"
            className="p-2 rounded-xl text-muted hover:text-ink hover:bg-glass border border-line focus-visible:outline-2 focus-visible:outline-accent transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Metadata Details Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-small my-5 tabular-nums">
          <div className="p-3 rounded-2xl bg-bg border border-line">
            <span className="text-muted flex items-center gap-1.5 mb-1 font-normal">
              <Calendar className="w-3.5 h-3.5 text-accent" /> Date & Time
            </span>
            <div className="font-semibold text-ink">{formattedDate}</div>
            <div className="text-[11px] text-muted">{formattedTime}</div>
          </div>

          <div className="p-3 rounded-2xl bg-bg border border-line">
            <span className="text-muted flex items-center gap-1.5 mb-1 font-normal">
              <MapPin className="w-3.5 h-3.5 text-accent" /> Venue
            </span>
            <div className="font-semibold text-ink">{venueName}</div>
            <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">Venue availability confirmed</div>
          </div>

          <div className="p-3 rounded-2xl bg-bg border border-line col-span-2 sm:col-span-1">
            <span className="text-muted flex items-center gap-1.5 mb-1 font-normal">
              <Users className="w-3.5 h-3.5 text-accent" /> Capacity
            </span>
            <div className="font-semibold text-ink">{seatsLeft} seats left</div>
            <div className="text-[11px] text-accent font-semibold">
              {event.activityPoints ? `${event.activityPoints} Activity Points` : "Activity Points eligible"}
            </div>
          </div>
        </div>

        {/* Description */}
        <div className="text-body text-ink/85 leading-relaxed mb-6 max-w-[60ch]">
          {event.description || "No description provided."}
        </div>

        {/* Skills Tagged (Your Trail) */}
        {event.skillsTagged && event.skillsTagged.length > 0 && (
          <div className="mb-6">
            <span className="text-[11px] font-semibold text-muted uppercase tracking-wider block mb-2">
              Your Trail
            </span>
            <div className="flex flex-wrap gap-1.5">
              {event.skillsTagged.map((skill) => (
                <span
                  key={skill}
                  className="px-2.5 py-1 rounded-lg text-xs font-medium bg-muted/10 text-ink border border-line flex items-center gap-1"
                >
                  <Award className="w-3 h-3 text-accent" />
                  <span>{skill}</span>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* TWO REGISTRATION OPTIONS (PARTICIPANT VS VOLUNTEER) */}
        <div className="p-4 rounded-2xl border border-line bg-bg mb-6">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-muted">
              Registration Modes
            </span>
            <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5" />
              <span>Coming soon</span>
            </span>
          </div>

          {!isAuthenticated && (
            <div className="mb-3 p-2.5 rounded-xl bg-accent/10 border border-accent/20 text-xs text-ink flex items-center justify-between">
              <span>You must be logged in as a student to register.</span>
              <button
                type="button"
                onClick={() => navigate("/login")}
                className="text-xs font-bold text-accent underline"
              >
                Log in →
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Participant Option */}
            <div
              onClick={handleRegisterClick}
              className="p-4 rounded-2xl border border-line bg-bg opacity-80 cursor-not-allowed flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-sm text-ink">Register as Participant</span>
                  <span className="text-[10px] uppercase font-bold text-muted bg-muted/20 px-2 py-0.5 rounded-full">
                    Upcoming
                  </span>
                </div>
                <p className="text-[11px] text-muted leading-snug">
                  Participate in the event sessions, build solutions, and earn verified Activity Points + Participant Certificate.
                </p>
              </div>
              <button
                type="button"
                disabled
                className="mt-3 w-full py-2 rounded-xl text-xs font-semibold bg-line text-muted cursor-not-allowed"
              >
                Register as Participant (Coming soon)
              </button>
            </div>

            {/* Volunteer Option */}
            <div
              onClick={handleRegisterClick}
              className="p-4 rounded-2xl border border-line bg-bg opacity-80 cursor-not-allowed flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-sm text-ink">Register as Volunteer</span>
                  <span className="text-[10px] uppercase font-bold text-muted bg-muted/20 px-2 py-0.5 rounded-full">
                    Upcoming
                  </span>
                </div>
                <p className="text-[11px] text-muted leading-snug">
                  Assist club organizers with crowd check-in, venue coordination, and earn verified Volunteer Leadership credentials.
                </p>
              </div>
              <button
                type="button"
                disabled
                className="mt-3 w-full py-2 rounded-xl text-xs font-semibold bg-line text-muted cursor-not-allowed"
              >
                Register as Volunteer (Coming soon)
              </button>
            </div>
          </div>
        </div>

        {/* EVENT QUERIES / Q&A AREA (CLEARLY LABELLED PLACEHOLDER) */}
        <div className="border-t border-line pt-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold flex items-center gap-2 text-ink">
              <MessageSquare className="w-4 h-4 text-accent" />
              <span>Event Queries & Questions</span>
            </h3>
            <span className="text-small px-2.5 py-0.5 rounded-full bg-muted/10 text-muted font-medium">
              Sample preview
            </span>
          </div>

          <form onSubmit={(e) => e.preventDefault()} className="flex gap-2 mb-4">
            <input
              type="text"
              disabled
              placeholder="Questions feature connects to club lead backend in future task..."
              className="flex-1 px-3.5 py-2 rounded-xl text-xs border border-line bg-glass text-muted cursor-not-allowed"
            />
            <button
              type="button"
              disabled
              className="px-4 py-2 rounded-xl bg-line text-muted font-bold text-xs cursor-not-allowed"
            >
              Post
            </button>
          </form>

          <div className="space-y-3">
            {SAMPLE_SAMPLE_QUERIES.map((q) => (
              <div key={q.id} className="p-3 rounded-2xl border border-line bg-glass/40 text-xs space-y-1.5">
                <div className="flex justify-between text-muted text-[11px]">
                  <span className="font-semibold text-ink">{q.author}</span>
                  <span>{q.time}</span>
                </div>
                <div className="text-ink font-medium">&ldquo;{q.text}&rdquo;</div>
                {q.reply && (
                  <div className="mt-2 pl-3 border-l-2 border-accent bg-accent/5 p-2 rounded-r-xl">
                    <span className="text-[10px] font-bold text-accent uppercase block">
                      Organizing Club Response
                    </span>
                    <p className="text-[11px] text-ink/90 mt-0.5">{q.reply}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

      </div>
    </div>
  );
}
