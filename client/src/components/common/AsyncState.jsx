import { AlertCircle, Inbox } from "lucide-react";

export function Skeleton({ className = "" }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-xl bg-line/60 ${className}`} />;
}

export function ListSkeleton({ rows = 4, className = "" }) {
  return (
    <div role="status" aria-label="Loading" className={`space-y-3 ${className}`}>
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="rounded-2xl border border-line bg-card p-4 space-y-2">
          <Skeleton className="h-3.5 w-1/3" />
          <Skeleton className="h-3 w-2/3" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ title, message, className = "" }) {
  return (
    <div
      role="status"
      className={`rounded-2xl border border-dashed border-line bg-card/50 p-8 text-center ${className}`}
    >
      <Inbox className="w-6 h-6 text-muted mx-auto mb-2" aria-hidden="true" />
      <p className="text-sm font-bold text-ink">{title}</p>
      {message && <p className="text-xs text-muted mt-1 max-w-md mx-auto">{message}</p>}
    </div>
  );
}

export function ErrorState({ message = "Something went wrong.", onRetry, className = "" }) {
  return (
    <div
      role="alert"
      className={`rounded-2xl border border-rose-500/25 bg-rose-500/5 p-4 flex items-center justify-between gap-3 ${className}`}
    >
      <div className="flex items-start gap-2 text-xs text-rose-600 dark:text-rose-400">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 px-3 py-1.5 rounded-lg border border-rose-500/30 text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 focus-visible:outline-2 focus-visible:outline-accent"
        >
          Retry
        </button>
      )}
    </div>
  );
}
