// Shown while this page's own getSeasons fetch resolves (the layout's
// ShowHeader has typically already rendered by this point).
export default function EpisodesLoading() {
  return (
    <div className="animate-pulse px-5 pb-10 pt-3.5">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="mb-3 h-16 rounded-card" style={{ background: "var(--color-card)" }} />
      ))}
    </div>
  );
}
