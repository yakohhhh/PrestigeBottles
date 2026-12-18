import { ConflictException, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { BottlesService } from '../bottles/bottles.service';
import { say } from '../common/lang';
import { Bottle } from '../shared/types';
import { AuthenticityResult, checkAuthenticity } from '../market/authenticity';
import { ConfidenceResult, computeConfidence, scanOcrConfidence } from '../market/confidence';
import { DrinkWindow } from '../market/drink-window';
import { WITHHELD_LIQUIDITY, WITHHELD_TREND } from '../market/liquidity';
import { MarketValuation, MarketValuationService } from '../market/market-valuation.service';
import { MARKET_SOURCES, type EngineWineMatch, type MarketSource } from '../market/market-source.interface';
import {
  assessBottle,
  matchDecisionRecord,
  type BottleAssessment,
  type MarketMatchDecision,
  type MarketMatchStatus,
} from '../market/match-status';
import { ValuationHistoryService, type ValuationVersion } from '../market/valuation-history.service';
import { Recommendation, RecommendationAction, recommend } from '../market/recommendation';

/**
 * Valorisation exposée : `valide` (cote issue de ventes comparables),
 * `donnees-insuffisantes` (moins de 3 ventes conclues : aucun chiffre),
 * `suspendue` (bouteille suspecte, valeurs nulles, #73) ou
 * `rapprochement-a-confirmer` (vin rapproché par similarité, ni confirmé ni
 * accepté par le membre : valeurs nulles, #254).
 */
export type InsightValuation = MarketValuation & {
  status: 'valide' | 'donnees-insuffisantes' | 'suspendue' | 'rapprochement-a-confirmer';
  statusReason?: string;
};

/**
 * Millésime du référentiel auquel le moteur a rapproché la bouteille : celui
 * dont les ventes font la cote. La fiche bouteille affiche le marché de CE
 * millésime (un seul appariement pour toute la fiche, #220). `a-confirmer` :
 * similarité approchée, jamais présentée comme le vin de la bouteille tant
 * que le membre ne l'a pas confirmée ; `confirme` / `infirme` : décision du
 * membre, enregistrée avec la bouteille (#254).
 */
export type BottleMarketMatch = EngineWineMatch & { status: MarketMatchStatus };

/** Une page de valorisations de la cave, calculées côté serveur (#257). */
export interface CellarInsightsPage {
  items: BottleInsight[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/** Taille maximale d'une page de valorisations (`GET /api/insights/bottles`). */
export const MAX_INSIGHTS_PAGE_SIZE = 100;
/** Bouteilles au plus par lecture groupée d'historiques (`GET /api/insights/valuations`). */
export const MAX_HISTORY_BOTTLES = 100;

export interface BottleInsight {
  bottle: Bottle;
  valuation: InsightValuation;
  /** null : aucun vin du référentiel ne correspond sans ambiguïté (aucune cote, aucun marché). */
  marketMatch: BottleMarketMatch | null;
  confidence: ConfidenceResult;
  authenticity: AuthenticityResult;
  /** null : aucune recommandation (bouteille suspecte, ou fenêtre de dégustation inconnue et aucune règle de marché, #79). */
  recommendation: Recommendation | null;
}

export interface RecommendationItem {
  bottleId: string;
  nom: string;
  millesime: string;
  region: string;
  quantite: number;
  /** Valeur déclarée par le propriétaire (0 si non renseignée). */
  valeurUnitaire: number;
  /** Cote de marché unitaire (ventes comparables), null si données insuffisantes ou rapprochement à confirmer. */
  marketMidEur: number | null;
  action: RecommendationAction;
  horizon: Recommendation['horizon'];
  reasons: string[];
  /** Fenêtre de dégustation sourcée (#79) ; absente quand aucune source ne la publie. */
  drinkWindow?: DrinkWindow;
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
    /** Références sans recommandation : fenêtre de dégustation inconnue et aucune règle de marché (#79). */
    sansRecommandation: number;
    /** Références suspectes (#73), à faire vérifier : aucun conseil, comptées à part de `sansRecommandation`. */
    aVerifier: number;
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
    const insight = await this.buildInsight(bottle);
    // Rapprochement à confirmer ou infirmé : l'historique n'est pas celui de la bouteille (#254).
    if (insight.valuation.status === 'rapprochement-a-confirmer') return [];
    return this.valuationHistory.getHistory(bottle.id, ownerId);
  }

  /**
   * Historiques de plusieurs bouteilles en une requête (#257) : la page
   * Valorisation et le tableau de bord n'envoient plus une requête par
   * référence. Bouteilles d'un autre membre ou inconnues : ignorées.
   */
  async getValuationHistories(ids: readonly string[], ownerId: string): Promise<Record<string, ValuationVersion[]>> {
    const wanted = new Set(ids.slice(0, MAX_HISTORY_BOTTLES));
    const bottles = (await this.bottlesService.getAllBottles(ownerId)).filter((bottle) => wanted.has(bottle.id));
    const out: Record<string, ValuationVersion[]> = {};
    for (const bottle of bottles) {
      const insight = await this.buildInsight(bottle);
      out[bottle.id] = insight.valuation.status === 'rapprochement-a-confirmer' ? [] : await this.valuationHistory.getHistory(bottle.id, ownerId);
    }
    return out;
  }

  /**
   * Valorisations de toute la cave, une page à la fois, calculées côté
   * serveur (#257) : remplace l'éventail d'une requête par référence (limite
   * publique de 100 requêtes / minute). Ordre : valeur déclarée × quantité
   * décroissante (les références qui pèsent le plus d'abord), puis nom.
   */
  async getCellarInsights(ownerId: string, page = 1, pageSize = 50): Promise<CellarInsightsPage> {
    const size = Math.min(Math.max(Math.trunc(pageSize) || 50, 1), MAX_INSIGHTS_PAGE_SIZE);
    const bottles = [...(await this.bottlesService.getAllBottles(ownerId))].sort(
      (a, b) => b.valeurUnitaire * b.quantite - a.valeurUnitaire * a.quantite || a.nom.localeCompare(b.nom) || a.id.localeCompare(b.id),
    );
    const totalPages = Math.max(1, Math.ceil(bottles.length / size));
    const current = Math.min(Math.max(Math.trunc(page) || 1, 1), totalPages);
    const items: BottleInsight[] = [];
    for (const bottle of bottles.slice((current - 1) * size, current * size)) items.push(await this.buildInsight(bottle));
    return { items, total: bottles.length, page: current, pageSize: size, totalPages };
  }

  /**
   * Décision du membre sur un rapprochement approché (#254) : « c'est bien ce
   * vin » (`confirmer`) ou « ce n'est pas ce vin » (`infirmer`), enregistrée
   * dans la trace de la bouteille (`scan_decision`, `scan_wine_id`) et donc
   * conservée au rechargement. `wineVintageId` doit être le rapprochement
   * actuellement proposé : une page périmée ne confirme jamais un autre vin.
   */
  async decideMarketMatch(id: string, ownerId: string, wineVintageId: string, decision: MarketMatchDecision): Promise<BottleInsight> {
    const bottle = await this.bottlesService.getBottleById(id, ownerId);
    if (!bottle) {
      throw new NotFoundException(`Bottle with id ${id} not found`);
    }
    const { match } = await this.assess(bottle);
    if (!match || match.wineVintageId !== wineVintageId) {
      throw new ConflictException('Le rapprochement proposé pour cette bouteille a changé : rechargez la fiche');
    }
    if (match.method !== 'trigram') {
      throw new ConflictException('Ce rapprochement est certain : aucune confirmation n\'est nécessaire');
    }
    const updated = await this.bottlesService.recordMarketMatchDecision(id, matchDecisionRecord(match, decision), ownerId);
    if (!updated) {
      throw new NotFoundException(`Bottle with id ${id} not found`);
    }
    return this.buildInsight(updated);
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
    let withoutRecommendation = 0;
    let toVerify = 0;

    for (const bottle of bottles) {
      const { valuation, attributable } = await this.assess(bottle);
      // Rapprochement à confirmer ou infirmé (#254) : la cote du vin proposé n'est pas celle de la bouteille,
      // ni pour le conseil, ni pour le contrôle d'authenticité (même règle que la fiche et les alertes).
      const authenticity = checkAuthenticity(bottle, attributable ? valuation.estimatedMid : null);
      // Suspecte (#73) : ni boire, ni garder, ni vendre avant vérification (#79).
      if (authenticity.verdict === 'suspect') {
        toVerify += 1;
        continue;
      }
      const marketMidEur = attributable ? valuation.estimatedMid : null;
      // Liquidité et tendance des ventes du vin (#258) : seulement si le vin est bien celui de la bouteille.
      const recommendation = recommend(bottle, {
        marketMidEur,
        liquidityScore: attributable ? valuation.liquidity.score : null,
        trend12mPct: attributable ? valuation.trend12m.pct : null,
      });
      if (!recommendation) {
        withoutRecommendation += 1;
        continue;
      }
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
      });
    }

    items.sort(
      (a, b) =>
        ACTION_PRIORITY[a.action] - ACTION_PRIORITY[b.action] ||
        (b.marketMidEur ?? -1) - (a.marketMidEur ?? -1) ||
        b.valeurUnitaire - a.valeurUnitaire,
    );

    // Synthèse « à vendre ce trimestre » : les seules ventes à cet horizon (#79), pas celles « sous 12 mois ».
    const toSell = items.filter((i) => i.action === 'vendre' && i.horizon === 'ce-trimestre');
    const quoted = toSell.filter((i) => i.marketMidEur !== null);
    const summary = {
      vendre: toSell.length,
      boire: items.filter((i) => i.action === 'boire').length,
      garder: items.filter((i) => i.action === 'garder').length,
      produitVenteEstime: quoted.length > 0
        ? quoted.reduce((sum, i) => sum + (i.marketMidEur ?? 0) * i.quantite, 0)
        : null,
      ventesSansCote: toSell.length - quoted.length,
      sansRecommandation: withoutRecommendation,
      aVerifier: toVerify,
    };

    return { asOf: new Date().toISOString(), summary, items };
  }

  private assess(bottle: Bottle): Promise<BottleAssessment> {
    return assessBottle(this.marketValuation, this.sources, bottle);
  }

  private async buildInsight(bottle: Bottle): Promise<BottleInsight> {
    const { query, valuation: marketValuation, match: engineMatch, matchStatus, attributable } = await this.assess(bottle);
    const marketMatch: BottleMarketMatch | null = engineMatch && matchStatus ? { ...engineMatch, status: matchStatus } : null;
    if (!attributable) return this.withheldInsight(bottle, marketValuation, marketMatch!);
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
          statusReason: say(
            'Incohérences critiques détectées : valorisation suspendue en attente de vérification',
            'Incoherencias críticas detectadas: valoración suspendida a la espera de verificación',
          ),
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
      // Confiance OCR seulement pour une bouteille scannée (#266).
      ocrConfidence: scanOcrConfidence(bottle),
      authenticityRiskScore: authenticity.riskScore,
      hasCondition: !!bottle.condition,
    });
    if (suspect) {
      // Une estimation suspendue ne peut pas inspirer confiance, quel que soit
      // le volume de comparables.
      confidence = {
        score: Math.min(confidence.score, 30),
        level: 'faible',
        reasons: [...confidence.reasons, say('Valorisation suspendue : confiance plafonnée', 'Valoración suspendida: confianza limitada')],
      };
    }

    const recommendation = recommend(bottle, {
      marketMidEur: marketValuation.estimatedMid,
      liquidityScore: marketValuation.liquidity.score,
      trend12mPct: marketValuation.trend12m.pct,
      suspect,
    });

    return { bottle, valuation, marketMatch, confidence, authenticity, recommendation };
  }

  /**
   * Rapprochement à confirmer ou infirmé (#254) : aucune cote n'est attribuée
   * à la bouteille (valeurs nulles), aucune version n'est archivée dans son
   * historique, et la recommandation ne s'appuie sur aucune cote.
   */
  private withheldInsight(bottle: Bottle, marketValuation: MarketValuation, marketMatch: BottleMarketMatch): BottleInsight {
    const rejected = marketMatch.status === 'infirme';
    const valuation: InsightValuation = {
      ...marketValuation,
      status: 'rapprochement-a-confirmer',
      estimatedLow: null,
      estimatedMid: null,
      estimatedHigh: null,
      // Les ventes du vin proposé ne disent rien de la bouteille tant qu'il n'est pas confirmé (#258).
      liquidity: WITHHELD_LIQUIDITY,
      trend12m: WITHHELD_TREND,
      statusReason: rejected
        ? say(
            'Vous avez indiqué que le vin proposé n\'est pas celui de cette bouteille : aucune cote ne lui est attribuée',
            'Has indicado que el vino propuesto no es el de esta botella: no se le atribuye ninguna cotización',
          )
        : say(
            'Rapprochement à confirmer : la cote du vin proposé n\'est attribuée à la bouteille qu\'après votre confirmation',
            'Correspondencia por confirmar: la cotización del vino propuesto solo se atribuye a la botella tras tu confirmación',
          ),
    };
    const authenticity = checkAuthenticity(bottle, null);
    const confidence = computeConfidence({
      comparablesCount: 0,
      sourcesCount: 0,
      dispersionRatio: null,
      medianAgeDays: null,
      ocrConfidence: scanOcrConfidence(bottle),
      authenticityRiskScore: authenticity.riskScore,
      hasCondition: !!bottle.condition,
    });
    const recommendation = recommend(bottle, { marketMidEur: null, suspect: authenticity.verdict === 'suspect' });
    return { bottle, valuation, marketMatch, confidence, authenticity, recommendation };
  }
}
