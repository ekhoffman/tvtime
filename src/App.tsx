import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import type { Location } from "react-router-dom";
import { ThemeProvider } from "@/lib/theme/ThemeProvider";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { LoginPage } from "@/components/auth/LoginPage";
import { TabsLayout } from "@/components/layout/TabsLayout";
import { WatchListView } from "@/components/watch-list/WatchListView";
import { SearchView } from "@/components/search/SearchView";
import { ShowLayout } from "@/components/show-detail/ShowLayout";
import { ShowAboutPage } from "@/components/show-detail/ShowAboutPage";
import { ShowEpisodesPage } from "@/components/show-detail/ShowEpisodesPage";
import { AppProviders } from "./AppProviders";

// Temporary placeholders - replaced one-for-one as each feature slice is
// ported (see the migration plan's Steps 5-9). Not worth real files yet
// since they're wholesale replaced, not edited, by those steps.
function Placeholder({ label }: { label: string }) {
  return (
    <div className="flex min-h-dvh items-center justify-center font-mono text-sm" style={{ color: "var(--color-text-secondary)" }}>
      {label} - coming soon
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <AppRoutes />
      </ThemeProvider>
    </BrowserRouter>
  );
}

function AppRoutes() {
  const location = useLocation();
  const backgroundLocation = (location.state as { backgroundLocation?: Location } | null)?.backgroundLocation;

  return (
    <RequireAuth>
      <Routes location={backgroundLocation ?? location}>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<AppProviders />}>
          <Route element={<TabsLayout />}>
            <Route path="/" element={<WatchListView />} />
            <Route path="/search" element={<SearchView />} />
          </Route>
          <Route path="/show/:id" element={<ShowLayout />}>
            <Route index element={<ShowAboutPage />} />
            <Route path="episodes" element={<ShowEpisodesPage />} />
          </Route>
          <Route path="/episode/:episodeId" element={<Placeholder label="Episode (full page)" />} />
          <Route path="/settings" element={<Placeholder label="Settings" />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      {backgroundLocation && (
        <Routes>
          <Route element={<AppProviders />}>
            <Route path="/episode/:episodeId" element={<Placeholder label="Episode (modal)" />} />
          </Route>
        </Routes>
      )}
    </RequireAuth>
  );
}
