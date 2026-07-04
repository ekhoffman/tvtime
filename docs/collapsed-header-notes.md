# Show Detail collapsed header — attempt log

Status as of this writing: **resolved (attempt 5).** Both phases confirmed
working live via a headless-browser Playwright check (see below) — not just
inferred from screenshots or typecheck/build, which is what made the first
four attempts hard to debug.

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

## Attempt 5 — resolved, with the real root cause finally found
Before writing any code, used Playwright (headless Chromium, installed via
`npx playwright install chromium` + `install-deps`, since no `chromium-cli`
or existing project run-skill was available) to drive the actual reverted
attempt-2 state and inspect the DOM/computed styles directly — not
screenshots-after-the-fact, but reading `getComputedStyle(bar).display` and
`sentinel.getBoundingClientRect().top` live at various scroll depths.

**The `IntersectionObserver` + `collapsed` toggle from attempt 2 was never
actually broken.** In a first pass with an 800px-tall viewport, the bar
never engaged — but `document.documentElement.scrollHeight` was only 999px,
meaning max scroll was capped at 199px, while the sentinel (right after the
220px hero) sat at ~220px into the document. **The sentinel could not
physically scroll above the viewport top given that page's actual content
height** - nothing to do with the observer/CSS at all. Re-testing with a
shorter viewport (600px, giving ~400px of scroll room) confirmed the exact
same code correctly flips `collapsed` to `true` and back, right on schedule.

This reframes the whole saga: on `/show/6/episodes` (Hacks - the show used
in every round of testing), only Season 4 is expanded with 6 authored mock
episodes; total page height is close to a typical mobile viewport height,
so depending on the exact device/viewport used during manual testing across
attempts 1-4, there may genuinely not have been enough scroll room to ever
observe the collapse - independent of whatever code was in place at the
time. Worth remembering if a *different* show/page ever reports the same
symptom: check total scrollable height vs. viewport height before assuming
the toggle logic is broken again.

**What shipped:** the attempt-3/4 two-phase design (fixed-position
back/overflow buttons as phase 1, full bar moved to trigger after the
title/tabs block as phase 2), unchanged in approach from the notes above,
confirmed working via the same live-inspection method:
- `fixedButtonCount: 2` at every scroll depth (phase 1 always present).
- `barDisplay: "none"` at scroll depths before the tabs block clears,
  `"block"` once scrolled past it (phase 2 engages at the right point, not
  the hero-only point).
- Scrolling back to 0 correctly reverts `barDisplay` to `"none"`.
- Clicking a Watch List show-name badge (the exact interaction that broke
  last time) navigated correctly to `/show/6/episodes` with zero console
  errors - the attempt-4 regression did not recur.
- `/show/6`, `/show/6/episodes`, `/` all return 200.

## Attempt 5, part 2 — scroll position wasn't resetting on navigation
After the above, the user reported the Show Detail page loading already
mid-scroll when navigated to from the Watch List (back arrow/overflow
overlapping the hero's badge, no visible hero backdrop). Root cause: the
Watch List page scrolls itself down to the "Watch Next" section on mount
(an intentional existing feature, `WatchListView.tsx`), and that scroll
position was carrying over into the freshly-navigated Show Detail page
instead of resetting - Next.js's client-side navigation doesn't reset
`window.scrollY` here on its own. Fixed with a one-line
`useEffect(() => window.scrollTo(0, 0), [])` in `ShowHeader.tsx`.
Reproduced and confirmed fixed via the same Playwright approach: scrolled
the Watch List to `scrollY: 338` (matching its own auto-scroll behavior),
clicked the Hacks badge, confirmed the resulting Show Detail page loads at
`scrollY: 0`.

## Attempt 5, part 3 — not enough content to reach the collapse point
Testing at a realistic phone viewport (390x844) surfaced a real content-
length limitation: Hacks' Season 4 only had 6 of its declared 11 episodes
authored in `lib/mock/episodes.mock.ts`, so the whole page (999px) barely
exceeded the viewport height, leaving only ~155px of scroll room - not
enough to ever reach the phase-2 sentinel (which needs to scroll past the
hero *and* the title/tabs block). This wasn't a code bug, just short mock
data. Fixed by authoring the remaining 5 Season 4 episodes (ids
1067-1071, in `HACKS_SEASON_4_NAMES`) so the season's episode count
(`episodeCount: 11` in `shows.mock.ts`) matches its actual authored
episodes. Since `hacksSeason4Episodes` is a single shared source of truth
(also consumed by `lib/mock/watch-list.mock.ts` for the Watch List's
Hacks card upcoming-episode queue), this also bumped that card's "+N"
badge from +5 to +10 automatically, correctly reflecting more real
episodes - no separate fix needed there. Re-verified with the same
Playwright approach at 844px viewport height: 405px of scroll room,
collapse engages correctly at full scroll.

## Attempt 5, part 4 — the real remaining bug: `position: sticky` toggled by `display`
After the above, the user (testing on a real device, not synthetic scroll
jumps) reported two things that turned out to be one root cause: the
collapsed bar appeared to engage "too late" (only once the whole title/tabs
block cleared, at that point overlapping the still-visible full header
instead of replacing it), and it "stuck" visible when scrolling back up.

Root cause: `position: sticky` only visually pins once the element's own
*natural* (unstuck) document position has scrolled past its `top` offset.
The collapsed bar sat, in DOM order, right after the entire title/tabs
block (~doc-y 370-400). Toggling its `display: none → block` at an earlier
point (e.g. right as the hero clears, doc-y ~220) made it start rendering -
but not yet *stuck*, since its own natural resting spot (~370-400) hadn't
been scrolled past yet. An unstuck-but-visible sticky element just renders
inline wherever it naturally sits, which is exactly the duplicate/
overlapping header the user saw. The "sticks scrolling back up" complaint
was very likely IntersectionObserver-callback lag on continuous/fast
scroll (not guaranteed to fire every frame) compounding the same issue,
though this was hard to fully isolate from the inline-rendering bug.

Fixed by changing the collapsed bar from `position: sticky` to
`position: fixed` (matching the phase-1 buttons) - a fixed element has no
"natural resting spot" to render inline at; it's either `display: none`
(fully hidden) or immediately pinned at the top of the viewport the instant
`display: block` engages. This eliminates the whole class of bug regardless
of exactly where the display-toggle threshold sits. Also moved the trigger
sentinel back to right after the 220px hero (not after the full title/tabs
block) so the collapse now engages as soon as the hero clears - before the
fixed phase-1 buttons could ever visually collide with anything - matching
the user's "should collapse before they overlap" ask. Separately replaced
the `IntersectionObserver` with a synchronous scroll-listener comparing
`window.scrollY` against the sentinel's measured `offsetTop`, removing any
possible async-callback lag in either scroll direction.

Verified via Playwright with a step-by-step scroll down from 0→370, then
back up 370→0, checking `display` at every 20-30px step (not just before/
after) - confirmed the transition is a clean, instant, symmetric flip at
exactly the hero's edge with no intermediate frame where both the full
header and collapsed bar are visible at once, in either scroll direction.
Also verified a "fast flick" case (jump straight to y=400, then straight
back to y=0 with no intermediate frames) resolves correctly. Re-ran the
badge-navigation and route-smoke checks once more after this change -
still clean.

## Attempt 5, part 5 — trigger timing and a duplicate-tail visual
Testing on a real device again after part 4 surfaced two more things, both
about exactly *when* the collapse should engage relative to the fixed
phase-1 buttons:

1. **Text getting "eaten" by the opaque fixed buttons.** The fixed
   back/overflow buttons are pinned from the very first pixel of scroll, so
   anything scrolling underneath them (the hero's bottom-anchored badge,
   then the title text) passes directly through that same vertical band. The
   trigger point (hero's bottom edge, doc-y ~220) was too late: by the time
   collapse engaged, the title text had already started scrolling up into
   the buttons' zone, visually getting clipped/covered by the opaque circles
   for the last stretch beforehand. Fixed with a fixed pixel safety margin -
   `FIXED_BUTTON_ZONE_CLEARANCE = 100` subtracted from the sentinel's
   `offsetTop` when computing the threshold - so the collapse now finishes
   well before any content could reach the buttons' band.
2. **A duplicate-looking tail after fixing (1).** Triggering earlier meant
   there was now a longer window where the collapsed bar (`position: fixed`,
   from part 4) was showing *while the original full-size header hadn't
   finished scrolling away yet* - since the fixed bar doesn't push anything
   or hide what's beneath it, the still-visible remainder of the original
   header (subtitle + a second ABOUT/EPISODES row) appeared directly
   underneath it, looking like a duplicate. Fixed by wrapping the hero +
   title/tabs block in a container that switches to `visibility: hidden`
   (not `display: none`) once `collapsed` is true - this keeps the block's
   layout space reserved (so hiding it doesn't suddenly shorten the document
   and jump-scroll the page), while making its content actually invisible
   instead of visibly duplicated.

Re-verified with the same Playwright approach, this time stepping through
0→300px and back in 30px increments (not just checking endpoints or one
direction) plus a fast full-jump roundtrip (400→0 with no intermediate
frames) to rule out any lag: `collapsed` flips cleanly and symmetrically at
scrollY 90-120 in both directions every time, with `barDisplay` never
lagging behind actual scroll position. Screenshotted the frame immediately
before collapse (scrollY 119) and confirmed the header still looks fully
intact with nothing overlapping the fixed buttons, and the frame right
after (scrollY 120) confirmed no duplicate tail is visible anymore. Also
re-ran the badge-navigation-from-Watch-List and route-smoke checks once
more - still clean.

No further ideas needed - closing this out. If this ever regresses again,
start with the same live-inspection approach (Playwright + computed
styles/`getBoundingClientRect`, checked step-by-step through the whole
transition zone in both scroll directions, not just endpoints) rather than
re-guessing from screenshots. If a `display`-toggled `position: sticky`
element ever needs revisiting elsewhere in this app, remember it can only
safely toggle visible at or after its own natural resting position has
already scrolled past - `position: fixed` sidesteps that constraint
entirely and was the simpler fix here. And remember the two-sided
constraint discovered in part 5: any fixed-position chrome that's pinned
from scroll position 0 needs the content scrolling underneath it to either
clear its zone before becoming visible (trigger timing) or be actually
hidden rather than merely covered (visibility, not display, to avoid a
scroll-position jump) once it's no longer needed.
