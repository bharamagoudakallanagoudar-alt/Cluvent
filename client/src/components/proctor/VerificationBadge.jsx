const TONE_CLASSES = {
  success: "cv-badge-success",
  warning: "cv-badge-warning",
  danger: "cv-badge-danger",
  neutral: "cv-badge-neutral",
};

export default function VerificationBadge({ label, tone = "neutral", title, className = "" }) {
  const popClass = tone === "success" || tone === "warning" ? "cv-badge-pop-once" : "";
  return (
    <span
      title={title}
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold leading-tight ${
        TONE_CLASSES[tone] || TONE_CLASSES.neutral
      } ${popClass} ${className}`}
    >
      {label}
    </span>
  );
}
