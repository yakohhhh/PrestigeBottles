"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { DataNotice } from "@/components/dashboard/template-state";
import type { BottleMarketMatch } from "@/lib/api";

/**
 * Rapprochement d'une bouteille de cave avec le référentiel du marché, tel que
 * retenu par le moteur de valorisation (`BottleInsight.marketMatch`) : la
 * fiche bouteille n'utilise QUE celui-ci pour la cote et pour la section
 * marché (un seul appariement, #220). Un rapprochement approché (`a-confirmer`)
 * n'est jamais présenté comme le vin de la bouteille tant que le membre ne
 * l'a pas confirmé ; sa décision (`confirme` / `infirme`) est enregistrée avec
 * la bouteille et survit au rechargement (#254).
 */

export type MarketMatchDecision = "confirmer" | "infirmer";

export interface MarketMatchView {
  /** Millésime dont la fiche affiche la cote et le marché, null sinon. */
  wineVintageId: string | null;
  /** Rapprochement approché sans cote attribuée (à confirmer, ou infirmé par le membre). */
  pending: boolean;
}

export function marketMatchView(match: BottleMarketMatch | null | undefined): MarketMatchView {
  if (!match) return { wineVintageId: null, pending: false };
  if (match.status === "certain" || match.status === "confirme") return { wineVintageId: match.wineVintageId, pending: false };
  return { wineVintageId: null, pending: true };
}

export function MarketMatchNotice({
  match,
  bottleName,
  onDecide,
  deciding = false,
  className,
}: {
  match: BottleMarketMatch | null | undefined;
  /** Nom saisi pour la bouteille : la référence n'est rappelée que si elle diffère. */
  bottleName?: string;
  /** Enregistre la décision du membre (`PUT /insights/bottles/:id/market-match`). */
  onDecide: (decision: MarketMatchDecision) => void;
  /** Décision en cours d'enregistrement : boutons désactivés. */
  deciding?: boolean;
  className?: string;
}) {
  const t = useTranslations("shared.match");
  if (!match) return null;
  const reference = t("reference", { wine: match.wineName, vintage: match.vintage });

  if (match.status === "a-confirmer") {
    return (
      <DataNotice
        kind="insufficient"
        className={className}
        title={t("pendingTitle")}
        description={t("pendingDescription", { reference, similarity: Math.round(match.confidence * 100) })}
        action={{ label: t("confirm"), onClick: () => onDecide("confirmer"), disabled: deciding }}
        secondaryAction={{ label: t("reject"), onClick: () => onDecide("infirmer"), disabled: deciding }}
      />
    );
  }

  if (match.status === "infirme") {
    return (
      <DataNotice
        kind="insufficient"
        className={className}
        title={t("rejectedTitle")}
        description={t("rejectedDescription", { reference })}
        action={{ label: t("confirmAfterAll"), onClick: () => onDecide("confirmer"), disabled: deciding }}
      />
    );
  }

  const sameName = bottleName !== undefined && bottleName.trim().toLowerCase() === match.wineName.trim().toLowerCase();
  if (match.status === "certain" && sameName) return null;
  if (match.status === "certain") {
    return <p className={cn("text-xs leading-relaxed text-slate", className)}>{t("certain", { reference })}</p>;
  }
  return (
    <p className={cn("text-xs leading-relaxed text-slate", className)}>
      {t("confirmed", { reference })}{" "}
      <button
        type="button"
        onClick={() => onDecide("infirmer")}
        disabled={deciding}
        className="font-medium text-wine underline-offset-2 hover:underline disabled:opacity-60"
      >
        {t("reject")}
      </button>
    </p>
  );
}
