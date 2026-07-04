import type { Episode, EpisodeDetail } from "@/lib/data/types";

const HACKS_SEASON_4_NAMES: [id: number, name: string][] = [
  [106, "Yes, And"],
  [1062, "A Slippery Slope"],
  [1063, "A Gig for the Ages"],
  [1064, "The Roast"],
  [1065, "Bulletproof"],
  [1066, "Original Content"],
  [1067, "Contract Renewal"],
  [1068, "The Vegas Residency"],
  [1069, "Green Room"],
  [1070, "Nothing to Lose"],
  [1071, "The Finale"],
];

// Shared source of truth for Hacks S4 - also consumed by the Watch List mock
// (visible episode + upcomingEpisodes queue) so the two screens agree with each other.
export const hacksSeason4Episodes: Episode[] = HACKS_SEASON_4_NAMES.map(([id, name], i) => ({
  id,
  showId: 6,
  seasonId: 604,
  seasonNumber: 4,
  episodeNumber: i + 1,
  name,
  summary:
    "Ava and Deborah reunite under complicated circumstances as a new writers' room takes shape around them, and old tensions resurface fast.",
  airdate: "2026-04-03",
}));

const HACKS_SEASON_4_IDS = hacksSeason4Episodes.map((e) => e.id);

const HACKS_EPISODES: Record<number, EpisodeDetail> = Object.fromEntries(
  hacksSeason4Episodes.map((episode) => [
    episode.id,
    {
      ...episode,
      showName: "Hacks",
      watched: false,
      watchCount: 1,
      seasonEpisodeIds: HACKS_SEASON_4_IDS,
    },
  ])
);

// Single-episode-season fallbacks for the other Watch List mock cards (101-111, excluding 106).
const SINGLE_EPISODES: Record<number, EpisodeDetail> = {
  101: single(101, 1, "Fleabag", 2, 1, "Episode 1", "2019-03-04"),
  102: single(102, 2, "The Bear", 3, 8, "Ice Chips", "2025-06-25"),
  103: single(103, 3, "Severance", 2, 9, "Chikhai Bardo", "2025-03-07"),
  104: single(104, 4, "The Pitt", 1, 13, "6:00 P.M.", "2025-03-27"),
  105: single(105, 5, "Slow Horses", 4, 3, "Hard Ball", "2024-09-18"),
  107: single(107, 7, "The Diplomat", 3, 1, "Warlike State", "2026-01-15"),
  108: single(108, 8, "Fargo", 5, 4, "The Tragedy of the Commons", "2023-11-30"),
  109: single(109, 9, "Ted Lasso", 3, 10, "So Long, Farewell", "2023-05-31"),
  110: single(110, 10, "Andor", 1, 1, "Kassa", "2022-09-21"),
  111: single(111, 11, "Shrinking", 1, 1, "Legs", "2023-01-27"),
};

function single(
  id: number,
  showId: number,
  showName: string,
  seasonNumber: number,
  episodeNumber: number,
  name: string,
  airdate: string
): EpisodeDetail {
  return {
    id,
    showId,
    showName,
    seasonId: showId * 100 + seasonNumber,
    seasonNumber,
    episodeNumber,
    name,
    summary:
      "Full episode synopsis goes here once wired to the real TVMaze-backed episode record.",
    airdate,
    watched: false,
    watchCount: 1,
    seasonEpisodeIds: [id],
  };
}

const ALL_EPISODES: Record<number, EpisodeDetail> = { ...SINGLE_EPISODES, ...HACKS_EPISODES };

export async function getEpisodeDetailMock(episodeId: number): Promise<EpisodeDetail | null> {
  return ALL_EPISODES[episodeId] ?? null;
}
