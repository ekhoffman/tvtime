import { useNavigate } from "react-router-dom";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { EpisodeSheetContent } from "./EpisodeSheetContent";
import type { EpisodeDetail } from "@/lib/data/types";

export function EpisodeModal({ episode }: { episode: EpisodeDetail }) {
  const navigate = useNavigate();
  return (
    <BottomSheet open onClose={() => navigate(-1)} heightPercent={72}>
      <EpisodeSheetContent episode={episode} />
    </BottomSheet>
  );
}
