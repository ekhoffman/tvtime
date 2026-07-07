"use client";

import { ActionSheet } from "@/components/ui/ActionSheet";

export function RewatchModal({
  open,
  onClose,
  onRewatched,
  onMarkUnwatched,
}: {
  open: boolean;
  onClose: () => void;
  onRewatched: () => void;
  onMarkUnwatched: () => void;
}) {
  return (
    <ActionSheet
      open={open}
      onClose={onClose}
      actions={[
        { label: "Rewatched", onClick: onRewatched, tone: "accent" },
        { label: "Mark unwatched", onClick: onMarkUnwatched, tone: "primary" },
      ]}
    />
  );
}
