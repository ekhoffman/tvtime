import type { CastMember, EpisodeWithWatchState, Season, Show } from "@/lib/data/types";
import { hacksSeason4Episodes as hacksSeason4EpisodeData } from "./episodes.mock";
import { getCatalogEntry } from "@/lib/mock/show-catalog.mock";

type ShowRecord = {
  show: Show;
  cast: CastMember[];
  seasons: Season[];
};

function ep(
  id: number,
  showId: number,
  seasonId: number,
  seasonNumber: number,
  episodeNumber: number,
  name: string,
  watched: boolean
): EpisodeWithWatchState {
  return {
    id,
    showId,
    seasonId,
    seasonNumber,
    episodeNumber,
    name,
    summary: "",
    airdate: "2026-04-03",
    watched,
    watchCount: 1,
  };
}

// Reuses the shared Hacks S4 data from episodes.mock.ts (same show/season, single source of truth).
const hacksSeason4Episodes: EpisodeWithWatchState[] = hacksSeason4EpisodeData.map((episode) => ({
  ...episode,
  watched: false,
  watchCount: 1,
}));

const hacksCatalog = getCatalogEntry(6);

const HACKS: ShowRecord = {
  show: {
    id: hacksCatalog.id,
    name: hacksCatalog.name,
    network: hacksCatalog.network,
    year: hacksCatalog.year,
    status: "Running",
    premiered: "2021-05-13",
    seasonsCount: 4,
    genres: ["Comedy", "Drama"],
    summary:
      "A dark comedy about the relationship between a legendary but insult-comic Vegas headliner and the outcast Gen-Z writer hired to punch up her material.",
    runtimeMinutes: 51,
    airTime: "12:00 AM",
    watchStatus: hacksCatalog.tracked ? "Watching" : "Not Watching",
    progressPercent: 71,
  },
  cast: [
    { id: 1, name: "Jean Smart", character: "Deborah Vance" },
    { id: 2, name: "Hannah Einbinder", character: "Ava Daniels" },
    { id: 3, name: "Carl Clemons-Hopkins", character: "Marcus" },
    { id: 4, name: "Meg Stalter", character: "Kayla" },
  ],
  seasons: [
    { id: 601, showId: 6, number: 1, episodeCount: 10, watchedCount: 10, expanded: false, episodes: [] },
    { id: 602, showId: 6, number: 2, episodeCount: 8, watchedCount: 8, expanded: false, episodes: [] },
    { id: 603, showId: 6, number: 3, episodeCount: 9, watchedCount: 9, expanded: false, episodes: [] },
    { id: 604, showId: 6, number: 4, episodeCount: 11, watchedCount: 0, expanded: true, episodes: hacksSeason4Episodes },
  ],
};

// Identity fields (id/name/network/year/tracked) come from the shared show
// catalog (single source of truth); only the season/episode/genre shape
// specific to this mock detail view is passed in directly.
function minimalShow(
  catalogId: number,
  genres: string[],
  seasonNumber: number,
  episodeNumber: number,
  episodeId: number,
  episodeName: string
): ShowRecord {
  const { id, name, network, year, tracked } = getCatalogEntry(catalogId);
  return {
    show: {
      id,
      name,
      network,
      year,
      status: "Running",
      premiered: `${year}-01-01`,
      seasonsCount: seasonNumber,
      genres,
      summary: "Full synopsis pending TVMaze sync.",
      runtimeMinutes: 45,
      airTime: "9:00 PM",
      watchStatus: tracked ? "Watching" : "Not Watching",
      progressPercent: 0,
    },
    cast: [],
    seasons: [
      {
        id: id * 100 + seasonNumber,
        showId: id,
        number: seasonNumber,
        episodeCount: episodeNumber,
        watchedCount: 0,
        expanded: true,
        episodes: [ep(episodeId, id, id * 100 + seasonNumber, seasonNumber, episodeNumber, episodeName, false)],
      },
    ],
  };
}

const RECORDS: Record<number, ShowRecord> = {
  1: minimalShow(1, ["Comedy", "Drama"], 2, 1, 101, "Episode 1"),
  2: minimalShow(2, ["Comedy", "Drama"], 3, 8, 102, "Ice Chips"),
  3: minimalShow(3, ["Drama", "Sci-Fi"], 2, 9, 103, "Chikhai Bardo"),
  4: minimalShow(4, ["Drama"], 1, 13, 104, "6:00 P.M."),
  5: minimalShow(5, ["Drama", "Thriller"], 4, 3, 105, "Hard Ball"),
  6: HACKS,
  7: minimalShow(7, ["Drama", "Thriller"], 3, 1, 107, "Warlike State"),
  8: minimalShow(8, ["Crime", "Drama"], 5, 4, 108, "The Tragedy of the Commons"),
  9: minimalShow(9, ["Comedy", "Drama"], 3, 10, 109, "So Long, Farewell"),
  10: minimalShow(10, ["Sci-Fi", "Drama"], 1, 1, 110, "Kassa"),
  11: minimalShow(11, ["Comedy", "Drama"], 1, 1, 111, "Legs"),
  // Untracked shows - reachable only via Search, not part of the Watch List yet.
  12: minimalShow(12, ["Drama", "Thriller"], 1, 1, 1201, "When You're Lost in the Darkness"),
  13: minimalShow(13, ["Reality"], 1, 1, 1301, "Cake Week"),
  14: minimalShow(14, ["Drama"], 1, 1, 1401, "Celebration"),
  15: minimalShow(15, ["Drama", "Comedy"], 1, 1, 1501, "Arrivals"),
};

export async function getShowMock(id: number): Promise<Show | null> {
  return RECORDS[id]?.show ?? null;
}

export async function getCastMock(id: number): Promise<CastMember[]> {
  return RECORDS[id]?.cast ?? [];
}

export async function getSeasonsMock(id: number): Promise<Season[]> {
  return RECORDS[id]?.seasons ?? [];
}
