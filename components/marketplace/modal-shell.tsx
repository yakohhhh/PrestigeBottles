"use client";

import { type ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Fenêtre modale des annonces, sur le primitif Dialog de Radix : focus
 * piégé dans la fenêtre (Tab / Maj+Tab ne sortent pas), arrière-plan inerte
 * pour les lecteurs d'écran, titre relié par `aria-labelledby`, fermeture
 * par Échap ou clic sur le fond, focus rendu à l'élément d'origine.
 */
export function ModalShell({
  titleId,
  title,
  subtitle,
  onClose,
  children,
  footer,
  className,
  busy = false,
}: {
  titleId: string;
  title: ReactNode;
  subtitle?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  /** Requête en cours : Échap et le fond ne ferment pas la fenêtre. */
  busy?: boolean;
}) {
  return (
    <DialogPrimitive.Root
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-night/70 backdrop-blur-sm" />
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-4">
          <DialogPrimitive.Content
            aria-labelledby={titleId}
            aria-describedby={undefined}
            onOpenAutoFocus={(event) => {
              // Focus sur le premier champ marqué `data-autofocus`, sinon sur la fenêtre.
              const target = (event.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>("[data-autofocus]");
              if (target) {
                event.preventDefault();
                target.focus();
              }
            }}
            onEscapeKeyDown={(event) => {
              if (busy) event.preventDefault();
            }}
            onPointerDownOutside={(event) => {
              if (busy) event.preventDefault();
            }}
            className={cn(
              "pointer-events-auto bg-card rounded-md border border-line shadow-[0_24px_60px_-20px_rgb(0_0_0/0.6)] w-full max-w-md max-h-[calc(100vh-2rem)] flex flex-col focus:outline-none",
              className,
            )}
          >
            <div className="flex items-start justify-between gap-4 p-6 border-b border-line">
              <div className="min-w-0">
                <DialogPrimitive.Title id={titleId} className="display font-display text-2xl text-ink">
                  {title}
                </DialogPrimitive.Title>
                {subtitle && <p className="text-sm text-muted-foreground mt-0.5 truncate">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                aria-label="Fermer"
                className="p-1.5 rounded-md hover:bg-paper-deep text-muted-foreground transition-colors disabled:opacity-50"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="overflow-y-auto">{children}</div>
            {footer && <div className="flex items-center gap-3 px-6 pb-6 pt-2">{footer}</div>}
          </DialogPrimitive.Content>
        </div>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
