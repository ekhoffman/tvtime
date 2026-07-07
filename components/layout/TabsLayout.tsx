import { useEffect } from "react";
import { Outlet } from "react-router-dom";
import { TabsChrome } from "@/components/layout/TabsChrome";

export function TabsLayout() {
  // iOS Chrome's address-bar chrome only collapses in response to a real
  // top-level DOCUMENT scroll, not a scroll inside #tab-scroll-container
  // below - and capping body/#root to exactly the viewport (see index.html)
  // removed the document's last bit of scrollable range entirely, so the
  // chrome had nothing to react to and stayed visually expanded, cropping
  // this fixed header, until a scroll gesture happened to bottom/top out
  // the inner container and bleed into a real document-level touch scroll.
  // index.html's 1px spacer exists solely to make this nudge possible -
  // this fires it immediately on mount instead of waiting on that
  // coincidence. Runs once per real authenticated mount (TabsLayout itself
  // only exists once RequireAuth renders it), which is exactly the moment
  // this bug reproduces.
  useEffect(() => {
    window.scrollTo(0, 1);
  }, []);

  return (
    <div className="flex h-full flex-col">
      <TabsChrome />
      {/* Owns its own scroll instead of the document/window - keeps Watch
          List/Search scrolling fully independent of the same chrome
          animation, for the actual content positioning (which section it
          lands on etc.) - the mount nudge above is only about getting the
          chrome to collapse, not about where the list itself scrolls to. */}
      <div id="tab-scroll-container" className="min-h-0 flex-1 overflow-y-auto">
        <Outlet />
      </div>
    </div>
  );
}
