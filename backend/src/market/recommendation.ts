import { liquidityLevel } from '../shared/liquidity-levels';
import { Bottle } from '../shared/types';
import { EXCEPTIONAL_VINTAGES } from '../shared/wine-database';
import { DrinkWindow, computeDrinkWindow } from './drink-window';

export type RecommendationAction = 'boire' | 'garder' | 'vendre';

export interface Recommendation {
  action: RecommendationAction;
  /** Horizon conseillé pour agir. */
  horizon: 'ce-trimestre' | '12-mois' | 'long-terme';
  /** Justifications lisibles, dans l'ordre d'importance. */
  reasons: string[];
  /** Fenêtre de dégustation estimée (#79), null pour les cuvées NV. */
  drinkWindow?: DrinkWindow;
  /** Parcours de mise en vente quand l'action est `vendre`. */
  marketplacePath?: string;
}

export interface RecommendationContext {
  /** Valeur de marché actuelle (mid) si connue. */
  marketMidEur?: number | null;
  /** Liquidité calculée sur les ventes (#258) ; null ou absente = inconnue. */
  liquidityScore?: number | null;
  /** Tendance 12 mois issue des ventes (#258) ; null ou absente = inconnue. */
  trend12mPct?: number | null;
}

/**
 * Recommandation explicable par bouteille (#81) : règles déterministes
 * combinant fenêtre de dégustation (#79), tendance 12 mois, liquidité et
 * écart entre valeur en cave et marché. Chaque décision liste ses raisons.
 * Liquidité et tendance viennent des ventes (#258), jamais d'une saisie :
 * inconnues, elles ne déclenchent aucune règle.
 */
export function recommend(bottle: Bottle, context: RecommendationContext = {}): Recommendation {
  const reasons: string[] = [];
  const drinkWindow = computeDrinkWindow(bottle.region, bottle.millesime) ?? undefined;
  const vintage = bottle.millesime !== 'NV' ? Number(bottle.millesime) : null;

  const marketMid = context.marketMidEur ?? null;
  const liquidity = context.liquidityScore ?? null;
  const trend = context.trend12mPct ?? null;
  // Seuils partagés (#258) : « élevée » = niveau « haute » partout (fiche, page Liquidité, alertes).
  const liquidityHigh = liquidityLevel(liquidity) === 'haute';
  const upside = marketMid && bottle.valeurUnitaire > 0 ? marketMid / bottle.valeurUnitaire : null;

  // 1. Au-delà de la fenêtre de dégustation : boire avant que la valeur décline.
  if (drinkWindow?.status === 'depassee') {
    reasons.push(
      `Millésime ${bottle.millesime} au-delà de la fenêtre de dégustation estimée (${drinkWindow.from}–${drinkWindow.to})`,
    );
    if (liquidityHigh) {
      reasons.push(`Liquidité encore élevée (${liquidity}/100, ventes des 36 derniers mois) : une vente rapide reste possible`);
      return { action: 'vendre', horizon: 'ce-trimestre', reasons, drinkWindow, marketplacePath: '/dashboard/marketplace' };
    }
    reasons.push(
      liquidity !== null
        ? 'Liquidité limitée : mieux vaut en profiter que le brader'
        : 'Liquidité inconnue (moins de 3 ventes sur 36 mois) : mieux vaut en profiter que risquer une vente décotée',
    );
    return { action: 'boire', horizon: 'ce-trimestre', reasons, drinkWindow };
  }

  // 2. Tendance nettement baissière + marché liquide : sécuriser la valeur.
  if (trend !== null && trend <= -2 && liquidityHigh) {
    reasons.push(`Tendance 12 mois des ventes en baisse (${trend}%)`);
    reasons.push(`Liquidité élevée (${liquidity}/100) : sortie possible sans décote`);
    return { action: 'vendre', horizon: 'ce-trimestre', reasons, drinkWindow, marketplacePath: '/dashboard/marketplace' };
  }

  // 3. Forte plus-value latente et momentum qui s'essouffle : prendre le profit.
  if (upside !== null && upside >= 1.3 && (trend === null || trend < 3)) {
    reasons.push(
      `Cote de marché (${Math.round(marketMid!)} €, ventes comparables) supérieure de ${Math.round((upside - 1) * 100)}% à la valeur déclarée`,
    );
    reasons.push(
      trend === null
        ? 'Tendance des ventes inconnue : le potentiel restant n\'est pas démontré'
        : `Momentum modéré (${trend}%/12 mois) : le potentiel restant est limité`,
    );
    return { action: 'vendre', horizon: '12-mois', reasons, drinkWindow, marketplacePath: '/dashboard/marketplace' };
  }

  // 4. Dans/avant la fenêtre de dégustation : garder ou boire selon la position.
  if (drinkWindow && vintage) {
    if (drinkWindow.status === 'en-garde') {
      reasons.push(`Millésime ${bottle.millesime} encore en phase de garde (apogée à partir de ${drinkWindow.from})`);
      if (EXCEPTIONAL_VINTAGES.has(vintage)) {
        reasons.push('Millésime exceptionnel : le potentiel de valorisation augmente avec la garde');
      }
      return { action: 'garder', horizon: 'long-terme', reasons, drinkWindow };
    }
    reasons.push(`Dans sa fenêtre de dégustation (${drinkWindow.from}–${drinkWindow.to})`);
    if (trend !== null && trend >= 3) {
      reasons.push(`Tendance des ventes positive (+${trend}%/12 mois) : la garde reste créatrice de valeur`);
      return { action: 'garder', horizon: '12-mois', reasons, drinkWindow };
    }
    if (drinkWindow.status === 'a-boire') {
      reasons.push('Seconde moitié de la fenêtre : à boire dans les prochaines années');
      return { action: 'boire', horizon: '12-mois', reasons, drinkWindow };
    }
    return { action: 'garder', horizon: '12-mois', reasons, drinkWindow };
  }

  // 5. Sans millésime (NV) : produit de consommation, pas de garde longue.
  reasons.push('Cuvée non millésimée : pas de potentiel de garde long terme');
  if (trend === null || trend <= 0) {
    reasons.push(trend === null ? 'Tendance des ventes inconnue' : 'Tendance neutre ou négative');
    return { action: 'boire', horizon: '12-mois', reasons };
  }
  return { action: 'garder', horizon: '12-mois', reasons };
}
