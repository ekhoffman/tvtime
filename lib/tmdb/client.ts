const TMDB_BASE = "https://api.themoviedb.org/3";

// Accepts either a v3 API key (short hex string, sent as ?api_key=) or a v4
// read-access token (a JWT, sent as a Bearer header) - TMDB hands out both
// from the same settings page and it's easy to copy the wrong one.
const apiKey = import.meta.env.VITE_TMDB_API_KEY?.trim();

export function isTmdbConfigured(): boolean {
  return Boolean(apiKey);
}

async function tmdbGet<T>(path: string, params: Record<string, string> = {}): Promise<T | null> {
  if (!apiKey) return null;
  const url = new URL(`${TMDB_BASE}${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const isBearer = apiKey.startsWith("eyJ");
  if (!isBearer) url.searchParams.set("api_key", apiKey);

  const res = await fetch(url, isBearer ? { headers: { Authorization: `Bearer ${apiKey}` } } : undefined);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`TMDB request failed (${res.status}): ${path}`);
  return res.json();
}

// Show-level ids barely ever change, so a session-lifetime memo saves the
// /find round trip when paging through a show's episodes.
const tmdbShowIdByImdb = new Map<string, number | null>();

async function findTmdbShowId(showImdbId: string): Promise<number | null> {
  if (tmdbShowIdByImdb.has(showImdbId)) return tmdbShowIdByImdb.get(showImdbId)!;
  const result = await tmdbGet<{ tv_results: { id: number }[] }>(`/find/${showImdbId}`, { external_source: "imdb_id" });
  const id = result?.tv_results[0]?.id ?? null;
  tmdbShowIdByImdb.set(showImdbId, id);
  return id;
}

/** The episode's own IMDb title id, or null if TMDB has no match / no IMDb id for it. */
export async function getEpisodeImdbId(
  showImdbId: string,
  seasonNumber: number,
  episodeNumber: number,
): Promise<string | null> {
  const tmdbShowId = await findTmdbShowId(showImdbId);
  if (tmdbShowId === null) return null;
  const ids = await tmdbGet<{ imdb_id: string | null }>(
    `/tv/${tmdbShowId}/season/${seasonNumber}/episode/${episodeNumber}/external_ids`,
  );
  return ids?.imdb_id || null;
}
