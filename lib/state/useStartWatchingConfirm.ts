"use client";

import { useState } from "react";

// Shared "confirm before marking an episode of an untracked show watched"
// gate - used by every surface that can mark a specific episode watched
// (Show Detail's Episodes tab, the Episode Sheet) so the prompt and behavior
// stay identical across both instead of each reimplementing it.
export function useStartWatchingConfirm() {
  const [pending, setPending] = useState<{ onStartWatching: () => void; onJustMark: () => void } | null>(null);

  // `isTracked` is checked by the caller (not here) since only it knows the
  // show in question. When already tracked, `proceedNormally` runs
  // immediately - it's also what "Just mark episode watched" reruns if the
  // show turns out not to be tracked, since that option is exactly the
  // untracked-show behavior the caller already has.
  function guard(isTracked: boolean, proceedNormally: () => void, onStartWatching: () => void) {
    if (isTracked) {
      proceedNormally();
      return;
    }
    setPending({ onStartWatching, onJustMark: proceedNormally });
  }

  function chooseStartWatching() {
    pending?.onStartWatching();
    setPending(null);
  }

  function chooseJustMark() {
    pending?.onJustMark();
    setPending(null);
  }

  function cancel() {
    setPending(null);
  }

  return { open: pending !== null, guard, chooseStartWatching, chooseJustMark, cancel };
}
