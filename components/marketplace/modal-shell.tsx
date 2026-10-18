"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Fenêtre modale légère : rôle `dialog`, `aria-modal`, titre relié par
 * `aria-labelledby`, fermeture par Échap ou clic sur le fond, focus rendu à
 * l'élément d'origine à la fermeture.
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
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const busyRef = useRef(busy);
  useEffect(() => {
    onCloseRef.current = onClose;
    busyRef.current = busy;
  });

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    // Focus sur le premier champ marqué `data-autofocus`, sinon sur la fenêtre.
    const target = dialog?.querySelector<HTMLElement>("[data-autofocus]") ?? dialog;
    target?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busyRef.current) {
        event.stopPropagation();
        onCloseRef.current();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previous?.focus();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          "bg-white rounded-2xl border border-surface-border shadow-2xl w-full max-w-md max-h-[calc(100vh-2rem)] flex flex-col focus:outline-none",
          className,
        )}
      >
        <div className="flex items-start justify-between gap-4 p-6 border-b border-surface-border">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-bold text-charcoal">
              {title}
            </h2>
            {subtitle && <p className="text-sm text-slate mt-0.5 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Fermer"
            className="p-1.5 rounded-lg hover:bg-surface-bg text-slate transition-colors disabled:opacity-50"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        <div className="overflow-y-auto">{children}</div>
        {footer && <div className="flex items-center gap-3 px-6 pb-6 pt-2">{footer}</div>}
      </div>
    </div>
  );
}
