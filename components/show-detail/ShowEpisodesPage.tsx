import { useOutletContext } from "react-router-dom";
import { EpisodesView } from "@/components/show-detail/EpisodesView";
import type { ShowOutletContext } from "@/components/show-detail/ShowLayout";

// No fetch of its own - show+seasons already came from ShowLayout's own
// fetch, shared via Outlet context (the original Next app re-fetched both
// here too, relying on React's cache() to dedup against the layout's
// identical call - simpler to just share the one result directly instead).
export function ShowEpisodesPage() {
  const { show, seasons } = useOutletContext<ShowOutletContext>();
  return <EpisodesView show={show} initialSeasons={seasons} />;
}
