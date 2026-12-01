/**
 * client/src/components/club/CancelEventDialog.jsx
 *
 * Accessible confirmation dialog for cancelling an event (DELETE /api/events/:id).
 * Accurately describes exact server behavior without promising unimplemented notifications.
 */

import ModalDialog from "../common/ModalDialog.jsx";
import { AlertTriangle, Users } from "lucide-react";

export default function CancelEventDialog({
  open,
  event,
  activeRegistrationsCount,
  onConfirm,
  onClose,
  busy = false,
  errorMessage = null,
}) {
  const regCount =
    typeof activeRegistrationsCount === "number"
      ? activeRegistrationsCount
      : typeof event?.registeredCount === "number"
      ? event.registeredCount
      : null;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      busy={busy}
      title="Cancel Event?"
      description={`Confirm cancelling "${event?.title || "this event"}".`}
      footer={
        <>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-line bg-card text-ink text-xs font-bold hover:border-accent disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
          >
            Keep Event
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
          >
            {busy ? "Cancelling..." : "Confirm Cancel Event"}
          </button>
        </>
      }
    >
      <div className="rounded-2xl border tone-warning p-3.5 text-xs space-y-2">
        <div className="flex items-start gap-2 font-bold">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>What cancelling this event does on the server:</span>
        </div>
        <ul className="list-disc pl-5 space-y-1 text-[11px] leading-relaxed">
          <li>Marks the event as Cancelled and archives it from public listings.</li>
          <li>Frees the venue time slot for future proposals.</li>
          <li>
            Immediately releases registered students&apos; active-registration quota slots so they
            can register for other events.
          </li>
          <li>
            Does not send automated email or push notifications to registered students; please
            notify attendees directly if needed.
          </li>
        </ul>
      </div>

      {regCount !== null && (
        <div className="rounded-xl border border-line bg-card p-3 flex items-center gap-2 text-xs text-ink">
          <Users className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
          <span>
            Active registrations affected:{" "}
            <strong className="font-extrabold tabular-nums">{regCount}</strong>{" "}
            {regCount === 1 ? "student" : "students"}
          </span>
        </div>
      )}

      {errorMessage && (
        <div role="alert" className="rounded-xl border tone-danger p-3 text-xs font-semibold">
          {errorMessage}
        </div>
      )}
    </ModalDialog>
  );
}
