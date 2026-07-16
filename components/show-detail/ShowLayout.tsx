import { useEffect, useState } from "react";
import { Outlet, useParams } from "react-router-dom";
import { ShowHeader } from "@/components/show-detail/ShowHeader";
import { NotFoundView } from "@/components/show-detail/NotFoundView";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { getCastMembers, getSeasons, getShowDetail } from "@/lib/data/shows";
import { useUser } from "@/lib/state/UserProvider";
import type { CastMember, Season, Show } from "@/lib/data/types";

export type ShowOutletContext = { show: Show; seasons: Season[]; cast: CastMember[] };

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

// Fetches show+seasons+cast once and shares them with the About/Episodes
// child routes via Outlet context, rather than each child re-fetching (the
// original Next app relied on React's cache() for that dedup - gone now
// that there's no per-request server render to scope it to).
//
// Cast is fetched here alongside show/seasons rather than left to
// ShowAboutPage's own effect (as an earlier version of this file did) - that
// arrangement meant ShowAboutPage's getCastMembers call could only ever start
// after this component's own fetch had already resolved (it only mounts via
// <Outlet> once `data` is set), which both serialized a fetch that has no
// real dependency on show/seasons, and defeated ensureShowCached's in-flight
// dedup every time (its Map entry is evicted via .finally() the instant the
// first ensureShowCached call settles - always earlier than a mount-gated
// second call could ever be). Fetching all three together here lets them
// share one ensureShowCached execution for real.
export function ShowLayout() {
  const { id } = useParams();
  const showId = Number(id);
  const { id: userId } = useUser();
  const [data, setData] = useState<ShowOutletContext | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState(false);
  const [retryToken, setRetryToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    // Intentional: reset immediately to the loading state when showId
    // changes (navigating between shows), rather than briefly keeping the
    // previous show's data on screen while the new fetch is in flight.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setData(null);
    setNotFound(false);
    setError(false);
    Promise.all([getShowDetail(showId, userId), getSeasons(showId, userId), getCastMembers(showId)])
      .then(([show, seasons, cast]) => {
        if (cancelled) return;
        if (!show) {
          setNotFound(true);
          return;
        }
        setData({ show, seasons, cast });
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [showId, userId, retryToken]);

  if (notFound) return <NotFoundView label="Show" />;
  if (error) {
    return (
      <div className="px-5 pt-4">
        <ErrorBanner message="Couldn't load this show." onRetry={() => setRetryToken((t) => t + 1)} />
      </div>
    );
  }
  if (!data) return <ShowLoading />;

  return (
    <div>
      <ShowHeader show={data.show} seasons={data.seasons} />
      <Outlet context={data} />
    </div>
  );
}
