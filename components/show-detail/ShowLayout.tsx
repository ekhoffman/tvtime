import { useEffect, useState } from "react";
import { Outlet, useParams } from "react-router-dom";
import { ShowHeader } from "@/components/show-detail/ShowHeader";
import { NotFoundView } from "@/components/show-detail/NotFoundView";
import { getSeasons, getShowDetail } from "@/lib/data/shows";
import type { Season, Show } from "@/lib/data/types";

export type ShowOutletContext = { show: Show; seasons: Season[] };

function ShowLoading() {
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

// Fetches show+seasons once and shares them with the About/Episodes child
// routes via Outlet context, rather than each child re-fetching (the
// original Next app relied on React's cache() for that dedup - gone now
// that there's no per-request server render to scope it to).
export function ShowLayout() {
  const { id } = useParams();
  const showId = Number(id);
  const [data, setData] = useState<ShowOutletContext | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let cancelled = false;
    // Intentional: reset immediately to the loading state when showId
    // changes (navigating between shows), rather than briefly keeping the
    // previous show's data on screen while the new fetch is in flight.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setData(null);
    setNotFound(false);
    Promise.all([getShowDetail(showId), getSeasons(showId)]).then(([show, seasons]) => {
      if (cancelled) return;
      if (!show) {
        setNotFound(true);
        return;
      }
      setData({ show, seasons });
    });
    return () => {
      cancelled = true;
    };
  }, [showId]);

  if (notFound) return <NotFoundView label="Show" />;
  if (!data) return <ShowLoading />;

  return (
    <div>
      <ShowHeader show={data.show} seasons={data.seasons} />
      <Outlet context={data} />
    </div>
  );
}
