import { useEffect, useState } from "react";
import { getWatchStats } from "@/lib/data/watch-stats";
import type { WatchStats } from "@/lib/data/types";
import { formatWatchTime } from "@/lib/format";

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div
      className="flex min-w-0 flex-1 flex-col items-center gap-1 rounded-setting px-2 py-3.5"
      style={{ background: "var(--color-card)" }}
    >
      <span className="text-xl font-black" style={{ color: "var(--color-text-primary)" }}>
        {value}
      </span>
      <span
        className="text-center text-[10px] font-extrabold uppercase tracking-wide"
        style={{ color: "var(--color-text-secondary)" }}
      >
        {label}
      </span>
    </div>
  );
}

export function WatchStatsCards() {
  const [stats, setStats] = useState<WatchStats | null>(null);

  useEffect(() => {
    let cancelled = false;
    getWatchStats()
      .then((s) => !cancelled && setStats(s))
      .catch(() => {
        // Non-essential decoration - leave the placeholders rather than error the page.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="mb-5.5 flex gap-2.5">
      <StatCard label="Time Watched" value={stats ? formatWatchTime(stats.totalMinutes) : "–"} />
      <StatCard label="Episodes" value={stats ? stats.episodesWatched.toLocaleString() : "–"} />
      <StatCard label="Shows Finished" value={stats ? stats.showsFinished.toLocaleString() : "–"} />
    </div>
  );
}
