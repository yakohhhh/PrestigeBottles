import { Injectable } from '@nestjs/common';
import { BottlesService } from '../bottles/bottles.service';
import { checkAuthenticity } from '../market/authenticity';
import { computeDrinkWindow } from '../market/drink-window';
import { MarketValuationService } from '../market/market-valuation.service';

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
 * chaque alerte porte un message et une action suggérée.
 */
@Injectable()
export class AlertsService {
  constructor(
    private readonly bottlesService: BottlesService,
    private readonly marketValuation: MarketValuationService,
  ) {}

  async getAlerts(ownerId: string): Promise<CellarAlerts> {
    const bottles = await this.bottlesService.getAllBottles(ownerId);
    const items: CellarAlert[] = [];

    for (const bottle of bottles) {
      const valuation = await this.marketValuation.estimate({
        nom: bottle.nom,
        millesime: bottle.millesime,
        appellation: bottle.appellation,
        condition: bottle.condition,
      });
      const authenticity = checkAuthenticity(bottle, valuation.estimatedMid);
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
          message: `${label} : ${authenticity.flags[0]?.message ?? 'incohérences détectées'}`,
          suggestedAction: 'Faire vérifier la bouteille avant toute vente',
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
          message: `${label} est à son apogée (fenêtre ${window.from}–${window.to})`,
          suggestedAction: 'À déguster dans les meilleures conditions, ou à vendre au pic',
        });
      } else if (window?.status === 'depassee') {
        items.push({
          id: `${bottle.id}:apogee-depassee`,
          type: 'apogee-depassee',
          severity: 'attention',
          bottleId: bottle.id,
          nom: bottle.nom,
          millesime: bottle.millesime,
          message: `${label} a dépassé sa fenêtre de dégustation (${window.from}–${window.to})`,
          suggestedAction: 'Boire rapidement ou vendre tant que le marché est preneur',
        });
      }

      if (
        authenticity.verdict !== 'suspect' &&
        bottle.valeurUnitaire > 0 &&
        valuation.estimatedMid / bottle.valeurUnitaire >= VALUE_PEAK_THRESHOLD
      ) {
        const gainPct = Math.round((valuation.estimatedMid / bottle.valeurUnitaire - 1) * 100);
        items.push({
          id: `${bottle.id}:pic`,
          type: 'pic-de-valeur',
          severity: 'opportunite',
          bottleId: bottle.id,
          nom: bottle.nom,
          millesime: bottle.millesime,
          message: `${label} vaut ${valuation.estimatedMid} € au marché, +${gainPct}% vs valeur en cave`,
          suggestedAction: 'Envisager une mise en vente sur la marketplace',
        });
      }

      if (bottle.tendance12m <= DOWNTREND_THRESHOLD) {
        items.push({
          id: `${bottle.id}:baisse`,
          type: 'tendance-baissiere',
          severity: 'attention',
          bottleId: bottle.id,
          nom: bottle.nom,
          millesime: bottle.millesime,
          message: `${label} : tendance 12 mois en baisse (${bottle.tendance12m}%)`,
          suggestedAction: bottle.liquidite >= 70 ? 'Vendre tant que la liquidité est bonne' : 'Surveiller le marché',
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
