import { notFound } from "next/navigation";
import { EpisodesView } from "@/components/show-detail/EpisodesView";
import { getSeasons, getShowDetail } from "@/lib/data/shows";

export default async function ShowEpisodesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const showId = Number(id);
  // getShowDetail is also called by the parent layout (for ShowHeader) in
  // the same request - both wrapped in React's cache(), so this is a dedup
  // hit, not a second round trip. Needed here for the show summary the
  // Start Watching confirm's addShowToNotStarted call requires.
  const [show, seasons] = await Promise.all([getShowDetail(showId), getSeasons(showId)]);
  if (!show) notFound();
  return <EpisodesView show={show} initialSeasons={seasons} />;
}
