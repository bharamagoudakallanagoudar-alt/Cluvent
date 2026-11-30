/**
 * client/src/components/common/CancelConfirmDialog.jsx
 *
 * Accessible confirmation dialog for cancelling an event registration.
 *
 * Requirements:
 * - role="alertdialog", aria-modal="true", aria-labelledby, aria-describedby
 * - Focus trapped inside dialog while open, focus restored to trigger on close
 * - Escape key closes
 * - Double-click protection (buttons disabled while isCancelling)
 * - Solid navy/card tokens (bg-raised, border-line, text-ink, text-muted), NO backdrop-filter / glass
 * - No Tailwind `dark:` variants (theme driven by [data-theme] CSS variables)
 * - Contrast >= 4.5:1 in both light and dark themes
 */

import { useEffect, useRef } from "react";
import { AlertTriangle, Loader2, X } from "lucide-react";

export default function CancelConfirmDialog({
  isOpen,
  eventTitle,
  eventSchedule,
  onConfirm,
  onClose,
  isCancelling = false,
  errorMessage = null,
}) {
  const dialogRef = useRef(null);
  const triggerElementRef = useRef(null);
  const confirmBtnRef = useRef(null);

  // Store trigger element on open and restore on close
  useEffect(() => {
    if (isOpen) {
      triggerElementRef.current = document.activeElement;
    } else if (triggerElementRef.current && typeof triggerElementRef.current.focus === "function") {
      triggerElementRef.current.focus();
      triggerElementRef.current = null;
    }
  }, [isOpen]);

  // Focus trap & Escape listener
  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(e) {
      if (e.key === "Escape") {
        if (!isCancelling) {
          e.preventDefault();
          onClose();
        }
        return;
      }

      if (e.key === "Tab" && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll(
          'button:not([disabled]), [href]:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;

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

    // Initial focus to confirm button or dialog
    const timer = setTimeout(() => {
      if (confirmBtnRef.current) {
        confirmBtnRef.current.focus();
      }
    }, 50);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = prevOverflow;
      clearTimeout(timer);
    };
  }, [isOpen, isCancelling, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isCancelling) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="cancel-dialog-title"
        aria-describedby="cancel-dialog-desc"
        className="w-full max-w-md rounded-3xl bg-raised border border-line shadow-2xl p-6 sm:p-7 space-y-5 transition-colors duration-200"
      >
        {/* Header Icon & Close */}
        <div className="flex items-start justify-between gap-4">
          <div className="w-11 h-11 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-600 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isCancelling}
            aria-label="Close cancel dialog"
            className="p-2 rounded-xl text-muted hover:text-ink hover:bg-card border border-line focus-visible:outline-2 focus-visible:outline-accent transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Title & Description */}
        <div className="space-y-2">
          <h2 id="cancel-dialog-title" className="text-h3 font-extrabold text-ink leading-tight">
            Cancel Registration?
          </h2>
          <p id="cancel-dialog-desc" className="text-small text-muted leading-relaxed">
            Are you sure you want to cancel your seat for{" "}
            <span className="font-semibold text-ink break-words">
              &ldquo;{eventTitle || "this event"}&rdquo;
            </span>
            ? Your seat will be released immediately for other students.
          </p>
          {eventSchedule && (
            <p className="text-[12px] font-medium text-muted tabular-nums pt-1">
              Scheduled: {eventSchedule}
            </p>
          )}
        </div>

        {/* Error message banner (e.g. EVENT_ALREADY_STARTED) */}
        {errorMessage && (
          <div
            role="alert"
            className="p-3.5 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-600 text-small font-medium flex items-start gap-2.5"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="flex-1 leading-snug">{errorMessage}</div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-3 pt-2">
          <button
            type="button"
            disabled={isCancelling}
            onClick={onClose}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-line bg-card hover:bg-panel text-ink text-small font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50 disabled:cursor-not-allowed text-center"
          >
            Keep Registration
          </button>
          <button
            ref={confirmBtnRef}
            type="button"
            disabled={isCancelling}
            onClick={onConfirm}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-small font-semibold shadow transition-colors flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-rose-500 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isCancelling ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Cancelling...</span>
              </>
            ) : (
              <span>Confirm Cancel</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
