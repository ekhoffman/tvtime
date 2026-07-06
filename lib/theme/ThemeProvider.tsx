"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { setThemePreference } from "@/lib/data/settings";

export type ThemePreference = "system" | "light" | "dark";

const STORAGE_KEY = "theme";
const listeners = new Set<() => void>();

function readStoredTheme(): ThemePreference {
  const stored = window.localStorage.getItem(STORAGE_KEY);
  return stored === "light" || stored === "dark" ? stored : "system";
}

function subscribe(callback: () => void) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

function applyTheme(theme: ThemePreference) {
  if (theme === "system") {
    document.documentElement.removeAttribute("data-theme");
  } else {
    document.documentElement.setAttribute("data-theme", theme);
  }
}

// Local-only half: localStorage + applying the attribute + notifying
// subscribers. Split out from writeTheme so the server-reconcile effect below
// can sync this device to an already-known DB value without re-persisting
// that same value right back to the DB it just came from.
function syncLocal(next: ThemePreference) {
  if (next === "system") {
    window.localStorage.removeItem(STORAGE_KEY);
  } else {
    window.localStorage.setItem(STORAGE_KEY, next);
  }
  applyTheme(next);
  listeners.forEach((l) => l());
}

// User-initiated change: updates this device immediately (same as before -
// this is also what avoids a flash on the *next* load here, via the blocking
// init script reading localStorage), and persists to `user_settings.theme` in
// the background so other devices pick it up too (PRD §7).
function writeTheme(next: ThemePreference) {
  syncLocal(next);
  setThemePreference(next).catch((err) => console.error("Failed to persist theme preference", err));
}

type ThemeContextValue = {
  theme: ThemePreference;
  setTheme: (theme: ThemePreference) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({
  initialServerTheme,
  children,
}: {
  /** The signed-in user's `user_settings.theme`, fetched server-side (null when logged out). */
  initialServerTheme: ThemePreference | null;
  children: React.ReactNode;
}) {
  // useSyncExternalStore (not an effect + setState) since localStorage is external
  // mutable state; getServerSnapshot pins the SSR value to "system" to match the
  // blocking theme-init script, which is what actually prevents any visual flash.
  const theme = useSyncExternalStore(subscribe, readStoredTheme, (): ThemePreference => "system");
  const setTheme = useCallback((next: ThemePreference) => writeTheme(next), []);
  const value = useMemo(() => ({ theme, setTheme }), [theme, setTheme]);

  // One-time reconcile per load: if this device disagrees with what's saved
  // for the user (e.g. first visit on a new device, or it was changed
  // elsewhere), let the server value win so the setting actually follows the
  // user across devices (PRD §7) - a brief correction here is an acceptable
  // trade for not needing to block on a network request before every paint.
  // Deliberately mount-only: a later in-session Settings change should stay
  // authoritative for this device, not get clobbered if this ever re-rendered.
  useEffect(() => {
    if (initialServerTheme && initialServerTheme !== readStoredTheme()) syncLocal(initialServerTheme);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within a ThemeProvider");
  return ctx;
}
