# Handoff: TV Tracker - Mobile Views

## Overview
Mobile-web view designs for the TV Tracker app described in `tv-tracker-prd.md` (see that file for full product/data-model spec). This covers the core tracking loop UI: Watch List feed, Episode detail sheet, Show Detail (About + Episodes tabs), Search, Settings, and Login. Two full theme variants are designed (dark and light) - both should ship, following the PRD's system/light/dark theme requirement.

## About the Design Files
The files in this bundle (`Watch List.dc.html`, `ios-frame.jsx`) are **design references built in HTML/React for prototyping purposes** - they show intended layout, color, type, spacing, and copy. They are **not production code to copy directly**. The task is to **recreate these designs in the target codebase's environment** - per the PRD, that's Next.js (App Router) + Tailwind CSS - using Tailwind utility classes / components rather than the inline styles used here. `ios-frame.jsx` is only a presentation frame (fake iPhone bezel) used to preview mobile screens at design time; it is not part of the app and should not be ported.

The prototype is organized as horizontally-scrolling "turns," each a labeled row of options: Turn 1 = Watch List, Turn 2 = Episode Bottom Sheet, Turn 3 = Show Detail (About tab), Turn 4 = Show Detail (Episodes tab), Turn 5 = Search, Turn 6 = Settings, Turn 7 = Login. Within each turn, option "a" is the dark theme (Twilight Blue) and option "b" is the light theme (Soft Lavender). Open `Watch List.dc.html` directly in a browser to view/pan/zoom all of them (or view the screenshots, if included).

## Fidelity
**High-fidelity.** Colors, type, spacing, and copy are final-intent. All poster/backdrop/still images and cast headshots are **placeholders** (diagonal-striped boxes labeled "POSTER" / "SHOW BACKDROP" / "EPISODE STILL") - real images come from the TVMaze API per the PRD's caching strategy. The developer should recreate the UI pixel-close using Tailwind, wiring placeholders to real TVMaze image URLs (`poster_url`, `image_url`, `backdrop_url` fields in the data model).

## Design Tokens

### Typography
- **Headings / UI text:** Figtree (Google Font), weights 400/500/600/700/800/900. Friendly rounded-sans without being cartoonish.
- **Codes / mono data** (season-episode labels, air dates, dots row): JetBrains Mono, weight 500.
- Type scale used: 30px/900 (screen titles), 26px/900 (show title), 22px/900 (episode title in sheet), 15-16px/800 (card titles), 13-15px/600-700 (body/meta), 11-13px/700-800 (labels/badges, uppercase, ~0.4-0.6px letter-spacing).

### Colors - Theme A: "Twilight Blue" (dark)
- Background: `#12141c`
- Card background: `#1c2130`
- Text primary: `#eef1f8`
- Text secondary/muted: `#8d96ad`
- Accent: `#5b8cff`
- Accent soft (badge fill): `rgba(91,140,255,0.18)`
- Pill/chip background: `#262c40`
- Chip text: `#c3cde6`
- Divider: `rgba(255,255,255,0.16)`
- Watched-card opacity: 0.45
- Placeholder stripe colors: `#2a3550` / `#212a40`

### Colors - Theme B: "Soft Lavender" (light)
- Background: `#f7f4fb`
- Card background: `#ffffff`
- Text primary: `#2b2545`
- Text secondary/muted: `#8d84a8`
- Accent: `#6a4fd1`
- Accent soft (badge fill): `rgba(106,79,209,0.14)`
- Pill/chip background: `#ece6f9`
- Chip text: `#5d4699`
- Divider: `rgba(43,37,69,0.16)`
- Watched-card opacity: 0.5
- Placeholder stripe colors: `#dccdf7` / `#cebbf3`

### Universal (theme-independent)
- Unwatched/neutral checkmark circle: solid `#8b8f9b` fill, white checkmark glyph (used everywhere a checkmark isn't yet "done" - this makes the tap target legible in both themes; do NOT use an outline-only circle).
- Filled/"done" checkmark circle: theme accent fill, white checkmark glyph.
- Watch-status scrim badge (e.g. "Watching" on Show Detail header): dark scrim `rgba(15,15,20,0.55)` with white text and backdrop-blur, regardless of theme - sits over a photographic image so it needs to stay legible either way. When shown as a plain (non-photo) chip, e.g. header row, it can use the neutral `#8b8f9b` fill instead (see Settings/header details below).
- Border radius scale: 999px (pills/circles/segmented controls), 20px (list cards), 18px (grouped setting cards), 14-16px (inputs, chips), 10-12px (thumbnails).
- Card padding: 10-14px. Section vertical rhythm: ~14-22px between blocks.

### Spacing / Layout
- Design width: 390px (iPhone-class mobile viewport), most content padded 20px from the left/right edges.
- List-card layout: horizontal flex row, gap 12px - poster/thumbnail (fixed size) + flexible text column + fixed-size action element (checkmark or button) on the trailing edge.

## Screens / Views

### 1. Watch List (landing view, bottom-nav tab 1 of 2)
**Purpose:** primary feed - see what to watch next, mark episodes watched.

**Layout (top to bottom):**
- Header row: "Watch List" (30px/900) + circular avatar button (34px, accent-filled, white initial letter) top-right - this is the entry point to Settings/profile.
- Segmented control, 2 tabs "Watch List" / "Search", pill-shaped, active tab gets accent fill + white text, inactive tab is transparent with muted text.
- Scrollable feed, sections top to bottom:
  1. **Watched** - cards at reduced opacity (0.45 dark / 0.5 light). Checkmark circle is **accent-filled** (this state means "done"). If rewatched, a small pill badge floats top-right of the checkmark showing `xN` (outline pill, accent border/text, bg matches screen background).
  2. **Watch Next** section, preceded by a pill label "Watch Next" (accent-soft background, accent text, uppercase, bold).
  3. **Watch Later** section, preceded by plain uppercase muted label "Watch Later".
  4. **Not Started** section, preceded by plain uppercase muted label "Not Started".

**Card anatomy** (Watch Next / Watch Later / Not Started - identical layout):
- Poster thumbnail 56x80px, rounded 12px, left-aligned.
- Show name pill badge (rounded 999px, chip bg/text colors) - tappable, navigates to Show Detail.
- Optional special badge next to the show pill: `LATEST` or `NEW`, solid accent fill, white text, only shown when relevant (LATEST = caught up on a running show; NEW = a new season dropped).
- Season/episode code in mono font, e.g. `S01 . E13`, muted color.
- Optional `+N` badge next to the code (accent-soft bg, accent text) - count of additional unwatched episodes beyond this one. Omit when 0.
- Episode title, bold, primary text color, 15px.
- Trailing: 30x30px checkmark circle. **Always show the check glyph** - unwatched state is a solid neutral gray (`#8b8f9b`) circle with white check (not an empty outline); watched state (only in the Watched section) is accent-filled.

**Interactions:** tap card body - Episode Bottom Sheet. Tap checkmark - mark watched, animate card into Watched section, new next-episode card appears in Watch Next if one exists. Tap show pill - Show Detail. Tap watched card's checkmark (already filled) - modal: "Rewatched" (increment counter) or "Mark Unwatched" (moves card back out of Watched).

**Empty/loading states:** not designed in this pass - PRD calls for a friendly empty state (point to Search tab) and skeleton cards while loading; use the app's existing patterns.

### 2. Episode Bottom Sheet
**Purpose:** episode detail + mark watched, reachable from any card tap or an Episodes-tab row tap.

**Layout:** modal sheet covering ~72% of screen height, slides up from bottom, rounded top corners (28px), presented over a dimmed (rgba(0,0,0,0.45)) + blurred backdrop of the Watch List.
- Drag handle (40x5px pill, muted) centered at top.
- Dots row below handle - one dot per episode in the season, current episode's dot slightly larger/opaque, others at 0.3 opacity, accent-colored.
- Header image: full-bleed, 220px tall, placeholder stripe pattern with a dark-to-transparent gradient scrim from the bottom. Overlaid at bottom-left: show-name glass pill (translucent white, blurred), season/episode code in mono (translucent white), and the episode title (22px/900, white).
- Status row below the image: two stacked label/value pairs ("Air Date" / date, "Status" / watched-state text), plus a 36x36px checkmark button pinned to the trailing edge (same gray/accent-fill logic as list cards).
- Scrollable body: "Episode Info" label (uppercase, muted) + full synopsis paragraph (14px/500, 1.55 line-height).

**Interactions:** swipe down or tap outside to dismiss; swipe left/right to move between episodes without closing; tap checkmark = same mark-watched / rewatch-modal behavior as the card.

### 3. Show Detail - About tab
**Purpose:** show-level info + cast; entry point to track/untrack and to jump into Episodes.

**Layout:**
- Header image, 280px tall, placeholder backdrop with bottom gradient fading to the screen background.
  - Top-left: circular glass back button (34px).
  - Top-right: circular glass overflow (...) button (34px) - opens the Watching/Add-to-My-Shows toggle + Remove-show menu per PRD.
  - Bottom-left: status pill - **"Watching"** (or "Not Watching") - solid `#8b8f9b` gray fill (same neutral gray used for unwatched checkmarks - keep this consistent site-wide), white bold text, no border, drop shadow for separation from the image. This is a passive indicator that nudges the user toward the ... menu to change it - it is not itself tappable.
  - Bottom-right: 42x42px checkmark circle - marks the whole show watched. Fill state follows the same rule as episode checkmarks: gray (`#8b8f9b`) unless the show is 100% watched, in which case it's accent-filled. (Tapping when already filled opens the rewatch modal per PRD.)
- Below the image: show title (26px/900), meta line "`X seasons . Status . Network`" (13px/600, muted), then a full-width 6px show-progress bar (rounded, track = pill color, fill = accent, width = % episodes watched).
- Tab row: "ABOUT" / "EPISODES", **split into two equal-width (50/50) flex columns, each tab's label centered within its half** - not left-aligned/gapped. Active tab: accent text + 2.5px accent bottom border. Inactive: muted text, no border, but the row itself sits on a full-width 1px hairline in pill color.
- About content:
  - Meta line: `Year . Genres` (uppercase, muted, 11px/700).
  - Synopsis paragraph (14px/500, 1.55 line-height).
  - Two chips row: air time and runtime (e.g. "12:00 AM", "51 min"), rounded pill, card-bg fill, primary text.
  - "Cast" label (uppercase, muted), then a horizontally-scrolling row of cast cards: 64x64px circular placeholder headshot, actor name (11px/800, centered), character name (10px/600, muted, centered), 76px column width.

### 4. Show Detail - Episodes tab
**Purpose:** season/episode-level tracking.

**Layout:** identical header block to the About tab (image, badges, title, meta, progress bar, tab row - now with EPISODES active). Below:
- "All Episodes" label (uppercase, muted).
- Season rows, each separated by a 1px divider (see Design Tokens - use the higher-contrast `divider` color, not the faint `pill` color, or the separators disappear into the background):
  - Row: chevron (pointing right when collapsed, rotated 90deg to point down when expanded - **the direction must always reflect current expand state**), season name (15px/800, flex-fill), watched-count label in mono (e.g. `10/10`), and a 26x26px season checkmark circle: **accent-filled only when the season is 100% watched**, otherwise neutral gray `#8b8f9b` (same rule as all other checkmarks in this system - never leave it accent-colored if progress isn't complete).
  - Thin 4px per-season progress bar underneath.
  - When expanded, episode rows follow: 64x40px thumbnail placeholder, mono season.episode code + bold title stacked, and a 26x26px checkmark (gray/accent per watched state).
- **Default expansion rule (from PRD):** not-started show - expand season 1; in-progress show - expand the season containing the next unwatched episode; fully-watched show - all collapsed. The reference mock shows Season 4 expanded (0/11 watched) with Seasons 1-3 collapsed and fully checked.

### 5. Search (v1 placeholder - tab 2 of 2)
**Purpose:** query TVMaze, track a show directly from results.

**Layout:**
- Header row "Search" + avatar (same as Watch List).
- Segmented control (Search tab active this time).
- Search input: rounded 14px card-bg field with a magnifying-glass icon and the current query text (no separate "go" button - live search per PRD).
- Scrollable results list, one row per show: 52x74px poster placeholder, title (15px/800), `Year . Network` (12px/600, muted), and a **"+ Track" pill button** (accent-filled, white "+", "Track" label) on the trailing edge - lets the user start tracking without opening Show Detail. Tapping the row body (not the button) still opens Show Detail.

### 6. Settings
**Purpose:** account + appearance, reachable from the Watch List avatar button.

**Layout:**
- Header: back button + "Settings" title (26px/900).
- **Account** group (rounded 18px card, divided rows): Email (label + value), "Change Password" (label + chevron), "Sign Out" (colored `#e0663f`, a fixed warm red-orange - not theme accent, since it's a destructive/exit action).
- **Appearance** group: 3-way segmented control, System / Light / Dark, active segment gets accent fill.
- **Coming Soon** group, at 0.55 opacity to read as disabled: "Import History" and "Streaming Services" rows (plain label, no chevron, no "Soon" badge - the reduced opacity communicates unavailability on its own).

### 7. Login
**Purpose:** email/password sign-in.

**Layout:** vertically centered column, 28px horizontal padding.
- 56x56px rounded-18px accent-filled icon tile containing a simple TV-set glyph (antenna + screen + stand - see Assets).
- Title: **"TV Time(travel)"** (30px/900) - this is the app's working name/wordmark for this screen, a nod to TV Time (the app it replaces) - no subtitle/supporting line beneath it.
- Email field: label "Email" (12px/700, muted) + rounded-14px card-bg box showing the value.
- Password field: same treatment, value rendered as a dot-mask (`........`).
- Primary action: full-width pill button, accent fill, "Sign In", white bold text.
- Secondary: centered "Forgot password?" text link, muted.

## Interactions & Behavior
See the PRD (`tv-tracker-prd.md`, section 5) for the authoritative interaction spec - card tap/checkmark/badge behavior, rewatch modal, bottom-sheet swipe/carousel, season/episode expand-collapse defaults, and overflow-menu actions. The mocks in this bundle are static single-state renders of the key states described there; no transitions/animations were designed pixel-by-pixel - implement with the codebase's standard motion patterns (e.g. Framer Motion or CSS transitions), keeping durations short/snappy per the PRD's "fast/snappy" goal.

## State Management
Not designed in this pass - defer to the PRD's data model (section 3) and the developer's Next.js/Supabase architecture. Notable UI-only state to account for: which season is expanded on Show Detail, current tab (Watch List/Search, About/Episodes), and the Episode Bottom Sheet's open/closed + current-episode-index (for the carousel dots).

## Assets
No real imagery is included - every poster, backdrop, episode still, and cast headshot in the mocks is a diagonal-stripe placeholder with a small monospace label (e.g. "POSTER", "SHOW BACKDROP", "EPISODE STILL") marking where a real TVMaze-sourced image should be dropped in. The TV-set icon on the Login screen is a simple inline SVG (antenna lines + rounded rect screen + stand) - recreate it directly in code, no asset file needed.

## Files
- `Watch List.dc.html` - the full interactive prototype (all 7 screens x 2 themes). Open directly in a browser. Note: this file uses a custom internal templating syntax (`{{ }}` placeholders, `<sc-for>`/`<sc-if>` loops) specific to the design tool it was built in - read it for exact copy, structure, and style values, but do not attempt to run or port this templating mechanism itself.
- `ios-frame.jsx` - device-frame chrome used only to preview the screens as an iPhone mockup at design time. Reference only; not part of the app.
