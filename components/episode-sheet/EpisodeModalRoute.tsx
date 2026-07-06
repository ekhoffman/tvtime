import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { EpisodeModal } from "@/components/episode-sheet/EpisodeModal";
import { getEpisodeDetail } from "@/lib/data/episodes";
import type { EpisodeDetail } from "@/lib/data/types";

// Reached only when location.state.backgroundLocation is set (a ShowCard or
// EpisodeRow tap) - see AppRoutes' split. If the fetch turns up nothing,
// there's no full-page fallback to show underneath, so just back out instead
// of rendering a NotFoundView inside a bottom sheet.
export function EpisodeModalRoute() {
  const { episodeId } = useParams();
  const id = Number(episodeId);
  const navigate = useNavigate();
  const [episode, setEpisode] = useState<EpisodeDetail | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Deliberately not resetting `episode` to null here - prev/next
    // navigation (arrow keys/swipe) re-hits this same mounted route with a
    // new :episodeId, and clearing it would unmount the sheet (this
    // component returns null while episode is null) for one render, causing
    // it to visibly flash closed and reopen. Keeping the outgoing episode on
    // screen until the new one resolves keeps the sheet's open state stable.
    getEpisodeDetail(id).then((e) => {
      if (cancelled) return;
      if (!e) {
        navigate(-1);
        return;
      }
      setEpisode(e);
    });
    return () => {
      cancelled = true;
    };
  }, [id, navigate]);

  if (!episode) return null;
  return <EpisodeModal episode={episode} />;
}
