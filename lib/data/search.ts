"use server";

import type { SearchResult } from "@/lib/data/types";
import { createClient } from "@/lib/supabase/server";
import { searchShows as searchTvMazeShows } from "@/lib/tvmaze/client";

export async function searchShows(query: string): Promise<SearchResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const supabase = await createClient();
  const [shows, {
    data: { user },
  }] = await Promise.all([searchTvMazeShows(trimmed), supabase.auth.getUser()]);

  let trackedIds = new Set<number>();
  if (user && shows.length > 0) {
    const { data } = await supabase
      .from("tracked_shows")
      .select("show_id")
      .eq("user_id", user.id)
      .is("removed_at", null)
      .in(
        "show_id",
        shows.map((s) => s.id),
      );
    trackedIds = new Set((data ?? []).map((r) => r.show_id));
  }

  return shows.map((s) => ({
    id: s.id,
    name: s.name,
    // medium (~210x295) rather than original (~680x1000): search results are
    // small thumbnails, and skipping the full-size image avoids needing any
    // resize step (Next's image optimizer can't run on Cloudflare Workers
    // without paying for the Images product, which this app doesn't need).
    posterUrl: s.image?.medium ?? s.image?.original ?? undefined,
    network: s.network?.name ?? s.webChannel?.name ?? undefined,
    year: s.premiered ? s.premiered.slice(0, 4) : undefined,
    tracked: trackedIds.has(s.id),
  }));
}
