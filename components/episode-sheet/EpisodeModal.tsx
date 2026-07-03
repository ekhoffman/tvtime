"use client";

import { useRouter } from "next/navigation";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { EpisodeSheetContent } from "./EpisodeSheetContent";
import type { EpisodeDetail } from "@/lib/data/types";

export function EpisodeModal({ episode }: { episode: EpisodeDetail }) {
  const router = useRouter();
  return (
    <BottomSheet open onClose={() => router.back()} heightPercent={72}>
      <EpisodeSheetContent episode={episode} />
    </BottomSheet>
  );
}
