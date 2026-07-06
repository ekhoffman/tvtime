"use client";

import { ActionSheet } from "@/components/ui/ActionSheet";

// Confirmation gate for marking an episode watched before TVMaze shows it as
// aired (e.g. an early screener, or just stale/wrong airdate data) - "Yes"
// proceeds with whatever mark-watched action was requested, "Cancel"/scrim-tap
// (built into ActionSheet) leaves it untouched.
export function UnairedEpisodeModal({
  open,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <ActionSheet
      open={open}
      onClose={onCancel}
      message="This doesn't appear to have aired yet. Are you sure?"
      actions={[{ label: "Yes, Mark Watched", onClick: onConfirm, tone: "accent" }]}
    />
  );
}
