import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { Badge } from "@/components/ui/Badge";
import { CastRow } from "@/components/show-detail/CastRow";
import { getCastMembers } from "@/lib/data/shows";
import type { ShowOutletContext } from "@/components/show-detail/ShowLayout";
import type { CastMember } from "@/lib/data/types";

export function ShowAboutPage() {
  const { show } = useOutletContext<ShowOutletContext>();
  const [cast, setCast] = useState<CastMember[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCast(null);
    getCastMembers(show.id).then((c) => {
      if (!cancelled) setCast(c);
    });
    return () => {
      cancelled = true;
    };
  }, [show.id]);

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

      {cast && <CastRow cast={cast} />}
    </div>
  );
}
