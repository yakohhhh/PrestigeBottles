import { Bottle } from '../shared/types';
import { EXCEPTIONAL_VINTAGES } from '../shared/wine-database';

export type RecommendationAction = 'boire' | 'garder' | 'vendre';

export interface Recommendation {
  action: RecommendationAction;
  /** Horizon conseillé pour agir. */
  horizon: 'ce-trimestre' | '12-mois' | 'long-terme';
  /** Justifications lisibles, dans l'ordre d'importance. */
  reasons: string[];
  /** Fenêtre de dégustation estimée (années depuis le millésime). */
  drinkWindow?: { from: number; to: number };
  /** Parcours de mise en vente quand l'action est `vendre`. */
  marketplacePath?: string;
}

/** Fenêtres de dégustation indicatives (années après le millésime) par région. */
const DRINK_WINDOWS: Record<string, { from: number; to: number }> = {
  Bordeaux: { from: 8, to: 35 },
  Bourgogne: { from: 5, to: 25 },
  Champagne: { from: 4, to: 20 },
  Rhone: { from: 5, to: 25 },
  Loire: { from: 3, to: 15 },
  Alsace: { from: 3, to: 15 },
  Languedoc: { from: 2, to: 10 },
  Provence: { from: 1, to: 6 },
  Autre: { from: 3, to: 15 },
};

export interface RecommendationContext {
  /** Valeur de marché actuelle (mid) si connue. */
  marketMidEur?: number | null;
}

/**
 * Recommandation explicable par bouteille (#81) : règles déterministes
 * combinant fenêtre de dégustation, tendance 12 mois, liquidité et écart
 * entre valeur en cave et marché. Chaque décision liste ses raisons.
 */
export function recommend(bottle: Bottle, context: RecommendationContext = {}): Recommendation {
  const reasons: string[] = [];
  const window = DRINK_WINDOWS[bottle.region] ?? DRINK_WINDOWS.Autre;
  const vintage = bottle.millesime !== 'NV' ? Number(bottle.millesime) : null;
  const age = vintage ? new Date().getFullYear() - vintage : null;
  const drinkWindow = vintage
    ? { from: vintage + window.from, to: vintage + window.to }
    : undefined;

  const marketMid = context.marketMidEur ?? null;
  const upside = marketMid && bottle.valeurUnitaire > 0 ? marketMid / bottle.valeurUnitaire : null;

  // 1. Au-delà de la fenêtre de dégustation : boire avant que la valeur décline.
  if (age !== null && age > window.to) {
    reasons.push(
      `Millésime ${bottle.millesime} au-delà de la fenêtre de dégustation estimée (${drinkWindow!.from}–${drinkWindow!.to})`,
    );
    if (bottle.liquidite >= 75) {
      reasons.push(`Liquidité encore élevée (${bottle.liquidite}/100) : une vente rapide reste possible`);
      return { action: 'vendre', horizon: 'ce-trimestre', reasons, drinkWindow, marketplacePath: '/dashboard/marketplace' };
    }
    reasons.push('Liquidité limitée : mieux vaut en profiter que le brader');
    return { action: 'boire', horizon: 'ce-trimestre', reasons, drinkWindow };
  }

  // 2. Tendance nettement baissière + marché liquide : sécuriser la valeur.
  if (bottle.tendance12m <= -2 && bottle.liquidite >= 70) {
    reasons.push(`Tendance 12 mois en baisse (${bottle.tendance12m}%)`);
    reasons.push(`Liquidité élevée (${bottle.liquidite}/100) : sortie possible sans décote`);
    return { action: 'vendre', horizon: 'ce-trimestre', reasons, drinkWindow, marketplacePath: '/dashboard/marketplace' };
  }

  // 3. Forte plus-value latente et momentum qui s'essouffle : prendre le profit.
  if (upside !== null && upside >= 1.3 && bottle.tendance12m < 3) {
    reasons.push(
      `Valeur de marché (${Math.round(marketMid!)} €) supérieure de ${Math.round((upside - 1) * 100)}% à la valeur en cave`,
    );
    reasons.push(`Momentum modéré (${bottle.tendance12m}%/12 mois) : le potentiel restant est limité`);
    return { action: 'vendre', horizon: '12-mois', reasons, drinkWindow, marketplacePath: '/dashboard/marketplace' };
  }

  // 4. Dans la fenêtre de dégustation, tendance stable/positive : garder.
  if (age !== null && drinkWindow && vintage) {
    if (age < window.from) {
      reasons.push(`Millésime ${bottle.millesime} encore en phase de garde (apogée à partir de ${drinkWindow.from})`);
      if (EXCEPTIONAL_VINTAGES[vintage]) {
        reasons.push('Millésime exceptionnel : le potentiel de valorisation augmente avec la garde');
      }
      return { action: 'garder', horizon: 'long-terme', reasons, drinkWindow };
    }
    reasons.push(`Dans sa fenêtre de dégustation (${drinkWindow.from}–${drinkWindow.to})`);
    if (bottle.tendance12m >= 3) {
      reasons.push(`Tendance positive (+${bottle.tendance12m}%/12 mois) : la garde reste créatrice de valeur`);
      return { action: 'garder', horizon: '12-mois', reasons, drinkWindow };
    }
    if (age > (window.from + window.to) / 2) {
      reasons.push('Seconde moitié de la fenêtre : à boire dans les prochaines années');
      return { action: 'boire', horizon: '12-mois', reasons, drinkWindow };
    }
    return { action: 'garder', horizon: '12-mois', reasons, drinkWindow };
  }

  // 5. Sans millésime (NV) : produit de consommation, pas de garde longue.
  reasons.push('Cuvée non millésimée : pas de potentiel de garde long terme');
  if (bottle.tendance12m <= 0) {
    reasons.push('Tendance neutre ou négative');
    return { action: 'boire', horizon: '12-mois', reasons };
  }
  return { action: 'garder', horizon: '12-mois', reasons };
}
