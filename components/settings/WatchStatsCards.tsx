import { useEffect, useState } from "react";
import { SettingsGroup } from "@/components/settings/SettingsGroup";
import { getWatchStats } from "@/lib/data/watch-stats";
import type { WatchStats } from "@/lib/data/types";
import { formatWatchTime } from "@/lib/format";

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center px-1 text-center">
      <span className="text-xl font-black leading-none" style={{ color: "var(--color-text-primary)" }}>
        {value}
      </span>
      <span
        className="mt-[7px] text-[9px] font-bold uppercase tracking-[0.5px]"
        style={{ color: "var(--color-text-secondary)" }}
      >
        {label}
      </span>
    </div>
  );
}

function Divider() {
  return <div className="w-px self-stretch" style={{ background: "var(--color-divider)" }} />;
}

// One divided card of three equal columns, matching the Account/Appearance
// groups' box language, rather than three content-sized cards (which came out
// ragged - the widest label set the width).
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
    <SettingsGroup label="Your Stats">
      <div className="flex items-stretch px-1 py-4">
        <Stat label="Time Watched" value={stats ? formatWatchTime(stats.totalMinutes) : "–"} />
        <Divider />
        <Stat label="Episodes" value={stats ? stats.episodesWatched.toLocaleString() : "–"} />
        <Divider />
        <Stat label="Shows Finished" value={stats ? stats.showsFinished.toLocaleString() : "–"} />
      </div>
    </SettingsGroup>
  );
}
