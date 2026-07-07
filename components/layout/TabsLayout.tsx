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
      {/* overflow-anchor is deliberately left at its default (auto), not
          disabled: WatchListView used to also run its own hand-rolled,
          measure-before/measure-after/scrollBy JS compensation for exactly
          the same problem this native browser feature solves (content
          changing off-screen above the viewport shouldn't visually move
          what's currently in view, e.g. the Watched section quietly growing
          every time an episode elsewhere gets marked watched). That manual
          version was removed after real-device testing showed its `scrollBy`
          calls reported the "correct" resulting scrollTop in JS but didn't
          reliably paint that correction in the same frame - the same class
          of JS-vs-paint desync this app has hit before with iOS WebKit.
          Native scroll anchoring is a mature, hardware-accelerated browser
          feature built for exactly this case, and is trusted here instead of
          another custom timing fix. */}
      <div id="tab-scroll-container" className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain">
        <Outlet />
      </div>
    </div>
  );
}
