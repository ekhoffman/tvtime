import type { Episode, WatchListBadge } from "@/lib/data/types";

export type FinaleKind = "season" | "series";

// TVMaze never flags finales directly, so this infers them - and errs toward
// no badge over a wrong one (a FINALE on an episode that isn't one is worse
// than a missing badge). An episode is its season's finale when any of:
//   - its number matches the season's planned episode count (TVMaze's
//     episodeOrder, stored as seasons.episode_order) - the main signal, and
//     the only one that works while a season is still airing;
//   - a later season already has episodes listed - an earlier season can't
//     still be growing, so its last listed episode is its last;
//   - the show has Ended - every season is complete.
// It's the SERIES finale when it's also the last regular episode of an
// Ended show.
//
// `episodes` must be one show's regular (non-special) episodes - specials
// never count toward a season's length or end.
export function computeFinales(
  episodes: Episode[],
  showStatus: string,
  episodeOrderBySeasonNumber: Map<number, number | null>,
): Map<number, FinaleKind> {
  const lastBySeason = new Map<number, Episode>();
  for (const ep of episodes) {
    if (ep.episodeNumber === null) continue;
    const prev = lastBySeason.get(ep.seasonNumber);
    if (!prev || ep.episodeNumber > (prev.episodeNumber ?? 0)) lastBySeason.set(ep.seasonNumber, ep);
  }
  if (lastBySeason.size === 0) return new Map();

  const ended = showStatus === "Ended";
  const maxSeason = Math.max(...lastBySeason.keys());
  const finales = new Map<number, FinaleKind>();

  for (const [seasonNumber, last] of lastBySeason) {
    const episodeOrder = episodeOrderBySeasonNumber.get(seasonNumber) ?? null;
    const reachedPlannedEnd = episodeOrder !== null && last.episodeNumber === episodeOrder;
    // TVMaze's episodeOrder can lag behind (e.g. a season extended after
    // it was first announced) - if more episodes are listed than it
    // planned, it's stale, so only the other two signals are trusted.
    const isFinale = reachedPlannedEnd || seasonNumber < maxSeason || ended;
    if (!isFinale) continue;
    finales.set(last.id, ended && seasonNumber === maxSeason ? "series" : "season");
  }
  return finales;
}

// A finale outranks every other badge, PREMIERE included: a premiere is
// already obvious from the card's own E01 episode code, a finale can't be
// read off anything else on the card. Returns `fallback` for a non-finale.
export function withFinaleBadge(episode: Episode, fallback: WatchListBadge | null | undefined): WatchListBadge | null {
  if (episode.finale === "series") return "SERIES_FINALE";
  if (episode.finale === "season") return "FINALE";
  return fallback ?? null;
}
