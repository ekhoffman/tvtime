// Shown while this page's getEpisodeDetail fetch resolves (direct/deep-link
// navigation to the full-page episode view, as opposed to the intercepted
// modal opened from within the app).
export default function EpisodeLoading() {
  return (
    <div className="flex h-full animate-pulse flex-col" style={{ background: "var(--color-card)" }}>
      <div className="h-[220px] w-full" style={{ background: "var(--color-bg)" }} />
      <div className="px-5 pt-4">
        <div className="h-4 w-24 rounded" style={{ background: "var(--color-bg)" }} />
        <div className="mt-3 h-6 w-2/3 rounded" style={{ background: "var(--color-bg)" }} />
        <div className="mt-4 h-4 w-full rounded" style={{ background: "var(--color-bg)" }} />
        <div className="mt-2 h-4 w-5/6 rounded" style={{ background: "var(--color-bg)" }} />
      </div>
    </div>
  );
}
