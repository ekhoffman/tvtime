import type { Episode, WatchListCard, WatchListSections } from "@/lib/data/types";
import { hacksSeason4Episodes } from "@/lib/mock/episodes.mock";

function ep(id: number, showId: number, season: number, episode: number, name: string, airdate = "2026-04-03"): Episode {
  return {
    id,
    showId,
    seasonId: showId * 100 + season,
    seasonNumber: season,
    episodeNumber: episode,
    name,
    summary: "",
    airdate,
  };
}

function card(
  showId: number,
  showName: string,
  episode: Episode,
  opts: {
    watched?: boolean;
    watchCount?: number;
    upcomingEpisodes?: Episode[];
    badge?: WatchListCard["badge"];
  } = {}
): WatchListCard {
  return {
    show: { id: showId, name: showName },
    episode,
    watched: opts.watched ?? false,
    watchCount: opts.watchCount ?? 1,
    upcomingEpisodes: opts.upcomingEpisodes ?? [],
    badge: opts.badge ?? null,
  };
}

const watched: WatchListCard[] = [
  card(1, "Fleabag", ep(101, 1, 2, 1, "Episode 1"), { watched: true, watchCount: 2 }),
  card(2, "The Bear", ep(102, 2, 3, 8, "Ice Chips"), { watched: true }),
  card(3, "Severance", ep(103, 3, 2, 9, "Chikhai Bardo"), { watched: true }),
];

const thePittUpcoming: Episode[] = [
  ep(1041, 4, 1, 14, "7:00 P.M."),
  ep(1042, 4, 1, 15, "8:00 P.M."),
];

const theDiplomatUpcoming: Episode[] = [
  ep(1071, 7, 3, 2, "The Coup"),
  ep(1072, 7, 3, 3, "Alliance of Convenience"),
  ep(1073, 7, 3, 4, "Off the Record"),
];

const fargoUpcoming: Episode[] = [ep(1081, 8, 5, 5, "The Tenant")];

const andorUpcoming: Episode[] = [
  ep(1101, 10, 1, 2, "That Would Be Me"),
  ep(1102, 10, 1, 3, "Reckoning"),
  ep(1103, 10, 1, 4, "Aldhani"),
];

const shrinkingUpcoming: Episode[] = [
  ep(1111, 11, 1, 2, "Cheesecake"),
  ep(1112, 11, 1, 3, "Woof"),
  ep(1113, 11, 1, 4, "Guilty Bystander"),
];

const watchNext: WatchListCard[] = [
  card(4, "The Pitt", ep(104, 4, 1, 13, "6:00 P.M."), { upcomingEpisodes: thePittUpcoming }),
  card(5, "Slow Horses", ep(105, 5, 4, 3, "Hard Ball"), { badge: "LATEST" }),
  card(6, "Hacks", hacksSeason4Episodes[0], { upcomingEpisodes: hacksSeason4Episodes.slice(1), badge: "NEW" }),
  card(7, "The Diplomat", ep(107, 7, 3, 1, "Warlike State"), { upcomingEpisodes: theDiplomatUpcoming }),
];

const watchLater: WatchListCard[] = [
  card(8, "Fargo", ep(108, 8, 5, 4, "The Tragedy of the Commons"), { upcomingEpisodes: fargoUpcoming }),
  card(9, "Ted Lasso", ep(109, 9, 3, 10, "So Long, Farewell")),
];

const notStarted: WatchListCard[] = [
  card(10, "Andor", ep(110, 10, 1, 1, "Kassa"), { upcomingEpisodes: andorUpcoming }),
  card(11, "Shrinking", ep(111, 11, 1, 1, "Legs"), { upcomingEpisodes: shrinkingUpcoming }),
];

const sections: WatchListSections = { watched, watchNext, watchLater, notStarted };

export async function getWatchListSectionsMock(): Promise<WatchListSections> {
  return sections;
}
