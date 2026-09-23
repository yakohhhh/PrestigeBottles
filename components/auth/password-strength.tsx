"use client";

import { useMemo } from "react";

import { cn } from "@/lib/utils";
import { MIN_PASSWORD_LENGTH } from "@/lib/validations/auth";

// Le couple couleur/libellé est séparé volontairement : les couleurs de marque
// (gold #B8963E → 2,5:1, status-amber #D4A373 → 2,3:1, olive #6F7D4E → 4,45:1)
// échouent toutes au ratio WCAG AA de 4,5:1 exigé pour du texte sur fond clair.
// Elles ne servent donc qu'aux barres — des objets graphiques, dont le seuil
// est de 3:1 — pendant que le libellé reste sur une couleur de texte neutre.
const LEVELS = [
  { label: "Trop court", bar: "bg-destructive", text: "text-destructive" },
  { label: "Faible", bar: "bg-status-amber", text: "text-foreground" },
  { label: "Correct", bar: "bg-gold", text: "text-foreground" },
  { label: "Solide", bar: "bg-olive", text: "text-foreground" },
] as const;

function scorePassword(value: string): number {
  if (value.length < MIN_PASSWORD_LENGTH) return 0;
  let score = 1;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1;
  if (/\d/.test(value)) score += 1;
  if (/[^A-Za-z0-9]/.test(value)) score += 1;
  if (value.length >= 14) score += 1;
  // 1 → "Faible" … 3+ → "Solide"
  return Math.min(score, LEVELS.length - 1);
}

// Indicateur purement informatif : il n'empêche jamais la soumission.
// La seule règle bloquante est celle du backend (8 caractères minimum), portée
// par registerSchema — afficher une exigence que l'API n'applique pas
// induirait l'utilisateur en erreur.
export function PasswordStrength({ value }: { value: string }) {
  const score = useMemo(() => scorePassword(value), [value]);

  if (!value) return null;

  const level = LEVELS[score];

  return (
    <div className="mt-2">
      <div className="flex gap-1.5" aria-hidden="true">
        {LEVELS.map((_, index) => (
          <span
            key={index}
            className={cn(
              "h-1 flex-1 rounded-full transition-colors duration-300",
              index <= score ? level.bar : "bg-border",
            )}
          />
        ))}
      </div>
      <p className={cn("mt-1.5 text-xs font-medium", level.text)}>
        Robustesse : {level.label}
      </p>
    </div>
  );
}
