import { useEffect, useState } from "react";
import { imdbCreditsUrl, resolveEpisodeImdbId } from "@/lib/data/imdb";
import type { EpisodeDetail } from "@/lib/data/types";

// Dark mode uses a lightened accent rather than --color-accent: the usual
// accent-soft + full-accent combination measures ~3.9:1 there, under the 4.5:1
// minimum at this text size (see the design handoff's IMDb Link Chip notes).
const CHIP_TEXT = "light-dark(#6a4fd1, #8fb0ff)";

// Renders nothing until an IMDb id is known, and stays hidden if there isn't
// one - no disabled state.
export function ImdbLinkChip({ episode }: { episode: EpisodeDetail }) {
  const [resolved, setResolved] = useState<{ episodeId: number; imdbId: string } | null>(null);

  useEffect(() => {
    if (episode.imdbId) return;
    let cancelled = false;
    resolveEpisodeImdbId(episode).then((imdbId) => {
      if (!cancelled && imdbId) setResolved({ episodeId: episode.id, imdbId });
    });
    return () => {
      cancelled = true;
    };
    // Re-run per episode, not per object identity - the detail object is
    // rebuilt on every refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [episode.id, episode.imdbId]);

  const imdbId = episode.imdbId ?? (resolved?.episodeId === episode.id ? resolved.imdbId : undefined);
  if (!imdbId) return null;

  return (
    <a
      href={imdbCreditsUrl(imdbId)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Cast and crew for "${episode.name}" on IMDb (opens in a new tab)`}
      className="flex items-center gap-[5px] rounded-full px-[11px] py-[5px] text-[11px] font-extrabold tracking-[0.3px]"
      style={{ background: "var(--color-pill)", color: CHIP_TEXT }}
    >
      IMDb
      <svg width="9" height="9" viewBox="0 0 15 15" fill="none" aria-hidden="true">
        <path d="M9 1.6h4.4V6" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M13.2 1.8L7 8" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
        <path
          d="M6 2.4H2.8A1.3 1.3 0 001.5 3.7v7.6A1.3 1.3 0 002.8 12.6h7.6a1.3 1.3 0 001.3-1.3V8.2"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
      </svg>
    </a>
  );
}
