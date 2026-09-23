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
        "flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-sm",
        isError
          ? "border-destructive/30 bg-destructive/10 text-destructive"
          // olive (#6F7D4E) plafonne à 4,45:1 sur fond clair, juste sous le
          // seuil AA de 4,5:1 : il reste sur la bordure et l'icône, le texte
          // passe en couleur de premier plan.
          : "border-olive/30 bg-olive/10 text-foreground",
        className,
      )}
    >
      <Icon
        className={cn("mt-0.5 size-4 shrink-0", isError ? undefined : "text-olive")}
        aria-hidden="true"
      />
      <span>{children}</span>
    </div>
  );
}
