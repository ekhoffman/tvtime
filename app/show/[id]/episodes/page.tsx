import { EpisodesView } from "@/components/show-detail/EpisodesView";
import { getSeasons } from "@/lib/data/shows";

export default async function ShowEpisodesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const seasons = await getSeasons(Number(id));
  return <EpisodesView initialSeasons={seasons} />;
}
