import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/Badge";
import { CastRow } from "@/components/show-detail/CastRow";
import { getCastMembers, getShowDetail } from "@/lib/data/shows";

export default async function ShowAboutPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const showId = Number(id);
  const [show, cast] = await Promise.all([getShowDetail(showId), getCastMembers(showId)]);
  if (!show) notFound();

  return (
    <div className="px-5 pb-10">
      <p className="mt-4 text-[11px] font-bold uppercase tracking-wide" style={{ color: "var(--color-text-secondary)" }}>
        {show.year} &middot; {show.genres.join(", ")}
      </p>
      <p className="mt-1.5 text-sm leading-relaxed" style={{ color: "var(--color-text-primary)" }}>
        {show.summary}
      </p>

      <div className="mt-4 flex gap-2.5">
        {show.airTime && <Badge variant="chip">{show.airTime}</Badge>}
        <Badge variant="chip">{show.runtimeMinutes} min</Badge>
      </div>

      <CastRow cast={cast} />
    </div>
  );
}
