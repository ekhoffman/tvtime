// Thin typed wrappers over TVMaze's public REST API (https://www.tvmaze.com/api).
// No auth required. Shapes here only include the fields we actually consume.

const TVMAZE_BASE = "https://api.tvmaze.com";

type TvMazeImage = { medium: string | null; original: string | null } | null;

export type TvMazeShow = {
  id: number;
  name: string;
  status: string;
  premiered: string | null;
  ended: string | null;
  averageRuntime: number | null;
  genres: string[];
  summary: string | null;
  image: TvMazeImage;
  network: { name: string; country: { code: string } | null } | null;
  webChannel: { name: string; country: { code: string } | null } | null;
  rating: { average: number | null };
  weight: number;
  // "HH:MM" 24-hour, or "" if TVMaze has no regular timeslot for this show.
  schedule: { time: string; days: string[] };
};

export type TvMazeSeason = {
  id: number;
  number: number;
  premiereDate: string | null;
  /** Planned episode count for the season - null when TVMaze doesn't know it yet. */
  episodeOrder: number | null;
  image: TvMazeImage;
};

// 'significant_special'/'insignificant_special' are TVMaze's two flavors of
// non-season special (e.g. a Christmas special vs. a short interstitial) -
// this app treats both identically, just as "not a regular episode".
export type TvMazeEpisodeType = "regular" | "significant_special" | "insignificant_special";

export type TvMazeEpisode = {
  id: number;
  name: string;
  season: number;
  // TVMaze never numbers specials (always null for type !== "regular").
  number: number | null;
  type: TvMazeEpisodeType;
  airdate: string | null;
  // "HH:MM" in the network's own timezone, or "" when there's no set time
  // (typically a streaming drop).
  airtime: string;
  // Full UTC instant - but only meaningful when airtime is set; without one
  // TVMaze fills in a placeholder noon UTC on the airdate.
  airstamp: string | null;
  runtime: number | null;
  summary: string | null;
  image: TvMazeImage;
};

export type TvMazeCastCredit = {
  person: { name: string; image: TvMazeImage };
  character: { name: string };
};

export type TvMazeShowFull = TvMazeShow & {
  _embedded: {
    seasons: TvMazeSeason[];
    cast: TvMazeCastCredit[];
  };
  episodes: TvMazeEpisode[];
};

async function tvMazeGet<T>(path: string): Promise<T | null> {
  const res = await fetch(`${TVMAZE_BASE}${path}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`TVMaze request failed (${res.status}): ${path}`);
  return res.json();
}

export async function searchShows(query: string): Promise<TvMazeShow[]> {
  const results = await tvMazeGet<{ show: TvMazeShow }[]>(`/search/shows?q=${encodeURIComponent(query)}`);
  return (results ?? []).map((r) => r.show);
}

// Two requests, not one embed[]=episodes call: TVMaze silently ignores
// ?specials=1 when episodes are embedded on the show endpoint (confirmed by
// hand - embedding still returns only regular episodes), so specials are
// only reachable via this show's own dedicated episodes endpoint.
export async function getShowFull(showId: number): Promise<TvMazeShowFull | null> {
  const [show, episodes] = await Promise.all([
    tvMazeGet<TvMazeShow & { _embedded: { seasons: TvMazeSeason[]; cast: TvMazeCastCredit[] } }>(
      `/shows/${showId}?embed[]=cast&embed[]=seasons`,
    ),
    tvMazeGet<TvMazeEpisode[]>(`/shows/${showId}/episodes?specials=1`),
  ]);
  if (!show) return null;
  return { ...show, episodes: episodes ?? [] };
}

// Dedicated cast-only endpoint (same shape as show.embed[]=cast) - used to
// cheaply backfill cast_members for an already-cached show, without
// re-pulling the full show/episodes payload just for this.
export async function getShowCast(showId: number): Promise<TvMazeCastCredit[]> {
  return (await tvMazeGet<TvMazeCastCredit[]>(`/shows/${showId}/cast`)) ?? [];
}

// TVMaze only exposes IMDb ids per show (externals.imdb), never per episode.
export async function getShowImdbId(showId: number): Promise<string | null> {
  const show = await tvMazeGet<{ externals: { imdb: string | null } | null }>(`/shows/${showId}`);
  return show?.externals?.imdb ?? null;
}
