import { createClient } from "@/lib/supabase/client";
import { getEpisodeImdbId, isTmdbConfigured } from "@/lib/tmdb/client";
import { getShowImdbId } from "@/lib/tvmaze/client";
import type { EpisodeDetail } from "@/lib/data/types";

// A miss (TMDB doesn't know the episode yet, common for a just-aired one) is
// retried after this long rather than on every open.
const MISS_RETRY_MS = 7 * 24 * 60 * 60 * 1000;

export function imdbCreditsUrl(imdbId: string): string {
  return `https://www.imdb.com/title/${imdbId}/fullcredits`;
}

// Specials are unnumbered on TVMaze, so there's no season/episode pair to
// look up on TMDB (and its season 0 numbering wouldn't line up anyway).
export function needsImdbLookup(episode: EpisodeDetail, now = Date.now()): boolean {
  if (episode.imdbId || episode.isSpecial || episode.episodeNumber === null) return false;
  if (!episode.imdbCheckedAt) return true;
  return now - new Date(episode.imdbCheckedAt).getTime() > MISS_RETRY_MS;
}

// Resolves and caches an episode's IMDb id (see episodes.imdb_id). Returns
// null - never throws - on a miss or any lookup failure, since the chip is
// a nicety that must not break the sheet; failures are deliberately not
// recorded as checked, so a transient network error retries next open.
export async function resolveEpisodeImdbId(episode: EpisodeDetail): Promise<string | null> {
  if (episode.imdbId) return episode.imdbId;
  if (!isTmdbConfigured() || !needsImdbLookup(episode)) return null;

  try {
    const showImdbId = await getShowImdbId(episode.showId);
    const imdbId = showImdbId ? await getEpisodeImdbId(showImdbId, episode.seasonNumber, episode.episodeNumber!) : null;

    await createClient()
      .from("episodes")
      .update({ imdb_id: imdbId, imdb_checked_at: new Date().toISOString() })
      .eq("id", episode.id);
    return imdbId;
  } catch {
    return null;
  }
}
