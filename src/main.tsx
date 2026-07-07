import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
// Self-hosted (not a Google Fonts <link>) so the font is available
// synchronously from the same bundle, not an async third-party network
// request - avoids a font-swap height change racing WatchListView's
// mount-time scroll-to-Watch-Next measurement (which happened with the
// <link> approach: the header measured short against the fallback font,
// then grew once Figtree loaded, leaving the sticky header overlapping
// the first card). next/font did this same self-hosting in the old app.
import "@fontsource/figtree/400.css";
import "@fontsource/figtree/500.css";
import "@fontsource/figtree/600.css";
import "@fontsource/figtree/700.css";
import "@fontsource/figtree/800.css";
import "@fontsource/figtree/900.css";
import "@fontsource/jetbrains-mono/500.css";
import "./globals.css";

// Some mobile browsers (notably iOS Safari/Chrome-on-iOS, on a tab restore
// or PWA-style reload - never on a genuinely fresh local dev navigation,
// which is why this never showed up in testing) try to restore the page's
// previous scroll position on load, on top of whatever WatchListView's own
// mount effect explicitly scrolls to - a one-time override applied *after*
// ours runs, landing the page somewhere neither of us intended and not
// correcting again until the user's own next scroll gesture. Opting out
// entirely makes our own explicit scroll-to-Watch-Next logic the only thing
// ever setting scroll position on load.
if (typeof window !== "undefined" && "scrollRestoration" in window.history) {
  window.history.scrollRestoration = "manual";
}

// TEMPORARY, for the mobile Safari scroll-clipping bug: persists ?debug=1
// (or clears it with ?debug=0) to localStorage before anything else runs -
// has to happen here, not inside WatchListView, since that component only
// mounts once authenticated, and by then RequireAuth's redirect to /login
// (a client-side navigate(), which drops query params) has already stripped
// ?debug=1 off the URL. Remove alongside WatchListView's DebugOverlay once
// the underlying bug is fixed.
if (typeof window !== "undefined") {
  const debugParam = new URLSearchParams(window.location.search).get("debug");
  if (debugParam === "1") localStorage.setItem("tvtime-debug", "1");
  if (debugParam === "0") localStorage.removeItem("tvtime-debug");
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
