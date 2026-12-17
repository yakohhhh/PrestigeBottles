"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";
import { MIN_PASSWORD_LENGTH } from "@/lib/validations/auth";

// Couleur et libellé sont séparés : les teintes d'état colorent les barres (objets
// graphiques), le libellé reste à l'encre pour tenir le contraste de texte.
const LEVELS = [
  { label: "tooShort", bar: "bg-destructive", text: "text-destructive" },
  { label: "weak", bar: "bg-status-amber", text: "text-foreground" },
  { label: "fair", bar: "bg-gold-ink", text: "text-foreground" },
  { label: "strong", bar: "bg-status-good", text: "text-foreground" },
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
  const t = useTranslations("auth.strength");

  if (!value) return null;

  const level = LEVELS[score];

  return (
    <div className="mt-2">
      <div className="flex gap-1.5" aria-hidden="true">
        {LEVELS.map((_, index) => (
          <span
            key={index}
            className={cn(
              "h-0.5 flex-1 rounded-full transition-colors duration-300",
              index <= score ? level.bar : "bg-border",
            )}
          />
        ))}
      </div>
      <p className={cn("label font-mono mt-2", level.text)}>
        {t("label", { level: t(level.label) })}
      </p>
    </div>
  );
}
