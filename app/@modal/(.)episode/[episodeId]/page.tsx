import { notFound } from "next/navigation";
import { EpisodeModal } from "@/components/episode-sheet/EpisodeModal";
import { getEpisodeDetail } from "@/lib/data/episodes";

export default async function InterceptedEpisodePage({
  params,
}: {
  params: Promise<{ episodeId: string }>;
}) {
  const { episodeId } = await params;
  const episode = await getEpisodeDetail(Number(episodeId));
  if (!episode) notFound();
  return <EpisodeModal episode={episode} />;
}
