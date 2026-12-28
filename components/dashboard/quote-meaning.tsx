"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/**
 * Sens exact d'une cote (#204), à côté de chaque montant coté : ce que paie un
 * acheteur, frais inclus (`canonical.ts`), jamais ce que touche un vendeur.
 */
export function QuoteMeaning({ className }: { className?: string }) {
  const t = useTranslations("shared");
  return <p className={cn("text-xs leading-relaxed text-slate", className)}>{t("quoteMeaning")}</p>;
}
