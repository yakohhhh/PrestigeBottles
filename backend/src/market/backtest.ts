import {
  computeCote,
  coteDecision,
  COTE_METHOD_VERSION,
  decimal,
  distinctSales,
  median,
  priceTaxBasisOf,
  RECENCY_HALF_LIFE_DAYS,
  UNTAXED_BASES,
  type CoteDecision,
  type CoteLot,
  type CoteOptions,
} from './cote';

/**
 * Backtest de la cote (#70) : pour chaque vente réalisée, la cote est
 * recalculée à la date de cette vente avec les SEULES observations
 * antérieures (`asOf` = jour de la vente à 00:00 UTC, aucune tolérance : la
 * vente elle-même et ses lots du même jour sont exclus), puis comparée au
 * prix réellement payé. Fonction pure et déterministe : mêmes lots, mêmes
 * variantes ⇒ même rapport, au caractère près.
 *
 * Unité : une vente distincte d'un vin × millésime (`saleKeyOf`) ; son prix
 * réalisé est la médiane des prix nets de ses lots (€ / 75 cl).
 */

export const BACKTEST_METHOD_VERSION = 'backtest-cotes-v1';
/** Sous ce nombre d'estimations, erreur et couverture sont « non mesurables ». */
export const DEFAULT_MIN_MEASURABLE = 20;

/** Lot vendu, avec ce qu'il faut pour segmenter le backtest. */
export interface BacktestLot extends CoteLot {
  /** Couple vin × millésime (clé de regroupement). */
  vintageKey: string;
  /** Libellé lisible (`Sassicaia 2016`). */
  label: string;
  /** Pays du vin (référentiel, ISO alpha-2). */
  wineCountry: string | null;
  wineType: string | null;
  region: string | null;
}

export interface BacktestVariant {
  id: string;
  label: string;
  /** Options du calcul unique (règle, demi-vie…). */
  options?: Omit<CoteOptions, 'asOf' | 'futureToleranceDays'>;
  /** Lots admis dans l'estimation (les cibles restent les mêmes pour toutes les variantes). */
  keep?: (lot: BacktestLot) => boolean;
}

export interface BacktestSegment {
  id: string;
  label: string;
  test: (target: BacktestTarget) => boolean;
}

export interface BacktestTarget {
  vintageKey: string;
  label: string;
  saleKey: string;
  house: string;
  day: string;
  kind: string | null;
  lots: number;
  /** Prix réalisé : médiane des prix nets de ses lots (€ / 75 cl). */
  actual: number;
  wineCountry: string | null;
  wineType: string | null;
  region: string | null;
}

export interface BacktestPrediction {
  saleKey: string;
  vintageKey: string;
  label: string;
  day: string;
  house: string;
  actual: number;
  basis: 'ventes-conclues' | 'donnees-insuffisantes';
  low: number | null;
  mid: number | null;
  high: number | null;
  priorLots: number;
  priorSales: number;
  confidenceScore: number;
  confidenceLevel: 'faible' | 'moyen' | 'eleve';
  decision: CoteDecision;
  /** |mid − réalisé| / réalisé, null en abstention. */
  absPctError: number | null;
  /** Réalisé dans [P25 ; P75], null en abstention. */
  covered: boolean | null;
}

export interface BacktestMetrics {
  /** Ventes cibles du segment. */
  targets: number;
  /** Ventes pour lesquelles une cote existait avant la vente. */
  estimated: number;
  /** Part des cibles sans cote (« données insuffisantes ») : abstention. */
  abstentionRate: number | null;
  /** `estimated` ≥ seuil : erreur et couverture publiées. */
  measurable: boolean;
  medianAbsPctError: number | null;
  p25p75Coverage: number | null;
}

export interface BacktestVariantReport {
  id: string;
  label: string;
  segments: ({ id: string; label: string } & BacktestMetrics)[];
  byConfidence: ({ level: 'faible' | 'moyen' | 'eleve' } & BacktestMetrics)[];
  byDecision: ({ decision: CoteDecision } & BacktestMetrics)[];
}

export interface BacktestReport {
  methodVersion: string;
  coteMethodVersion: string;
  dataset: Record<string, string | number>;
  minMeasurable: number;
  lots: number;
  vintages: number;
  targets: number;
  variants: BacktestVariantReport[];
  /** Détail de la variante de production (première de la liste). */
  predictions: BacktestPrediction[];
}

/** Variantes mesurées : la première est la règle de production. */
export const DEFAULT_VARIANTS: readonly BacktestVariant[] = [
  { id: 'production', label: 'Production : 3 lots et 3 ventes distinctes, poids par vente, demi-vie 365 j, sans prix HT ni in bond' },
  { id: 'avant-194', label: 'Règle d’avant #194 : 3 lots, un lot = un poids, prix in bond compris', options: { minDistinctSales: 1, weighting: 'lot', includeUntaxed: true } },
  { id: 'ventes-2', label: '3 lots et 2 ventes distinctes', options: { minDistinctSales: 2 } },
  { id: 'avec-in-bond', label: 'Prix in bond admis (transactions de bourse hors droits et TVA, règle d’avant #199)', options: { includeUntaxed: true } },
  { id: 'demi-vie-180', label: 'Demi-vie 180 j', options: { halfLifeDays: 180 } },
  { id: 'demi-vie-730', label: 'Demi-vie 730 j', options: { halfLifeDays: 730 } },
];

export const DEFAULT_SEGMENTS: readonly BacktestSegment[] = [
  { id: 'tous', label: 'Tous les vins', test: () => true },
  { id: 'espagne', label: 'Vins espagnols', test: (t) => t.wineCountry === 'ES' },
  { id: 'france', label: 'Vins français', test: (t) => t.wineCountry === 'FR' },
  { id: 'italie', label: 'Vins italiens', test: (t) => t.wineCountry === 'IT' },
  { id: 'etats-unis', label: 'Vins des États-Unis', test: (t) => t.wineCountry === 'US' },
  { id: 'champagne', label: 'Champagnes', test: (t) => t.wineType === 'champagne' },
  { id: 'encheres', label: 'Ventes aux enchères', test: (t) => t.kind === 'enchere_frais_inclus' || t.kind === 'enchere_marteau' },
];

const LEVELS = ['faible', 'moyen', 'eleve'] as const;
const DECISIONS: readonly CoteDecision[] = ['abstention', 'indicatif', 'confirmee'];

function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

/** Ventes cibles : une par vente distincte de chaque vin × millésime (ordre : vin, jour, vente). */
export function backtestTargets(lots: readonly BacktestLot[]): BacktestTarget[] {
  const byVintage = new Map<string, BacktestLot[]>();
  for (const lot of lots) byVintage.set(lot.vintageKey, [...(byVintage.get(lot.vintageKey) ?? []), lot]);
  const targets: BacktestTarget[] = [];
  for (const [vintageKey, list] of [...byVintage].sort((a, b) => a[0].localeCompare(b[0]))) {
    // Même résolution des ventes que la cote : estimation et cibles parlent des mêmes ventes.
    // Cibles en € TTC payés (#199) : une transaction HT ou in bond n'est pas un prix que la cote prédit.
    const valid = list.filter(
      (lot) => typeof lot.priceEur75cl === 'number' && lot.priceEur75cl > 0 && !UNTAXED_BASES.has(priceTaxBasisOf({ kind: lot.kind, priceTaxBasis: lot.priceTaxBasis })),
    );
    for (const sale of distinctSales(valid)) {
      const first = sale.lots[0];
      targets.push({
        vintageKey,
        label: first.label,
        saleKey: sale.saleKey,
        house: sale.house,
        day: sale.day,
        kind: first.kind,
        lots: sale.lots.length,
        actual: Math.round(median(sale.lots.map((lot) => lot.priceEur75cl!))! * 100) / 100,
        wineCountry: first.wineCountry,
        wineType: first.wineType,
        region: first.region,
      });
    }
  }
  return targets.sort((a, b) => a.vintageKey.localeCompare(b.vintageKey) || a.day.localeCompare(b.day) || a.saleKey.localeCompare(b.saleKey));
}

/** Estimation de chaque cible avec les seules observations antérieures (aucune fuite). */
export function predictTargets(lots: readonly BacktestLot[], targets: readonly BacktestTarget[], variant: BacktestVariant): BacktestPrediction[] {
  const byVintage = new Map<string, BacktestLot[]>();
  for (const lot of lots) byVintage.set(lot.vintageKey, [...(byVintage.get(lot.vintageKey) ?? []), lot]);
  return targets.map((target) => {
    const asOf = Date.parse(`${target.day}T00:00:00Z`);
    const prior = (byVintage.get(target.vintageKey) ?? []).filter((lot) => (variant.keep ? variant.keep(lot) : true));
    const cote = computeCote(prior, { ...(variant.options ?? {}), asOf, futureToleranceDays: 0 });
    const decision = coteDecision(cote.basis, cote.confidence).decision;
    const quoted = cote.basis === 'ventes-conclues' && cote.mid !== null;
    return {
      saleKey: target.saleKey,
      vintageKey: target.vintageKey,
      label: target.label,
      day: target.day,
      house: target.house,
      actual: target.actual,
      basis: cote.basis,
      low: cote.low,
      mid: cote.mid,
      high: cote.high,
      priorLots: cote.lotsCount,
      priorSales: cote.salesCount,
      confidenceScore: cote.confidence.score,
      confidenceLevel: cote.confidence.level,
      decision,
      absPctError: quoted ? round4(Math.abs(cote.mid! - target.actual) / target.actual) : null,
      covered: quoted ? cote.low! <= target.actual && target.actual <= cote.high! : null,
    };
  });
}

/** Mesures d'un ensemble de prédictions ; « non mesurable » sous `minMeasurable` estimations. */
export function backtestMetrics(predictions: readonly BacktestPrediction[], minMeasurable = DEFAULT_MIN_MEASURABLE): BacktestMetrics {
  const estimated = predictions.filter((p) => p.absPctError !== null);
  const measurable = estimated.length >= minMeasurable && estimated.length > 0;
  return {
    targets: predictions.length,
    estimated: estimated.length,
    abstentionRate: predictions.length ? round4((predictions.length - estimated.length) / predictions.length) : null,
    measurable,
    medianAbsPctError: measurable ? round4(median(estimated.map((p) => p.absPctError!))!) : null,
    p25p75Coverage: measurable ? round4(estimated.filter((p) => p.covered).length / estimated.length) : null,
  };
}

export interface BacktestOptions {
  variants?: readonly BacktestVariant[];
  segments?: readonly BacktestSegment[];
  minMeasurable?: number;
  /** Description du jeu (version, instantané de change), recopiée dans le rapport. */
  dataset?: Record<string, string | number>;
}

export function runCoteBacktest(lots: readonly BacktestLot[], options: BacktestOptions = {}): BacktestReport {
  const variants = options.variants ?? DEFAULT_VARIANTS;
  const segments = options.segments ?? DEFAULT_SEGMENTS;
  const minMeasurable = options.minMeasurable ?? DEFAULT_MIN_MEASURABLE;
  const targets = backtestTargets(lots);
  const targetByKey = new Map(targets.map((t) => [`${t.vintageKey}|${t.saleKey}`, t]));
  let productionPredictions: BacktestPrediction[] = [];
  const reports = variants.map((variant, index) => {
    const predictions = predictTargets(lots, targets, variant);
    if (index === 0) productionPredictions = predictions;
    const targetOf = (p: BacktestPrediction) => targetByKey.get(`${p.vintageKey}|${p.saleKey}`)!;
    return {
      id: variant.id,
      label: variant.label,
      segments: segments.map((segment) => ({
        id: segment.id,
        label: segment.label,
        ...backtestMetrics(predictions.filter((p) => segment.test(targetOf(p))), minMeasurable),
      })),
      byConfidence: LEVELS.map((level) => ({
        level,
        ...backtestMetrics(predictions.filter((p) => p.absPctError !== null && p.confidenceLevel === level), minMeasurable),
      })),
      byDecision: DECISIONS.map((decision) => ({ decision, ...backtestMetrics(predictions.filter((p) => p.decision === decision), minMeasurable) })),
    };
  });
  return {
    methodVersion: BACKTEST_METHOD_VERSION,
    coteMethodVersion: COTE_METHOD_VERSION,
    dataset: options.dataset ?? {},
    minMeasurable,
    lots: lots.length,
    vintages: new Set(lots.map((lot) => lot.vintageKey)).size,
    targets: targets.length,
    variants: reports,
    predictions: productionPredictions,
  };
}

// ─── Rendu Markdown ──────────────────────────────────────────────────────────

const pct = (value: number | null) => (value === null ? '—' : `${decimal(value * 100, 1)} %`);
const LEVEL_LABEL = { faible: 'faible', moyen: 'moyenne', eleve: 'élevée' } as const;
const DECISION_LABEL: Record<CoteDecision, string> = { abstention: 'abstention', indicatif: 'indicative', confirmee: 'confirmée' };

function metricsCells(m: BacktestMetrics): string {
  const error = m.measurable ? pct(m.medianAbsPctError) : m.estimated ? `non mesurable (n = ${m.estimated})` : 'non mesurable (n = 0)';
  const coverage = m.measurable ? pct(m.p25p75Coverage) : '—';
  return `${m.targets} | ${m.estimated} | ${pct(m.abstentionRate)} | ${error} | ${coverage}`;
}

/**
 * Conclusions tirées des chiffres du rapport (et seulement d'eux) : seuils de
 * confiance, règle des ventes distinctes, prix in bond, déflateur.
 */
export function backtestNotes(report: BacktestReport): string[] {
  const production = report.variants[0];
  const all = (variant: BacktestVariantReport | undefined) => variant?.segments.find((s) => s.id === 'tous');
  const variant = (id: string) => report.variants.find((v) => v.id === id);
  const n = report.minMeasurable;
  const notes: string[] = [];
  const levels = production.byConfidence.map((l) => `${LEVEL_LABEL[l.level]} ${l.estimated}`).join(', ');
  notes.push(
    production.byConfidence.every((l) => l.measurable)
      ? `Seuils de confiance : chaque niveau compte au moins ${n} estimations (${levels}) ; comparer les erreurs par niveau avant de modifier 70 / 45.`
      : `Seuils de confiance 70 / 45 conservés : estimations par niveau (${levels}) sous le seuil de ${n}, aucune différence d'erreur n'est mesurable entre niveaux. La table de décision garde donc ces bornes ; à recalibrer quand chaque niveau dépasse ${n} estimations.`,
  );
  const before = all(variant('avant-194'));
  const prod = all(production);
  if (before && prod) {
    notes.push(
      `Règle des ventes distinctes (#194) : ${prod.estimated} ventes estimables contre ${before.estimated} avec la règle des 3 lots ` +
        `(abstention ${pct(prod.abstentionRate)} contre ${pct(before.abstentionRate)}). ` +
        (prod.measurable && before.measurable
          ? `Erreur médiane ${pct(prod.medianAbsPctError)} contre ${pct(before.medianAbsPctError)}.`
          : `Erreur non comparable au seuil de ${n} (avant : ${before.measurable ? pct(before.medianAbsPctError) : 'non mesurable'}, après : ${prod.measurable ? pct(prod.medianAbsPctError) : 'non mesurable'}) : la règle est retenue pour sa définition (3 ventes = 3 ventes), pas pour un gain mesuré.`),
    );
  }
  const inBond = all(variant('avec-in-bond'));
  if (inBond && prod) {
    notes.push(
      `Prix in bond (transactions de bourse, hors droits et TVA, #199) : écartés de la cote, ${prod.estimated} ventes estimables contre ${inBond.estimated} en les admettant` +
        (inBond.measurable && prod.measurable
          ? `, erreur médiane ${pct(prod.medianAbsPctError)} contre ${pct(inBond.medianAbsPctError)}.`
          : ` ; écart d'erreur non mesurable au seuil de ${n}. Écartés par définition (la cote est en € TTC payés), pas pour un gain mesuré.`),
    );
  }
  const halfLives = report.variants.filter((v) => v.id.startsWith('demi-vie-')).map((v) => `${v.label.toLowerCase()} : ${all(v)!.estimated} estimées, ${all(v)!.measurable ? pct(all(v)!.medianAbsPctError) : 'non mesurable'}`);
  if (halfLives.length) notes.push(`Demi-vie : 365 j conservés (${halfLives.join(' ; ')}).`);
  const spain = production.segments.find((s) => s.id === 'espagne');
  notes.push(
    `Déflateur IPC « Vino de uva » de l'INE (CC BY 4.0) : non appliqué. ${spain ? `Aucune vente espagnole n'est estimable sans fuite (${spain.estimated} sur ${spain.targets})` : 'Aucune vente espagnole'} : un gain d'erreur ne pourrait pas être mesuré, et la série n'est pas versionnée (le backtest reste sans réseau).`,
  );
  return notes;
}

/** Rapport lisible (docs/demo/backtest-cotes.md). */
export function renderBacktestMarkdown(report: BacktestReport, notes: string[] = backtestNotes(report)): string {
  const production = report.variants[0];
  const lines = [
    '# Backtest de la cote (#70)',
    '',
    `Généré par \`npm run backtest:cotes\` (\`scripts/backtest-cotes.mjs\`, méthode \`${report.methodVersion}\`, cote \`${report.coteMethodVersion}\`). Déterministe : aucune horloge, aucun appel réseau ; deux exécutions donnent ce fichier au caractère près (vérifié par \`backend/src/market/backtest.spec.ts\`).`,
    '',
    ...Object.entries(report.dataset).map(([key, value]) => `- ${key} : ${value}`),
    '',
    '## Méthode',
    '',
    '- **Cible** : chaque vente distincte d’un vin × millésime (maison + date + vacation), prix réalisé = médiane des prix nets (€ / 75 cl, frais acheteur inclus) de ses lots. Les transactions HT ou in bond ne sont pas des cibles : la cote prédit un prix TTC payé (#199).',
    '- **Sans fuite** : la cote est recalculée par `computeCote` avec `asOf` = jour de la vente à 00:00 UTC et aucune tolérance : seules les ventes des jours précédents (36 mois au plus) servent ; la vente cible et ses lots n’entrent pas.',
    `- **Mesures** : erreur absolue médiane |médiane estimée − réalisé| / réalisé ; couverture = part des ventes dont le prix réalisé tombe dans [P25 ; P75] ; abstention = part des ventes sans cote (« données insuffisantes »). Sous ${report.minMeasurable} estimations, erreur et couverture sont « non mesurables » (seuil : \`--n-min\`).`,
    '- **Décision** : table codée `coteDecision` (`backend/src/market/cote.ts`), appliquée à la confiance mesurée de chaque estimation.',
    '',
    `Jeu : ${report.lots} lots vendus, ${report.vintages} vins × millésimes, ${report.targets} ventes cibles.`,
    '',
    '## Résultats (production)',
    '',
    '| Segment | Ventes | Estimées | Abstention | Erreur médiane | Couverture P25–P75 |',
    '| --- | ---: | ---: | ---: | ---: | ---: |',
    ...production.segments.map((s) => `| ${s.label} | ${metricsCells(s)} |`),
    '',
    '### Par niveau de confiance',
    '',
    '| Confiance | Ventes | Estimées | Abstention | Erreur médiane | Couverture P25–P75 |',
    '| --- | ---: | ---: | ---: | ---: | ---: |',
    ...production.byConfidence.map((s) => `| ${LEVEL_LABEL[s.level]} | ${metricsCells(s)} |`),
    '',
    '### Par décision',
    '',
    '| Décision | Ventes | Estimées | Abstention | Erreur médiane | Couverture P25–P75 |',
    '| --- | ---: | ---: | ---: | ---: | ---: |',
    ...production.byDecision.map((s) => `| ${DECISION_LABEL[s.decision]} | ${metricsCells(s)} |`),
    '',
    '## Sensibilité (tous les vins, puis vins espagnols)',
    '',
    '| Variante | Ventes | Estimées | Abstention | Erreur médiane | Couverture P25–P75 | Espagne : estimées | Espagne : erreur |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...report.variants.map((v) => {
      const all = v.segments.find((s) => s.id === 'tous')!;
      const es = v.segments.find((s) => s.id === 'espagne');
      const esError = !es ? '—' : es.measurable ? pct(es.medianAbsPctError) : `non mesurable (n = ${es.estimated})`;
      return `| ${v.label} | ${metricsCells(all)} | ${es ? es.estimated : '—'} | ${esError} |`;
    }),
    '',
  ];
  if (notes.length) lines.push('## Notes', '', ...notes.map((note) => `- ${note}`), '');
  const estimated = report.predictions.filter((p) => p.absPctError !== null);
  lines.push(
    `## Estimations de la variante de production (${estimated.length})`,
    '',
    '| Vin × millésime | Vente | Réalisé (€) | P25 / médiane / P75 (€) | Ventes antérieures | Confiance | Décision | Erreur | Dans P25–P75 |',
    '| --- | --- | ---: | --- | ---: | ---: | --- | ---: | :---: |',
    ...estimated.map(
      (p) =>
        `| ${p.label} | ${p.house}, ${p.day} | ${decimal(p.actual, 2)} | ${decimal(p.low!, 2)} / ${decimal(p.mid!, 2)} / ${decimal(p.high!, 2)} | ${p.priorSales} (${p.priorLots} lots) | ${p.confidenceScore} | ${DECISION_LABEL[p.decision]} | ${pct(p.absPctError)} | ${p.covered ? 'oui' : 'non'} |`,
    ),
    '',
    `Demi-vie de référence : ${RECENCY_HALF_LIFE_DAYS} jours.`,
    '',
  );
  return lines.join('\n');
}
