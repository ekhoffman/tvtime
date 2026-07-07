import { useNavigate, useParams } from "react-router-dom";
import { EpisodeModal } from "@/components/episode-sheet/EpisodeModal";
import { useEpisodeDetail } from "./useEpisodeDetail";

// Reached only when location.state.backgroundLocation is set (a ShowCard or
// EpisodeRow tap) - see AppRoutes' split. If the fetch turns up nothing,
// there's no full-page fallback to show underneath, so just back out instead
// of rendering a NotFoundView inside a bottom sheet.
export function EpisodeModalRoute() {
  const { episodeId } = useParams();
  const id = Number(episodeId);
  const navigate = useNavigate();
  const episode = useEpisodeDetail(id, () => navigate(-1));

  if (!episode) return null;
  return <EpisodeModal episode={episode} />;
}
