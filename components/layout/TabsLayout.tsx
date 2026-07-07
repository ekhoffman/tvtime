import { Outlet } from "react-router-dom";
import { TabsChrome } from "@/components/layout/TabsChrome";

export function TabsLayout() {
  return (
    <div className="flex h-full flex-col">
      <TabsChrome />
      {/* Owns its own scroll instead of the document/window - keeps Watch
          List/Search scrolling fully independent of iOS Chrome's
          address-bar chrome, which only animates in response to top-level
          document scroll. WatchListView's mount-time scroll-to-Watch-Next
          used to fight that chrome animation directly via window.scrollTo -
          a real device confirmed that landed the right scrollY immediately
          but still rendered visually cropped until the chrome caught up on
          the user's next touch. Scrolling inside this nested container
          instead never triggers or depends on that chrome animation at all,
          and TabsChrome no longer needs to be sticky/overlay anything since
          it now sits outside the scrollable area entirely. */}
      {/* overscroll-y-contain: without it, dragging past this container's
          own top/bottom bleeds the gesture into the document underneath,
          which then rubber-bands a second time even though it has nothing
          to actually scroll - felt like two nested elastic containers
          instead of one. That document-level bleed no longer needs to
          happen for anything (it used to be the only thing that
          coincidentally collapsed iOS's address-bar chrome, before the
          pt-20 buffer in TabsChrome made that unnecessary), so containing
          it here just removes the janky double-bounce with nothing to
          trade off. */}
      {/* overflowAnchor: "none" - disables the browser's own automatic
          scroll-anchoring for this container. WatchListView already has its
          own explicit, JS-driven scroll compensation (see its
          pendingScrollAnchor effect) for exactly the "content changed above
          the fold, keep the visible section anchored" problem scroll
          anchoring also tries to solve - having both active let the
          browser's own opaque heuristic potentially fight or double up with
          our own logic, a plausible cause of a reported scroll jump when
          marking an episode watched. This app's compensation is fully
          manual and explicit, so the native feature is unneeded here. */}
      <div
        id="tab-scroll-container"
        className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain"
        style={{ overflowAnchor: "none" }}
      >
        <Outlet />
      </div>
    </div>
  );
}
