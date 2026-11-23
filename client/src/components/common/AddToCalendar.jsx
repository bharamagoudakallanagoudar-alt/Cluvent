/**
 * client/src/components/common/AddToCalendar.jsx
 *
 * "Add to calendar" control providing:
 * 1. Google Calendar link (action=TEMPLATE)
 * 2. Download .ics file (RFC 5545)
 *
 * Rules:
 * - Shows ONLY for a registered (not cancelled) student.
 * - Non-sample event (!event.isSample).
 * - Event whose endTime has not passed.
 * - If startTime is invalid, do not render and do not throw.
 * - If endTime is missing or invalid, calendarLinks defaults to start + 2 hours.
 * - Zero dependencies, Light/Dark tokens, accessible keyboard support.
 */

import { useState, useRef, useEffect } from "react";
import { buildGoogleCalendarUrl, downloadIcsFile, resolveEventDates } from "../../utils/calendarLinks.js";
import { Calendar, Download, ExternalLink, ChevronDown } from "lucide-react";

export default function AddToCalendar({ event, isRegistered = false, className = "" }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  // Close dropdown on outside click or Escape
  useEffect(() => {
    if (!open) return;
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    function handleKeyDown(e) {
      if (e.key === "Escape") {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  // Rule 3: Only for registered student, non-sample event
  if (!isRegistered || !event || event.isSample) {
    return null;
  }

  // Validate dates: If startTime is invalid, do not render and do not throw
  const dates = resolveEventDates(event);
  if (!dates) {
    return null;
  }

  // Rule 3: Event whose endTime has not passed
  const now = new Date();
  if (dates.end <= now) {
    return null;
  }

  const googleUrl = buildGoogleCalendarUrl(event);

  const handleDownload = () => {
    downloadIcsFile(event);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className={`relative inline-block text-left ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="true"
        aria-expanded={open}
        className="w-full sm:w-auto py-2 px-3 rounded-xl border border-line bg-card hover:border-accent/40 text-ink text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-accent"
      >
        <Calendar className="w-3.5 h-3.5 text-accent shrink-0" />
        <span>Add to calendar</span>
        <ChevronDown className={`w-3 h-3 text-muted transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 sm:left-0 sm:right-auto mt-1.5 w-48 rounded-2xl bg-card border border-line shadow-xl p-1.5 z-50 space-y-1 animate-in fade-in zoom-in-95 duration-100"
        >
          {googleUrl && (
            <a
              role="menuitem"
              href={googleUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
              className="w-full px-3 py-2 rounded-xl text-xs font-medium text-ink hover:bg-glass hover:text-accent flex items-center justify-between transition-colors focus-visible:outline-2 focus-visible:outline-accent"
            >
              <span className="flex items-center gap-2">
                <Calendar className="w-3.5 h-3.5 text-accent" />
                <span>Google Calendar</span>
              </span>
              <ExternalLink className="w-3 h-3 text-muted" />
            </a>
          )}

          <button
            type="button"
            role="menuitem"
            onClick={handleDownload}
            className="w-full px-3 py-2 rounded-xl text-xs font-medium text-ink hover:bg-glass hover:text-accent flex items-center justify-between transition-colors focus-visible:outline-2 focus-visible:outline-accent text-left"
          >
            <span className="flex items-center gap-2">
              <Download className="w-3.5 h-3.5 text-accent" />
              <span>Download .ics</span>
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
