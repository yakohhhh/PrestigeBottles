import { liquidityLevel } from '../shared/liquidity-levels';
import { Bottle } from '../shared/types';
import { EXCEPTIONAL_VINTAGES } from '../shared/wine-database';
import { DrinkWindow, SourcedDrinkRange, computeDrinkWindow } from './drink-window';
import { say } from '../common/lang';

export type RecommendationAction = 'boire' | 'garder' | 'vendre';

export interface Recommendation {
  action: RecommendationAction;
  /** Horizon conseillé pour agir. */
  horizon: 'ce-trimestre' | '12-mois' | 'long-terme';
  /** Justifications lisibles, dans l'ordre d'importance. */
  reasons: string[];
  /** Fenêtre de dégustation sourcée (#79) ; absente quand aucune source ne la publie. */
  drinkWindow?: DrinkWindow;
}

export interface RecommendationContext {
  /** Valeur de marché actuelle (mid) si connue. */
  marketMidEur?: number | null;
  /** Liquidité calculée sur les ventes (#258) ; null ou absente = inconnue. */
  liquidityScore?: number | null;
  /** Tendance 12 mois issue des ventes (#258) ; null ou absente = inconnue. */
  trend12mPct?: number | null;
  /** Plage de dégustation publiée par une source citée (#79) ; absente = fenêtre inconnue. */
  drinkRange?: SourcedDrinkRange | null;
  /** Bouteille jugée suspecte (#73) : aucun conseil avant vérification, quelles que soient les ventes du vin. */
  suspect?: boolean;
}

/**
 * Recommandation explicable et indicative par bouteille (#81) : règles
 * déterministes combinant fenêtre de dégustation sourcée (#79), tendance
 * 12 mois, liquidité et écart entre valeur en cave et marché. Chaque décision
 * liste ses raisons. Liquidité et tendance viennent des ventes (#258), jamais
 * d'une saisie : inconnues, elles ne déclenchent aucune règle.
 *
 * `null` : aucune recommandation. C'est le cas quand aucune règle de marché ne
 * s'applique et que la fenêtre de dégustation est inconnue (aucune source,
 * cuvée non millésimée comprise) : boire ou garder ne se conseille pas sans
 * fenêtre publiée (#79). C'est aussi le cas de toute bouteille suspecte (#73) :
 * les ventes du vin ne disent rien d'une bouteille peut-être fausse.
 */
export function recommend(bottle: Bottle, context: RecommendationContext = {}): Recommendation | null {
  if (context.suspect) return null;
  const reasons: string[] = [];
  const drinkWindow = computeDrinkWindow(context.drinkRange, bottle.millesime) ?? undefined;
  const vintage = bottle.millesime !== 'NV' ? Number(bottle.millesime) : null;

  const marketMid = context.marketMidEur ?? null;
  const liquidity = context.liquidityScore ?? null;
  const trend = context.trend12mPct ?? null;
  // Seuils partagés (#258) : « élevée » = niveau « haute » partout (fiche, page Liquidité, alertes).
  const liquidityHigh = liquidityLevel(liquidity) === 'haute';
  const upside = marketMid && bottle.valeurUnitaire > 0 ? marketMid / bottle.valeurUnitaire : null;

  // 1. Au-delà de la fenêtre de dégustation : boire avant que la valeur décline.
  if (drinkWindow?.status === 'depassee') {
    reasons.push(say(
      `Millésime ${bottle.millesime} au-delà de sa fenêtre de dégustation (${drinkWindow.from}–${drinkWindow.to}, source : ${drinkWindow.source})`,
      `Añada ${bottle.millesime} fuera de su ventana de consumo (${drinkWindow.from}–${drinkWindow.to}, fuente: ${drinkWindow.source})`,
    ));
    if (liquidityHigh) {
      reasons.push(say(
        `Liquidité encore élevée (${liquidity}/100, ventes des 36 derniers mois) : une vente rapide reste possible`,
        `Liquidez todavía alta (${liquidity}/100, ventas de los últimos 36 meses): aún es posible una venta rápida`,
      ));
      return { action: 'vendre', horizon: 'ce-trimestre', reasons, drinkWindow };
    }
    reasons.push(
      liquidity !== null
        ? say('Liquidité limitée : mieux vaut en profiter que le brader', 'Liquidez limitada: mejor disfrutarlo que malvenderlo')
        : say(
          'Liquidité inconnue (moins de 3 ventes sur 36 mois) : mieux vaut en profiter que risquer une vente décotée',
          'Liquidez desconocida (menos de 3 ventas en 36 meses): mejor disfrutarlo que arriesgarse a una venta con descuento',
        ),
    );
    return { action: 'boire', horizon: 'ce-trimestre', reasons, drinkWindow };
  }

  // 2. Tendance nettement baissière + marché liquide : sécuriser la valeur.
  if (trend !== null && trend <= -2 && liquidityHigh) {
    reasons.push(say(`Tendance 12 mois des ventes en baisse (${trend}%)`, `Tendencia de las ventas a 12 meses a la baja (${trend}%)`));
    reasons.push(say(`Liquidité élevée (${liquidity}/100) : sortie possible sans décote`, `Liquidez alta (${liquidity}/100): salida posible sin descuento`));
    return { action: 'vendre', horizon: 'ce-trimestre', reasons, drinkWindow };
  }

  // 3. Forte plus-value latente et momentum qui s'essouffle : prendre le profit.
  if (upside !== null && upside >= 1.3 && (trend === null || trend < 3)) {
    reasons.push(say(
      `Cote de marché (${Math.round(marketMid!)} €, ventes comparables) supérieure de ${Math.round((upside - 1) * 100)}% à la valeur déclarée`,
      `Cotización de mercado (${Math.round(marketMid!)} €, ventas comparables) un ${Math.round((upside - 1) * 100)}% superior al valor declarado`,
    ));
    reasons.push(
      trend === null
        ? say('Tendance des ventes inconnue : le potentiel restant n\'est pas démontré', 'Tendencia de las ventas desconocida: el potencial restante no está demostrado')
        : say(`Momentum modéré (${trend}%/12 mois) : le potentiel restant est limité`, `Impulso moderado (${trend}%/12 meses): el potencial restante es limitado`),
    );
    return { action: 'vendre', horizon: '12-mois', reasons, drinkWindow };
  }

  // 4. Dans/avant la fenêtre de dégustation : garder ou boire selon la position.
  if (drinkWindow && vintage) {
    if (drinkWindow.status === 'en-garde') {
      reasons.push(say(
        `Millésime ${bottle.millesime} encore en phase de garde (apogée à partir de ${drinkWindow.from}, source : ${drinkWindow.source})`,
        `Añada ${bottle.millesime} todavía en fase de guarda (apogeo a partir de ${drinkWindow.from}, fuente: ${drinkWindow.source})`,
      ));
      if (EXCEPTIONAL_VINTAGES.has(vintage)) {
        reasons.push(say('Millésime exceptionnel : le potentiel de valorisation augmente avec la garde', 'Añada excepcional: el potencial de revalorización aumenta con la guarda'));
      }
      return { action: 'garder', horizon: 'long-terme', reasons, drinkWindow };
    }
    reasons.push(say(
      `Dans sa fenêtre de dégustation (${drinkWindow.from}–${drinkWindow.to}, source : ${drinkWindow.source})`,
      `En su ventana de consumo (${drinkWindow.from}–${drinkWindow.to}, fuente: ${drinkWindow.source})`,
    ));
    if (trend !== null && trend >= 3) {
      reasons.push(say(`Tendance des ventes positive (+${trend}%/12 mois) : la garde reste créatrice de valeur`, `Tendencia de las ventas positiva (+${trend}%/12 meses): la guarda sigue creando valor`));
      return { action: 'garder', horizon: '12-mois', reasons, drinkWindow };
    }
    if (drinkWindow.status === 'a-boire') {
      reasons.push(say('Seconde moitié de la fenêtre : à boire dans les prochaines années', 'Segunda mitad de la ventana: para beber en los próximos años'));
      return { action: 'boire', horizon: '12-mois', reasons, drinkWindow };
    }
    return { action: 'garder', horizon: '12-mois', reasons, drinkWindow };
  }

  // 5. Fenêtre inconnue (aucune source, ou cuvée non millésimée) et aucune règle de marché : pas de conseil (#79).
  return null;
}
