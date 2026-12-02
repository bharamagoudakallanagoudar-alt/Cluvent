/**
 * client/src/components/admin/RejectReasonModal.jsx
 *
 * Accessible rejection reason dialog built on ModalDialog (Escape closes, focus trap & restore).
 * Enforces trimmed non-empty reason (1..500 characters) with a live character counter.
 */

import { useEffect, useId, useState } from "react";
import ModalDialog from "../common/ModalDialog.jsx";
import { REJECT_REASON_MAX, validateRejectReason } from "../../utils/adminHelpers.js";
import { Loader2 } from "lucide-react";

export default function RejectReasonModal({
  open,
  title = "Reject Request",
  description = "Provide a clear rejection reason (1 to 500 characters).",
  confirmLabel = "Confirm Reject",
  busy = false,
  errorMessage = null,
  onConfirm,
  onClose,
}) {
  const textareaId = useId();
  const formId = useId();
  const [reasonText, setReasonText] = useState("");
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (open) {
      setReasonText("");
      setTouched(false);
    }
  }, [open]);

  const check = validateRejectReason(reasonText);

  const handleSubmit = (e) => {
    e.preventDefault();
    setTouched(true);
    if (!check.valid || busy) return;
    onConfirm?.(check.trimmed);
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      busy={busy}
      title={title}
      description={description}
      footer={
        <>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-line bg-card text-ink text-xs font-bold hover:border-accent disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
          >
            Cancel
          </button>
          <button
            type="submit"
            form={formId}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
          >
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
            <span>{busy ? "Rejecting..." : confirmLabel}</span>
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-3">
        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label htmlFor={textareaId} className="text-xs font-bold text-ink">
              Rejection reason
            </label>
            <span
              className={`text-[11px] font-semibold tabular-nums ${
                check.length > REJECT_REASON_MAX ? "text-rose-500" : "text-muted"
              }`}
            >
              {check.length} / {REJECT_REASON_MAX}
            </span>
          </div>
          <textarea
            id={textareaId}
            rows={4}
            disabled={busy}
            value={reasonText}
            onChange={(e) => {
              setReasonText(e.target.value);
              if (!touched) setTouched(true);
            }}
            placeholder="Explain why this request is rejected..."
            className="w-full px-3 py-2 rounded-xl border border-line bg-card text-xs text-ink focus-visible:outline-2 focus-visible:outline-accent"
          />
          {touched && !check.valid && (
            <p role="alert" className="mt-1.5 text-[11px] font-semibold text-rose-500">
              {check.error}
            </p>
          )}
        </div>

        {errorMessage && (
          <div role="alert" className="rounded-xl border tone-danger p-3 text-xs font-semibold">
            {errorMessage}
          </div>
        )}
      </form>
    </ModalDialog>
  );
}
