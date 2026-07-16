// TVMaze serves every cached image at two sizes from the same CDN path:
// a "medium" one (e.g. "medium_landscape" for an episode still,
// "medium_portrait" for a show poster - the exact suffix varies by image
// shape) that gets cached into episodes.image_url/shows.poster_url for
// fast-loading thumbnails (see supabase/functions/refresh-shows/index.ts),
// and a single full-resolution variant always named "original_untouched"
// regardless of the medium suffix (confirmed against TVMaze's API - there
// is no parallel "original_landscape"/"original_portrait"). Deriving the
// full-res URL from the cached medium URL at render time avoids caching a
// second, much larger copy of every episode still just for the one view
// (the Episode Sheet hero) that's large enough to need it - stretching the
// medium thumbnail to fill that view is what was causing visibly degraded
// image quality there.
const MEDIUM_SEGMENT = /\/uploads\/images\/medium(?:_\w+)?\//;
const ORIGINAL_SEGMENT = "/uploads/images/original_untouched/";

export function toOriginalTvMazeImage(url: string): string {
  return url.replace(MEDIUM_SEGMENT, ORIGINAL_SEGMENT);
}
