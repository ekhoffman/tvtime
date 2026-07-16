import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import type { Location } from "react-router-dom";
import { ThemeProvider } from "@/lib/theme/ThemeProvider";
import { AppUpdateProvider } from "@/lib/pwa/AppUpdateProvider";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { LoginPage } from "@/components/auth/LoginPage";
import { TabsLayout } from "@/components/layout/TabsLayout";
import { WatchListView } from "@/components/watch-list/WatchListView";
import { SearchView } from "@/components/search/SearchView";
import { ShowLayout } from "@/components/show-detail/ShowLayout";
import { ShowAboutPage } from "@/components/show-detail/ShowAboutPage";
import { ShowEpisodesPage } from "@/components/show-detail/ShowEpisodesPage";
import { EpisodeFullPageRoute } from "@/components/episode-sheet/EpisodeFullPageRoute";
import { EpisodeModalRoute } from "@/components/episode-sheet/EpisodeModalRoute";
import { SettingsPage } from "@/components/settings/SettingsPage";
import { AppProviders } from "./AppProviders";

export function App() {
  return (
    <BrowserRouter>
      <AppUpdateProvider>
        <ThemeProvider>
          <AppRoutes />
        </ThemeProvider>
      </AppUpdateProvider>
    </BrowserRouter>
  );
}

function AppRoutes() {
  const location = useLocation();
  const backgroundLocation = (location.state as { backgroundLocation?: Location } | null)?.backgroundLocation;
  const effectiveLocation = backgroundLocation ?? location;

  // /login is deliberately kept outside AppProviders: it never has a
  // backgroundLocation to worry about, and it shouldn't have to wait on
  // AppProviders' getWatchListSections() fetch (harmless but pointless
  // while signed out) before rendering.
  if (effectiveLocation.pathname === "/login") {
    return (
      <RequireAuth>
        <Routes location={effectiveLocation}>
          <Route path="/login" element={<LoginPage />} />
        </Routes>
      </RequireAuth>
    );
  }

  return (
    <RequireAuth>
      {/* AppProviders wraps both sibling Routes blocks below as one shared
          instance - see the comment on AppProviders itself for why wrapping
          each block separately (an earlier version of this file did) was a
          real bug, not just redundant: it mounted two independent
          WatchListStoreProviders, doubling every request and leaving the
          episode modal reading from a store disconnected from the page
          behind it. */}
      <AppProviders>
        <Routes location={effectiveLocation}>
          <Route element={<TabsLayout />}>
            <Route path="/" element={<WatchListView />} />
            <Route path="/search" element={<SearchView />} />
          </Route>
          <Route path="/show/:id" element={<ShowLayout />}>
            <Route index element={<ShowAboutPage />} />
            <Route path="episodes" element={<ShowEpisodesPage />} />
          </Route>
          <Route path="/episode/:episodeId" element={<EpisodeFullPageRoute />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>

        {backgroundLocation && (
          <Routes>
            <Route path="/episode/:episodeId" element={<EpisodeModalRoute />} />
          </Routes>
        )}
      </AppProviders>
    </RequireAuth>
  );
}
