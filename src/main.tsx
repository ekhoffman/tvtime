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

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
