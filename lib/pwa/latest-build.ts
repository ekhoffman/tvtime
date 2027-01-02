import { compareVersions, isRelease, type Release } from "@/lib/pwa/releases";

export type BuildInfo = { version: string; commit: string };

/** The deployed build, plus the release notes list it shipped with (newest first). */
export type LatestBuild = BuildInfo & { releases: Release[] };

// This build's own identity, baked in at build time (see vite.config.ts).
export const CURRENT_BUILD: BuildInfo = {
  version: __APP_VERSION__,
  commit: import.meta.env.VITE_COMMIT_SHA,
};

// "local" is what a non-Cloudflare build (dev server, local `vite build`)
// reports - there's no deployed build to compare against, so never nag.
// Otherwise compared by version, not commit: a push that doesn't bump the
// version is a new commit under the same number, and flagging it told people
// on 2.4.51 to update to 2.4.51. The service worker still picks those up.
export function isOutdated(current: BuildInfo, latest: BuildInfo | null): boolean {
  if (!latest) return false;
  if (current.commit === "local" || latest.commit === "local") return false;
  return compareVersions(latest.version, current.version) > 0;
}

// The newest deployed build, or null if it can't be determined (offline, or
// a host that serves index.html for unknown paths, as the dev server does).
// Cache-busted and no-store so neither the browser nor the service worker
// can hand back a stale answer - a stale answer is the whole problem.
export async function fetchLatestBuild(): Promise<LatestBuild | null> {
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) return null;
    const data = await res.json();
    if (typeof data?.version !== "string" || typeof data?.commit !== "string") return null;
    const releases: Release[] = Array.isArray(data.releases) ? data.releases.filter(isRelease) : [];
    return { version: data.version, commit: data.commit, releases };
  } catch {
    return null;
  }
}

// Drops the service worker and its caches, then reloads - the reliable way
// onto the newest build when a stale worker keeps serving old code, which
// the normal "skip waiting" path can't fix.
export async function hardReload(): Promise<void> {
  try {
    const registrations = await navigator.serviceWorker?.getRegistrations();
    await Promise.all((registrations ?? []).map((r) => r.unregister()));
    const keys = await caches?.keys();
    await Promise.all((keys ?? []).map((k) => caches.delete(k)));
  } finally {
    window.location.reload();
  }
}
