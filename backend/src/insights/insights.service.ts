import { Injectable, NotFoundException } from '@nestjs/common';
import { BottlesService } from '../bottles/bottles.service';
import { Bottle } from '../shared/types';
import { AuthenticityResult, checkAuthenticity } from '../market/authenticity';
import { ConfidenceResult, computeConfidence } from '../market/confidence';
import { MarketValuation, MarketValuationService } from '../market/market-valuation.service';
import { Recommendation, RecommendationAction, recommend } from '../market/recommendation';

/** Valorisation exposée : suspendue (valeurs nulles) si la bouteille est suspecte (#73). */
export type InsightValuation = Omit<MarketValuation, 'estimatedLow' | 'estimatedMid' | 'estimatedHigh'> & {
  status: 'valide' | 'suspendue';
  estimatedLow: number | null;
  estimatedMid: number | null;
  estimatedHigh: number | null;
  statusReason?: string;
};

export interface BottleInsight {
  bottle: Bottle;
  valuation: InsightValuation;
  confidence: ConfidenceResult;
  authenticity: AuthenticityResult;
  recommendation: Recommendation;
}

export interface RecommendationItem {
  bottleId: string;
  nom: string;
  millesime: string;
  region: string;
  quantite: number;
  valeurUnitaire: number;
  action: RecommendationAction;
  horizon: Recommendation['horizon'];
  reasons: string[];
  marketplacePath?: string;
}

export interface CellarRecommendations {
  asOf: string;
  summary: Record<RecommendationAction, number> & {
    /** Produit estimé des ventes recommandées (valeur en cave). */
    produitVenteEstime: number;
  };
  items: RecommendationItem[];
}

const ACTION_PRIORITY: Record<RecommendationAction, number> = { vendre: 0, boire: 1, garder: 2 };

@Injectable()
export class InsightsService {
  constructor(
    private readonly bottlesService: BottlesService,
    private readonly marketValuation: MarketValuationService,
  ) {}

  /** Vue complète par bouteille : #69 + #70 + #71 + #73 + #81. */
  async getBottleInsight(id: string): Promise<BottleInsight> {
    const bottle = await this.bottlesService.getBottleById(id);
    if (!bottle) {
      throw new NotFoundException(`Bottle with id ${id} not found`);
    }
    return this.buildInsight(bottle);
  }

  /** Vue cave "actions recommandées ce trimestre" (#81). */
  async getCellarRecommendations(): Promise<CellarRecommendations> {
    const bottles = await this.bottlesService.getAllBottles();
    const items: RecommendationItem[] = [];

    for (const bottle of bottles) {
      const valuation = await this.marketValuation.estimate({
        nom: bottle.nom,
        millesime: bottle.millesime,
        appellation: bottle.appellation,
        condition: bottle.condition,
      });
      const authenticity = checkAuthenticity(bottle, valuation.estimatedMid);
      const recommendation = recommend(bottle, {
        marketMidEur: authenticity.verdict === 'suspect' ? null : valuation.estimatedMid,
      });
      items.push({
        bottleId: bottle.id,
        nom: bottle.nom,
        millesime: bottle.millesime,
        region: bottle.region,
        quantite: bottle.quantite,
        valeurUnitaire: bottle.valeurUnitaire,
        action: recommendation.action,
        horizon: recommendation.horizon,
        reasons: recommendation.reasons,
        marketplacePath: recommendation.marketplacePath,
      });
    }

    items.sort(
      (a, b) => ACTION_PRIORITY[a.action] - ACTION_PRIORITY[b.action] || b.valeurUnitaire - a.valeurUnitaire,
    );

    const summary = {
      vendre: items.filter((i) => i.action === 'vendre').length,
      boire: items.filter((i) => i.action === 'boire').length,
      garder: items.filter((i) => i.action === 'garder').length,
      produitVenteEstime: items
        .filter((i) => i.action === 'vendre')
        .reduce((sum, i) => sum + i.valeurUnitaire * i.quantite, 0),
    };

    return { asOf: new Date().toISOString(), summary, items };
  }

  private async buildInsight(bottle: Bottle): Promise<BottleInsight> {
    const marketValuation = await this.marketValuation.estimate({
      nom: bottle.nom,
      millesime: bottle.millesime,
      appellation: bottle.appellation,
      condition: bottle.condition,
    });

    const authenticity = checkAuthenticity(bottle, marketValuation.estimatedMid);
    const suspect = authenticity.verdict === 'suspect';

    // Une bouteille incohérente est signalée et sa valorisation suspendue (#73).
    const valuation: InsightValuation = suspect
      ? {
          ...marketValuation,
          status: 'suspendue',
          estimatedLow: null,
          estimatedMid: null,
          estimatedHigh: null,
          statusReason:
            'Incohérences critiques détectées : valorisation suspendue en attente de vérification',
        }
      : { ...marketValuation, status: 'valide' };

    let confidence = computeConfidence({
      comparablesCount: marketValuation.stats.comparablesCount,
      sourcesCount: marketValuation.stats.sourcesCount,
      dispersionRatio: marketValuation.stats.dispersionRatio,
      medianAgeDays: marketValuation.stats.medianAgeDays,
      ocrConfidence: bottle.confiance,
      authenticityRiskScore: authenticity.riskScore,
      hasCondition: !!bottle.condition,
    });
    if (suspect) {
      // Une estimation suspendue ne peut pas inspirer confiance, quel que soit
      // le volume de comparables.
      confidence = {
        score: Math.min(confidence.score, 30),
        level: 'faible',
        reasons: [...confidence.reasons, 'Valorisation suspendue : confiance plafonnée'],
      };
    }

    const recommendation = recommend(bottle, {
      marketMidEur: suspect ? null : marketValuation.estimatedMid,
    });

    return { bottle, valuation, confidence, authenticity, recommendation };
  }
}
