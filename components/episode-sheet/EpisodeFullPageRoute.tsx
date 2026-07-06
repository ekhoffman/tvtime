import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { EpisodeFullPage } from "@/components/episode-sheet/EpisodeFullPage";
import { NotFoundView } from "@/components/show-detail/NotFoundView";
import { getEpisodeDetail } from "@/lib/data/episodes";
import type { EpisodeDetail } from "@/lib/data/types";

// Reached via direct/deep-link navigation to /episode/:id (typed URL, page
// refresh, new tab) - anything without backgroundLocation in its
// location.state, per AppRoutes' split. Renders the standalone full-page
// presentation, no background page underneath.
function EpisodeLoading() {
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

export function EpisodeFullPageRoute() {
  const { episodeId } = useParams();
  const id = Number(episodeId);
  const [episode, setEpisode] = useState<EpisodeDetail | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let cancelled = false;
    // Deliberately not resetting `episode` to null here - see the identical
    // note in EpisodeModalRoute. Keeping the outgoing episode on screen
    // until the new one resolves avoids flashing the loading skeleton on
    // every prev/next navigation.
    getEpisodeDetail(id).then((e) => {
      if (cancelled) return;
      if (!e) {
        setNotFound(true);
        return;
      }
      setEpisode(e);
    });
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (notFound) return <NotFoundView label="Episode" />;
  if (!episode) return <EpisodeLoading />;
  return <EpisodeFullPage episode={episode} />;
}
