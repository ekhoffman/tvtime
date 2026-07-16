"use client";

import { ActionSheet } from "@/components/ui/ActionSheet";

// Shown only when the show hasn't ended (see ShowHeader) - starting a
// rewatch on a still-airing show means any new episodes queue up at the end
// of the rewatch, in air order, rather than interrupting it. Just a heads-up
// before committing, following UnairedEpisodeModal's single-action pattern.
export function RewatchStartConfirmModal({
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
      message="New episodes will be added to the end of your rewatch as they air. Start rewatching?"
      actions={[{ label: "Start Rewatch", onClick: onConfirm, tone: "accent" }]}
    />
  );
}
