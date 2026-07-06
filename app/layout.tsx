import type { Metadata } from "next";
import { Figtree, JetBrains_Mono } from "next/font/google";
import { ThemeProvider } from "@/lib/theme/ThemeProvider";
import { themeInitScript } from "@/lib/theme/theme-script";
import { WatchListStoreProvider } from "@/lib/state/WatchListStore";
import { UserProvider } from "@/lib/state/UserProvider";
import { getWatchListSections } from "@/lib/data/watch-list";
import { getThemePreference } from "@/lib/data/settings";
import { getUser } from "@/lib/data/user";
import "./globals.css";

const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800", "900"],
});

const jetBrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["500"],
});

export const metadata: Metadata = {
  title: "TV Time(travel)",
  description: "Personal TV show tracker",
};

export default async function RootLayout({
  children,
  modal,
}: Readonly<{
  children: React.ReactNode;
  modal: React.ReactNode;
}>) {
  // Fetched once here (not per-page) so the Watch List page and the Episode
  // Sheet - mounted simultaneously, since the sheet is a modal over the still-
  // mounted Watch List - share one live copy of this data instead of each
  // holding its own disconnected snapshot.
  const [watchListSections, user, themePreference] = await Promise.all([getWatchListSections(), getUser(), getThemePreference()]);

  return (
    <html lang="en" className={`${figtree.variable} ${jetBrainsMono.variable} h-full antialiased`}>
      <head>
        {/* Blocking script: applies a stored explicit theme before first paint to avoid a flash. */}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full flex flex-col font-sans" suppressHydrationWarning>
        <ThemeProvider initialServerTheme={themePreference}>
          <UserProvider initial={user}>
            <WatchListStoreProvider initial={watchListSections}>
              {children}
              {modal}
            </WatchListStoreProvider>
          </UserProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
