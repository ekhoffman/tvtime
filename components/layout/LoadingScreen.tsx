// Shown by RequireAuth (while getSession() resolves) and AppProviders
// (while the watch-list data fetch resolves) in place of the blank screen
// that used to render during both windows - on a slow connection that gap
// otherwise looks indistinguishable from the app being hung.
export function LoadingScreen() {
  return (
    <div className="flex h-full min-h-screen w-full items-center justify-center bg-[var(--color-bg)]">
      <div
        role="status"
        aria-label="Loading"
        className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--color-accent-soft)] border-t-[var(--color-accent)]"
      />
    </div>
  );
}
