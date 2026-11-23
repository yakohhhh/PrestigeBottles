import { describe, expect, it } from 'vitest';
import { canonicalFromMarketObservation } from '../market-data/canonical';
import type { MarketObservation, ObservationKind } from '../market-data/contract';
import type { SummaryObservation } from '../market-data/store';
import { computeSummary } from '../market-data/summary';
import { computeCote, COTE_EXCLUDED_SOURCES, licenceExclusion, type CoteLot } from './cote';
import { computeExplainableEstimate } from './explainable-estimate';
import type { ComparableSale } from './market-source.interface';
import { MarketValuationService } from './market-valuation.service';

/**
 * #69 : la licence de l'API eBay interdit de modéliser des prix. Une
 * observation eBay (annonce ou vente Marketplace Insights) n'entre dans
 * AUCUNE cote — cave, synthèse de marché, fiche marché —, ni dans la
 * tendance ou la liquidité. Les ventes de la plateforme restent admises.
 */

const NOW = new Date('2026-11-01T12:00:00Z');
const day = (daysAgo: number) => new Date(Date.parse('2026-11-01T00:00:00Z') - daysAgo * 86_400_000).toISOString();

interface Row {
  id: string;
  sourceId: string;
  kind: ObservationKind;
  price: number;
  daysAgo: number;
  venue: string | null;
}

/** Trois ventes eBay « parfaites » (trois annonces, trois jours) et deux ventes d'enchères. */
const EBAY_SALES: Row[] = [
  { id: 'e1', sourceId: 'ebay', kind: 'vente_marketplace', price: 5000, daysAgo: 5, venue: 'eBay (EBAY_US)' },
  { id: 'e2', sourceId: 'ebay', kind: 'vente_marketplace', price: 5100, daysAgo: 15, venue: 'eBay (EBAY_FR)' },
  { id: 'e3', sourceId: 'ebay', kind: 'vente_marketplace', price: 5200, daysAgo: 25, venue: 'eBay (EBAY_GB)' },
  { id: 'e4', sourceId: 'ebay', kind: 'annonce_marketplace', price: 4900, daysAgo: 1, venue: 'eBay (EBAY_FR)' },
];
const AUCTIONS: Row[] = [
  { id: 'a1', sourceId: 'faits-publics', kind: 'enchere_frais_inclus', price: 1000, daysAgo: 40, venue: "Sotheby's Hong Kong" },
  { id: 'a2', sourceId: 'faits-publics', kind: 'enchere_frais_inclus', price: 1100, daysAgo: 80, venue: "Christie's Londres" },
];

function summaryObservation(row: Row): SummaryObservation {
  return {
    id: row.id,
    wineVintageId: 'v',
    sourceId: row.sourceId,
    kind: row.kind,
    priceEur: row.price,
    priceEur75cl: row.price,
    format: 'bouteille',
    observedAt: day(row.daysAgo),
    venue: row.venue,
    provenance: null,
    externalRef: row.id,
    includesBuyerPremium: row.kind === 'enchere_frais_inclus' ? true : null,
    buyerPremiumPct: null,
    stat: null,
    saleName: null,
    country: null,
    currency: 'EUR',
  };
}

function marketObservation(row: Row): MarketObservation {
  return {
    id: row.id,
    sourceId: row.sourceId,
    sourceName: row.sourceId,
    kind: row.kind,
    rawName: 'Petrus 2015',
    price: row.price,
    currency: 'EUR',
    priceEur: row.price,
    priceEur75cl: row.price,
    includesBuyerPremium: row.kind === 'enchere_frais_inclus' ? true : null,
    buyerPremiumPct: null,
    format: 'bouteille',
    lotQuantity: 1,
    observedAt: day(row.daysAgo),
    country: null,
    venue: row.venue,
    saleName: null,
    lotNumber: null,
    url: null,
    provenance: null,
    taxCountry: null,
    priceTaxBasis: 'inconnu',
    includesExcise: null,
  };
}

function comparable(row: Row): ComparableSale {
  return {
    source: row.sourceId === 'ebay' ? 'eBay (annonces & ventes)' : 'Faits publics',
    sourceId: row.sourceId,
    kind: row.kind,
    wine: 'petrus',
    millesime: '2015',
    priceEur: row.price,
    saleDate: day(row.daysAgo).slice(0, 10),
    format: 'bouteille',
    reference: row.id,
    ...(row.venue ? { venue: row.venue } : {}),
  };
}

describe('eBay exclu de toute cote (#69, licence de l’API eBay)', () => {
  it('motif d’exclusion : source `ebay`, ou lieu eBay rapporté par une autre source', () => {
    expect(Object.keys(COTE_EXCLUDED_SOURCES)).toEqual(['ebay']);
    expect(licenceExclusion({ sourceId: 'ebay', venue: null })).toMatch(/licence de l'API eBay/);
    expect(licenceExclusion({ sourceId: 'import-admin', venue: 'eBay (EBAY_DE)' })).toMatch(/licence/);
    expect(licenceExclusion({ sourceId: 'prestige-bottles', venue: 'Prestige Bottles' })).toBeNull();
  });

  it('calcul unique : trois ventes eBay distinctes ne font pas une cote, et ne déplacent pas une cote existante', () => {
    const asLot = (row: Row): CoteLot => ({ ...summaryObservationLot(row) });
    const onlyEbay = computeCote(EBAY_SALES.map(asLot), { asOf: NOW });
    expect(onlyEbay).toMatchObject({ basis: 'donnees-insuffisantes', mid: null, lotsCount: 0, excluded: { licence: 4 } });
    expect(onlyEbay.insufficientReason).toContain("licence de l'API eBay");

    const withAuction = computeCote([...EBAY_SALES, ...AUCTIONS, { ...AUCTIONS[0], id: 'a3', daysAgo: 120, venue: 'Acker Hong Kong' }].map(asLot), { asOf: NOW });
    expect(withAuction).toMatchObject({ basis: 'ventes-conclues', lotsCount: 3, salesCount: 3, excluded: { licence: 4 } });
    expect(withAuction.comparables.every((c) => c.sourceId !== 'ebay')).toBe(true);
    expect(withAuction.high).toBeLessThan(2000);
  });

  it('synthèse de marché : ni cote, ni tendance, ni liquidité depuis eBay ; la dernière vente reste affichée', () => {
    const { summary, valuation } = computeSummary('v', [...EBAY_SALES, ...AUCTIONS].map(summaryObservation), NOW);
    expect(summary).toMatchObject({ basis: 'donnees-insuffisantes', estimate_mid: null, comparables_count: 2, trend_12m_pct: null, listings_count: 1 });
    expect(summary.insufficient_reason).toContain("licence de l'API eBay");
    expect(valuation.sources).toEqual(['faits-publics']);
    expect(summary.last_sale_venue).toBe('eBay (EBAY_US)');
    // Seules des ventes eBay : liquidité inconnue (null), pas calculée sur eBay.
    expect(computeSummary('v', EBAY_SALES.map(summaryObservation), NOW).summary).toMatchObject({ basis: 'donnees-insuffisantes', liquidity_score: null, comparables_count: 0 });
  });

  it('fiche marché (estimation explicable) : jamais une cote depuis eBay', () => {
    const estimate = computeExplainableEstimate(
      EBAY_SALES.map((row) => ({ ...canonicalFromMarketObservation(marketObservation(row), '2015'), id: row.id })),
      { now: NOW },
    );
    expect(estimate.basis).not.toBe('ventes-conclues');
    expect(estimate.mid).toBeNull();
    expect(estimate.salesCount).toBe(0);
  });

  it('cave : un comparable eBay n’entre pas dans la valorisation ; une vente de la plateforme, si', async () => {
    const ebayOnly = new MarketValuationService([{ name: 'test', findComparables: async () => EBAY_SALES.map(comparable) }]);
    const valuation = await ebayOnly.estimate({ nom: 'Petrus', millesime: '2015' }, { asOf: NOW });
    expect(valuation).toMatchObject({ basis: 'donnees-insuffisantes', estimatedMid: null, comparablesUsed: [] });

    const platform: Row[] = [0, 1, 2].map((i) => ({ id: `p${i}`, sourceId: 'prestige-bottles', kind: 'vente_plateforme', price: 1000 + i * 10, daysAgo: 10 + i * 7, venue: 'Prestige Bottles' }));
    const mixed = new MarketValuationService([{ name: 'test', findComparables: async () => [...EBAY_SALES, ...platform].map(comparable) }]);
    const quoted = await mixed.estimate({ nom: 'Petrus', millesime: '2015' }, { asOf: NOW });
    expect(quoted).toMatchObject({ basis: 'ventes-comparables', estimatedMid: 1010, stats: { comparablesCount: 3, lotsCount: 3 } });
    expect(quoted.comparablesUsed.map((c) => c.reference)).toEqual(['p0', 'p1', 'p2']);
  });
});

function summaryObservationLot(row: Row): CoteLot {
  return {
    id: row.id,
    sourceId: row.sourceId,
    kind: row.kind,
    priceEur75cl: row.price,
    observedAt: day(row.daysAgo),
    format: 'bouteille',
    venue: row.venue,
    saleName: null,
    country: null,
    currency: 'EUR',
    reference: row.id,
  };
}
