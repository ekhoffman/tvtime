"use client";

import { ActionSheet } from "@/components/ui/ActionSheet";

export function OverflowMenu({
  open,
  onClose,
  onRemove,
}: {
  open: boolean;
  onClose: () => void;
  onRemove: () => void;
}) {
  return (
    <ActionSheet
      open={open}
      onClose={onClose}
      actions={[{ label: "Remove show", onClick: onRemove, tone: "destructive" }]}
    />
  );
}
