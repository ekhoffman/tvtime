import { CURRENT_BUILD } from "@/lib/pwa/latest-build";
import { useAppUpdate } from "@/lib/pwa/AppUpdateProvider";
import { formatReleaseDate, releaseVersionLabel, statusEmoji } from "@/lib/pwa/releases";

// Dark uses a lightened accent rather than --color-accent: accent-soft on
// accent text falls under 4.5:1 there at these sizes.
const LIGHT_ACCENT = "light-dark(#6a4fd1, #8fb0ff)";

export function ReleaseNotesCard() {
  const { releases, latestVersion, behind, updateAvailable, applyUpdate } = useAppUpdate();
  const latest = releases[0];

  return (
    <div className="mt-6.5 rounded-setting p-4" style={{ background: "var(--color-card)" }}>
      {latest && (
        <>
          <div className="flex items-center gap-2">
            <span className="text-sm font-extrabold" style={{ color: "var(--color-text-primary)" }}>
              What&apos;s new
            </span>
            <span
              className="rounded-full px-2 py-[3px] font-mono text-[11px] font-bold"
              style={{ background: "var(--color-pill)", color: LIGHT_ACCENT }}
            >
              {releaseVersionLabel(latest.version, latestVersion)}
            </span>
            <div className="flex-1" />
            <span className="text-[11px] font-semibold" style={{ color: "var(--color-text-secondary)" }}>
              {formatReleaseDate(latest.date)}
            </span>
          </div>

          <ul className="mt-3.5 flex flex-col gap-2.5">
            {latest.entries.map((entry) => (
              <li key={entry.text} className="flex gap-[9px]">
                <span
                  className="h-fit w-9 shrink-0 rounded-md py-[3px] text-center text-[9px] font-extrabold uppercase tracking-[0.4px]"
                  style={{
                    background: "var(--color-pill)",
                    color: entry.tag === "NEW" ? LIGHT_ACCENT : "var(--color-text-secondary)",
                  }}
                >
                  {entry.tag}
                </span>
                <span className="text-[13px] font-medium leading-[1.45]" style={{ color: "var(--color-text-primary)" }}>
                  {entry.text}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      <div
        className={`flex items-center justify-between ${latest ? "mt-4 border-t pt-3.5" : ""}`}
        style={{ borderColor: "var(--color-divider)" }}
      >
        <span className="font-mono text-xs font-semibold" style={{ color: "var(--color-text-secondary)" }}>
          You&apos;re on {CURRENT_BUILD.version}. <span className="text-[13px]">{statusEmoji(behind)}</span>
        </span>
        {updateAvailable && (
          <button
            type="button"
            onClick={applyUpdate}
            className="rounded-full px-[15px] py-[7px] text-xs font-extrabold"
            style={{ background: "var(--color-accent)", color: "#fff" }}
          >
            Update
          </button>
        )}
      </div>
    </div>
  );
}
