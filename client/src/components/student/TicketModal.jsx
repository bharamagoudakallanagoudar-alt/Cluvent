/**
 * client/src/components/student/TicketModal.jsx
 *
 * Full-screen ticket overlay displaying the student's QR code for an event.
 * - Fetches /api/events/:id/qr on every open (never cached, never stored in localStorage).
 * - Encodes only the qrToken in the QR — no personal data.
 * - If attended === true, shows a "Checked in" confirmation instead of an active QR.
 * - Closes on Escape key or clicking the backdrop.
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { QRCodeSVG } from "qrcode.react";
import { useAuth } from "../../context/AuthContext.jsx";
import { getEventQr } from "../../api/registrations.js";
import { formatEventSchedule } from "../../utils/dateFormatter.js";
import AddToCalendar from "../common/AddToCalendar.jsx";
import { X, Loader2, AlertCircle, CheckCircle2, QrCode, MapPin, Calendar } from "lucide-react";

export default function TicketModal({ event, onClose }) {
  const { user } = useAuth();
  const modalRef = useRef(null);
  const [qrToken, setQrToken] = useState(null);
  const [attended, setAttended] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const eventId = event?._id ?? event?.id;

  // Fetch QR token on every open — never use a cached/stored value
  useEffect(() => {
    if (!eventId) return;
    let cancelled = false;

    async function fetchQr() {
      setLoading(true);
      setError(null);
      setQrToken(null);
      try {
        const res = await getEventQr(eventId);
        if (!cancelled) {
          setQrToken(res?.data?.qrToken ?? null);
          setAttended(res?.data?.attended ?? false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err?.message ?? "Could not load your ticket. Try again.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchQr();
    return () => { cancelled = true; };
  }, [eventId]);

  // Keyboard: Escape closes, Tab traps
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === "Escape") { onClose(); return; }
      if (e.key === "Tab" && modalRef.current) {
        const focusables = modalRef.current.querySelectorAll(
          'button, [href], input, [tabindex]:not([tabindex="-1"])'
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
    // Focus close button on open
    setTimeout(() => modalRef.current?.querySelector("button")?.focus(), 50);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  if (!event) return null;

  const schedule = formatEventSchedule(event);
  const venueName = event.venueName ?? event.venueId?.name ?? "Campus Venue";

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ticket-modal-title"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        ref={modalRef}
        className="modal-panel w-full max-w-sm rounded-3xl overflow-hidden shadow-2xl border border-line flex flex-col"
      >
        {/* Accent strip */}
        <div className="h-1.5 w-full bg-gradient-to-r from-accent via-tint-violet to-tint-teal shrink-0" />

        {/* Header */}
        <div className="p-5 pb-3 border-b border-line flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[11px] font-bold text-accent uppercase tracking-wide block">
              {attended ? "Attendance Confirmed" : "Event Pass"}
            </span>
            <h2
              id="ticket-modal-title"
              className="text-base font-extrabold text-ink mt-0.5 leading-tight line-clamp-2"
            >
              {event.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close ticket"
            className="p-2 rounded-xl text-muted hover:text-ink hover:bg-glass border border-line shrink-0 focus-visible:outline-2 focus-visible:outline-accent"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Meta — date + venue */}
        <div className="px-5 py-3 bg-card border-b border-line flex gap-4 text-[11px] text-muted tabular-nums">
          <span className="flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-accent shrink-0" />
            <span className="font-medium text-ink">{schedule.primary}</span>
            <span>· {schedule.secondary}</span>
          </span>
          <span className="flex items-center gap-1 ml-auto shrink-0">
            <MapPin className="w-3 h-3 shrink-0" />
            <span className="truncate max-w-[12ch]">{venueName}</span>
          </span>
        </div>

        {/* QR area */}
        <div className="p-6 flex flex-col items-center gap-4 bg-white dark:bg-slate-900">
          {loading && (
            <div className="flex flex-col items-center gap-3 py-8">
              <Loader2 className="w-8 h-8 text-accent animate-spin" />
              <span className="text-xs text-muted">Loading your ticket…</span>
            </div>
          )}

          {!loading && error && (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <AlertCircle className="w-8 h-8 text-rose-500" />
              <p className="text-xs text-rose-600 dark:text-rose-400 max-w-[22ch]">{error}</p>
            </div>
          )}

          {!loading && !error && attended && (
            <div className="flex flex-col items-center gap-3 py-4 text-center">
              <div className="w-24 h-24 rounded-full bg-emerald-500/10 border-2 border-emerald-500/30 flex items-center justify-center">
                <CheckCircle2 className="w-12 h-12 text-emerald-500" />
              </div>
              <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                Attendance recorded
              </p>
              <p className="text-[11px] text-muted max-w-[22ch]">
                Your check-in has been verified. Points will be credited after the event closes.
              </p>
              {/* Show QR faded for reference */}
              {qrToken && (
                <div className="opacity-30 mt-2">
                  <QRCodeSVG value={qrToken} size={120} />
                </div>
              )}
            </div>
          )}

          {!loading && !error && !attended && qrToken && (
            <>
              <div className="p-3 bg-white rounded-2xl shadow-inner border border-slate-200">
                <QRCodeSVG value={qrToken} size={200} />
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-muted">
                <QrCode className="w-3.5 h-3.5 shrink-0" />
                <span>Present at the venue door for check-in</span>
              </div>
              <div className="mt-1 w-full flex justify-center">
                <AddToCalendar event={event} isRegistered={true} />
              </div>
            </>
          )}
        </div>

        {/* Footer — student identity */}
        <div className="px-5 py-4 border-t border-line flex items-center justify-between bg-card">
          <div className="min-w-0">
            <div className="text-xs font-bold text-ink leading-tight truncate">
              {user?.name ?? "Student"}
            </div>
            {user?.rollNo && (
              <div className="text-[11px] text-muted mt-0.5">{user.rollNo}</div>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-line text-muted">
              Participant
            </span>
            <span
              className={`text-[10px] font-bold uppercase px-2.5 py-1 rounded-full border ${
                attended
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                  : "bg-accent/10 text-accent border-accent/20"
              }`}
            >
              {attended ? "Checked in" : "Registered"}
            </span>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
