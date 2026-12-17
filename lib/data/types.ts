// Shared repository-layer types returned by the Supabase-backed implementations
// in lib/data/*.

export type UserProfile = {
  id: string;
  email: string;
  /** set while a Supabase email change is awaiting confirmation via the link sent to this address */
  pendingEmail?: string;
};

export type ShowSummary = {
  id: number;
  name: string;
  posterUrl?: string;
  network?: string;
  year?: string;
};

export type Show = ShowSummary & {
  status: "Running" | "Ended" | string;
  premiered: string;
  seasonsCount: number;
  genres: string[];
  summary: string;
  runtimeMinutes: number;
  airTime?: string;
  backdropUrl?: string;
  watchStatus: "Watching" | "Not Watching";
  progressPercent: number;
};

export type CastMember = {
  id: number;
  name: string;
  character: string;
  imageUrl?: string;
};

export type Episode = {
  id: number;
  showId: number;
  seasonId: number;
  seasonNumber: number;
  /** null for specials - TVMaze never numbers them. */
  episodeNumber: number | null;
  name: string;
  summary: string;
  airdate: string;
  /** Exact UTC air time, when TVMaze has a set time for it (absent for e.g. streaming drops) - see hasAired. */
  airstamp?: string;
  imageUrl?: string;
  /** TVMaze-flagged special (significant or insignificant) - excluded from the Watch List and progress. */
  isSpecial: boolean;
  /** Set when this is the last episode of its season ("season") or of the
   *  whole show ("series") - only populated by the Watch List's own loader
   *  (see lib/data/finale.ts), so it travels with the episode as cards
   *  advance through their queue client-side. */
  finale?: "season" | "series";
  /** IMDb title id (e.g. "tt1234567") once resolved via TMDB and cached; absent until then or if there's no match. */
  imdbId?: string;
  /** ISO timestamp of the last TMDB lookup attempt, hit or miss - lets a miss be retried later instead of on every open. */
  imdbCheckedAt?: string;
};

export type EpisodeWithWatchState = Episode & {
  watched: boolean;
  watchCount: number;
};

export type Season = {
  id: number;
  showId: number;
  number: number;
  /** Every regular episode TVMaze has logged for this season, aired or not -
   *  used for completion checks (season checkmark fill/tap, auto-expand),
   *  which should still treat a season with unaired episodes left as
   *  unfinished. */
  episodeCount: number;
  watchedCount: number;
  /** Denominator for the progress bar/ratio display specifically: aired
   *  episodes, plus any unaired one someone's confirmed watching anyway (see
   *  the Unaired Episode modal) - excludes plain unaired-and-unwatched
   *  episodes, so an actively-airing season doesn't read as permanently
   *  stuck at a low percent. */
  progressTotal: number;
  expanded: boolean;
  /** True for the synthetic "Specials" group (id -1) appended after the last real season. */
  isSpecials: boolean;
  episodes: EpisodeWithWatchState[];
};

/** SERIES_FINALE renders as the same "FINALE" text as FINALE, just styled
 *  differently - see ShowCard. */
export type WatchListBadge = "LATEST" | "NEW" | "PREMIERE" | "FINALE" | "SERIES_FINALE";

/** A card in one of the Watch List's four sections. */
export type WatchListCard = {
  show: ShowSummary;
  episode: Episode;
  watched: boolean;
  watchCount: number;
  /** remaining unwatched episodes for this show, in order, after `episode` */
  upcomingEpisodes: Episode[];
  badge?: WatchListBadge | null;
  /** ISO timestamp of the most recent watch this card represents - only
   *  meaningful for entries in WatchListSections.watched (live cards don't
   *  need it). Lets the client-side reducers recompute whether a show
   *  should move between Watch Next/Watch Later after a mark/unmark,
   *  mirroring getWatchListSections' own isActive rule instead of leaving a
   *  card stuck in its origin section until the next full reload. */
  watchedAt?: string;
};

export type WatchListSections = {
  /** Oldest-first (most recently watched last, at the bottom, closest to Watch Next). */
  watched: WatchListCard[];
  /** Whether there are older watched episodes beyond what's currently loaded. */
  hasMoreWatched: boolean;
  watchNext: WatchListCard[];
  watchLater: WatchListCard[];
  notStarted: WatchListCard[];
}

/** One page of the Watched section - shared shape between the initial load
 *  (fetchTrackedShowsInfo/getLiveTrioSections's independent sibling) and
 *  "Show more" (getMoreWatchedEpisodes), since both wrap fetchWatchedPage. */
export type WatchedPage = { cards: WatchListCard[]; hasMore: boolean };

export type SearchResult = ShowSummary & {
  tracked: boolean;
  /** Tracked with every aired regular episode watched - only meaningful
   *  alongside tracked: true. Computed server-side (see searchShows) rather
   *  than from the client's WatchListStore, which only has a partial,
   *  paginated view of watch history and would miss a show that's complete
   *  but hasn't been watched recently. */
  complete: boolean;
};

/** Full detail for the Episode Bottom Sheet, including adjacency for the dots carousel. */
export type EpisodeDetail = EpisodeWithWatchState & {
  showName: string;
  /** Ordered ids for dots + swipe adjacency: every regular episode of the
   *  show (spanning all seasons, not just this one) for a regular episode,
   *  or every special for the show for a special - see getEpisodeDetail. */
  episodeIds: number[];
  /** Fresh, authoritative tracked_shows lookup for this episode's show - lets
   *  EpisodeSheetContent reconcile the client store's isShowTracked the same
   *  way ShowHeader does (see WatchListStore's reconcileTrackedFromServer),
   *  since the Episode Sheet can be reached without ever visiting Show
   *  Detail first (e.g. a direct link to EpisodeFullPageRoute). */
  showTracked: boolean;
};


/** Profile metrics shown as cards at the top of Settings. */
export type WatchStats = {
  /** Sum of watched episode runtimes, rewatches included. */
  totalMinutes: number;
  episodesWatched: number;
  /** Tracked shows with every regular episode watched. */
  showsFinished: number;
};
