# Show Detail collapsed header — attempt log

Status as of this writing: **unresolved, reverted to the pre-attempt-4 state.**
Picking this back up later — read this before trying again so we don't repeat
a dead end.

## What we're trying to build
On `/show/[id]` (About and Episodes tabs), the full-size header (220px
backdrop image, floating back-arrow/overflow buttons, "Watching"/"Not
Watching" badge, mark-all checkmark, title, progress bar, About/Episodes
tabs) should collapse into a compact sticky bar as the user scrolls down,
so the back button, title, and tabs stay reachable. Per the user's design
mock and latest clarification, this is supposed to be **two-phase**:
1. The back-arrow and overflow (three-dot) buttons stick to the top of the
   viewport as soon as you start scrolling — independent of everything else.
2. Once you keep scrolling past the title/badge/progress/tabs block too
   ("until they hit other elements"), the full consolidated collapsed bar
   (badge + back/title/checkmark/overflow row + progress + tabs, all
   compact) takes over and stays stuck.

## Attempt 1 — containing-block bug
`ShowHeader` originally wrapped its whole return value in its own `<div>`.
That div was only ~400px tall (roughly the hero's height), which meant the
sticky bar's containing block was that div, not the full page — so
`position: sticky` would un-stick again once scrolled past ~400px, long
before the intended point. **Fix:** made `ShowHeader` return a `<>`
(Fragment) instead, so the sticky bar became a true sibling of the page's
`{children}` inside `app/show/[id]/layout.tsx`'s outer div, giving it a
containing block spanning the whole page. Confirmed via code read that
`app/show/[id]/layout.tsx`'s wrapper is a plain `<div>` with no
`overflow`/height constraints, and that `app/layout.tsx` doesn't introduce
one either — ancestor containing-block issues are not what's wrong now.

## Attempt 2 — sentinel reliability
Root-caused (or so we thought) a second issue: the `IntersectionObserver`
sentinel was `<div ref={sentinelRef} />` with **zero height** — a known
reliability gotcha for `IntersectionObserver` (zero-area targets can report
intersection inconsistently). Also switched the callback from
`!entry.isIntersecting` to the more explicit `entry.boundingClientRect.top
< 0`. Sentinel was placed immediately after the 220px hero (single-phase
design at this point — no separate phase 1/phase 2 yet).

**Result: still didn't work.** User reported (with screenshots) that
scrolling never revealed the collapsed bar at all — the page just scrolled
normally, hero included, with the collapsed bar's `display: none` never
flipping to `block`.

## Attempt 3 — two-phase architectural rewrite (reverted)
Diagnosed that the design itself needed two independent triggers, not one:
- Converted the back-arrow/overflow buttons from `absolute` (inside the
  220px hero div) to `position: fixed` at the top level, so they'd pin to
  the viewport immediately with **no JS at all** — deliberately chosen to
  be immune to the "toggle never fires" class of bug, since fixed
  positioning can't fail to engage.
- Moved the collapse sentinel from right after the hero to right after the
  tabs row, so the full bar wouldn't take over until the whole
  title/badge/progress/tabs block had scrolled past too.
- Replaced `IntersectionObserver` with a plain `scroll` event listener
  (rAF-throttled) checking `sentinelRef.current.getBoundingClientRect().top
  <= 0`, on the theory that IntersectionObserver was the flaky part (having
  now failed twice) and a direct scroll-position check would be easier to
  reason about/debug.
- Bumped the collapsed bar's z-index above the fixed buttons so it would
  visually cover them once engaged.

**Result: broke something else.** After this change, clicking the show-name
badge from the Watch List (which should navigate to Show Detail) stopped
doing anything. Root cause not yet diagnosed before reverting — worth
checking first thing next time whether the `fixed` back/overflow buttons
(or the always-mounted-but-empty sentinel/observer effect) somehow
interfered with `ShowBadge`/`SearchResultRow`'s navigation, e.g. via a
stray full-viewport-width fixed element eating clicks, a hydration error
introduced by the change, or something unrelated that just happened to
surface at the same time. **This is the open thread to pick up next.**

## Confirmed NOT the problem (don't re-check these first)
- No ancestor `overflow`/fixed-height wrapper between `<body>` and the
  header — verified by reading `app/layout.tsx`, `app/globals.css`,
  `app/show/[id]/layout.tsx`, and the About/Episodes page components.
  `app/settings/page.tsx` does use `h-full overflow-y-auto`, but that's an
  unrelated route.
- The Fragment-vs-div containing-block issue from attempt 1 — fixed and
  still in place.

## Where things stand now
`components/show-detail/ShowHeader.tsx` has been reverted to the
attempt-2 state: single-phase collapse, `IntersectionObserver` with a
1px-tall sentinel placed right after the hero, `boundingClientRect.top < 0`
check, sticky bar at `z-20`, back/overflow buttons `absolute` inside the
hero. This is known to compile/lint/build cleanly and known to *not* break
the Watch List badge navigation, but the collapse itself has never been
confirmed working in a live browser by either of us across three attempts.

## Addendum — the "show badge click does nothing" report
Right after attempt 3, the user reported that clicking a show-name badge on
the Watch List (e.g. "Hacks", "The Pitt") stopped navigating to Show Detail
at all. Diagnosis: this is a single-page app, so that click triggers a
**client-side** React navigation, not a full page load. If the newly-
mounted `ShowHeader` threw during that client-side mount (plausible for the
attempt-3 rewrite — new `fixed`-position elements, a new scroll-listener
effect), React can silently break the whole tree's event handling without
an obvious visible crash, which would explain "nothing happens" on a click
that has nothing to do with the header itself. We reverted `ShowHeader.tsx`
to the pre-attempt-3 version before confirming this theory further, so it's
not proven — just the leading suspect. Confirm this is actually fixed next
time before trusting it.

Separately (unrelated to the above, found while re-verifying after the
revert): the dev server intermittently 404'd `/show/6/episodes` even though
the route file (`app/show/[id]/episodes/page.tsx`) exists and has no
`notFound()` call. Killing the server, clearing `.next`, and restarting
fixed it immediately — stale Turbopack/HMR state after a long session of
edits, same class of issue as the earlier font-classname hydration warning.
**If a route 404s that clearly shouldn't, restart the dev server with a
clean `.next` before assuming it's a real bug.**

## Ideas not yet tried
- Confirm, with actual browser DevTools (console.log in the observer
  callback, or the React DevTools component inspector), whether `collapsed`
  ever flips to `true` at all — none of the three attempts have had this
  directly confirmed; we've only inferred pass/fail from screenshots after
  the fact. This should be step one next time, before changing any more
  code.
- If the observer truly never fires: consider that `next dev` /
  Turbopack Fast Refresh could be preserving stale component state across
  edits during the debugging session itself, producing misleading
  "didn't work" results that are actually just a stale client bundle. Try a
  hard reload (not just Fast Refresh) after each change.
- Consider implementing the two-phase design with pure CSS stacked sticky
  elements (no JS toggle at all) instead of a scroll-listener/observer: two
  `position: sticky; top: 0` siblings sharing one containing block, later
  one in DOM order + higher z-index, so it naturally covers the earlier one
  once scrolled far enough. The blocker last time was avoiding the second
  bar's normal (unstuck) resting position visually duplicating content
  before it's supposed to appear — solvable with a negative `margin-top`
  equal to the bar's own rendered height, measured via `ResizeObserver` or
  a one-time `offsetHeight` read, but this needs care to not become
  brittle.
