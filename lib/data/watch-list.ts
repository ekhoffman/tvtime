import type { WatchListSections } from "@/lib/data/types";
import { getWatchListSectionsMock } from "@/lib/mock/watch-list.mock";

// Phase 1: mock-backed. Phase 3(d) replaces the body with a real Supabase query
// (tracked_shows + watched_episodes, section rules per PRD 5.1) using the same signature.
export async function getWatchListSections(_userId: string): Promise<WatchListSections> {
  return getWatchListSectionsMock();
}
