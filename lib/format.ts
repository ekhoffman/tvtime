const MIDDLE_DOT = "·";

export function pad2(n: number) {
  return n.toString().padStart(2, "0");
}

// null for specials - TVMaze never numbers them, so there's no S/E code to show.
export function episodeCode(season: number, episode: number | null): string | null {
  if (episode === null) return null;
  return `S${pad2(season)} ${MIDDLE_DOT} E${pad2(episode)}`;
}
