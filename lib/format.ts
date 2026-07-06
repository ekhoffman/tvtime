const MIDDLE_DOT = "·";

export function pad2(n: number) {
  return n.toString().padStart(2, "0");
}

// null for specials - TVMaze never numbers them, so there's no S/E code to show.
export function episodeCode(season: number, episode: number | null): string | null {
  if (episode === null) return null;
  return `S${pad2(season)} ${MIDDLE_DOT} E${pad2(episode)}`;
}

// TVMaze's schedule.time is 24-hour "HH:MM" (e.g. "21:00") - PRD §5.3 shows
// air time in 12-hour form (e.g. "12:00 AM").
export function formatAirTime(time: string): string | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!match) return null;
  const hour24 = Number(match[1]);
  const minute = match[2];
  const period = hour24 < 12 ? "AM" : "PM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${minute} ${period}`;
}
