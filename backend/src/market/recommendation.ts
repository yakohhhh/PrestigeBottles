import { Bottle } from '../shared/types';
import { EXCEPTIONAL_VINTAGES } from '../shared/wine-database';
import { DrinkWindow, computeDrinkWindow } from './drink-window';
import { say } from '../common/lang';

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
}

/**
 * Recommandation explicable par bouteille (#81) : règles déterministes
 * combinant fenêtre de dégustation (#79), tendance 12 mois, liquidité et
 * écart entre valeur en cave et marché. Chaque décision liste ses raisons.
 */
export function recommend(bottle: Bottle, context: RecommendationContext = {}): Recommendation {
  const reasons: string[] = [];
  const drinkWindow = computeDrinkWindow(bottle.region, bottle.millesime) ?? undefined;
  const vintage = bottle.millesime !== 'NV' ? Number(bottle.millesime) : null;

  const marketMid = context.marketMidEur ?? null;
  const upside = marketMid && bottle.valeurUnitaire > 0 ? marketMid / bottle.valeurUnitaire : null;

  // 1. Au-delà de la fenêtre de dégustation : boire avant que la valeur décline.
  if (drinkWindow?.status === 'depassee') {
    reasons.push(say(
      `Millésime ${bottle.millesime} au-delà de la fenêtre de dégustation estimée (${drinkWindow.from}–${drinkWindow.to})`,
      `Añada ${bottle.millesime} fuera de la ventana de consumo estimada (${drinkWindow.from}–${drinkWindow.to})`,
    ));
    if (bottle.liquidite >= 75) {
      reasons.push(say(`Liquidité encore élevée (${bottle.liquidite}/100) : une vente rapide reste possible`, `Liquidez todavía alta (${bottle.liquidite}/100): aún es posible una venta rápida`));
      return { action: 'vendre', horizon: 'ce-trimestre', reasons, drinkWindow, marketplacePath: '/dashboard/marketplace' };
    }
    reasons.push(
      bottle.liquidite > 0
        ? say('Liquidité limitée : mieux vaut en profiter que le brader', 'Liquidez limitada: mejor disfrutarlo que malvenderlo')
        : say('Liquidité non renseignée : mieux vaut en profiter que risquer une vente décotée', 'Liquidez sin datos: mejor disfrutarlo que arriesgarse a una venta con descuento'),
    );
    return { action: 'boire', horizon: 'ce-trimestre', reasons, drinkWindow };
  }

  // 2. Tendance nettement baissière + marché liquide : sécuriser la valeur.
  if (bottle.tendance12m <= -2 && bottle.liquidite >= 70) {
    reasons.push(say(`Tendance 12 mois en baisse (${bottle.tendance12m}%)`, `Tendencia a 12 meses a la baja (${bottle.tendance12m}%)`));
    reasons.push(say(`Liquidité élevée (${bottle.liquidite}/100) : sortie possible sans décote`, `Liquidez alta (${bottle.liquidite}/100): salida posible sin descuento`));
    return { action: 'vendre', horizon: 'ce-trimestre', reasons, drinkWindow, marketplacePath: '/dashboard/marketplace' };
  }

  // 3. Forte plus-value latente et momentum qui s'essouffle : prendre le profit.
  if (upside !== null && upside >= 1.3 && bottle.tendance12m < 3) {
    reasons.push(say(
      `Cote de marché (${Math.round(marketMid!)} €, ventes comparables) supérieure de ${Math.round((upside - 1) * 100)}% à la valeur déclarée`,
      `Cotización de mercado (${Math.round(marketMid!)} €, ventas comparables) un ${Math.round((upside - 1) * 100)}% superior al valor declarado`,
    ));
    reasons.push(say(`Momentum modéré (${bottle.tendance12m}%/12 mois) : le potentiel restant est limité`, `Impulso moderado (${bottle.tendance12m}%/12 meses): el potencial restante es limitado`));
    return { action: 'vendre', horizon: '12-mois', reasons, drinkWindow, marketplacePath: '/dashboard/marketplace' };
  }

  // 4. Dans/avant la fenêtre de dégustation : garder ou boire selon la position.
  if (drinkWindow && vintage) {
    if (drinkWindow.status === 'en-garde') {
      reasons.push(say(`Millésime ${bottle.millesime} encore en phase de garde (apogée à partir de ${drinkWindow.from})`, `Añada ${bottle.millesime} todavía en fase de guarda (apogeo a partir de ${drinkWindow.from})`));
      if (EXCEPTIONAL_VINTAGES.has(vintage)) {
        reasons.push(say('Millésime exceptionnel : le potentiel de valorisation augmente avec la garde', 'Añada excepcional: el potencial de revalorización aumenta con la guarda'));
      }
      return { action: 'garder', horizon: 'long-terme', reasons, drinkWindow };
    }
    reasons.push(say(`Dans sa fenêtre de dégustation (${drinkWindow.from}–${drinkWindow.to})`, `En su ventana de consumo (${drinkWindow.from}–${drinkWindow.to})`));
    if (bottle.tendance12m >= 3) {
      reasons.push(say(`Tendance positive (+${bottle.tendance12m}%/12 mois) : la garde reste créatrice de valeur`, `Tendencia positiva (+${bottle.tendance12m}%/12 meses): la guarda sigue creando valor`));
      return { action: 'garder', horizon: '12-mois', reasons, drinkWindow };
    }
    if (drinkWindow.status === 'a-boire') {
      reasons.push(say('Seconde moitié de la fenêtre : à boire dans les prochaines années', 'Segunda mitad de la ventana: para beber en los próximos años'));
      return { action: 'boire', horizon: '12-mois', reasons, drinkWindow };
    }
    return { action: 'garder', horizon: '12-mois', reasons, drinkWindow };
  }

  // 5. Sans millésime (NV) : produit de consommation, pas de garde longue.
  reasons.push(say('Cuvée non millésimée : pas de potentiel de garde long terme', 'Cuvée sin añada: sin potencial de guarda a largo plazo'));
  if (bottle.tendance12m <= 0) {
    reasons.push(say('Tendance neutre ou négative', 'Tendencia neutra o negativa'));
    return { action: 'boire', horizon: '12-mois', reasons };
  }
  return { action: 'garder', horizon: '12-mois', reasons };
}
