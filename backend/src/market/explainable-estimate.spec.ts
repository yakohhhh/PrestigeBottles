import { describe, expect, it } from 'vitest';
import type { ObservationNature } from '../market-data/canonical';
import {
  computeExplainableEstimate,
  explainableConfidence,
  formatEuro,
  type EstimateInput,
} from './explainable-estimate';

const NOW = new Date('2026-10-19T00:00:00Z');

function daysAgo(days: number): string {
  return new Date(NOW.getTime() - days * 86_400_000).toISOString();
}

function o(nature: ObservationNature, price: number, ageDays: number, overrides: Partial<EstimateInput> = {}): EstimateInput {
  return {
    sourceId: nature === 'vente-conclue' ? 'sothebys' : 'open-prices',
    nature,
    netComparableEur75cl: price,
    observedAt: daysAgo(ageDays),
    format: 'bouteille',
    venue: `lieu-${price}`,
    buyerPremium: { status: nature === 'vente-conclue' ? 'inclus' : 'sans-objet', pct: null },
    ...overrides,
  };
}

describe('estimation explicable — base', () => {
  it('≥ 3 ventes conclues : une cote, P25 / médiane / P75 pondérés', () => {
    const estimate = computeExplainableEstimate(
      [o('vente-conclue', 900, 10), o('vente-conclue', 1000, 20, { sourceId: 'christies' }), o('vente-conclue', 1100, 30), o('prix-de-detail', 2000, 5)],
      { now: NOW },
    );
    expect(estimate).toMatchObject({
      basis: 'ventes-conclues',
      low: 900,
      mid: 1000,
      high: 1100,
      observationsCount: 3,
      sourcesCount: 2,
      venuesCount: 3,
      dateRange: { from: daysAgo(30).slice(0, 10), to: daysAgo(10).slice(0, 10) },
      updatedAt: daysAgo(10).slice(0, 10),
      computedAt: NOW.toISOString(),
      salesCount: 3,
      methodVersion: 'explicable-v2',
    });
    // Le prix de détail n'entre pas dans une cote.
    expect(estimate.explanation.join('\n')).toContain('Base : 3 ventes distinctes (minimum 3) et 3 lots (minimum 3)');
    expect(estimate.explanation.join('\n')).toContain('Fourchette = quantiles pondérés P25 / médiane / P75 : 900,00 € / 1 000,00 € / 1 100,00 €');
  });

  it('moins de 3 ventes, ≥ 2 prix de détail : repère « prix de détail », jamais présenté comme une revente', () => {
    const estimate = computeExplainableEstimate([o('vente-conclue', 900, 10), o('prix-de-detail', 80, 30), o('prix-de-detail', 90, 60)], { now: NOW });
    expect(estimate).toMatchObject({ basis: 'prix-de-detail', low: 80, mid: 80, high: 90, observationsCount: 2, sourcesCount: 1 });
    expect(estimate.explanation.join('\n')).toContain("Un prix de détail n'est pas une valeur de revente");
  });

  it('sinon données insuffisantes : aucun chiffre, motif explicite', () => {
    const estimate = computeExplainableEstimate([o('vente-conclue', 900, 10), o('prix-de-detail', 80, 30)], { now: NOW });
    expect(estimate).toMatchObject({ basis: 'donnees-insuffisantes', low: null, mid: null, high: null, observationsCount: 2 });
    expect(estimate.explanation.join('\n')).toContain('Données insuffisantes : 1 vente distincte (1 lot, minimum 3 ventes distinctes) et 1 prix de détail (minimum 2)');
    expect(estimate.confidence.score).toBeLessThanOrEqual(20);
    expect(computeExplainableEstimate([], { now: NOW })).toMatchObject({ basis: 'donnees-insuffisantes', dateRange: null, updatedAt: null, observationsCount: 0 });
  });

  it('écarte offres, annonces, prix inconnus et observations de plus de 3 ans', () => {
    const estimate = computeExplainableEstimate(
      [
        o('prix-de-detail', 80, 10),
        o('prix-de-detail', 85, 20),
        o('prix-de-detail', 500, 4 * 365),
        o('annonce', 300, 1),
        o('offre', 250, 1),
        o('prix-de-detail', 0, 1, { netComparableEur75cl: null }),
      ],
      { now: NOW },
    );
    expect(estimate).toMatchObject({ basis: 'prix-de-detail', observationsCount: 2, high: 85 });
    const text = estimate.explanation.join('\n');
    expect(text).toContain('Prix de détail écartés : 1 sans prix comparable, 1 de plus de 90 jours, 365 pour open-prices.');
    expect(text).toContain('2 offres ou annonces ignorées');
  });

  it('pondère par récence (demi-vie 365 j) et par format', () => {
    // Deux prix de détail : le plus récent pèse 1, celui d'il y a un an 0,5 ; la médiane pondérée est le récent.
    const estimate = computeExplainableEstimate([o('prix-de-detail', 100, 365), o('prix-de-detail', 60, 0)], { now: NOW });
    expect(estimate.mid).toBe(60);
    expect(estimate.explanation.join('\n')).toContain('(poids 1,000)');
    expect(estimate.explanation.join('\n')).toContain('(poids 0,500)');
    const magnum = computeExplainableEstimate([o('prix-de-detail', 100, 0, { format: 'magnum' }), o('prix-de-detail', 60, 0)], { now: NOW });
    expect(magnum.explanation.join('\n')).toContain('(poids 0,700)');
  });
});

describe('estimation explicable — confiance', () => {
  it('élevée : nombreuses ventes récentes, sources et lieux multiples, prix serrés', () => {
    const sales = Array.from({ length: 10 }, (_, i) =>
      o('vente-conclue', 1000 + i * 5, 20 + i, { sourceId: ['sothebys', 'christies', 'idealwine'][i % 3], venue: `salle-${i % 5}` }),
    );
    const estimate = computeExplainableEstimate(sales, { now: NOW });
    expect(estimate.basis).toBe('ventes-conclues');
    expect(estimate.confidence).toMatchObject({ score: 100, level: 'eleve' });
  });

  it('moyenne : 3 ventes de 2 sources, 6 mois', () => {
    const sales = [
      o('vente-conclue', 950, 150),
      o('vente-conclue', 1000, 160, { sourceId: 'christies' }),
      o('vente-conclue', 1100, 170),
    ];
    const estimate = computeExplainableEstimate(sales, { now: NOW });
    // 16 (volume) + 10 + 6 (2 sources, 3 lieux) + 15 (fraîcheur) + 10 (dispersion 15 %) + 10 (ventes) = 67
    expect(estimate.confidence).toMatchObject({ score: 67, level: 'moyen' });
  });

  it('faible : prix répétés d’un seul magasin ; plafond de 60 pour le prix de détail', () => {
    const sameShop = [0, 10, 20].map((age) => o('prix-de-detail', 65.42, 200 + age, { venue: 'Super U Lyon' }));
    const weak = computeExplainableEstimate(sameShop, { now: NOW });
    expect(weak.confidence.level).toBe('faible');
    expect(weak.confidence.reasons.join('\n')).toContain('non significative, un seul lieu de relevé');

    const strongRetail = Array.from({ length: 12 }, (_, i) => o('prix-de-detail', 80 + (i % 3), 5 + i, { venue: `magasin-${i}` }));
    const capped = computeExplainableEstimate(strongRetail, { now: NOW });
    expect(capped.confidence).toMatchObject({ score: 60, level: 'moyen' });
    expect(capped.confidence.reasons.join('\n')).toContain("Plafond 60/100 : un prix de détail n'est jamais une cote");
  });

  it('pénalise les prix marteau sans frais acheteur connus', () => {
    const base = { basis: 'ventes-conclues' as const, count: 3, sources: 1, venues: 1, medianAgeDays: 30, dispersion: 0.1 };
    expect(explainableConfidence({ ...base, unknownPremiums: 0 }).score - explainableConfidence({ ...base, unknownPremiums: 2 }).score).toBe(5);
  });
});

describe('estimation explicable — déterminisme', () => {
  it('mêmes observations (dans n’importe quel ordre) + même date ⇒ résultat identique', () => {
    const list = [o('vente-conclue', 900, 10), o('vente-conclue', 1000, 200), o('vente-conclue', 1100, 400), o('vente-conclue', 1050, 30, { format: 'magnum' })];
    const first = computeExplainableEstimate(list, { now: NOW });
    const second = computeExplainableEstimate([...list].reverse(), { now: NOW });
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
  });

  it('formate les euros sans dépendre de la locale', () => {
    expect(formatEuro(1234.5)).toBe('1 234,50 €');
    expect(formatEuro(65.42)).toBe('65,42 €');
    expect(formatEuro(1_000_000)).toBe('1 000 000,00 €');
  });
});
