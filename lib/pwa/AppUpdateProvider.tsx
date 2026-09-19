import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { CURRENT_BUILD, fetchLatestBuild, hardReload, isOutdated, type BuildInfo } from "@/lib/pwa/latest-build";

// How often an already-open tab/installed app polls for a new service
// worker on its own. Workbox otherwise only checks on a real navigation,
// which an installed PWA left open on a phone for days may never do.
const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;

type AppUpdateContextValue = {
  /** A newer build is deployed than the one running - by version.json, or a waiting service worker. */
  updateAvailable: boolean;
  /** Version number of the newest deployed build, once known. */
  latestVersion: string | null;
  applyUpdate: () => void;
};

const AppUpdateContext = createContext<AppUpdateContextValue | null>(null);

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
  const [latestBuild, setLatestBuild] = useState<BuildInfo | null>(null);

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

  return (
    <AppUpdateContext.Provider
      value={{
        updateAvailable: needRefresh || isOutdated(CURRENT_BUILD, latestBuild),
        latestVersion: latestBuild?.version ?? null,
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
