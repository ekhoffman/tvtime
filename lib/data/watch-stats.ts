import { createClient } from "@/lib/supabase/client";
import type { WatchStats } from "@/lib/data/types";

export async function getWatchStats(): Promise<WatchStats> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("get_watch_stats").single();
  if (error) throw new Error(`Failed to load watch stats: ${error.message}`);
  const row = data as { total_minutes: number; episodes_watched: number; shows_finished: number };
  return {
    totalMinutes: Number(row.total_minutes),
    episodesWatched: Number(row.episodes_watched),
    showsFinished: Number(row.shows_finished),
  };
}
