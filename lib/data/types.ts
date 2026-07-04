// Shared repository-layer types. Phase 1 implementations (lib/mock/*) and Phase 3
// Supabase-backed implementations (lib/data/*) both return these same shapes, so
// components never need to change when the backend swap happens.

export type UserProfile = {
  email: string;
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
  episodeNumber: number;
  name: string;
  summary: string;
  airdate: string;
  imageUrl?: string;
};

export type EpisodeWithWatchState = Episode & {
  watched: boolean;
  watchCount: number;
};

export type Season = {
  id: number;
  showId: number;
  number: number;
  episodeCount: number;
  watchedCount: number;
  expanded: boolean;
  episodes: EpisodeWithWatchState[];
};

/** A card in one of the Watch List's four sections. */
export type WatchListCard = {
  show: ShowSummary;
  episode: Episode;
  watched: boolean;
  watchCount: number;
  /** remaining unwatched episodes for this show, in order, after `episode` */
  upcomingEpisodes: Episode[];
  badge?: "LATEST" | "NEW" | null;
};

export type WatchListSections = {
  watched: WatchListCard[];
  watchNext: WatchListCard[];
  watchLater: WatchListCard[];
  notStarted: WatchListCard[];
};

export type SearchResult = ShowSummary & {
  tracked: boolean;
};

/** Full detail for the Episode Bottom Sheet, including season adjacency for the dots carousel. */
export type EpisodeDetail = EpisodeWithWatchState & {
  showName: string;
  /** ordered episode ids for every episode in this season, for dots + swipe adjacency */
  seasonEpisodeIds: number[];
};

