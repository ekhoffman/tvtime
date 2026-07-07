import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";

// Minimum horizontal drag distance (px) before a swipe counts as a
// prev/next navigation, and it must be more horizontal than vertical so it
// doesn't hijack a vertical scroll of the synopsis body.
const SWIPE_THRESHOLD_PX = 50;

// Arrow-key and swipe navigation between adjacent episodes in the Episode
// Sheet - self-contained (no shared store interaction), split out of
// EpisodeSheetContent to separate it from that component's mark-watched
// orchestration.
export function useEpisodeSwipeNav(prevId: number | null, nextId: number | null) {
  const navigate = useNavigate();
  const location = useLocation();
  const dragStart = useRef<{ x: number; y: number } | null>(null);

  // Explicitly re-passing the current location.state (which carries
  // backgroundLocation when the sheet was opened as a modal) matters here:
  // without it, navigating prev/next while the modal is open would drop
  // backgroundLocation and silently flip it into the full-page presentation
  // mid-navigation. When opened as the full page (no backgroundLocation in
  // state to begin with), this is a no-op and it correctly stays full-page.
  function navigateTo(episodeId: number) {
    navigate(`/episode/${episodeId}`, { replace: true, state: location.state });
  }

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "ArrowLeft" && prevId) navigateTo(prevId);
      if (e.key === "ArrowRight" && nextId) navigateTo(nextId);
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prevId, nextId, location.state]);

  function handlePointerDown(e: React.PointerEvent) {
    dragStart.current = { x: e.clientX, y: e.clientY };
  }

  function handlePointerUp(e: React.PointerEvent) {
    const start = dragStart.current;
    dragStart.current = null;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) < SWIPE_THRESHOLD_PX || Math.abs(dx) < Math.abs(dy)) return;
    // Swipe left (dx < 0) -> next episode; swipe right (dx > 0) -> previous.
    if (dx < 0 && nextId) navigateTo(nextId);
    if (dx > 0 && prevId) navigateTo(prevId);
  }

  // Exposed so EpisodeSheetContent's own prev/next buttons and "advance to
  // the next queued episode after marking watched" logic can reuse the exact
  // same backgroundLocation-preserving navigation, rather than each
  // maintaining its own identical copy (a real duplication this used to be -
  // easy for the two to silently diverge on a future change to what state
  // needs preserving).
  return { handlePointerDown, handlePointerUp, navigateTo };
}
