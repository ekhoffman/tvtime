const MIDDLE_DOT = "·";

export function pad2(n: number) {
  return n.toString().padStart(2, "0");
}

export function episodeCode(season: number, episode: number) {
  return `S${pad2(season)} ${MIDDLE_DOT} E${pad2(episode)}`;
}
