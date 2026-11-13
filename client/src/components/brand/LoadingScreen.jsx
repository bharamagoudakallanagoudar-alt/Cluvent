export default function LoadingScreen({ message = "Loading..." }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center"
      style={{ backgroundColor: "var(--bg)", color: "var(--ink)" }}
    >
      <svg viewBox="0 0 48 48" className="w-16 h-16" aria-hidden="true" style={{ overflow: "visible" }}>
        <path
          d="M37.02 13.07A17 17 0 1 0 37.02 34.93"
          fill="none"
          stroke="currentColor"
          strokeWidth="7"
        />
        <circle
          cx="38.5"
          cy="24"
          r="3.4"
          fill="none"
          stroke="var(--accent)"
          strokeWidth="1.5"
          className="animate-ping"
          style={{ transformOrigin: "38.5px 24px" }}
        />
        <circle
          cx="38.5"
          cy="24"
          r="3.4"
          fill="var(--accent)"
          className="animate-pulse"
        />
      </svg>
      {message && (
        <p className="mt-4 text-xs font-medium tracking-wide" style={{ color: "var(--muted)" }}>
          {message}
        </p>
      )}
    </div>
  );
}

