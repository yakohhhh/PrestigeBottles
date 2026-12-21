import { say } from '../common/lang';
import type { Bottle, BottleScanRecord } from '../shared/types';
import { BOTTLE_FORMATS, matchEngineWine, type EngineWineMatch, type MarketSource } from './market-source.interface';
import type { MarketValuation, MarketValuationService, ValuationQuery } from './market-valuation.service';

/**
 * État du rapprochement d'une bouteille de cave avec le référentiel (#254) :
 * - `certain` : nom identique ou alias sans ambiguïté ;
 * - `a-confirmer` : similarité approchée, le membre n'a rien décidé ;
 * - `confirme` : similarité approchée, le membre a dit « c'est bien ce vin » ;
 * - `infirme` : similarité approchée, le membre a dit « ce n'est pas ce vin ».
 *
 * Seuls `certain` et `confirme` portent une cote : une bouteille `a-confirmer`
 * ou `infirme` n'entre ni dans la valeur de marché, ni dans la plus-value, ni
 * dans le top 5, ni dans le seuil expert du rapport ; elle est comptée à part.
 */
export type MarketMatchStatus = 'certain' | 'a-confirmer' | 'confirme' | 'infirme';

/** Décision du membre sur un rapprochement approché. */
export type MarketMatchDecision = 'confirmer' | 'infirmer';

/**
 * La décision du membre est enregistrée dans les colonnes de trace du scan
 * (`cellar_bottles.scan_decision` / `scan_wine_id`, #225) : `confirmer` +
 * identifiant du vin rapproché = confirmé ; `s'abstenir` + même identifiant =
 * infirmé. Une décision portant sur un autre vin (rapprochement changé depuis,
 * ou trace d'un scan) laisse le rapprochement « à confirmer ».
 */
export const MATCH_DECISION_REASONS: Record<MarketMatchDecision, string> = {
  confirmer: 'Rapprochement confirmé par le membre sur la fiche bouteille',
  infirmer: 'Rapprochement infirmé par le membre sur la fiche bouteille',
};

export function marketMatchStatus(match: EngineWineMatch | null, bottle: BottleScanRecord): MarketMatchStatus | null {
  if (!match) return null;
  if (match.method !== 'trigram') return 'certain';
  if (bottle.scanWineId !== match.wineId) return 'a-confirmer';
  if (bottle.scanDecision === 'confirmer') return 'confirme';
  if (bottle.scanDecision === "s'abstenir") return 'infirme';
  return 'a-confirmer';
}

/** Vrai quand la cote du vin rapproché ne doit pas être attribuée à la bouteille. */
export function matchWithholdsValuation(status: MarketMatchStatus | null): boolean {
  return status === 'a-confirmer' || status === 'infirme';
}

/** Champs de la bouteille à écrire pour enregistrer la décision du membre. */
export function matchDecisionRecord(match: EngineWineMatch, decision: MarketMatchDecision): Required<Pick<BottleScanRecord, 'scanDecision' | 'scanDecisionReason' | 'scanWineId'>> {
  return {
    scanDecision: decision === 'confirmer' ? 'confirmer' : "s'abstenir",
    scanDecisionReason: MATCH_DECISION_REASONS[decision],
    scanWineId: match.wineId,
  };
}

/** Ce que le moteur dit d'une bouteille de cave : cote brute, rapprochement et son état. */
export interface BottleAssessment {
  query: ValuationQuery;
  /** Cote du vin rapproché, telle que calculée (avant la règle du rapprochement à confirmer). */
  valuation: MarketValuation;
  match: EngineWineMatch | null;
  matchStatus: MarketMatchStatus | null;
  /** Cote attribuable à la bouteille : `valuation.estimatedMid`, sauf rapprochement à confirmer ou infirmé. */
  attributable: boolean;
}

type AssessableBottle = Pick<Bottle, 'nom' | 'millesime' | 'appellation' | 'condition'> & Partial<Pick<Bottle, 'format'>> & BottleScanRecord;

/**
 * Cote ramenée au format de la bouteille (#256) : les ventes sont exprimées
 * en équivalent 75 cl, un magnum vaut deux fois la cote. Sans format, ou pour
 * une 75 cl, la valorisation est inchangée.
 */
export function valuationForFormat(valuation: MarketValuation, format: Bottle['format']): MarketValuation {
  const factor = format ? BOTTLE_FORMATS[format] : 1;
  if (!factor || factor === 1) return valuation;
  const scale = (value: number | null) => (value === null ? null : Math.round(value * factor));
  return {
    ...valuation,
    estimatedLow: scale(valuation.estimatedLow),
    estimatedMid: scale(valuation.estimatedMid),
    estimatedHigh: scale(valuation.estimatedHigh),
    explanation: [...valuation.explanation, say(`Format ${format} : cote 75 cl × ${factor}`, `Formato ${format}: cotización 75 cl × ${factor}`)],
    explanationCodes: [...valuation.explanationCodes, { code: 'cote.format', params: { format: format!, facteur: factor } }],
  };
}

/**
 * Valorisation ET rapprochement d'une bouteille, par les mêmes sources (même
 * appariement, même cache) : seule entrée des services qui additionnent des
 * cotes de cave (insights, analytics, rapports), pour que la règle du
 * rapprochement à confirmer soit la même partout (#254).
 */
export async function assessBottle(
  marketValuation: Pick<MarketValuationService, 'estimate'>,
  sources: readonly MarketSource[],
  bottle: AssessableBottle,
): Promise<BottleAssessment> {
  const query: ValuationQuery = {
    nom: bottle.nom,
    millesime: bottle.millesime,
    appellation: bottle.appellation,
    condition: bottle.condition,
  };
  const [estimate, match] = await Promise.all([
    marketValuation.estimate(query),
    matchEngineWine(sources, { nom: query.nom, millesime: query.millesime }),
  ]);
  const valuation = valuationForFormat(estimate, bottle.format);
  const matchStatus = marketMatchStatus(match, bottle);
  return { query, valuation, match, matchStatus, attributable: !matchWithholdsValuation(matchStatus) };
}
