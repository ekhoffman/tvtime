# TV Tracker - Product Requirements Document

**Version:** 1.0 (v1 scope)
**Purpose:** A personal TV show tracking app for two users, built to replace TV Time (shutting down July 15, 2026).
**Handoff:** This document is written to be handed to Claude Code for implementation.

---

## 1. Overview

### Problem
TV Time, our primary TV tracking app for years, is shutting down on July 15, 2026 and deleting all user data. We need a replacement that preserves the core tracking experience - specifically the Up Next feed of episode cards for shows we're actively watching, and automatic surfacing of new episodes when shows return.

### Goals
- Personal-scale app for **two independent users** (me and one friend), each with isolated watch lists.
- Rebuild the **core tracking loop**: track shows -> see next episode in a feed -> mark watched -> repeat.
- Automatically surface **new episodes** for shows we're caught up on, so we don't have to remember when things return.
- Mobile-first web app, fast/snappy, no cost to operate at our scale.
- Preserve historical watch data via one-time import from TV Time's GDPR export.

### Explicit non-goals (v1)
- No movies (TV shows only).
- No social features: no ratings, no reactions, no comments, no sharing, no people also watched, no community anything.
- No multi-tenant / public product - just us two.
- No native mobile apps - mobile-responsive web is sufficient.

---

## 2. Tech Stack

- **Frontend:** Next.js (App Router) + Tailwind CSS. Mobile-first responsive design.
- **Hosting:** Cloudflare Pages (matches existing setup for other personal apps).
- **Backend/DB:** Supabase (Postgres + Auth + Row-Level Security).
- **Scheduled jobs:** Cloudflare Cron Triggers running a Worker for nightly TVMaze refresh.
- **TV metadata source:** [TVMaze API](https://www.tvmaze.com/api) - free, no auth required, good episode-level data, covers 80,000+ shows.
- **Theming:** Light/dark mode. Defaults to system preference. User-overridable in settings.

---

## 3. Data Model

Rough Postgres schema. RLS policies isolate per-user tables (`tracked_shows`, `watched_episodes`, `user_settings`). Show metadata tables are readable by all authenticated users (shared cache).

### Shared show metadata (cached from TVMaze)

**`shows`**
- `id` (int, PK - TVMaze show ID)
- `name` (text)
- `status` (text - Running, Ended, etc.)
- `network` (text)
- `premiered` (date)
- `ended` (date, nullable)
- `runtime_minutes` (int, nullable)
- `genres` (text[])
- `summary` (text)
- `poster_url` (text)
- `backdrop_url` (text)
- `tvmaze_updated_at` (timestamptz - last time we synced from TVMaze)
- `created_at` (timestamptz)

**`seasons`**
- `id` (int, PK - TVMaze season ID)
- `show_id` (int, FK - shows.id)
- `number` (int)
- `episode_count` (int)
- `premiered` (date, nullable)
- `poster_url` (text, nullable)

**`episodes`**
- `id` (int, PK - TVMaze episode ID)
- `show_id` (int, FK - shows.id)
- `season_id` (int, FK - seasons.id)
- `season_number` (int)
- `episode_number` (int)
- `name` (text)
- `summary` (text)
- `airdate` (date, nullable)
- `runtime_minutes` (int, nullable)
- `image_url` (text, nullable)
- `tvmaze_updated_at` (timestamptz)

**`cast_members`** (for the Show Detail About tab)
- `id` (bigserial, PK)
- `show_id` (int, FK - shows.id)
- `person_name` (text)
- `character_name` (text)
- `image_url` (text, nullable)
- `sort_order` (int)

### Per-user tracking data

**`tracked_shows`**
- `id` (uuid, PK)
- `user_id` (uuid, FK - auth.users)
- `show_id` (int, FK - shows.id)
- `added_at` (timestamptz)
- `removed_at` (timestamptz, nullable - soft-delete to preserve watch history on re-add)
- `rewatch_active` (bool, default false - phase 2, show-level rewatch)
- UNIQUE (`user_id`, `show_id`)

**`watched_episodes`**
- `id` (uuid, PK)
- `user_id` (uuid, FK - auth.users)
- `episode_id` (int, FK - episodes.id)
- `watched_at` (timestamptz)
- `watch_count` (int, default 1 - increments on rewatch)
- UNIQUE (`user_id`, `episode_id`)

**`user_settings`**
- `user_id` (uuid, PK, FK - auth.users)
- `theme` (text, enum: `system` | `light` | `dark`, default `system`)
- `watched_section_days` (int, default 60 - how long a show stays in Watch Next after last watched episode before moving to Watch Later; configurable constant for tuning)

---

## 4. TVMaze Integration

**API base:** `https://api.tvmaze.com`
Key endpoints we'll use:
- `GET /search/shows?q={query}` - search
- `GET /shows/{id}?embed[]=cast&embed[]=seasons&embed[]=episodes` - full show data in one call
- `GET /shows/{id}/episodes` - episode list refresh

### Caching strategy
- **First user to add a show** triggers a full fetch of show + seasons + episodes + cast, populates the shared metadata tables.
- **Subsequent users** read from the cache - instant.
- **Nightly cron** (Cloudflare Worker + Cron Trigger) iterates all shows that appear in `tracked_shows` (deduped, excluding shows with `status = 'Ended'` older than, say, 90 days) and refreshes episode data. This is what powers the new episode appeared in my feed behavior.
- **On-demand refresh fallback**: if a user opens a show whose `tvmaze_updated_at` is older than N days, refresh in the background.

### Rate limits
TVMaze allows ~20 requests per 10 seconds per IP. The nightly job should throttle accordingly. For two users tracking a normal number of shows (< 200 combined), this is a non-issue.

---

## 5. Views

The app has **two primary tabs** in the bottom nav (mobile) / top nav (larger screens):
1. **Watch List** (default landing view)
2. **Search** (v1 placeholder for future Discover feature)

Plus modals/sheets:
- **Episode Bottom Sheet** (from cards / show detail episode taps)
- **Show Detail Page** (from show badge taps)
- **Settings** (theme override, account, etc.)

### 5.1 Watch List (landing view)

A vertical scrolling feed of episode cards, segmented into three sections top-to-bottom:

#### Section: **Watched**
- Episodes the user has marked watched.
- Ordered most-recently-watched first.
- Cards are visually **disabled** (grayed out / reduced opacity).
- Watched cards persist here indefinitely (no time cap in v1).
- Rewatched episodes stay in place with an updated counter badge (x2, x3, etc.).

#### Section: **Watch Next**
- Section label: WATCH NEXT (pill/tag styling).
- The next unwatched episode for each show the user has been actively watching.
- Actively watching = has watched at least one episode within `watched_section_days` (default 60).
- Ordered by recency of the user's last watched episode for that show (most recent activity first).
- Each card shows:
  - Show poster/backdrop image (usually season cover).
  - **Show badge** (pill with show name, tappable - Show Detail).
  - Season + episode label: `S01 | E03`.
  - **`+N` badge**: count of additional unwatched episodes beyond this one.
  - Episode title.
  - **Checkmark button** (unfilled circle).
- Special badges when relevant:
  - **`LATEST`** - this is the most recently aired episode for a currently-running show (user is caught up).
  - **`NEW`** - a whole new season has dropped since the last watched episode.

#### Section: **Watch Later**
- Shows the user has watched at least one episode of, but not within the recency window.
- Same card layout as Watch Next.
- Ordered by last-watched recency (most recent first).

#### Section: **Not Started** (v1 only - moves to Discover in phase 2)
- Shows the user has added but not watched any episode of.
- Same card layout, showing S01 | E01.

### Interactions on the Watch Next / Watch Later card

1. **Tap card body** - opens Episode Bottom Sheet for that episode.
2. **Tap checkmark (unfilled)** - marks episode watched:
   - Slight animation.
   - Card animates upward into the Watched section and receives disabled styling.
   - A new card appears in Watch Next for the next unwatched episode of that show (if one exists).
3. **Tap show badge** - navigates to Show Detail page.

### Interactions on the Watched card

1. **Tap checkmark (filled)** - opens a modal with two options:
   - **Rewatched** - increments `watch_count`. Badge updates to `x2` (or `x3`, etc.). Card stays in place. (Exception, phase 2: if `rewatch_active` is true on the show, this also advances the feed - see 5.1 rewatch behavior.)
   - **Mark Unwatched** - clears the watched record. Card animates back out of Watched section into the appropriate Watch Next / Watch Later position.

### Empty state
- If the user has no tracked shows, show a friendly empty state pointing them to the Search tab.

### Loading state
- Skeleton cards while the feed loads.

### Ordering summary
```
[ Watched - most recent watched first, disabled cards ]
v
[ Watch Next label ]
[ Watch Next - most recent activity first ]
v
[ Watch Later - most recent activity first ]
v
[ Not Started - order TBD, likely alphabetical or add-date ]
```

---

### 5.2 Episode Bottom Sheet

Triggered by tapping the body of a card in Watch List, or an episode row in Show Detail - Episodes.

**Layout:**
- Modal bottom sheet, swipeable up to expand and down to dismiss.
- **Header image** (full-bleed at top): the episode's still image (falls back to season poster, then show backdrop).
- Overlaid on header:
  - **Show badge** (tappable - Show Detail, same as on the card).
  - **`S01 | E03`** label.
  - **Episode title**.
- **Status row** below the header:
  -  Air date (e.g. Dec 26, 2025)
  -  Watched status: Not watched / Watched / Rewatched xN
  -  Checkmark button (same behavior as on the card - tap to mark watched / open rewatch modal)
- **Episode info** section: full episode synopsis (from TVMaze `summary` field, HTML-stripped).

**Carousel behavior:**
- Dots at the top of the sheet indicate the current episode's position within the show.
- User can swipe left/right (or tap chevrons if we add them) to move between episodes without closing the sheet.
- Position within the season is what the dots represent (based on TV Time behavior - confirm in implementation).

**Excluded from v1** (were in TV Time, not needed here):
- Ratings (5-star)
- Emoji reactions
- Comments
- Where to watch streaming links - **deferred to phase 2**
- Share button
- Trailer link - **deferred to phase 2** if TVMaze exposes trailer URLs

### 5.3 Show Detail

Navigated to via any tappable show badge (from cards, bottom sheets, etc.).

Full-page view with:
- **Header image** (show backdrop / poster).
- **Show title**.
- **Meta line**: `X seasons - Status - Network` (e.g. 1 season - Ended - Peacock).
- **Small checkmark overlay** on bottom-right of the header image - marks the entire show as watched (same rewatch modal on second tap). This replaces TV Time's easily-missed All Episodes checkmark.
- **Tabs**: `ABOUT` | `EPISODES`.
- **Overflow menu** (`---`, top right):
  - **Watching / Add to My Shows toggle** - adds or removes the show from the user's tracked list.
  - **Remove show** - soft-removes; watch history is preserved for potential re-add.

#### About tab

- **Show info block**:
  - Year premiered.
  - Genres (comma-separated).
  - Full synopsis.
- **Runtime + typical air time** (e.g.  12:00 AM | 51 min) - pulled from TVMaze `schedule` and `runtime` fields.
- **Cast** - horizontal scroll of headshot cards, each showing actor image, actor name, character name.

**Excluded from v1:**
- Where to watch (phase 2, with user-configurable streaming service preferences)
- Watch trailer (phase 2 if TVMaze provides a link)
- People also watched (phase 2 with Discover)
- Community ratings, comments (out permanently)

#### Episodes tab

- **All episodes** header.
- **Season rows**, each with:
  - Season name (`Season 1`).
  - Chevron indicator (expandable/collapsible).
  - Progress display: `X/Y` (watched / total).
  - **Progress bar** underneath the row (like the show-header progress bar).
  - Season checkmark:
    - **Unfilled** when partial or none watched.
    - **Filled** only when 100% of episodes in the season are watched.
    - Tap -> marks all episodes in season watched.
    - Tap when filled -> rewatch modal (marks all as rewatched, or all unwatched).
- **Expanded season** reveals episode rows:
  - Episode thumbnail.
  - `S01 | E02` label.
  - Episode title.
  - Checkmark with the same three states (unfilled / filled / xN).
  - Tap row -> opens Episode Bottom Sheet.

**Default expansion behavior on page load:**
- Show not started - expand Season 1.
- Show in progress - expand the season containing the next unwatched episode.
- Show fully watched - all seasons collapsed.

**Order:** Always chronological (S01E01 -> S01E02 -> ... etc.). No reverse-order option.

### 5.4 Search (v1 placeholder for phase 2 Discover)

Second tab in bottom nav.

**v1 behavior:**
- Simple search input at top.
- Query hits TVMaze `/search/shows?q={query}`.
- Results displayed as vertical list of show cards (poster + title + year + network).
- Tap - Show Detail page.

**Phase 2 evolution:**
- Combines search with:
  - Filter of the user's already-tracked-but-unwatched shows.
  - Discover surface for untracked shows (random shuffle, recency-based, or preference-based).
- Not-started tracked shows migrate here from Watch List.

### 5.5 Settings

Accessible from a small gear icon (placement TBD in implementation - probably nav bar or profile menu).

- **Theme**: System (default) / Light / Dark.
- **Account**: sign out.
- **(Phase 2) Streaming services**: multi-select of services the user subscribes to, used to filter Where to Watch links.

---

## 6. Authentication

- **Provider:** Supabase Auth.
- **Method:** Email + password (magic link also acceptable if simpler).
- **Users:** Two independent accounts. No shared state, no friend/follow features.
- **RLS:** Every per-user table has policies restricting reads/writes to `auth.uid() = user_id`.

---

## 7. Theming

- CSS variables for colors defined at `:root` for light theme and `[data-theme=dark]` overrides.
- Theme state driven by `user_settings.theme`:
  - `system` - matches `prefers-color-scheme` media query.
  - `light` / `dark` - explicit override.
- Persist the setting in DB so it follows the user across devices.

---

## 8. One-Time TV Time Import

**Context:** TV Time is shutting down July 15, 2026. Users can export their data via TV Time's GDPR self-service tool at `https://gdpr.tvtime.com/gdpr/self-service`. A third-party Chrome extension (Refract's TV Time Out) produces a cleaner JSON export, but requires an active browser session.

**Scope:** Not a polished user-facing feature. This is an admin/one-time flow to be used once per user.

**Source of truth: the Chrome extension export, not the GDPR export.** Confirmed by inspecting both exports directly:
- The GDPR export's CSVs contain no external show identifier — only TV Time's internal `tv_show_id` plus title (sometimes with a disambiguating year).
- The Chrome extension's `tvtime-series-*.json` includes a TheTVDB ID (`id.tvdb`) on every show and every episode — confirmed 100% coverage across a real 740-show export, 0% IMDB coverage (that field is always null). It also nests full watch history per show (`seasons[].episodes[].is_watched` / `watched_at` / `rewatch_count`), so no join against the GDPR CSVs is needed.
- TVMaze's `GET /lookup/shows?thetvdb=<id>` resolves a TVDB ID to an exact TVMaze show, verified against real data with zero ambiguity (no fuzzy scoring needed for matched shows).

**Requirements:**
- An import route/page (protected, admin-only or self-serve from settings) that accepts the Chrome extension's JSON export.
- Matching, per show: call TVMaze `/lookup/shows?thetvdb=<id>` using the export's `id.tvdb`. If that returns a result, it's an exact match — no fuzzy logic needed. If it returns nothing (show not in TVMaze, or ID drift), fall back to title (+ year, if derivable from air dates) search via `/singlesearch/shows`, flagged for manual review if the result is uncertain.
- Respect TVMaze's rate limit (20 requests / 10 seconds) with simple throttling/backoff across the ~700+ lookup calls a full import makes.
- For each matched show:
  - Create `tracked_shows` row.
  - For each watched episode in the export, create a `watched_episodes` row with:
    - `watched_at` from the export's timestamp.
    - `watch_count` from the export's watch count (default 1).
- Report a summary at the end: X shows imported, Y episodes imported, Z shows requiring manual matching.
- Idempotent: re-running the import should not duplicate records.
- GDPR export retained only as a fallback cross-check (e.g. if a user's browser session lapsed mid-export and the extension file is incomplete), not as the primary source.

**Fallback plan if password reset issues prevent export:**
If we can't get the export, the app still functions - users just start fresh. TVmaze is also building its own TV Time importer (announced July 2026); if that ships and produces a public data format, we can piggyback on their show-ID mapping work.

---

## 9. Phase 2 Backlog

Deferred features, roughly prioritized:

1. **Discover feature** - replaces the Not Started section of Watch List. Combines search, unwatched-tracked filter, and recommendations (random shuffle, based on recent watching, or with quick input prompts).
2. **Show-level rewatch mode** - a toggle on Show Detail that resurfaces all episodes into the Watch List feed for tracked re-progression, treating a rewatch like a first watch.
3. **Where to Watch** - streaming provider deep-links on Show Detail and Episode Bottom Sheet, filtered by the user's configured streaming subscriptions in Settings.
4. **Trailer link** - surface a trailer URL on Show Detail if TVMaze provides one.
5. **Watch List layout toggle** - grid/poster view alternative to the current list view.
6. **Custom lists** - user-created collections of shows (e.g. Comfort rewatches, To try).
7. **Watched-section auto-expiry** - cap the Watched section at N days rather than growing indefinitely.
8. **PREMIERE badge** - a distinct badge (alongside the existing LATEST/NEW) for a season/series premiere, e.g. Silo S03E01 dropping - not currently modeled; today it would just show as NEW (season number increased since last watched) if the show was previously watched, or nothing distinguishing at all for a true series premiere.

---

## 10. Open Questions for Implementation

- **TVMaze episode `image_url`**: not every episode has an image. Fallback chain: episode still -> season poster -> show backdrop.
- **Empty summaries**: TVMaze summaries are HTML - need to strip tags for display. Some episodes have no summary; show a placeholder.
- **Show-status polling**: for shows marked `Ended`, we can reduce the nightly refresh frequency (e.g. weekly instead of nightly) to save API calls.
- **Deleted/renumbered episodes in TVMaze**: rare but happens. The refresh job should upsert by TVMaze ID and log discrepancies.
