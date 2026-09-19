# Handoff: TV Tracker — Desktop / Laptop Views

## Overview

Desktop layouts for the TV Tracker app, sized for a 1280×800 laptop viewport. These adapt the existing mobile views (see `Watch List.dc.html` and the main mobile handoff) to a wide window. The current build stretches mobile layouts full-width; every layout here fixes that the same way — a persistent left sidebar replaces the mobile tab bar, and content sits in a capped, centered container instead of filling the viewport.

Reference file: **`Desktop Views.dc.html`** — seven views, ids `D1`–`D7`. Open it directly in a browser.

**Fidelity:** high. Colors, type, spacing, and copy are final-intent. All posters, backdrops, episode stills, and cast headshots are diagonal-stripe **placeholders** — real images come from the TVMaze API.

**Theme:** dark (Twilight Blue) only in this pass. Every color below has a Soft Lavender counterpart listed in the token table; the light build is a straight token swap, no layout change.

**Note on the design file:** `Desktop Views.dc.html` uses a custom templating syntax (`{{ }}` holes, `<sc-for>` / `<sc-if>`) specific to the design tool. Read it for exact values and structure; don't port the templating itself. `browser-window.jsx` is just a browser-chrome frame for presentation — not part of the app.

---

## Tokens

### Colors

| Role | Dark (Twilight Blue) | Light (Soft Lavender) |
| --- | --- | --- |
| Page background | `#12141c` | `#f7f4fb` |
| Card / sidebar surface | `#1c2130` | `#ffffff` |
| Text primary | `#eef1f8` | `#2b2545` |
| Text secondary | `#8d96ad` | `#8d84a8` |
| Accent | `#5b8cff` | `#6a4fd1` |
| Accent, lightened (small text on dark surfaces) | `#8fb0ff` | `#6a4fd1` |
| Accent soft (badge fills) | `rgba(91,140,255,0.18)` | `rgba(106,79,209,0.14)` |
| Pill / chip surface | `#262c40` | `#ece6f9` |
| Chip text | `#c3cde6` | `#5d4699` |
| Divider | `rgba(255,255,255,0.16)` | `rgba(43,37,69,0.16)` |
| Placeholder stripes | `#2a3550` / `#212a40` | `#dccdf7` / `#cebbf3` |

**Theme-independent:**
- `#8b8f9b` — the single neutral chrome gray. Every circular icon button (back, overflow •••, modal close, prev/next) and every not-yet-complete checkmark uses a flat `#8b8f9b` fill with a white glyph. Not theme-tinted, never translucent/glass. The "Watching / Not Watching" status badge uses it too.
- Accent fill on a checkmark means **100% complete** — that is the only state that breaks from the gray.
- `#e0663f` — attention color. Sign Out label, and the avatar notification dot.

### Type
- **Figtree** — all UI text. Weights 500–900.
- **JetBrains Mono** — season/episode codes, version numbers. Weights 500/700.

Desktop scale (up from mobile): page titles 32px/900, show title 34px/900, modal episode title 26px/900, card titles 15px/800, body copy 15px/500 at 1.65 line-height, meta 12–14px/600, section labels 12px/800 uppercase with 0.6px letter-spacing.

### Radii & spacing
- 999px pills/circles · 24px modal · 20px content cards · 18px grouped setting cards · 14px inputs, sidebar items, episode rows · 10–12px thumbnails.
- Main content padding `34px 40px 60px`. Sidebar padding `26px 16px`.

---

## The layout shell (every signed-in view)

A two-part frame. Build it once.

### Left sidebar — 232px, fixed
- `width: 232px; flex-shrink: 0;` with a 1px divider on the right edge. Full window height, does not scroll with content.
- **Wordmark block** at top: 26px rounded-9px accent tile with the TV glyph, then "TV Time(travel)" at 16px/900. 20px bottom padding.
- **Nav items** — `display: flex; align-items: center; gap: 11px; padding: 10px 13px; border-radius: 12px`. Three entries: Watch List, Search, Settings, each with a 15px stroke icon.
  - Active: accent background, white icon stroke, label 14px/800 white.
  - Inactive: transparent background, `#8d96ad` icon stroke, label 14px/700 `#8d96ad`.
- **Flex spacer**, then the **account chip** pinned to the bottom: card-background rounded-12px row containing the 30px accent avatar circle (white initial) and the user's name at 13px/700, truncating with ellipsis. The notification dot sits on the avatar (see below).

### Main pane
- `flex: 1; min-width: 0; overflow-y: auto;` — the sidebar stays put, only this scrolls.
- **Content is capped, not full-bleed.** This is the fix for the stretched layout:
  - Grid/feed views (`D1`, `D5`): `max-width: 1040px; margin: 0 auto`.
  - Show Detail (`D3`, `D4`): `max-width: 1040px; margin: 0 auto`.
  - Settings (`D6`): `max-width: 680px`, **left-aligned, not centered** — a settings form reads better anchored to the content edge than floating mid-window.
  - Prose inside a wide container gets its own cap: the About synopsis and episode-info paragraph max out around 620px.

### Avatar notification dot
- 10×10px circle, `#e0663f`, `position: absolute; top: -3px; right: -3px` on a relative wrapper around the avatar.
- `border: 2px solid` **the color directly behind it** — `#1c2130` when the avatar sits in the sidebar account chip (D1, D3–D6), the page background when it sits directly on the background. Without the ring it reads as a smudge.
- Shown whenever an app update is available; clears once the user opens Settings / views the release notes.

---

## D1 — Watch List

The primary view. A 4-up poster grid instead of mobile's single-column rows; a whole section is visible at a glance.

- Page title "Watch List" at 32px/900, 18px bottom margin.
- **Section labels**, in this order: "Watch Next" as an accent-soft pill (12px/800 uppercase, accent-soft background, lightened-accent text, `padding: 5px 12px`, rounded 999px); "Watch Later", "Not Started", "Watched" as plain uppercase muted labels (12px/800, `#8d96ad`, 0.6px letter-spacing). 30px top margin between sections, 14px below each label.
- **Grid:** `display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px;`. The `minmax(0, 1fr)` matters — without it long titles blow out the track widths.
- **Card anatomy** — card background, `border-radius: 20px`, `overflow: hidden`, column flex:
  - **Poster area**, full card width × 206px, placeholder stripes. Overlays: `NEW` / `LATEST` badge top-left (10px/800 uppercase, accent fill, white text, rounded 999px) when applicable; 32px `#8b8f9b` checkmark circle top-right.
  - **Body**, `padding: 13px 14px 15px`, 6px gap: show-name chip (11px/800, pill background, chip text, self-start so it hugs its content); a row with the season/episode code in mono 12px and the optional `+N` badge (11px/800, accent-soft background, lightened-accent text); episode title at 15px/800, `line-height: 1.3`.
- Watched-section cards drop to `opacity: 0.45` and their checkmark switches to accent fill. Rewatch count renders as the `×N` badge from the mobile spec.

**Interactions:** click the poster/body → Episode modal (D2). Click the checkmark → mark watched (card animates to the Watched section). Click the show chip → Show Detail (D3).

**Responsive:** drop to 3 columns below ~1100px and 2 below ~860px. Under ~760px, switch to the mobile single-column layout and collapse the sidebar into the mobile tab bar.

---

## D2 — Episode modal

Mobile's bottom sheet becomes a centered modal. The Watch List stays visible behind it, blurred (`filter: blur(3px); opacity: 0.45`) under a `rgba(0,0,0,0.55)` scrim.

- **Modal:** 620px wide, card background, `border-radius: 24px`, `overflow: hidden`, `box-shadow: 0 24px 60px rgba(0,0,0,0.5)`. Vertically and horizontally centered.
- **Prev / next arrows** flank the modal at 18px gap — 40px `#8b8f9b` circles with white chevrons. These replace mobile's swipe-between-episodes gesture. Arrow keys should do the same thing. Hide/disable the arrow at either end of the season.
- **Header still:** full width × 280px placeholder, with a `to top` gradient scrim from `rgba(0,0,0,0.78)` to transparent at 58%. Overlaid bottom-left: show-name glass chip (`rgba(255,255,255,0.18)`, white text — this is the one place a translucent chip is correct, since it sits on a photo), mono episode code, then the title at 26px/900 white. A 32px `#8b8f9b` close (×) button sits top-right.
- **Meta row**, `padding: 18px 26px`, divider beneath: two stacked label/value pairs ("Air Date", "Status"), a flex spacer, the **IMDb chip**, then a 38px checkmark circle.
- **Body**, `padding: 18px 26px 26px`: "Episode Info" uppercase label, then the synopsis at 15px/500, 1.6 line-height.

### IMDb chip
Pill, `padding: 6px 12px`, rounded 999px, containing "IMDb" at 11px/800 (0.3px letter-spacing) plus a 9×9px external-link glyph whose stroke matches the label color, 5px gap.
- Dark: `#262c40` background, `#8fb0ff` text/glyph.
- Light: `#ece6f9` background, `#6a4fd1` text/glyph.

The usual accent-soft-background + full-accent-text pattern is deliberately **not** used here — it measures ≈3.9:1 in dark mode, under the 4.5:1 minimum at this size. No IMDb logo artwork; the yellow wordmark clashes with both palettes.

Opens the episode's IMDb page in a new tab. If the API has no IMDb id for the episode, omit the chip — don't render a disabled state.

**Dismissal:** click the scrim, the × button, or press Escape.

---

## D3 — Show Detail, About tab

- **Backdrop banner:** full pane width × 300px placeholder, with a `to top` gradient fading into the page background at 60%.
  - Top-left: 34px `#8b8f9b` back button.
  - Top-right cluster, 10px gap: "Watching" / "Not Watching" status badge (11px/800, `#8b8f9b` fill, white text, `padding: 8px 13px`) — a passive indicator, not tappable; then a 34px mark-show-watched checkmark; then a 34px ••• overflow button. The overflow menu owns the watch-status toggle and Remove show.
- **Title block:** show title 34px/900, meta line (`4 seasons · Running · HBO Max`) 14px/600 muted, then a **420px-capped** 6px progress bar (pill-colored track, accent fill, width = % episodes watched). Capping the bar matters — a full-width progress bar at 1040px reads as a divider, not a measure.
- **Tabs:** ABOUT / EPISODES, 13px/800 with 0.4px letter-spacing, **left-aligned with a 28px gap** — not the mobile 50/50 split. There's no thumb reach to balance on desktop, and centered tabs in a 1040px container drift far from the content they label. Active tab gets accent text + a 2.5px accent bottom border; the row sits on a full-width hairline.
- **Two-column body:** `grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr); gap: 40px`.
  - **Left:** `Year · Genres` meta (11px/700 uppercase muted), synopsis at 15px/500 / 1.65, then the Cast row — 72px circular placeholder headshots with actor name (12px/800) and character (10px/600 muted) centered beneath, 84px columns, 20px gap.
  - **Right:** a "Details" card (card background, rounded 18px, `align-self: start` so it doesn't stretch to match the left column). Label/value rows for Runtime, Airs, and Progress, separated by hairlines. This column absorbs the facts that were inline chips on mobile.

---

## D4 — Show Detail, Episodes tab

**The accordion is gone.** With room to show the season list and one season's episodes simultaneously, seasons become a persistent left rail and there's no expand/collapse state to manage.

- **Sticky header block** (does not scroll with the episode list), with a hairline beneath:
  - One row: 30px back button, show title at 22px/900, status badge, flex spacer, 30px mark-all-watched checkmark, 30px ••• button.
  - 420px-capped 5px progress bar below it.
  - Tab row, EPISODES active.
- **Body:** `grid-template-columns: 210px minmax(0, 1fr); gap: 28px`, both columns independently scrollable, header pinned above.
  - **Season rail** (210px): one 14px-radius item per season, `padding: 11px 13px`. Season name 14px/800, watched count in mono 11px right-aligned, and a 4px progress bar beneath. The selected season gets a `#262c40` background; others are transparent.
  - **Episode list:** rows at `padding: 11px 12px`, rounded 14px, 16px gap. 96×56px thumbnail, then mono code + 15px/800 title stacked, then the air date (12px/600 muted), then a 28px checkmark. The selected/current episode row gets a card-background fill; the rest are transparent.

**Default selection:** mirror the mobile expansion rule — not-started show selects season 1; in-progress selects the season holding the next unwatched episode; fully-watched selects the last season.

**Interactions:** click a season in the rail → the episode list swaps (no page nav). Click an episode row → Episode modal (D2). Click a row's checkmark → mark watched without opening the modal.

---

## D5 — Search

Same card grid as the feed, so results and tracked shows share one visual language.

- Page title "Search" at 32px/900.
- **Search field:** `max-width: 520px`, card background, rounded 14px, `padding: 13px 16px`, magnifying-glass icon + query text at 15px/600. Live search — no submit button.
- **Result count** as a section label ("5 results", 12px/800 uppercase muted), 26px above / 14px below.
- **Grid:** identical 4-up `repeat(4, minmax(0, 1fr))` with 16px gap.
- **Result card:** 206px poster placeholder with a **"+ Track" pill** overlaid top-right (accent fill, white "+" glyph and label at 11px/800, `padding: 7px 12px`) — start tracking without leaving the results. Body below: title at 15px/800, then `Year · Network` at 12px/600 muted.

Clicking the card body opens Show Detail; clicking Track adds the show (the button's handler must stop propagation).

**Not designed here:** empty state, no-results state, loading skeletons. Use the mobile spec / existing patterns.

---

## D6 — Settings

Capped at **680px and left-aligned** — a settings form spanning 1280px is unreadable.

Sections top to bottom, each introduced by an uppercase muted section label:

1. **Your Stats** — one card (card background, rounded 18px, `padding: 18px 4px`) split into three equal `flex: 1` columns separated by 1px full-height dividers (`align-items: stretch` on the container). Each column: value at 22px/900 centered, label beneath at 9px/700 uppercase with 0.5px letter-spacing, 7px gap. Values: Time Watched, Episodes, Shows Finished.
   - *This replaces the content-sized cards in the current build, which render at three different widths and crowd the longest label.*
2. **Account** — grouped card with hairline-divided rows: Email (label left, value right, **truncating** — `flex: 1; min-width: 0; text-align: right; white-space: nowrap; overflow: hidden; text-overflow: ellipsis`, since real addresses overflow), Change Password (label + chevron), Sign Out (label in `#e0663f`).
3. **Appearance** — 3-way segmented control, **capped at 340px** so it doesn't stretch: System / Light / Dark, active segment accent-filled with white text, rounded 14px inside a rounded-18px 6px-padded track.
4. **What's new** — the release notes card (see below). No section label; it stands alone.
5. **Coming Soon** — a card at `opacity: 0.55` holding "Streaming Services". No "Soon" badge; the reduced opacity carries it.

### Release notes card
Card background, rounded 18px, `padding: 18px`.
- **Header row:** "What's new" 14px/800, version chip (11px/700 mono, pill background, lightened-accent text, `padding: 3px 8px`), flex spacer, release date 11px/600 muted.
- **Entries**, 10px gap, each a flex row with 9px gap:
  - Tag box — 9px/800 uppercase, 0.4px letter-spacing, pill background, `padding: 3px 7px`, `border-radius: 6px`, `flex-shrink: 0`, `height: fit-content` (so it aligns to the first line of a wrapping entry, not the middle). `NEW` uses lightened-accent text; `FIX` uses secondary text.
  - Entry text — 13px/500, 1.45 line-height.
- **Footer row** — 16px top margin, 14px top padding, hairline top border, `justify-content: space-between`: version status line left, Update pill right.

### Version status line
12px/600 mono, secondary color. Ends with a period, then one emoji set a step larger (13px) so it optically matches:

| State | Emoji | Line |
| --- | --- | --- |
| Up to date | 🎉 | `You're on 2.5.0. 🎉` |
| 1 release behind | 😕 | `You're on 2.4.35. 😕` |
| 2–3 releases behind | 😟 | `You're on 2.3.x. 😟` |
| 4+ releases behind | 😢 | `You're on 2.1.x. 😢` |

Count by releases published, not semver distance.

### Update pill
Accent fill, white text, 12px/800, `padding: 7px 15px`, rounded 999px, label "Update". **Rendered only when the install is behind the latest release** — when current, omit it entirely (no disabled state, no "Up to date" pill). Same condition drives the avatar notification dot.

---

## D7 — Login

No sidebar — there's no session yet.

- Centered 380px column on the page background.
- 56px rounded-18px accent tile with the TV glyph (antenna + screen + stand, inline SVG — recreate in code, no asset needed), 22px bottom margin.
- Title "TV Time(travel)" at 30px/900. No subtitle.
- Email and Password fields: 12px/700 muted label above a card-background rounded-14px box, `padding: 14px 16px`, value at 15px/600. Password renders as a dot mask at 17px/700 with 3px letter-spacing.
- "Sign In" — full-width accent pill, `padding: 15px 0`, 15px/800 white.
- "Forgot password?" centered beneath at 13px/700 muted.

---

## Responsive behavior

Designed at 1280×800. Below that:

| Width | Behavior |
| --- | --- |
| ≥1200px | As designed — 4-up grid, 232px sidebar |
| ~1100px | Grid drops to 3 columns |
| ~860px | Grid drops to 2 columns; consider collapsing the sidebar to the 76px icon rail (labels hidden, icons only) |
| <760px | Switch to the mobile layout entirely — sidebar becomes the bottom/top tab bar, grid becomes the single-column card list, the episode modal becomes the bottom sheet |

Nothing here should use fixed heights on text-bearing boxes, and every grid track uses `minmax(0, 1fr)` so long titles shrink rather than overflow.

---

## Build checklist

- [ ] Shared shell: 232px sidebar (wordmark, 3 nav items, bottom account chip) + scrolling main pane
- [ ] Content capped — 1040px for grids/detail, 680px left-aligned for Settings, ~620px for prose
- [ ] D1 Watch List: 4-up grid, poster cards, section labels, checkmark states
- [ ] D2 Episode modal: 620px centered, blurred backdrop, prev/next arrows, keyboard nav, Escape to dismiss
- [ ] D3 About: banner + left-aligned tabs + 1.7fr/1fr split with the Details card
- [ ] D4 Episodes: sticky header, 210px season rail, no accordion, default season selection rule
- [ ] D5 Search: capped search field, 4-up result grid, Track pill with propagation stopped
- [ ] D6 Settings: three-column stat card, truncating email, capped theme toggle, release notes card
- [ ] D7 Login: centered 380px column, no sidebar
- [ ] All icon buttons and incomplete checkmarks use flat `#8b8f9b`; accent fill only for 100% complete
- [ ] Update pill and avatar dot render only when an update is available
- [ ] Light theme built via the token table — no layout changes
- [ ] Responsive breakpoints wired, mobile layout below ~760px

## Files

- `Desktop Views.dc.html` — the prototype, views `D1`–`D7`. Open in a browser.
- `browser-window.jsx` — browser-chrome frame used for presentation only. Not part of the app.
- `tv-tracker-prd.md` — product spec: data model, tracking rules, watch-status behavior.
- `README.md` — the mobile handoff. Shared behavior (rewatch modal, overflow-menu actions, season expansion rules, bug reporting) lives there and is not repeated here.
