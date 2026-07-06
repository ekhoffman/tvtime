"use client";

import { ActionSheet } from "@/components/ui/ActionSheet";

// Confirmation gate for marking an episode of a show that isn't tracked yet
// watched - "Start Watching" tracks the show too (same resume-point logic as
// tracking from Search or Show Detail's own toggle) before marking the
// episode; "Just Mark Episode Watched" logs the watch without tracking the
// show, same as it always has. Cancel (built into ActionSheet) leaves
// everything untouched.
export function StartWatchingModal({
  open,
  onStartWatching,
  onJustMark,
  onCancel,
}: {
  open: boolean;
  onStartWatching: () => void;
  onJustMark: () => void;
  onCancel: () => void;
}) {
  return (
    <ActionSheet
      open={open}
      onClose={onCancel}
      message="You're not currently watching this show. What would you like to do?"
      actions={[
        { label: "Start Watching", onClick: onStartWatching, tone: "accent" },
        { label: "Just Mark Episode Watched", onClick: onJustMark, tone: "primary" },
      ]}
    />
  );
}
