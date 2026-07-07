import { Link, useLocation, useNavigate } from "react-router-dom";
import { CircleIconButton } from "@/components/ui/CircleIconButton";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useUser } from "@/lib/state/UserProvider";
import { useWatchListStore } from "@/lib/state/WatchListStore";

export function TabsChrome() {
  const location = useLocation();
  const navigate = useNavigate();
  const { email } = useUser();
  const store = useWatchListStore();
  const active = location.pathname === "/search" ? "search" : "watch-list";
  const title = active === "search" ? "Search" : "Watch List";

  return (
    // z-20 (not z-10): ShowCard's inner content/checkmark are also z-10
    // without their own card wrapper establishing a stacking context, so at
    // equal z-index the cards (later in DOM order) would win the paint-order
    // tie and bleed on top of this sticky header while scrolling underneath
    // it - a strictly higher z-index here avoids depending on DOM order at all.
    <div id="tabs-header" className="sticky top-0 z-20 px-5 pt-6" style={{ background: "var(--color-bg)" }}>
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
        <Link to="/settings" aria-label="Settings">
          <CircleIconButton background="var(--color-accent)" shadow={false}>
            <span className="text-sm font-bold text-white">{email.charAt(0).toUpperCase()}</span>
          </CircleIconButton>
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
