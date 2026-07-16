// Shared inline error surface for failed reads/writes - a `role="alert"` row
// with an optional retry action, so a failed background fetch doesn't just
// hang silently (previously the case in AppProviders/ShowLayout/SearchView).
// Kept generic enough to reuse for WatchListStore's write-failure surfacing
// too, rather than building a second one-off banner for that later.
export function ErrorBanner({
  message,
  onRetry,
  onDismiss,
  className = "",
}: {
  message: string;
  onRetry?: () => void;
  onDismiss?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={`flex items-center justify-between gap-3 rounded-chip px-4 py-3 text-[13px] font-semibold ${className}`}
      style={{ background: "var(--color-card)", color: "var(--color-destructive)" }}
    >
      <span>{message}</span>
      <div className="flex shrink-0 items-center gap-2">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            aria-label="Retry"
            className="flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-extrabold text-white"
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
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss"
            className="flex items-center rounded-full p-1.5"
            style={{ color: "var(--color-destructive)" }}
          >
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M3 3l10 10M13 3L3 13"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}
