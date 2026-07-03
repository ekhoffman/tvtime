import { notFound } from "next/navigation";
import { EpisodeFullPage } from "@/components/episode-sheet/EpisodeFullPage";
import { getEpisodeDetail } from "@/lib/data/episodes";

export default async function EpisodePage({
  params,
}: {
  params: Promise<{ episodeId: string }>;
}) {
  const { episodeId } = await params;
  const episode = await getEpisodeDetail(Number(episodeId));
  if (!episode) notFound();
  return <EpisodeFullPage episode={episode} />;
}
