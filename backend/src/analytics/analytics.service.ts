import { Injectable } from '@nestjs/common';
import { BottlesService } from '../bottles/bottles.service';
import { MarketValuationService } from '../market/market-valuation.service';

export interface PositionAnalytics {
  bottleId: string;
  nom: string;
  millesime: string;
  region: string;
  quantite: number;
  caveValueEur: number;
  marketValueEur: number;
  latentGainEur: number;
  latentGainPct: number | null;
}

export interface PortfolioAnalytics {
  asOf: string;
  roi: {
    caveValueEur: number;
    marketValueEur: number;
    latentGainEur: number;
    latentGainPct: number | null;
    topGainers: PositionAnalytics[];
    topLosers: PositionAnalytics[];
  };
  volatility: {
    /** Écart-type des tendances 12 mois, pondéré par la valeur. */
    weightedStdDevPct: number;
    level: 'faible' | 'moderee' | 'elevee';
    explanation: string;
  };
  liquidity: {
    /** Score moyen pondéré par la valeur (0-100). */
    weightedScore: number;
    /** Répartition de la valeur par tranche de liquidité. */
    breakdownPct: { haute: number; moyenne: number; faible: number };
  };
  diversification: {
    byRegionPct: Record<string, number>;
    byColorPct: Record<string, number>;
    byDecadePct: Record<string, number>;
    /** 0 (mono-position) à 100 (parfaitement diversifié), via Herfindahl inversé. */
    score: number;
    level: 'faible' | 'moyenne' | 'bonne';
  };
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function toPctMap(values: Map<string, number>, total: number): Record<string, number> {
  const result: Record<string, number> = {};
  for (const [key, value] of values) {
    result[key] = total > 0 ? round1((value / total) * 100) : 0;
  }
  return result;
}

/**
 * Analytics portfolio réels (#80) : ROI latent vs marché, volatilité,
 * liquidité et diversification — calculés depuis les bouteilles et le moteur
 * de valorisation (#69), sans aucune donnée simulée.
 */
@Injectable()
export class AnalyticsService {
  constructor(
    private readonly bottlesService: BottlesService,
    private readonly marketValuation: MarketValuationService,
  ) {}

  async getPortfolioAnalytics(ownerId: string): Promise<PortfolioAnalytics> {
    const bottles = await this.bottlesService.getAllBottles(ownerId);

    const positions: PositionAnalytics[] = [];
    for (const bottle of bottles) {
      const valuation = await this.marketValuation.estimate({
        nom: bottle.nom,
        millesime: bottle.millesime,
        appellation: bottle.appellation,
        condition: bottle.condition,
      });
      const caveValueEur = bottle.valeurUnitaire * bottle.quantite;
      const marketValueEur = valuation.estimatedMid * bottle.quantite;
      positions.push({
        bottleId: bottle.id,
        nom: bottle.nom,
        millesime: bottle.millesime,
        region: bottle.region,
        quantite: bottle.quantite,
        caveValueEur,
        marketValueEur,
        latentGainEur: marketValueEur - caveValueEur,
        latentGainPct: caveValueEur > 0 ? round1(((marketValueEur - caveValueEur) / caveValueEur) * 100) : null,
      });
    }

    const caveValueEur = positions.reduce((sum, p) => sum + p.caveValueEur, 0);
    const marketValueEur = positions.reduce((sum, p) => sum + p.marketValueEur, 0);
    const latentGainEur = marketValueEur - caveValueEur;

    const sortedByGain = [...positions].sort((a, b) => b.latentGainEur - a.latentGainEur);
    const topGainers = sortedByGain.filter((p) => p.latentGainEur > 0).slice(0, 5);
    const topLosers = sortedByGain.filter((p) => p.latentGainEur < 0).slice(-5).reverse();

    // Volatilité : écart-type des tendances 12 mois pondéré par la valeur.
    const totalWeight = caveValueEur || 1;
    const weightedMean =
      bottles.reduce((sum, b) => sum + b.tendance12m * b.valeurUnitaire * b.quantite, 0) / totalWeight;
    const weightedVariance =
      bottles.reduce(
        (sum, b) => sum + (b.tendance12m - weightedMean) ** 2 * b.valeurUnitaire * b.quantite,
        0,
      ) / totalWeight;
    const weightedStdDevPct = round1(Math.sqrt(weightedVariance));
    const volatilityLevel = weightedStdDevPct < 3 ? 'faible' : weightedStdDevPct < 6 ? 'moderee' : 'elevee';

    // Liquidité pondérée par la valeur.
    const weightedLiquidity = round1(
      bottles.reduce((sum, b) => sum + b.liquidite * b.valeurUnitaire * b.quantite, 0) / totalWeight,
    );
    const liquidityBuckets = { haute: 0, moyenne: 0, faible: 0 };
    for (const bottle of bottles) {
      const value = bottle.valeurUnitaire * bottle.quantite;
      if (bottle.liquidite >= 75) liquidityBuckets.haute += value;
      else if (bottle.liquidite >= 50) liquidityBuckets.moyenne += value;
      else liquidityBuckets.faible += value;
    }

    // Diversification par valeur (régions, couleurs, décennies) + Herfindahl.
    const byRegion = new Map<string, number>();
    const byColor = new Map<string, number>();
    const byDecade = new Map<string, number>();
    for (const bottle of bottles) {
      const value = bottle.valeurUnitaire * bottle.quantite;
      byRegion.set(bottle.region, (byRegion.get(bottle.region) ?? 0) + value);
      byColor.set(bottle.color ?? 'Non renseigné', (byColor.get(bottle.color ?? 'Non renseigné') ?? 0) + value);
      const decade = /^\d{4}$/.test(bottle.millesime)
        ? `${bottle.millesime.slice(0, 3)}0s`
        : 'NV';
      byDecade.set(decade, (byDecade.get(decade) ?? 0) + value);
    }

    // Indice de Herfindahl sur les régions, normalisé en score 0-100.
    const regionShares = [...byRegion.values()].map((v) => v / totalWeight);
    const herfindahl = regionShares.reduce((sum, share) => sum + share ** 2, 0);
    const n = Math.max(1, regionShares.length);
    const normalized = n > 1 ? (herfindahl - 1 / n) / (1 - 1 / n) : 1; // 0 = équiréparti, 1 = concentré
    const diversificationScore = Math.round((1 - normalized) * 100);
    const diversificationLevel =
      diversificationScore >= 60 ? 'bonne' : diversificationScore >= 30 ? 'moyenne' : 'faible';

    return {
      asOf: new Date().toISOString(),
      roi: {
        caveValueEur,
        marketValueEur,
        latentGainEur,
        latentGainPct: caveValueEur > 0 ? round1((latentGainEur / caveValueEur) * 100) : null,
        topGainers,
        topLosers,
      },
      volatility: {
        weightedStdDevPct,
        level: volatilityLevel,
        explanation: `Dispersion des tendances 12 mois pondérée par la valeur : ±${weightedStdDevPct}%`,
      },
      liquidity: {
        weightedScore: weightedLiquidity,
        breakdownPct: {
          haute: round1((liquidityBuckets.haute / totalWeight) * 100),
          moyenne: round1((liquidityBuckets.moyenne / totalWeight) * 100),
          faible: round1((liquidityBuckets.faible / totalWeight) * 100),
        },
      },
      diversification: {
        byRegionPct: toPctMap(byRegion, totalWeight),
        byColorPct: toPctMap(byColor, totalWeight),
        byDecadePct: toPctMap(byDecade, totalWeight),
        score: diversificationScore,
        level: diversificationLevel,
      },
    };
  }
}
