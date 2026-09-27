export type ReleaseEntry = { tag: "NEW" | "FIX"; text: string };
export type Release = { version: string; date: string; entries: ReleaseEntry[] };

// Numeric, dot-separated compare ("2.10.0" > "2.9.0"), which plain string
// comparison gets wrong.
export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

// Counted by releases published (entries in releases.json), not semver
// distance - 2.4.30 -> 2.4.38 is only as far behind as the notes-worthy
// releases in between. Not-up-to-date always counts as at least one, even
// with no newer notes entry (e.g. a backend-only deploy, or a waiting
// service worker with no release list to compare against).
export function releasesBehind(currentVersion: string, releases: Release[], outdated: boolean): number {
  if (!outdated) return 0;
  const newer = releases.filter((r) => compareVersions(r.version, currentVersion) > 0).length;
  return Math.max(1, newer);
}

// Behind-the-scenes versions (docs, infra, backend-only) get no notes entry
// of their own, so the newest entry can trail the actual version - shown as
// a range ("2.4.41–2.4.44") so the notes read as covering it rather than
// looking stale (issue #18).
export function releaseVersionLabel(releaseVersion: string, latestVersion: string): string {
  return compareVersions(latestVersion, releaseVersion) > 0 ? `${releaseVersion}–${latestVersion}` : releaseVersion;
}

export function statusEmoji(behind: number): string {
  if (behind === 0) return "🎉";
  if (behind === 1) return "😕";
  if (behind <= 3) return "😟";
  return "😢";
}

export function formatReleaseDate(iso: string): string {
  return new Date(iso + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function isRelease(value: unknown): value is Release {
  const r = value as Release;
  return (
    typeof r?.version === "string" &&
    typeof r?.date === "string" &&
    Array.isArray(r?.entries) &&
    r.entries.every((e) => (e?.tag === "NEW" || e?.tag === "FIX") && typeof e?.text === "string")
  );
}
