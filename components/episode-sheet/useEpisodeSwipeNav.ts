"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

// Minimum horizontal drag distance (px) before a swipe counts as a
// prev/next navigation, and it must be more horizontal than vertical so it
// doesn't hijack a vertical scroll of the synopsis body.
const SWIPE_THRESHOLD_PX = 50;

// Arrow-key and swipe navigation between adjacent episodes in the Episode
// Sheet - self-contained (no shared store interaction), split out of
// EpisodeSheetContent to separate it from that component's mark-watched
// orchestration.
export function useEpisodeSwipeNav(prevId: number | null, nextId: number | null) {
  const router = useRouter();
  const dragStart = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "ArrowLeft" && prevId) router.replace(`/episode/${prevId}`);
      if (e.key === "ArrowRight" && nextId) router.replace(`/episode/${nextId}`);
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [prevId, nextId, router]);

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
    if (dx < 0 && nextId) router.replace(`/episode/${nextId}`);
    if (dx > 0 && prevId) router.replace(`/episode/${prevId}`);
  }

  return { handlePointerDown, handlePointerUp };
}
