import { Link, useLocation, useNavigate } from "react-router-dom";
import { CircleIconButton } from "@/components/ui/CircleIconButton";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useAppUpdate } from "@/lib/pwa/AppUpdateProvider";
import { useUser } from "@/lib/state/UserProvider";
import { useWatchListStore } from "@/lib/state/WatchListStore";

export function TabsChrome() {
  const location = useLocation();
  const navigate = useNavigate();
  const { email } = useUser();
  const { hasUnseenUpdate } = useAppUpdate();
  const store = useWatchListStore();
  const active = location.pathname === "/search" ? "search" : "watch-list";
  const title = active === "search" ? "Search" : "Watch List";

  return (
    // Lives outside TabsLayout's scrollable container as a plain flex
    // sibling above it now, not a sticky/stacked overlay - no z-index needed
    // to stay above ShowCard's content since it never shares a stacking
    // context with the scrolled list at all anymore.
    //
    // pt-12 (not pt-6) is a deliberate permanent buffer, not a design
    // choice: right after login (client-side auth transition, never a real
    // page load), iOS Chrome's address-bar chrome briefly renders expanded
    // over the top of the page before collapsing, and debug-overlay data
    // confirmed that collapse only ever happens in response to a genuine
    // touch-driven scroll - never anything scriptable, across every
    // approach tried (document scroll, nested-container scroll, a scripted
    // nudge). Since that first-touch collapse can't be forced, this instead
    // makes it harmless: extra blank space above the title reserves enough
    // room that the toolbar can only ever cover blank background, never the
    // actual title/icon content beneath it - a permanent small gap here
    // beats an intermittent cropped header there. Went pt-20 -> pt-12 -> pt-10
    // -> pt-11 -> here: each step a guess re-confirmed only by the user's
    // own retest, not a re-derived safe minimum.
    <div className="shrink-0 px-5 pt-12" style={{ background: "var(--color-bg)" }}>
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-black" style={{ color: "var(--color-text-primary)" }}>
          {active === "watch-list" ? (
            // Tapping the title while already on the Watch List jumps back
            // to the feed's "home spot" (Watch Next, or the next-best
            // section - see WatchListView) - same idea as tapping an
            // already-active tab bar icon to scroll to top on iOS.
            <button type="button" onClick={() => store.requestReturnHome()}>
              {title}
            </button>
          ) : (
            title
          )}
        </h1>
        <Link
          to="/settings"
          aria-label={hasUnseenUpdate ? "Settings (update available)" : "Settings"}
          className="relative"
        >
          <CircleIconButton background="var(--color-accent)" shadow={false}>
            <span className="text-sm font-bold text-white">{email.charAt(0).toUpperCase()}</span>
          </CircleIconButton>
          {/* Notification dot: a newer build is deployed than the one
              running. Clears once Settings has been opened (the release
              notes seen), or once the app is on the latest. The ring in the
              page background color keeps it from reading as a smudge on the
              avatar's edge. */}
          {hasUnseenUpdate && (
            <span
              data-testid="update-dot"
              className="absolute -right-[3px] -top-[3px] size-2.5 box-content rounded-full border-2"
              style={{ background: "var(--color-destructive)", borderColor: "var(--color-bg)" }}
            />
          )}
        </Link>
      </div>
      {/* Extra px-4 beyond the header's own px-5: the control is fully
          rounded (its end caps are a full semicircle), while the card list
          below is only corner-rounded - lined up at the same edge with the
          now-tighter gap above, the two different curve shapes visibly
          notched into each other. Insetting the control keeps its rounded
          ends clear of the corner below instead. */}
      <div className="mt-3.5 px-4">
        <SegmentedControl
          value={active}
          onChange={(v) => navigate(v === "search" ? "/search" : "/")}
          options={[
            { value: "watch-list", label: "Watch List" },
            { value: "search", label: "Search" },
          ]}
        />
      </div>
    </div>
  );
}
