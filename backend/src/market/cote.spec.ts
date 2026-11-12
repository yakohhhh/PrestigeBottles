import { describe, expect, it } from 'vitest';
import { REALIZED_KINDS } from '../market-data/contract';
import {
  computeCote,
  COTE_KINDS,
  COTE_MIN_DISTINCT_SALES,
  COTE_MIN_LOTS,
  countDistinctSales,
  distinctSales,
  houseOf,
  marketConfidence,
  meetsCoteRule,
  netPriceEur75cl,
  saleKeyOf,
  vacationOf,
  type CoteLot,
} from './cote';

const AS_OF = new Date('2026-11-01T12:00:00Z');
let seq = 0;

function day(daysAgo: number): string {
  return new Date(Date.parse('2026-11-01T00:00:00Z') - daysAgo * 86_400_000).toISOString().slice(0, 10);
}

function lot(price: number, daysAgo: number, overrides: Partial<CoteLot> = {}): CoteLot {
  seq += 1;
  return {
    id: `l${String(seq).padStart(4, '0')}`,
    sourceId: 'faits-publics',
    kind: 'enchere_frais_inclus',
    priceEur75cl: price,
    observedAt: `${day(daysAgo)}T00:00:00.000Z`,
    format: 'bouteille',
    venue: "Sotheby's Hong Kong",
    saleName: 'Finest and Rarest Wines',
    country: 'HK',
    currency: 'HKD',
    reference: null,
    ...overrides,
  };
}

describe('cote — règle des ventes distinctes (#194)', () => {
  it('3 lots d’une seule vente : « données insuffisantes », aucun chiffre', () => {
    const cote = computeCote([lot(1000, 30), lot(1100, 30), lot(1200, 30)], { asOf: AS_OF });
    expect(cote).toMatchObject({ basis: 'donnees-insuffisantes', low: null, mid: null, high: null, lotsCount: 3, salesCount: 1, housesCount: 1 });
    expect(cote.insufficientReason).toBe(
      "Données insuffisantes : 3 lots vendus d'une seule vente (minimum 3 lots et 3 ventes distinctes sur 3 ans). Aucune cote n'est estimée.",
    );
    expect(cote.explanation.join('\n')).toContain('Données insuffisantes');
    expect(cote.confidence.score).toBeLessThanOrEqual(20);
    expect(cote.comparables.map((c) => c.lotsInSale)).toEqual([3, 3, 3]);
  });

  it('règle : au moins 3 lots ET 3 ventes distinctes', () => {
    expect([COTE_MIN_LOTS, COTE_MIN_DISTINCT_SALES]).toEqual([3, 3]);
    expect(meetsCoteRule(3, 3)).toBe(true);
    expect(meetsCoteRule(5, 2)).toBe(false);
    expect(meetsCoteRule(2, 2, { minDistinctSales: 2 })).toBe(false);
    expect(meetsCoteRule(3, 1, { minDistinctSales: 1 })).toBe(true);
    // Deux ventes de 3 lots : 6 lots, toujours pas de cote.
    const twoSales = computeCote([lot(900, 10), lot(950, 10), lot(1000, 10), lot(1000, 200, { saleName: 'Autre vente' }), lot(1050, 200, { saleName: 'Autre vente' }), lot(1100, 200, { saleName: 'Autre vente' })], { asOf: AS_OF });
    expect(twoSales).toMatchObject({ basis: 'donnees-insuffisantes', lotsCount: 6, salesCount: 2 });
    expect(computeCote(twoSales.comparables.map((c) => ({ ...lot(c.priceEur75cl, 0), observedAt: c.day, saleName: c.saleName })), { asOf: AS_OF, minDistinctSales: 2 }).basis).toBe('ventes-conclues');
  });

  it('3 ventes distinctes : une cote, chaque vente pèse 1 (ses lots se partagent le poids)', () => {
    // Vente A (5 lots à 100) ne doit pas écraser les ventes B (200) et C (210) : la médiane par vente est 200.
    const lots = [
      ...[1, 2, 3, 4, 5].map(() => lot(100, 10, { saleName: 'Vente A' })),
      lot(200, 10, { venue: "Christie's Hong Kong", saleName: 'Vente B' }),
      lot(210, 10, { venue: 'Acker Hong Kong', saleName: 'Vente C' }),
    ];
    const bySale = computeCote(lots, { asOf: AS_OF });
    expect(bySale).toMatchObject({ basis: 'ventes-conclues', lotsCount: 7, salesCount: 3, housesCount: 3, mid: 200 });
    const weights = bySale.comparables.filter((c) => c.saleName === 'Vente A').map((c) => c.weight);
    expect(weights.every((w) => Math.abs(w - weights[0]) < 1e-9)).toBe(true);
    expect(weights.reduce((s, w) => s + w, 0)).toBeCloseTo(bySale.comparables.find((c) => c.saleName === 'Vente B')!.weight, 5);
    // Règle d'avant (un lot = un poids) : les 5 lots de la vente A faisaient la médiane.
    expect(computeCote(lots, { asOf: AS_OF, weighting: 'lot' }).mid).toBe(100);
  });

  it('table libellé → maison et vacation normalisée', () => {
    expect(houseOf('Millon – Salle VV, 3 rue Rossini, Paris 9e')).toBe('Millon');
    expect(houseOf('Millon – Les Salons du Trocadéro, 5 avenue d\'Eylau, Paris 16e')).toBe('Millon');
    expect(houseOf('Acker, Delaware (live online)')).toBe('Acker');
    expect(houseOf("Waddington's, Toronto (vente en ligne)")).toBe("Waddington's");
    expect(houseOf('Hôtel des Ventes de Lyon – Bérard-Jeanroy-Rousselot, annexe de Corbas (L\'Annexe de Corbas)')).toBe('Hôtel des Ventes de Lyon');
    expect(houseOf('Hôtel des Ventes Bordeaux Quinconces (HDV Quinconces), Bordeaux')).toBe('Hôtel des Ventes Bordeaux Quinconces');
    expect(houseOf('Strauss & Co (vente en ligne, Afrique du Sud)')).toBe('Strauss & Co');
    expect(houseOf('eBay (EBAY_FR)')).toBe('eBay');
    expect(houseOf('Maison Inconnue, Lyon')).toBe('Maison Inconnue');
    expect(houseOf(null, 'liv-ex')).toBe('liv-ex');
    expect(vacationOf('Fine Wine (Online Auction, May 26 – June 03, 2025)')).toBe(vacationOf('Fine Wine (Online Auction, closing June 03, 2025)'));
    expect(vacationOf('KIPLING #15 Prelude')).not.toBe(vacationOf('KIPLING #16 Heartbeat'));
  });

  it('clé de vente : enchère (maison + jour + vacation), bourse (place + jour), plateforme (annonce)', () => {
    expect(saleKeyOf(lot(1, 0, { observedAt: '2026-03-28T00:00:00Z', venue: 'Acker, New York', saleName: 'Acker La Paulée Auction 2026' }))).toBe(
      'enchere:acker:2026-03-28:acker-la-paulee-auction-2026',
    );
    expect(saleKeyOf(lot(1, 0, { kind: 'transaction_bourse', venue: 'Liv-ex', observedAt: '2026-03-28', saleName: null }))).toBe('bourse:liv-ex:2026-03-28');
    expect(saleKeyOf(lot(1, 0, { kind: 'vente_plateforme', venue: 'Prestige Bottles', observedAt: '2026-03-28', reference: 'annonce-42' }))).toBe(
      'plateforme:prestige-bottles:2026-03-28:annonce-42',
    );
    // Deux transactions de bourse le même jour : un seul prix de marché.
    expect(countDistinctSales([lot(1, 5, { kind: 'transaction_bourse', venue: 'Liv-ex' }), lot(2, 5, { kind: 'transaction_bourse', venue: 'Liv-ex' })])).toBe(1);
    // Deux bouteilles vendues par deux annonces le même jour : deux ventes.
    expect(countDistinctSales([lot(1, 5, { kind: 'vente_plateforme', venue: 'Prestige Bottles', reference: 'a' }), lot(2, 5, { kind: 'vente_plateforme', venue: 'Prestige Bottles', reference: 'b' })])).toBe(2);
  });

  it('une enchère sans nom de vacation rejoint la vacation nommée de la même maison le même jour', () => {
    const lots = [lot(1, 5, { saleName: 'Vente du soir' }), lot(2, 5, { saleName: null }), lot(3, 5, { saleName: null, venue: "Sotheby's Hong Kong (Mandarin Oriental)" })];
    expect(countDistinctSales(lots)).toBe(1);
    expect(distinctSales(lots)).toMatchObject([{ house: "Sotheby's", saleName: 'Vente du soir' }]);
    // Sans aucune vacation nommée : une vente par maison et par jour.
    expect(countDistinctSales([lot(1, 5, { saleName: null }), lot(2, 5, { saleName: null })])).toBe(1);
  });

  it('garde maison, pays et devise dans les comparables', () => {
    const cote = computeCote([lot(100, 10), lot(110, 20, { venue: 'Zachys, The Pool (New York)', country: 'US', currency: 'USD', saleName: 'Z' }), lot(120, 30, { venue: 'Millon – Salle VV', country: 'FR', currency: 'EUR', saleName: 'M' })], { asOf: AS_OF });
    expect(cote.comparables.map((c) => [c.house, c.country, c.currency])).toEqual([
      ["Sotheby's", 'HK', 'HKD'],
      ['Zachys', 'US', 'USD'],
      ['Millon', 'FR', 'EUR'],
    ]);
    expect(cote).toMatchObject({ countries: ['FR', 'HK', 'US'], currencies: ['EUR', 'HKD', 'USD'] });
  });
});

describe('cote — date d’estimation (asOf)', () => {
  it('écarte les ventes postérieures à asOf, celles de plus de 36 mois et les natures qui ne sont pas des ventes', () => {
    const lots = [
      lot(100, 10, { saleName: 'A' }),
      lot(110, 20, { saleName: 'B' }),
      lot(120, 30, { saleName: 'C' }),
      lot(5000, -30, { saleName: 'Futur' }),
      lot(5000, 4 * 365, { saleName: 'Ancienne' }),
      lot(5000, 1, { kind: 'prix_marchand', venue: 'Systembolaget' }),
      lot(5000, 1, { kind: 'annonce_marketplace', venue: 'eBay (EBAY_FR)' }),
      lot(0, 1, { priceEur75cl: null }),
    ];
    const cote = computeCote(lots, { asOf: AS_OF });
    expect(cote).toMatchObject({ basis: 'ventes-conclues', lotsCount: 3, salesCount: 3, mid: 110, excluded: { notRealized: 1, licence: 1, withoutPrice: 1, tooOld: 1, future: 1 } });
    // Rejeu sans fuite : à la date d'une vente, ses propres lots ne comptent pas (tolérance 0).
    const replay = computeCote(lots, { asOf: `${day(20)}T00:00:00.000Z`, futureToleranceDays: 0 });
    expect(replay.comparables.map((c) => c.saleName)).toEqual(['C']);
  });

  it('déterministe : même lots dans n’importe quel ordre + même asOf ⇒ même résultat', () => {
    const lots = [lot(900, 10, { saleName: 'A' }), lot(1000, 200, { saleName: 'B' }), lot(1100, 400, { saleName: 'C' }), lot(1050, 30, { saleName: 'D', format: 'magnum' })];
    const first = computeCote(lots, { asOf: AS_OF });
    expect(JSON.stringify(computeCote([...lots].reverse(), { asOf: AS_OF }))).toBe(JSON.stringify(first));
    expect(first.asOf).toBe(AS_OF.toISOString());
    expect(() => computeCote(lots, { asOf: 'pas une date' })).toThrow(/asOf/);
  });
});

describe('cote — prix et confiance', () => {
  it('prix net : marteau + taux connu majoré, frais inclus inchangé', () => {
    expect(netPriceEur75cl({ kind: 'enchere_marteau', priceEur75cl: 1000, buyerPremiumPct: 25 })).toBe(1250);
    expect(netPriceEur75cl({ kind: 'enchere_marteau', priceEur75cl: 1000, includesBuyerPremium: true, buyerPremiumPct: 25 })).toBe(1000);
    expect(netPriceEur75cl({ kind: 'enchere_frais_inclus', priceEur75cl: 1000, buyerPremiumPct: 25 })).toBe(1000);
    expect(netPriceEur75cl({ kind: 'transaction_bourse', priceEur75cl: 880, buyerPremiumPct: 25 })).toBe(880);
  });

  it('le barème compte des ventes distinctes et des maisons, pas des lots', () => {
    const many = computeCote([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => lot(1000 + i, 5)), { asOf: AS_OF });
    expect(many.confidence.reasons[0]).toBe('Volume : 1 vente distincte retenue (+4/30)');
    const base = { basis: 'ventes-conclues' as const, count: 3, sources: 1, venues: 1, medianAgeDays: 30, dispersion: 0.1 };
    expect(marketConfidence({ ...base, unknownPremiums: 0 }).score - marketConfidence({ ...base, unknownPremiums: 2 }).score).toBe(5);
    expect(marketConfidence({ ...base, unknownPremiums: 0 }).reasons.join('\n')).toContain('une seule maison');
  });

  it('natures de la cote = REALIZED_KINDS du contrat', () => {
    expect([...COTE_KINDS]).toEqual([...REALIZED_KINDS]);
  });
});
