// Shown while ShowLayout's fetch (getShowDetail + getSeasons) resolves - a
// rough skeleton of the header shape so navigation feels immediate instead
// of a blank frame, since this route is server-rendered per request.
export default function ShowLoading() {
  return (
    <div className="animate-pulse">
      <div className="h-[220px] w-full" style={{ background: "var(--color-card)" }} />
      <div className="px-5 pt-4">
        <div className="h-7 w-2/3 rounded" style={{ background: "var(--color-card)" }} />
        <div className="mt-2 h-4 w-1/2 rounded" style={{ background: "var(--color-card)" }} />
        <div className="mt-3.5 h-1.5 w-full rounded-full" style={{ background: "var(--color-card)" }} />
        <div className="mt-4.5 h-8 w-full rounded" style={{ background: "var(--color-card)" }} />
      </div>
    </div>
  );
}
