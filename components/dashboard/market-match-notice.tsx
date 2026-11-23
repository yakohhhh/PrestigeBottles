"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { DataNotice } from "@/components/dashboard/template-state";
import type { BottleMarketMatch } from "@/lib/api";

/**
 * Rapprochement d'une bouteille de cave avec le référentiel du marché, tel que
 * retenu par le moteur de valorisation (`BottleInsight.marketMatch`) : la
 * fiche bouteille n'utilise QUE celui-ci pour la cote et pour la section
 * marché (un seul appariement, #220). Un rapprochement approché (`a-confirmer`)
 * n'est jamais présenté comme le vin de la bouteille tant que le membre ne
 * l'a pas confirmé.
 */

export interface MarketMatchView {
  /** Millésime dont la fiche affiche la cote et le marché, null sinon. */
  wineVintageId: string | null;
  /** Rapprochement approché en attente de confirmation. */
  pending: boolean;
}

export function marketMatchView(match: BottleMarketMatch | null | undefined, confirmed: boolean): MarketMatchView {
  if (!match) return { wineVintageId: null, pending: false };
  if (match.status === "certain" || confirmed) return { wineVintageId: match.wineVintageId, pending: false };
  return { wineVintageId: null, pending: true };
}

function label(match: BottleMarketMatch): string {
  return `« ${match.wineName} ${match.vintage} »`;
}

export function MarketMatchNotice({
  match,
  bottleName,
  confirmed,
  onConfirm,
  className,
}: {
  match: BottleMarketMatch | null | undefined;
  /** Nom saisi pour la bouteille : la référence n'est rappelée que si elle diffère. */
  bottleName?: string;
  confirmed: boolean;
  onConfirm: () => void;
  className?: string;
}) {
  if (!match) return null;

  if (match.status === "a-confirmer" && !confirmed) {
    return (
      <DataNotice
        kind="insufficient"
        className={className}
        title="Rapprochement à confirmer"
        description={
          <>
            Cette bouteille ressemble à {label(match)} (similarité {Math.round(match.confidence * 100)} %), sans
            certitude qu&apos;il s&apos;agisse du même vin. Sa cote et son marché ne sont affichés qu&apos;après votre
            confirmation.
          </>
        }
        action={{ label: "C'est bien ce vin", onClick: onConfirm }}
      />
    );
  }

  const sameName = bottleName !== undefined && bottleName.trim().toLowerCase() === match.wineName.trim().toLowerCase();
  if (match.status === "certain" && sameName) return null;
  return (
    <p className={cn("text-xs text-slate", className)}>
      {match.status === "a-confirmer"
        ? `Rapprochement confirmé par vous : cote et marché de ${label(match)}.`
        : `Cote et marché de la référence ${label(match)}.`}
    </p>
  );
}
