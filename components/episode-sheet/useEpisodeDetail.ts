import { useEffect, useState } from "react";
import { getAdjacentEpisodeIds } from "@/lib/data/episode-utils";
import { getCachedEpisodeDetail, getEpisodeDetail, prefetchEpisodeDetail } from "@/lib/data/episodes";
import { useUser } from "@/lib/state/UserProvider";
import type { EpisodeDetail } from "@/lib/data/types";

// Shared fetch-with-cancellation logic for EpisodeFullPageRoute and
// EpisodeModalRoute - they used to each hand-roll an identical copy of this,
// differing only in what happens when the episode can't be found (each
// passes its own onNotFound to handle that distinctly: NotFoundView vs
// navigating back out of the modal).
export function useEpisodeDetail(id: number, onNotFound: () => void): EpisodeDetail | null {
  const { id: userId } = useUser();
  const [episode, setEpisode] = useState<EpisodeDetail | null>(null);

  // Adjust state during render (React's escape hatch for "a prop changed,
  // re-derive state from it") rather than in the effect below, so a
  // prefetched neighbor (see prefetchEpisodeDetail) appears the instant
  // :episodeId changes instead of one render later. Falls through to
  // keeping the previous episode on screen when there's no cache entry -
  // see the comment on the fetch effect below for why that matters.
  const [renderedFor, setRenderedFor] = useState(id);
  if (id !== renderedFor) {
    setRenderedFor(id);
    const cached = getCachedEpisodeDetail(id, userId);
    if (cached) setEpisode(cached);
  }

  useEffect(() => {
    let cancelled = false;

    // Deliberately not resetting `episode` to null here on a cache miss -
    // prev/next navigation (arrow keys/swipe) re-hits this same mounted
    // route with a new :episodeId, and clearing it would unmount whatever's
    // rendering it (the modal, or force the full-page skeleton) for one
    // render, causing a visible flash. Keeping the outgoing episode on
    // screen until the new one resolves keeps things stable.
    getEpisodeDetail(id, userId).then((e) => {
      if (cancelled) return;
      if (!e) {
        onNotFound();
        return;
      }
      setEpisode(e);

      // Warm the sheet's likely next moves (swipe/arrow to either neighbor)
      // so their data and still image are already sitting in cache by the
      // time someone navigates there.
      const { prevId, nextId } = getAdjacentEpisodeIds(e);
      if (prevId) prefetchEpisodeDetail(prevId, userId);
      if (nextId) prefetchEpisodeDetail(nextId, userId);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, userId]);

  return episode;
}
