import { Poster } from "@/components/ui/Poster";
import type { CastMember } from "@/lib/data/types";

export function CastRow({ cast }: { cast: CastMember[] }) {
  if (cast.length === 0) return null;

  return (
    <div className="mt-5.5">
      <span className="text-xs font-extrabold uppercase tracking-wide" style={{ color: "var(--color-text-secondary)" }}>
        Cast
      </span>
      <div className="mt-2.5 flex gap-3.5 overflow-x-auto pb-6">
        {cast.map((member) => (
          <div key={member.id} className="flex w-[76px] shrink-0 flex-col items-center gap-1.5">
            <Poster src={member.imageUrl} alt={member.name} className="h-16 w-16 rounded-full" tileSize={10} sizes="64px" />
            <span className="text-center text-[11px] font-extrabold" style={{ color: "var(--color-text-primary)" }}>
              {member.name}
            </span>
            <span className="text-center text-[10px] font-semibold" style={{ color: "var(--color-text-secondary)" }}>
              {member.character}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
