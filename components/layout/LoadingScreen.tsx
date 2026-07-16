// Shown by RequireAuth while getSession() resolves, in place of the blank
// screen that used to render during that window - on a slow connection that
// gap otherwise looks indistinguishable from the app being hung. AppProviders
// used to gate on this too while the watch-list fetch resolved, but no longer
// does - it mounts its subtree immediately and lets WatchListView's own
// section-level skeletons (see WatchListCardSkeleton) cover that wait
// instead, so real content can appear per-section as each fetch resolves.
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
