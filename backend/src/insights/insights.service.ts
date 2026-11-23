import { Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { BottlesService } from '../bottles/bottles.service';
import { Bottle } from '../shared/types';
import { AuthenticityResult, checkAuthenticity } from '../market/authenticity';
import { ConfidenceResult, computeConfidence } from '../market/confidence';
import { DrinkWindow } from '../market/drink-window';
import { MarketValuation, MarketValuationService } from '../market/market-valuation.service';
import { MARKET_SOURCES, matchEngineWine, type EngineWineMatch, type MarketSource } from '../market/market-source.interface';
import { ValuationHistoryService } from '../market/valuation-history.service';
import { Recommendation, RecommendationAction, recommend } from '../market/recommendation';

/**
 * Valorisation exposée : `valide` (cote issue de ventes comparables),
 * `donnees-insuffisantes` (moins de 3 ventes conclues : aucun chiffre) ou
 * `suspendue` (bouteille suspecte, valeurs nulles, #73).
 */
export type InsightValuation = MarketValuation & {
  status: 'valide' | 'donnees-insuffisantes' | 'suspendue';
  statusReason?: string;
};

/**
 * Millésime du référentiel auquel le moteur a rapproché la bouteille : celui
 * dont les ventes font la cote. La fiche bouteille affiche le marché de CE
 * millésime (un seul appariement pour toute la fiche, #220). `a-confirmer` :
 * similarité approchée, jamais présentée comme le vin de la bouteille tant
 * que le membre ne l'a pas confirmée.
 */
export type BottleMarketMatch = EngineWineMatch & { status: 'certain' | 'a-confirmer' };

export interface BottleInsight {
  bottle: Bottle;
  valuation: InsightValuation;
  /** null : aucun vin du référentiel ne correspond sans ambiguïté (aucune cote, aucun marché). */
  marketMatch: BottleMarketMatch | null;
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
  /** Valeur déclarée par le propriétaire (0 si non renseignée). */
  valeurUnitaire: number;
  /** Cote de marché unitaire (ventes comparables), null si données insuffisantes. */
  marketMidEur: number | null;
  action: RecommendationAction;
  horizon: Recommendation['horizon'];
  reasons: string[];
  /** Fenêtre de dégustation (#79), absente pour les cuvées NV. */
  drinkWindow?: DrinkWindow;
  marketplacePath?: string;
}

export interface CellarRecommendations {
  asOf: string;
  summary: Record<RecommendationAction, number> & {
    /**
     * Produit des ventes recommandées à la cote de marché, sur les seules
     * références cotées ; null si aucune n'a de cote.
     */
    produitVenteEstime: number | null;
    /** Ventes recommandées sans cote de marché (données insuffisantes). */
    ventesSansCote: number;
  };
  items: RecommendationItem[];
}

const ACTION_PRIORITY: Record<RecommendationAction, number> = { vendre: 0, boire: 1, garder: 2 };

@Injectable()
export class InsightsService {
  constructor(
    private readonly bottlesService: BottlesService,
    private readonly marketValuation: MarketValuationService,
    private readonly valuationHistory: ValuationHistoryService,
    // Mêmes sources que le moteur : le rapprochement exposé est celui qui a produit la cote.
    @Optional() @Inject(MARKET_SOURCES) private readonly sources: MarketSource[] = [],
  ) {}

  /** Historique versionné des valorisations d'une bouteille (#72). */
  async getValuationHistory(id: string, ownerId: string) {
    const bottle = await this.bottlesService.getBottleById(id, ownerId);
    if (!bottle) {
      throw new NotFoundException(`Bottle with id ${id} not found`);
    }
    // Garantit au moins une version : la valorisation courante est archivée.
    await this.buildInsight(bottle);
    return this.valuationHistory.getHistory(bottle.id, ownerId);
  }

  /** Vue complète par bouteille : #69 + #70 + #71 + #73 + #81. */
  async getBottleInsight(id: string, ownerId: string): Promise<BottleInsight> {
    const bottle = await this.bottlesService.getBottleById(id, ownerId);
    if (!bottle) {
      throw new NotFoundException(`Bottle with id ${id} not found`);
    }
    return this.buildInsight(bottle);
  }

  /** Vue cave "actions recommandées ce trimestre" (#81). */
  async getCellarRecommendations(ownerId: string): Promise<CellarRecommendations> {
    const bottles = await this.bottlesService.getAllBottles(ownerId);
    const items: RecommendationItem[] = [];

    for (const bottle of bottles) {
      const valuation = await this.marketValuation.estimate({
        nom: bottle.nom,
        millesime: bottle.millesime,
        appellation: bottle.appellation,
        condition: bottle.condition,
      });
      const authenticity = checkAuthenticity(bottle, valuation.estimatedMid);
      const marketMidEur = authenticity.verdict === 'suspect' ? null : valuation.estimatedMid;
      const recommendation = recommend(bottle, { marketMidEur });
      items.push({
        bottleId: bottle.id,
        nom: bottle.nom,
        millesime: bottle.millesime,
        region: bottle.region,
        quantite: bottle.quantite,
        valeurUnitaire: bottle.valeurUnitaire,
        marketMidEur,
        action: recommendation.action,
        horizon: recommendation.horizon,
        reasons: recommendation.reasons,
        drinkWindow: recommendation.drinkWindow,
        marketplacePath: recommendation.marketplacePath,
      });
    }

    items.sort(
      (a, b) =>
        ACTION_PRIORITY[a.action] - ACTION_PRIORITY[b.action] ||
        (b.marketMidEur ?? -1) - (a.marketMidEur ?? -1) ||
        b.valeurUnitaire - a.valeurUnitaire,
    );

    const toSell = items.filter((i) => i.action === 'vendre');
    const quoted = toSell.filter((i) => i.marketMidEur !== null);
    const summary = {
      vendre: toSell.length,
      boire: items.filter((i) => i.action === 'boire').length,
      garder: items.filter((i) => i.action === 'garder').length,
      produitVenteEstime: quoted.length > 0
        ? quoted.reduce((sum, i) => sum + (i.marketMidEur ?? 0) * i.quantite, 0)
        : null,
      ventesSansCote: toSell.length - quoted.length,
    };

    return { asOf: new Date().toISOString(), summary, items };
  }

  private async buildInsight(bottle: Bottle): Promise<BottleInsight> {
    const query = {
      nom: bottle.nom,
      millesime: bottle.millesime,
      appellation: bottle.appellation,
      condition: bottle.condition,
    };
    const [marketValuation, engineMatch] = await Promise.all([
      this.marketValuation.estimate(query),
      matchEngineWine(this.sources, { nom: query.nom, millesime: query.millesime }),
    ]);
    const marketMatch: BottleMarketMatch | null = engineMatch
      ? { ...engineMatch, status: engineMatch.method === 'trigram' ? 'a-confirmer' : 'certain' }
      : null;
    // Auditabilité (#72) : chaque valorisation émise est versionnée.
    await this.valuationHistory.record(bottle.id, bottle.ownerId, query, marketValuation);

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
      : marketValuation.estimatedMid !== null
        ? { ...marketValuation, status: 'valide' }
        : {
            ...marketValuation,
            status: 'donnees-insuffisantes',
            statusReason: marketValuation.insufficientReason,
          };

    let confidence = computeConfidence({
      comparablesCount: marketValuation.stats.comparablesCount,
      sourcesCount: marketValuation.stats.sourcesCount,
      dispersionRatio: marketValuation.stats.dispersionRatio,
      medianAgeDays: marketValuation.stats.medianAgeDays,
      // 0 = confiance de saisie inconnue : n'entre pas dans le score.
      ocrConfidence: bottle.confiance > 0 ? bottle.confiance : undefined,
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

    return { bottle, valuation, marketMatch, confidence, authenticity, recommendation };
  }
}
