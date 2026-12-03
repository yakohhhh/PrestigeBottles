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

function label(match: BottleMarketMatch): string {
  return `« ${match.wineName} ${match.vintage} »`;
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
  if (!match) return null;

  if (match.status === "a-confirmer") {
    return (
      <DataNotice
        kind="insufficient"
        className={className}
        title="Rapprochement à confirmer"
        description={
          <>
            Cette bouteille ressemble à {label(match)} (similarité {Math.round(match.confidence * 100)} %), sans
            certitude qu&apos;il s&apos;agisse du même vin. Sa cote et son marché ne sont affichés, et comptés dans la
            valeur de votre cave, qu&apos;après votre confirmation.
          </>
        }
        action={{ label: "C'est bien ce vin", onClick: () => onDecide("confirmer"), disabled: deciding }}
        secondaryAction={{ label: "Ce n'est pas ce vin", onClick: () => onDecide("infirmer"), disabled: deciding }}
      />
    );
  }

  if (match.status === "infirme") {
    return (
      <DataNotice
        kind="insufficient"
        className={className}
        title="Rapprochement écarté"
        description={
          <>
            Vous avez indiqué que cette bouteille n&apos;est pas {label(match)} : aucune cote ne lui est attribuée.
          </>
        }
        action={{ label: "C'est finalement ce vin", onClick: () => onDecide("confirmer"), disabled: deciding }}
      />
    );
  }

  const sameName = bottleName !== undefined && bottleName.trim().toLowerCase() === match.wineName.trim().toLowerCase();
  if (match.status === "certain" && sameName) return null;
  if (match.status === "certain") {
    return <p className={cn("text-xs leading-relaxed text-slate", className)}>{`Cote et marché de la référence ${label(match)}.`}</p>;
  }
  return (
    <p className={cn("text-xs leading-relaxed text-slate", className)}>
      {`Rapprochement confirmé par vous : cote et marché de ${label(match)}. `}
      <button
        type="button"
        onClick={() => onDecide("infirmer")}
        disabled={deciding}
        className="font-medium text-wine underline-offset-2 hover:underline disabled:opacity-60"
      >
        Ce n&apos;est pas ce vin
      </button>
    </p>
  );
}
