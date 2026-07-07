import { useOutletContext } from "react-router-dom";
import { Badge } from "@/components/ui/Badge";
import { CastRow } from "@/components/show-detail/CastRow";
import type { ShowOutletContext } from "@/components/show-detail/ShowLayout";

export function ShowAboutPage() {
  const { show, cast } = useOutletContext<ShowOutletContext>();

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

      {cast.length > 0 && <CastRow cast={cast} />}
    </div>
  );
}
