import { Inject, Injectable, Optional } from '@nestjs/common';
import { say } from '../common/lang';
import { BottlesService } from '../bottles/bottles.service';
import { checkAuthenticity } from '../market/authenticity';
import { computeDrinkWindow } from '../market/drink-window';
import { MARKET_SOURCES, type MarketSource } from '../market/market-source.interface';
import { MarketValuationService, hasMarketEstimate } from '../market/market-valuation.service';
import { assessBottle } from '../market/match-status';
import { liquidityLevel } from '../shared/liquidity-levels';

export type AlertType =
  | 'apogee-atteinte'
  | 'apogee-depassee'
  | 'pic-de-valeur'
  | 'tendance-baissiere'
  | 'incoherence';

export type AlertSeverity = 'info' | 'opportunite' | 'attention' | 'critique';

export interface CellarAlert {
  id: string;
  type: AlertType;
  severity: AlertSeverity;
  bottleId: string;
  nom: string;
  millesime: string;
  message: string;
  suggestedAction: string;
}

export interface CellarAlerts {
  asOf: string;
  summary: Record<AlertSeverity, number>;
  items: CellarAlert[];
}

/** Plus-value latente au-delà de laquelle on signale un pic de valeur. */
export const VALUE_PEAK_THRESHOLD = 1.3;
/** Tendance 12 mois en-dessous de laquelle on alerte sur la baisse. */
export const DOWNTREND_THRESHOLD = -2;

const SEVERITY_ORDER: Record<AlertSeverity, number> = {
  critique: 0,
  opportunite: 1,
  attention: 2,
  info: 3,
};

/**
 * Alertes avancées (#82) : apogée atteinte/dépassée (#79), pic de valeur vs
 * marché (#69), tendance baissière, incohérences (#73). Règles déterministes,
 * chaque alerte porte un message et une action suggérée. Le pic de valeur
 * n'est émis qu'avec une cote issue de ventes comparables (jamais sur
 * « données insuffisantes ») ; les alertes d'apogée reposent sur des
 * fenêtres de dégustation indicatives (région × millésime) et le disent.
 */
@Injectable()
export class AlertsService {
  constructor(
    private readonly bottlesService: BottlesService,
    private readonly marketValuation: MarketValuationService,
    // Mêmes sources que le moteur : la règle du rapprochement à confirmer (#254) s'applique aussi aux alertes.
    @Optional() @Inject(MARKET_SOURCES) private readonly sources: MarketSource[] = [],
  ) {}

  async getAlerts(ownerId: string): Promise<CellarAlerts> {
    const bottles = await this.bottlesService.getAllBottles(ownerId);
    const items: CellarAlert[] = [];

    for (const bottle of bottles) {
      // Cote ramenée au format (#256) et attribuée seulement si le rapprochement est certain ou confirmé (#254).
      const { valuation, attributable } = await assessBottle(this.marketValuation, this.sources, bottle);
      const authenticity = checkAuthenticity(bottle, attributable ? valuation.estimatedMid : null);
      const window = computeDrinkWindow(bottle.region, bottle.millesime);
      const label = `${bottle.nom}${bottle.millesime !== 'NV' ? ` ${bottle.millesime}` : ''}`;

      if (authenticity.verdict !== 'ok') {
        items.push({
          id: `${bottle.id}:incoherence`,
          type: 'incoherence',
          severity: authenticity.verdict === 'suspect' ? 'critique' : 'attention',
          bottleId: bottle.id,
          nom: bottle.nom,
          millesime: bottle.millesime,
          message: say(
            `${label} : ${authenticity.flags[0]?.message ?? 'incohérences détectées'}`,
            `${label}: ${authenticity.flags[0]?.message ?? 'incoherencias detectadas'}`,
          ),
          suggestedAction: say('Faire vérifier la bouteille avant toute vente', 'Hacer verificar la botella antes de cualquier venta'),
        });
      }

      if (window?.status === 'apogee') {
        items.push({
          id: `${bottle.id}:apogee`,
          type: 'apogee-atteinte',
          severity: 'info',
          bottleId: bottle.id,
          nom: bottle.nom,
          millesime: bottle.millesime,
          message: say(
            `${label} est à son apogée selon la fenêtre indicative ${window.from}–${window.to} (estimée d'après la région et le millésime)`,
            `${label} está en su apogeo según la ventana orientativa ${window.from}–${window.to} (estimada según la región y la añada)`,
          ),
          suggestedAction: say('À déguster dans les meilleures conditions, ou à vendre au pic', 'Para disfrutar en las mejores condiciones, o para vender en su punto álgido'),
        });
      } else if (window?.status === 'depassee') {
        items.push({
          id: `${bottle.id}:apogee-depassee`,
          type: 'apogee-depassee',
          severity: 'attention',
          bottleId: bottle.id,
          nom: bottle.nom,
          millesime: bottle.millesime,
          message: say(
            `${label} a dépassé sa fenêtre de dégustation indicative (${window.from}–${window.to}, estimée d'après la région et le millésime)`,
            `${label} ha superado su ventana de consumo orientativa (${window.from}–${window.to}, estimada según la región y la añada)`,
          ),
          suggestedAction: say('Boire rapidement ou vendre tant que le marché est preneur', 'Beber pronto o vender mientras el mercado lo demande'),
        });
      }

      // Pic de valeur : uniquement avec une vraie cote (≥ 3 ventes comparables)
      // et une valeur déclarée à laquelle la comparer.
      if (
        attributable &&
        authenticity.verdict !== 'suspect' &&
        valuation.basis === 'ventes-comparables' &&
        hasMarketEstimate(valuation) &&
        bottle.valeurUnitaire > 0 &&
        valuation.estimatedMid / bottle.valeurUnitaire >= VALUE_PEAK_THRESHOLD
      ) {
        const gainPct = Math.round((valuation.estimatedMid / bottle.valeurUnitaire - 1) * 100);
        const sales = valuation.stats.comparablesCount;
        items.push({
          id: `${bottle.id}:pic`,
          type: 'pic-de-valeur',
          severity: 'opportunite',
          bottleId: bottle.id,
          nom: bottle.nom,
          millesime: bottle.millesime,
          message: say(
            `${label} : cote de marché ${valuation.estimatedMid} € (${sales} ventes comparables), +${gainPct}% vs valeur déclarée`,
            `${label}: cotización de mercado ${valuation.estimatedMid} € (${sales} ventas comparables), +${gainPct}% frente al valor declarado`,
          ),
          suggestedAction: say('Envisager une mise en vente sur la marketplace', 'Plantearse ponerla a la venta en el marketplace'),
        });
      }

      // Tendance des ventes du vin (#258), la même que celle de la fiche ; jamais une tendance saisie.
      const trend = attributable ? valuation.trend12m.pct : null;
      const liquidity = attributable ? valuation.liquidity.score : null;
      if (trend !== null && trend <= DOWNTREND_THRESHOLD) {
        items.push({
          id: `${bottle.id}:baisse`,
          type: 'tendance-baissiere',
          severity: 'attention',
          bottleId: bottle.id,
          nom: bottle.nom,
          millesime: bottle.millesime,
          message: say(`${label} : tendance 12 mois des ventes en baisse (${trend}%)`, `${label}: tendencia de las ventas a 12 meses a la baja (${trend}%)`),
          suggestedAction: liquidityLevel(liquidity) === 'haute'
            ? say('Vendre tant que la liquidité est bonne', 'Vender mientras la liquidez sea buena')
            : say('Surveiller le marché', 'Vigilar el mercado'),
        });
      }
    }

    items.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);

    return {
      asOf: new Date().toISOString(),
      summary: {
        critique: items.filter((i) => i.severity === 'critique').length,
        opportunite: items.filter((i) => i.severity === 'opportunite').length,
        attention: items.filter((i) => i.severity === 'attention').length,
        info: items.filter((i) => i.severity === 'info').length,
      },
      items,
    };
  }
}
