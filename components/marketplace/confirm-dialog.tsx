"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { ModalShell } from "./modal-shell";

/** Confirmation d'une action irréversible (suppression d'une annonce). */
export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  /** Résolue quand l'action a abouti ; la fenêtre se ferme alors. */
  onConfirm: () => Promise<boolean>;
  onClose: () => void;
}) {
  const titleId = useId();
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    const done = await onConfirm();
    if (done) onClose();
    else setBusy(false);
  }

  return (
    <ModalShell
      titleId={titleId}
      title={title}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            data-autofocus
            className="flex-1 border-line text-ink rounded-md"
            onClick={onClose}
            disabled={busy}
          >
            Annuler
          </Button>
          <Button
            type="button"
            className="flex-1 bg-destructive hover:bg-destructive/90 text-destructive-foreground rounded-md"
            onClick={() => void confirm()}
            disabled={busy}
          >
            {busy ? "Suppression…" : confirmLabel}
          </Button>
        </>
      }
    >
      <p className="px-6 pt-5 pb-3 text-sm text-muted-foreground leading-relaxed">{description}</p>
    </ModalShell>
  );
}
