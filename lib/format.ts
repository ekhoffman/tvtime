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

// Compact total watch time for the profile stat card: "45m", "3h 20m", "12d 4h".
export function formatWatchTime(totalMinutes: number): string {
  const minutes = Math.max(0, Math.round(totalMinutes));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${minutes % 60}m`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}
