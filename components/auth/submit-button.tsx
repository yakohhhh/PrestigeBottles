"use client";

import { Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export function SubmitButton({
  isPending,
  children,
  pendingLabel = "Chargement…",
  className,
}: {
  isPending: boolean;
  children: React.ReactNode;
  /** Annoncé aux lecteurs d'écran pendant la soumission. */
  pendingLabel?: string;
  className?: string;
}) {
  return (
    <Button
      type="submit"
      variant="wine"
      disabled={isPending}
      aria-busy={isPending}
      className={cn("w-full gap-2", className)}
    >
      {isPending ? (
        <>
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          {/* Le libellé visible ne change pas (évite un saut de largeur), mais
              l'état est annoncé via une zone live dédiée. */}
          <span>{children}</span>
          <span className="sr-only" role="status">
            {pendingLabel}
          </span>
        </>
      ) : (
        children
      )}
    </Button>
  );
}
