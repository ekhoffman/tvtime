import { useEffect, useState } from "react";
import { getEpisodeDetail } from "@/lib/data/episodes";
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

  useEffect(() => {
    let cancelled = false;
    // Deliberately not resetting `episode` to null here - prev/next
    // navigation (arrow keys/swipe) re-hits this same mounted route with a
    // new :episodeId, and clearing it would unmount whatever's rendering it
    // (the modal, or force the full-page skeleton) for one render, causing a
    // visible flash. Keeping the outgoing episode on screen until the new
    // one resolves keeps things stable.
    getEpisodeDetail(id, userId).then((e) => {
      if (cancelled) return;
      if (!e) {
        onNotFound();
        return;
      }
      setEpisode(e);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, userId]);

  return episode;
}
