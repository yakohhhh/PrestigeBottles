"use client";

import { AlertCircle, CheckCircle2 } from "lucide-react";

import { cn } from "@/lib/utils";

// Message global du formulaire (erreur serveur, confirmation d'envoi).
// role="alert" sur une erreur : le lecteur d'écran l'annonce immédiatement,
// sans que l'utilisateur ait à partir à sa recherche.
// role="status" sur un succès : annoncé poliment, sans interrompre.
export function FormAlert({
  variant = "error",
  children,
  className,
}: {
  variant?: "error" | "success";
  children: React.ReactNode;
  className?: string;
}) {
  const isError = variant === "error";
  const Icon = isError ? AlertCircle : CheckCircle2;

  return (
    <div
      role={isError ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2.5 rounded-md border px-3.5 py-3 text-sm",
        isError
          ? "border-destructive/30 bg-destructive/10 text-destructive"
          // L'état porte la bordure, la teinte et l'icône ; le texte reste à l'encre.
          : "border-status-good/30 bg-status-good/10 text-foreground",
        className,
      )}
    >
      <Icon
        className={cn("mt-0.5 size-4 shrink-0", isError ? undefined : "text-status-good")}
        aria-hidden="true"
      />
      <span>{children}</span>
    </div>
  );
}
