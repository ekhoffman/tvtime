"use client";

import { ActionSheet } from "@/components/ui/ActionSheet";

// Offered from the show-level status badge once a show is fully caught up
// (see ShowHeader's handleToggleTracked) - distinct from RewatchModal, which
// is the Episodes tab's per-episode checkmark flow ("Rewatched"/"Mark
// unwatched") for a single episode already being viewed. This one starts or
// stops tracking altogether via the status badge.
export function ShowRewatchModal({
  open,
  onClose,
  onMarkNotWatched,
  onRewatch,
}: {
  open: boolean;
  onClose: () => void;
  onMarkNotWatched: () => void;
  onRewatch: () => void;
}) {
  return (
    <ActionSheet
      open={open}
      onClose={onClose}
      actions={[
        { label: "Re-watching", onClick: onRewatch, tone: "accent" },
        { label: "Mark as Not Watched", onClick: onMarkNotWatched, tone: "primary" },
      ]}
    />
  );
}
