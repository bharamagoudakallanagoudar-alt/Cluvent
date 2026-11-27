const TONE_CLASSES = {
  success:
    "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
  warning:
    "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25",
  danger: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25",
  neutral: "bg-line/50 text-muted border-line",
};

export default function VerificationBadge({ label, tone = "neutral", title, className = "" }) {
  return (
    <span
      title={title}
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold leading-tight ${
        TONE_CLASSES[tone] || TONE_CLASSES.neutral
      } ${className}`}
    >
      {label}
    </span>
  );
}
