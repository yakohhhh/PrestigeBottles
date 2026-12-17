import { Inject, Injectable, Optional } from '@nestjs/common';
import { BottlesService } from '../bottles/bottles.service';
import { checkAuthenticity } from '../market/authenticity';
import { ConfidenceLevel, computeConfidence } from '../market/confidence';
import {
  MarketValuationBasis,
  MarketValuationService,
  hasMarketEstimate,
} from '../market/market-valuation.service';
import { WITHHELD_LIQUIDITY, WITHHELD_TREND, type MarketLiquidity, type MarketTrend } from '../market/liquidity';
import { MARKET_SOURCES, type MarketSource } from '../market/market-source.interface';
import { assessBottle } from '../market/match-status';
import { Bottle } from '../shared/types';

export interface PositionAnalytics {
  bottleId: string;
  nom: string;
  millesime: string;
  region: string;
  quantite: number;
  /** Valeur déclarée par le propriétaire × quantité (0 si non renseignée). */
  caveValueEur: number;
  /** Cote de marché × quantité ; null si données insuffisantes ou valorisation suspendue. */
  marketValueEur: number | null;
  /** Plus-value latente : seulement avec une cote ET une valeur déclarée. */
  latentGainEur: number | null;
  latentGainPct: number | null;
  basis: MarketValuationBasis;
  /** Score de confiance basé données (#70). */
  confidenceScore: number;
  /**
   * Rapprochement à confirmer par le membre (`a-confirmer`) : aucune cote
   * attribuée (#254). Un rapprochement infirmé n'attend plus de décision : la
   * bouteille est sans cote, comptée avec les données insuffisantes.
   */
  matchToConfirm: boolean;
  /**
   * Liquidité calculée sur les ventes du vin (36 mois, #258) ; inconnue
   * (score null) sous 3 ventes distinctes ou tant que le rapprochement n'est
   * pas confirmé.
   */
  liquidity: MarketLiquidity;
  /** Tendance 12 mois issue des ventes (#258) ; `pct` null si trop peu de ventes. */
  trend12m: MarketTrend;
}

export interface PortfolioCoverage {
  /** Bouteilles (quantités) disposant d'une cote issue de ventes comparables. */
  bottlesWithMarketValue: number;
  /** Bouteilles sans cote : données insuffisantes (ou valorisation suspendue, ou rapprochement infirmé par le membre). */
  bottlesWithoutMarketValue: number;
  referencesWithMarketValue: number;
  referencesWithoutMarketValue: number;
  /**
   * Bouteilles dont le rapprochement avec le référentiel est à confirmer :
   * comptées à part, hors valeur de marché (#254). Un rapprochement infirmé
   * n'est plus « à confirmer » : la bouteille compte parmi les sans cote.
   */
  bottlesToConfirm: number;
  referencesToConfirm: number;
}

export interface PortfolioAnalytics {
  asOf: string;
  coverage: PortfolioCoverage;
  /** Une position par référence de la cave, dans l'ordre de la cave (#258). */
  positions: PositionAnalytics[];
  roi: {
    /** Somme des valeurs déclarées de toute la cave. */
    caveValueEur: number;
    /** Somme des cotes des seules positions cotées ; null si aucune n'est cotée. */
    marketValueEur: number | null;
    /** Valeur déclarée des positions comparables (cotées ET valeur déclarée > 0). */
    comparedCaveValueEur: number;
    /** Cote des mêmes positions comparables. */
    comparedMarketValueEur: number;
    /** Plus-value latente sur les positions comparables ; null s'il n'y en a aucune. */
    latentGainEur: number | null;
    latentGainPct: number | null;
    topGainers: PositionAnalytics[];
    topLosers: PositionAnalytics[];
  };
  volatility: {
    /** Écart-type des tendances 12 mois des positions cotées, pondéré par leur cote ; null si aucune. */
    weightedStdDevPct: number | null;
    level: 'faible' | 'moderee' | 'elevee' | null;
    explanation: string;
  };
  liquidity: {
    /**
     * Liquidité moyenne (0-100) des bouteilles dont le vin a des ventes sur
     * 36 mois, pondérée par les quantités ; null si aucune (#258).
     */
    weightedScore: number | null;
    /** Répartition des bouteilles par niveau (% des quantités) ; null si aucune liquidité connue. */
    breakdownPct: { haute: number; moyenne: number; faible: number } | null;
    /** Références à moins de 3 ventes distinctes sur 36 mois (ou rapprochement à confirmer) : liquidité inconnue. */
    referencesWithoutLiquidity: number;
  };
  confidence: {
    /** Confiance moyenne basée données (#70), pondérée par les quantités ; null si cave vide. */
    averageScore: number | null;
    level: ConfidenceLevel | null;
  };
  diversification: {
    byRegionPct: Record<string, number>;
    byColorPct: Record<string, number>;
    byDecadePct: Record<string, number>;
    /** 0 (mono-position) à 100 (parfaitement diversifié), via Herfindahl inversé. */
    score: number;
    level: 'faible' | 'moyenne' | 'bonne';
    /** Pondération : valeur déclarée, ou nombre de bouteilles si aucune valeur n'est déclarée. */
    weighting: 'valeur-declaree' | 'quantite';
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

/** Pondération d'une bouteille : valeur déclarée si la cave en a, sinon quantité. */
function weightFn(bottles: Bottle[]): { weight: (b: Bottle) => number; byValue: boolean } {
  const declared = bottles.reduce((sum, b) => sum + b.valeurUnitaire * b.quantite, 0);
  return declared > 0
    ? { weight: (b) => b.valeurUnitaire * b.quantite, byValue: true }
    : { weight: (b) => b.quantite, byValue: false };
}

/**
 * Analytics portfolio (#80) : ROI latent vs cote de marché, volatilité,
 * liquidité, confiance et diversification. Une cote n'existe que si au moins
 * 3 ventes comparables conclues sont connues : les bouteilles sans cote sont
 * comptées à part (`coverage`) et n'entrent ni dans la valeur de marché ni
 * dans la plus-value. Aucun chiffre n'est inventé pour combler un manque.
 */
@Injectable()
export class AnalyticsService {
  constructor(
    private readonly bottlesService: BottlesService,
    private readonly marketValuation: MarketValuationService,
    // Mêmes sources que le moteur : le rapprochement est celui qui a produit la cote (#254).
    @Optional() @Inject(MARKET_SOURCES) private readonly sources: MarketSource[] = [],
  ) {}

  async getPortfolioAnalytics(ownerId: string): Promise<PortfolioAnalytics> {
    const bottles = await this.bottlesService.getAllBottles(ownerId);

    const positions: PositionAnalytics[] = [];
    for (const bottle of bottles) {
      const { valuation, attributable, matchStatus } = await assessBottle(this.marketValuation, this.sources, bottle);
      // Rapprochement à confirmer ou infirmé : ni cote, ni comparables, ni contrôle face à la cote d'un autre vin.
      const authenticity = checkAuthenticity(bottle, attributable ? valuation.estimatedMid : null);
      const suspect = authenticity.verdict === 'suspect';
      const marketMid = attributable && !suspect && hasMarketEstimate(valuation) ? valuation.estimatedMid : null;

      const confidence = computeConfidence({
        comparablesCount: attributable ? valuation.stats.comparablesCount : 0,
        sourcesCount: attributable ? valuation.stats.sourcesCount : 0,
        dispersionRatio: attributable ? valuation.stats.dispersionRatio : null,
        medianAgeDays: attributable ? valuation.stats.medianAgeDays : null,
        ocrConfidence: bottle.confiance > 0 ? bottle.confiance : undefined,
        authenticityRiskScore: authenticity.riskScore,
        hasCondition: !!bottle.condition,
      });

      const caveValueEur = bottle.valeurUnitaire * bottle.quantite;
      const marketValueEur = marketMid !== null ? marketMid * bottle.quantite : null;
      const comparable = marketValueEur !== null && caveValueEur > 0;
      positions.push({
        bottleId: bottle.id,
        nom: bottle.nom,
        millesime: bottle.millesime,
        region: bottle.region,
        quantite: bottle.quantite,
        caveValueEur,
        marketValueEur,
        latentGainEur: comparable ? marketValueEur - caveValueEur : null,
        latentGainPct: comparable ? round1(((marketValueEur - caveValueEur) / caveValueEur) * 100) : null,
        basis: attributable ? valuation.basis : 'donnees-insuffisantes',
        confidenceScore: suspect ? Math.min(confidence.score, 30) : confidence.score,
        // Seul « à confirmer » attend le membre ; « infirmé » (#254) reste sans cote, sans être compté à confirmer.
        matchToConfirm: matchStatus === 'a-confirmer',
        // Ventes du vin, même calcul que la fiche (#258) ; rien tant que le vin n'est pas celui de la bouteille.
        liquidity: attributable ? valuation.liquidity : WITHHELD_LIQUIDITY,
        trend12m: attributable ? valuation.trend12m : WITHHELD_TREND,
      });
    }

    // ── Couverture & ROI : uniquement sur les positions cotées ──────────────
    const covered = positions.filter((p) => p.marketValueEur !== null);
    const toConfirm = positions.filter((p) => p.matchToConfirm);
    const uncovered = positions.filter((p) => p.marketValueEur === null && !p.matchToConfirm);
    const coverage: PortfolioCoverage = {
      bottlesWithMarketValue: covered.reduce((sum, p) => sum + p.quantite, 0),
      bottlesWithoutMarketValue: uncovered.reduce((sum, p) => sum + p.quantite, 0),
      referencesWithMarketValue: covered.length,
      referencesWithoutMarketValue: uncovered.length,
      bottlesToConfirm: toConfirm.reduce((sum, p) => sum + p.quantite, 0),
      referencesToConfirm: toConfirm.length,
    };

    const caveValueEur = positions.reduce((sum, p) => sum + p.caveValueEur, 0);
    const marketValueEur = covered.length > 0
      ? covered.reduce((sum, p) => sum + (p.marketValueEur ?? 0), 0)
      : null;
    const compared = positions.filter((p) => p.latentGainEur !== null);
    const comparedCaveValueEur = compared.reduce((sum, p) => sum + p.caveValueEur, 0);
    const comparedMarketValueEur = compared.reduce((sum, p) => sum + (p.marketValueEur ?? 0), 0);
    const latentGainEur = compared.length > 0 ? comparedMarketValueEur - comparedCaveValueEur : null;

    const sortedByGain = [...compared].sort((a, b) => (b.latentGainEur ?? 0) - (a.latentGainEur ?? 0));
    const topGainers = sortedByGain.filter((p) => (p.latentGainEur ?? 0) > 0).slice(0, 5);
    const topLosers = sortedByGain.filter((p) => (p.latentGainEur ?? 0) < 0).slice(-5).reverse();

    // ── Volatilité : tendances 12 mois des ventes des positions cotées (#258) ──
    const trended = covered.filter((p) => p.trend12m.pct !== null);
    const volatilityWeight = trended.reduce((sum, p) => sum + (p.marketValueEur ?? 0), 0);
    let weightedStdDevPct: number | null = null;
    if (trended.length > 0 && volatilityWeight > 0) {
      const mean = trended.reduce((sum, p) => sum + p.trend12m.pct! * (p.marketValueEur ?? 0), 0) / volatilityWeight;
      const variance =
        trended.reduce((sum, p) => sum + (p.trend12m.pct! - mean) ** 2 * (p.marketValueEur ?? 0), 0) / volatilityWeight;
      weightedStdDevPct = round1(Math.sqrt(variance));
    }
    const volatilityLevel =
      weightedStdDevPct === null ? null : weightedStdDevPct < 3 ? 'faible' : weightedStdDevPct < 6 ? 'moderee' : 'elevee';

    // ── Liquidité calculée (#258) : positions dont le vin a des ventes sur 36 mois, par quantité ──
    const liquid = positions.filter((p) => p.liquidity.score !== null);
    const liquidityTotal = liquid.reduce((sum, p) => sum + p.quantite, 0);
    let weightedLiquidity: number | null = null;
    let breakdownPct: PortfolioAnalytics['liquidity']['breakdownPct'] = null;
    if (liquidityTotal > 0) {
      weightedLiquidity = round1(liquid.reduce((sum, p) => sum + p.liquidity.score! * p.quantite, 0) / liquidityTotal);
      const buckets = { haute: 0, moyenne: 0, faible: 0 };
      for (const position of liquid) {
        if (position.liquidity.level === 'haute') buckets.haute += position.quantite;
        else if (position.liquidity.level === 'moyenne') buckets.moyenne += position.quantite;
        else buckets.faible += position.quantite;
      }
      breakdownPct = {
        haute: round1((buckets.haute / liquidityTotal) * 100),
        moyenne: round1((buckets.moyenne / liquidityTotal) * 100),
        faible: round1((buckets.faible / liquidityTotal) * 100),
      };
    }

    // ── Confiance basée données, pondérée par les quantités ─────────────────
    const totalQuantity = positions.reduce((sum, p) => sum + p.quantite, 0);
    const averageConfidence = totalQuantity > 0
      ? Math.round(positions.reduce((sum, p) => sum + p.confidenceScore * p.quantite, 0) / totalQuantity)
      : null;
    const confidenceLevel: ConfidenceLevel | null =
      averageConfidence === null ? null : averageConfidence >= 70 ? 'eleve' : averageConfidence >= 45 ? 'moyen' : 'faible';

    // ── Diversification (régions, couleurs, décennies) + Herfindahl ─────────
    const diversificationWeighting = weightFn(bottles);
    const diversificationTotal = bottles.reduce((sum, b) => sum + diversificationWeighting.weight(b), 0);
    const byRegion = new Map<string, number>();
    const byColor = new Map<string, number>();
    const byDecade = new Map<string, number>();
    for (const bottle of bottles) {
      const value = diversificationWeighting.weight(bottle);
      byRegion.set(bottle.region, (byRegion.get(bottle.region) ?? 0) + value);
      byColor.set(bottle.color ?? 'Non renseigné', (byColor.get(bottle.color ?? 'Non renseigné') ?? 0) + value);
      const decade = /^\d{4}$/.test(bottle.millesime) ? `${bottle.millesime.slice(0, 3)}0s` : 'NV';
      byDecade.set(decade, (byDecade.get(decade) ?? 0) + value);
    }

    const regionShares = [...byRegion.values()].map((v) => (diversificationTotal > 0 ? v / diversificationTotal : 0));
    const herfindahl = regionShares.reduce((sum, share) => sum + share ** 2, 0);
    const n = Math.max(1, regionShares.length);
    const normalized = n > 1 ? (herfindahl - 1 / n) / (1 - 1 / n) : 1; // 0 = équiréparti, 1 = concentré
    const diversificationScore = Math.round((1 - normalized) * 100);
    const diversificationLevel =
      diversificationScore >= 60 ? 'bonne' : diversificationScore >= 30 ? 'moyenne' : 'faible';

    return {
      asOf: new Date().toISOString(),
      coverage,
      positions,
      roi: {
        caveValueEur,
        marketValueEur,
        comparedCaveValueEur,
        comparedMarketValueEur,
        latentGainEur,
        latentGainPct:
          latentGainEur !== null && comparedCaveValueEur > 0 ? round1((latentGainEur / comparedCaveValueEur) * 100) : null,
        topGainers,
        topLosers,
      },
      volatility: {
        weightedStdDevPct,
        level: volatilityLevel,
        explanation:
          weightedStdDevPct === null
            ? covered.length === 0
              ? 'Données insuffisantes : aucune bouteille cotée sur des ventes comparables'
              : 'Données insuffisantes : aucune bouteille cotée n\'a assez de ventes sur deux ans pour une tendance'
            : `Dispersion des tendances 12 mois des ventes de ${trended.length} référence${trended.length > 1 ? 's' : ''} cotée${trended.length > 1 ? 's' : ''}, pondérée par la cote : ±${weightedStdDevPct}%`,
      },
      liquidity: {
        weightedScore: weightedLiquidity,
        breakdownPct,
        referencesWithoutLiquidity: positions.length - liquid.length,
      },
      confidence: {
        averageScore: averageConfidence,
        level: confidenceLevel,
      },
      diversification: {
        byRegionPct: toPctMap(byRegion, diversificationTotal),
        byColorPct: toPctMap(byColor, diversificationTotal),
        byDecadePct: toPctMap(byDecade, diversificationTotal),
        score: diversificationScore,
        level: diversificationLevel,
        weighting: diversificationWeighting.byValue ? 'valeur-declaree' : 'quantite',
      },
    };
  }
}
