"use client";

import { useState } from "react";

// Shared "confirm before marking an unaired episode watched" gate - used by
// every surface that can mark a specific episode watched (Watch List cards,
// Show Detail's Episodes tab, the Episode Sheet) so the prompt and behavior
// stay identical across all three instead of each reimplementing it.
export function useUnairedConfirm() {
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);

  // `hasAired` is checked by the caller (not here) since only it knows the
  // episode in question - this just decides whether to run `action` now or
  // hold it until the user confirms.
  function guard(hasAired: boolean, action: () => void) {
    if (hasAired) {
      action();
      return;
    }
    setPendingAction(() => action);
  }

  function confirm() {
    pendingAction?.();
    setPendingAction(null);
  }

  function cancel() {
    setPendingAction(null);
  }

  return { open: pendingAction !== null, guard, confirm, cancel };
}
