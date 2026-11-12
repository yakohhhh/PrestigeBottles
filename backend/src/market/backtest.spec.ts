import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { backtestMetrics, backtestTargets, predictTargets, renderBacktestMarkdown, runCoteBacktest, type BacktestLot, type BacktestPrediction } from './backtest';
import { loadFaitsPublicsLots, snapshotFetch, type FxSeriesSnapshot } from './backtest-data';
import { computeCote, coteDecision, DECISION_THRESHOLDS } from './cote';

const ROOT = join(__dirname, '../../..');
const DEMO = join(ROOT, 'docs/demo');

let seq = 0;
function lot(price: number, day: string, overrides: Partial<BacktestLot> = {}): BacktestLot {
  seq += 1;
  return {
    id: `l${String(seq).padStart(4, '0')}`,
    sourceId: 'faits-publics',
    kind: 'enchere_frais_inclus',
    priceEur75cl: price,
    observedAt: `${day}T00:00:00.000Z`,
    format: 'bouteille',
    venue: `Maison ${day}`,
    saleName: null,
    country: null,
    currency: 'EUR',
    reference: null,
    vintageKey: 'Petrus 2015',
    label: 'Petrus 2015',
    wineCountry: 'FR',
    wineType: 'vin_rouge',
    region: 'bordeaux',
    ...overrides,
  };
}

describe('backtest — sans fuite', () => {
  it('une vente est estimée avec les seules ventes des jours précédents', () => {
    const lots = [
      lot(1000, '2025-01-10'),
      lot(1010, '2025-02-10'),
      lot(990, '2025-03-10'),
      // La vente cible (deux lots le même jour) et une vente postérieure à prix extrême.
      lot(1200, '2025-04-10', { venue: 'Cible' }),
      lot(1300, '2025-04-10', { venue: 'Cible' }),
      lot(99_999, '2025-05-10'),
    ];
    const targets = backtestTargets(lots);
    expect(targets.map((t) => [t.day, t.lots, t.actual])).toEqual([
      ['2025-01-10', 1, 1000],
      ['2025-02-10', 1, 1010],
      ['2025-03-10', 1, 990],
      ['2025-04-10', 2, 1250],
      ['2025-05-10', 1, 99_999],
    ]);
    const predictions = predictTargets(lots, targets, { id: 'p', label: 'p' });
    const target = predictions.find((p) => p.day === '2025-04-10')!;
    expect(target).toMatchObject({ basis: 'ventes-conclues', priorSales: 3, priorLots: 3, mid: 1000, actual: 1250, absPctError: 0.2, covered: false });
    // Rien ne fuit : la vente du 10/05 (99 999 €) et les lots du 10/04 n'entrent pas.
    expect(target.high).toBeLessThanOrEqual(1010);
    expect(predictions.filter((p) => p.day < '2025-04-10').every((p) => p.basis === 'donnees-insuffisantes')).toBe(true);
    // Même cible, même résultat que le calcul unique appelé à la main.
    const manual = computeCote(lots.filter((l) => l.observedAt < '2025-04-10'), { asOf: '2025-04-10T00:00:00Z', futureToleranceDays: 0 });
    expect([target.low, target.mid, target.high]).toEqual([manual.low, manual.mid, manual.high]);
  });
});

describe('backtest — mesures', () => {
  const p = (absPctError: number | null, covered: boolean | null): BacktestPrediction => ({
    saleKey: 's',
    vintageKey: 'v',
    label: 'v',
    day: '2025-01-01',
    house: 'h',
    actual: 100,
    basis: absPctError === null ? 'donnees-insuffisantes' : 'ventes-conclues',
    low: null,
    mid: null,
    high: null,
    priorLots: 0,
    priorSales: 0,
    confidenceScore: 0,
    confidenceLevel: 'faible',
    decision: absPctError === null ? 'abstention' : 'indicatif',
    absPctError,
    covered,
  });

  it('erreur médiane, couverture P25–P75, abstention ; « non mesurable » sous le seuil', () => {
    const list = [p(0.1, true), p(0.2, false), p(0.3, true), p(null, null)];
    expect(backtestMetrics(list, 3)).toEqual({ targets: 4, estimated: 3, abstentionRate: 0.25, measurable: true, medianAbsPctError: 0.2, p25p75Coverage: 0.6667 });
    expect(backtestMetrics(list, 20)).toEqual({ targets: 4, estimated: 3, abstentionRate: 0.25, measurable: false, medianAbsPctError: null, p25p75Coverage: null });
    expect(backtestMetrics([], 20)).toMatchObject({ targets: 0, estimated: 0, abstentionRate: null, measurable: false });
  });

  it('déterministe : ordre des lots indifférent, rapport identique au caractère près', () => {
    const lots = ['2025-01-10', '2025-02-10', '2025-03-10', '2025-04-10', '2025-05-10', '2025-06-10'].map((day, i) => lot(1000 + i * 15, day));
    const first = runCoteBacktest(lots, { minMeasurable: 1 });
    const second = runCoteBacktest([...lots].reverse(), { minMeasurable: 1 });
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    expect(renderBacktestMarkdown(second)).toBe(renderBacktestMarkdown(first));
    expect(first.variants.map((v) => v.id)).toEqual(['production', 'avant-194', 'ventes-2', 'avec-in-bond', 'demi-vie-180', 'demi-vie-730']);
    expect(first.variants[0].segments.find((s) => s.id === 'espagne')).toMatchObject({ targets: 0, measurable: false });
  });
});

describe('table de décision (#70)', () => {
  it('abstention sans cote ; confirmée à partir de 70 ; indicative en dessous', () => {
    expect(DECISION_THRESHOLDS).toEqual({ confirmee: 70, indicatif: 45 });
    expect(coteDecision('donnees-insuffisantes', { score: 95 }).decision).toBe('abstention');
    expect(coteDecision('prix-de-detail', { score: 60 }).decision).toBe('abstention');
    expect(coteDecision('ventes-conclues', { score: 70 }).decision).toBe('confirmee');
    expect(coteDecision('ventes-conclues', { score: 69 }).decision).toBe('indicatif');
    expect(coteDecision('ventes-conclues', { score: 45 }).decision).toBe('indicatif');
    expect(coteDecision('ventes-conclues', { score: 10 })).toEqual({ decision: 'indicatif', label: 'Cote indicative : à confirmer par une expertise' });
  });

  it('la cote porte sa décision et l’explique', () => {
    const lots = ['2026-09-01', '2026-09-15', '2026-10-01'].map((day, i) => lot(1000 + i, day, { venue: `Maison ${i}`, sourceId: ['a', 'b', 'c'][i] }));
    const cote = computeCote(lots, { asOf: '2026-10-15T00:00:00Z' });
    expect(cote.decision).toBe(coteDecision(cote.basis, cote.confidence).decision);
    expect(cote.explanation.at(-1)).toMatch(/^Décision : /);
    expect(computeCote(lots.slice(0, 2), { asOf: '2026-10-15T00:00:00Z' }).decision).toBe('abstention');
  });
});

describe('rapport versionné (docs/demo/backtest-cotes.{md,json})', () => {
  it('l’instantané de change sert les plages demandées et rien d’autre', async () => {
    const snapshot: FxSeriesSnapshot = { source: 's', licence: 'l', documentation: 'd', capturedAt: '2026-01-01T00:00:00Z', requests: [], rates: { '2025-01-02': { USD: 1.1, GBP: 0.8 }, '2025-02-03': { USD: 1.2 } } };
    const fetch = snapshotFetch(snapshot);
    const body = await (await fetch('https://api.frankfurter.dev/v1/2025-01-01..2025-01-31?base=EUR&symbols=USD')).json();
    expect(body.rates).toEqual({ '2025-01-02': { USD: 1.1 } });
    expect((await fetch('https://api.frankfurter.dev/v1/latest')).status).toBe(503);
  });

  it('correspond au code, au jeu « faits publics » et à l’instantané des taux (npm run backtest:cotes)', async () => {
    const names = readdirSync(join(DEMO, 'donnees')).filter((n) => n.startsWith('taux-bce-backtest-') && n.endsWith('.json')).sort();
    const fxFile = `docs/demo/donnees/${names[names.length - 1]}`;
    const snapshot = JSON.parse(readFileSync(join(ROOT, fxFile), 'utf8')) as FxSeriesSnapshot;
    const data = await loadFaitsPublicsLots(snapshot);
    expect(data.rejected).toEqual({});
    const committed = JSON.parse(readFileSync(join(DEMO, 'backtest-cotes.json'), 'utf8'));
    const report = runCoteBacktest(data.lots, { minMeasurable: committed.minMeasurable, dataset: committed.dataset });
    // En cas d'écart : relancer `npm run backtest:cotes` et versionner le rapport.
    expect(JSON.parse(JSON.stringify(report))).toEqual(committed);
    expect(readFileSync(join(DEMO, 'backtest-cotes.md'), 'utf8')).toBe(renderBacktestMarkdown(report));
    expect(committed.dataset['Change']).toContain(fxFile);
  });
});
