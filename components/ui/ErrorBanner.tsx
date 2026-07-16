// Shared inline error surface for failed reads/writes - a `role="alert"` row
// with an optional retry action, so a failed background fetch doesn't just
// hang silently (previously the case in AppProviders/ShowLayout/SearchView).
// Kept generic enough to reuse for WatchListStore's write-failure surfacing
// too, rather than building a second one-off banner for that later.
export function ErrorBanner({
  message,
  onRetry,
  className = "",
}: {
  message: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={`flex items-center justify-between gap-3 rounded-chip px-4 py-3 text-[13px] font-semibold ${className}`}
      style={{ background: "var(--color-card)", color: "var(--color-destructive)" }}
    >
      <span>{message}</span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          aria-label="Retry"
          className="flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-extrabold text-white"
          style={{ background: "var(--color-destructive)" }}
        >
          <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path
              d="M13.5 8a5.5 5.5 0 1 1-1.6-3.88M13.5 2.5v3.6h-3.6"
              stroke="white"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          Retry
        </button>
      )}
    </div>
  );
}
