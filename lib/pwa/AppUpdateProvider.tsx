import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import bundledReleases from "@/releases.json";
import { CURRENT_BUILD, fetchLatestBuild, hardReload, isOutdated, type LatestBuild } from "@/lib/pwa/latest-build";
import { compareVersions, releasesBehind, type Release } from "@/lib/pwa/releases";

// How often an already-open tab/installed app polls for a new service
// worker on its own. Workbox otherwise only checks on a real navigation,
// which an installed PWA left open on a phone for days may never do.
const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;

const SEEN_KEY = "tvtime:update-seen";
// Stands in for a version when the only update signal is a waiting service
// worker (no version.json answer to key on).
const SW_WAITING_KEY = "sw-waiting";

type AppUpdateContextValue = {
  /** A newer build is deployed than the one running - by version.json, or a waiting service worker. */
  updateAvailable: boolean;
  /** updateAvailable, until the user has opened Settings (and so seen the notes) - drives the avatar dot. */
  hasUnseenUpdate: boolean;
  markUpdateSeen: () => void;
  /** Release notes, newest first: the deployed list once known, else the one bundled in this build. */
  releases: Release[];
  /** The newest version known to exist: the deployed one once known, never older than the running build. */
  latestVersion: string;
  /** How many releases newer than the running build have shipped (0 when up to date). */
  behind: number;
  applyUpdate: () => void;
};

const AppUpdateContext = createContext<AppUpdateContextValue | null>(null);

function readSeen(): string | null {
  try {
    return localStorage.getItem(SEEN_KEY);
  } catch {
    return null;
  }
}

// Mounted once, above RequireAuth, so a pending update is tracked (and can
// be auto-applied on resume) regardless of auth state - a deploy can land
// while the app is sitting on /login just as easily as anywhere else.
export function AppUpdateProvider({ children }: { children: ReactNode }) {
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);

  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      registrationRef.current = registration ?? null;
    },
  });

  // The service worker's own signal (needRefresh) only fires once a new
  // worker has installed, which doesn't reliably happen on a long-lived
  // installed PWA - so the deployed build's identity is also polled directly.
  const [latestBuild, setLatestBuild] = useState<LatestBuild | null>(null);
  const [seen, setSeen] = useState<string | null>(readSeen);

  useEffect(() => {
    function checkLatest() {
      fetchLatestBuild().then((build) => build && setLatestBuild(build));
    }
    checkLatest();
    const interval = setInterval(() => {
      registrationRef.current?.update();
      checkLatest();
    }, UPDATE_CHECK_INTERVAL_MS);
    function handleVisible() {
      if (document.visibilityState === "visible") checkLatest();
    }
    document.addEventListener("visibilitychange", handleVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisible);
    };
  }, []);

  useEffect(() => {
    // Covers the common installed-PWA case: the app was merely backgrounded
    // (not left open in the foreground) since the last deploy - reopening
    // it from the home screen re-checks for and, if one's already waiting,
    // silently applies an update rather than leaving the user on stale code
    // until they happen to notice the Settings indicator.
    function handleVisibilityChange() {
      if (document.visibilityState !== "visible") return;
      if (needRefresh) {
        updateServiceWorker(true);
        return;
      }
      registrationRef.current?.update();
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [needRefresh, updateServiceWorker]);

  const outdated = isOutdated(CURRENT_BUILD, latestBuild);
  // version.json's answer wins once known, so a waiting worker for a
  // same-version deploy isn't announced as an update either.
  const updateAvailable = latestBuild ? outdated : needRefresh;
  const releases = latestBuild && latestBuild.releases.length > 0 ? latestBuild.releases : (bundledReleases as Release[]);
  const updateKey = latestBuild?.version ?? SW_WAITING_KEY;
  const latestVersion =
    latestBuild && compareVersions(latestBuild.version, CURRENT_BUILD.version) > 0 ? latestBuild.version : CURRENT_BUILD.version;

  // Clears the dot without waiting for the update to install - a user may
  // read the notes and defer. Keyed on the deployed version, so a later
  // release raises it again.
  const markUpdateSeen = useCallback(() => {
    setSeen(updateKey);
    try {
      localStorage.setItem(SEEN_KEY, updateKey);
    } catch {
      // Storage unavailable (private mode etc.) - the dot just returns next launch.
    }
  }, [updateKey]);

  return (
    <AppUpdateContext.Provider
      value={{
        updateAvailable,
        hasUnseenUpdate: updateAvailable && seen !== updateKey,
        markUpdateSeen,
        releases,
        latestVersion,
        behind: releasesBehind(CURRENT_BUILD.version, releases, updateAvailable),
        applyUpdate: hardReload,
      }}
    >
      {children}
    </AppUpdateContext.Provider>
  );
}

export function useAppUpdate(): AppUpdateContextValue {
  const context = useContext(AppUpdateContext);
  if (!context) throw new Error("useAppUpdate must be used within AppUpdateProvider");
  return context;
}
