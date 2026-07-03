import { notFound } from "next/navigation";
import { ShowHeader } from "@/components/show-detail/ShowHeader";
import { getSeasons, getShowDetail } from "@/lib/data/shows";

export default async function ShowLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const showId = Number(id);
  const [show, seasons] = await Promise.all([getShowDetail(showId), getSeasons(showId)]);
  if (!show) notFound();

  return (
    <div>
      <ShowHeader show={show} seasons={seasons} />
      {children}
    </div>
  );
}
