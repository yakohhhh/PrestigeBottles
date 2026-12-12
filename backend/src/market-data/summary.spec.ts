import { describe, expect, it } from 'vitest';
import { MarketSummaryService } from './market-summary.service';
import type { SummaryObservation, SummaryRow } from './store';
import { computeSummary, realizedPriceEur } from './summary';
import { MemoryMarketStore } from './testing/memory-store';

const NOW = new Date('2026-10-18T00:00:00Z');
const VINTAGE = 'v-1';
let seq = 0;

function daysAgo(days: number): string {
  return new Date(NOW.getTime() - days * 86_400_000).toISOString();
}

function o(kind: SummaryObservation['kind'], price: number, days: number, extra: Partial<SummaryObservation> = {}): SummaryObservation {
  seq += 1;
  return {
    id: `o${seq}`,
    wineVintageId: VINTAGE,
    sourceId: 'sothebys',
    kind,
    priceEur: price,
    priceEur75cl: price,
    format: 'bouteille',
    observedAt: daysAgo(days),
    venue: null,
    provenance: null,
    externalRef: null,
    includesBuyerPremium: null,
    buyerPremiumPct: null,
    stat: null,
    ...extra,
  };
}

describe('synthèse de marché par millésime', () => {
  it('données insuffisantes sous 3 ventes conclues, même avec des prix marchands', () => {
    const { summary, valuation } = computeSummary(VINTAGE, [
      o('enchere_frais_inclus', 900, 30),
      o('prix_marchand', 1000, 5, { sourceId: 'wine-searcher', stat: 'avg' }),
      o('prix_marchand', 850, 5, { sourceId: 'wine-searcher', stat: 'min' }),
      o('prix_marchand', 1300, 5, { sourceId: 'wine-searcher', stat: 'max' }),
      o('annonce_marketplace', 980, 3, { sourceId: 'ebay' }),
    ], NOW);
    expect(summary).toMatchObject({
      basis: 'donnees-insuffisantes',
      estimate_mid: null,
      estimate_low: null,
      comparables_count: 1,
      retail_min_eur: 850,
      retail_avg_eur: 1000,
      retail_max_eur: 1300,
      retail_offers_count: 3,
      listings_count: 1,
      listings_min_eur: 980,
      last_sale_eur: 900,
      auction_results_12m: 1,
    });
    expect(summary.insufficient_reason).toMatch(/1 lot vendu d'une seule vente.*minimum 3 lots et 3 ventes distinctes/);
    expect(valuation.comparables_count).toBe(1);
  });

  it('estime à partir des seules ventes conclues (médiane pondérée, P25/P75)', () => {
    const observations = [
      o('enchere_frais_inclus', 900, 20),
      o('transaction_bourse', 880, 40, { sourceId: 'liv-ex' }),
      o('vente_plateforme', 940, 60, { sourceId: 'prestige-bottles' }),
      o('enchere_frais_inclus', 1960, 90, { format: 'magnum' }),
      o('prix_marchand', 5000, 2, { sourceId: 'wine-searcher' }),
    ];
    const { summary, valuation } = computeSummary(VINTAGE, observations, NOW);
    expect(summary.basis).toBe('ventes-comparables');
    expect(summary.comparables_count).toBe(4);
    expect(summary.sources_count).toBe(3);
    expect(summary.estimate_mid).toBeGreaterThanOrEqual(880);
    expect(summary.estimate_mid).toBeLessThanOrEqual(980);
    expect(summary.estimate_low!).toBeLessThanOrEqual(summary.estimate_mid!);
    expect(summary.estimate_high!).toBeGreaterThanOrEqual(summary.estimate_mid!);
    expect(valuation.sources).toEqual(['liv-ex', 'prestige-bottles', 'sothebys']);
    // Même jeu de preuves → même empreinte ; une nouvelle vente la change.
    expect(computeSummary(VINTAGE, [...observations].reverse(), NOW).valuation.evidence_hash).toBe(valuation.evidence_hash);
    expect(computeSummary(VINTAGE, [...observations, o('enchere_marteau', 900, 1)], NOW).valuation.evidence_hash).not.toBe(valuation.evidence_hash);
  });

  it('majore un prix marteau de la commission acheteur connue', () => {
    expect(realizedPriceEur(o('enchere_marteau', 1000, 10, { buyerPremiumPct: 25, includesBuyerPremium: false }))).toBe(1250);
    expect(realizedPriceEur(o('enchere_frais_inclus', 1000, 10, { buyerPremiumPct: 25 }))).toBe(1000);
  });

  it('tendance 12 mois : médianes des deux périodes, null sans données suffisantes (calcul unique, #258)', () => {
    const recent = [o('enchere_frais_inclus', 1100, 30), o('enchere_frais_inclus', 1100, 100)];
    const prior = [o('enchere_frais_inclus', 1000, 400), o('enchere_frais_inclus', 1000, 500)];
    expect(computeSummary(VINTAGE, [...recent, ...prior], NOW).summary.trend_12m_pct).toBe(10);
    expect(computeSummary(VINTAGE, [...recent, prior[0]], NOW).summary.trend_12m_pct).toBeNull();
  });

  it('liquidité : inconnue sous 3 ventes distinctes sur 36 mois, croissante avec le volume, les maisons et la fréquence (#258)', () => {
    expect(computeSummary(VINTAGE, [o('prix_marchand', 900, 5, { sourceId: 'wine-searcher', stat: 'avg' })], NOW).summary.liquidity_score).toBeNull();
    // Une vente vieille de plus de 36 mois ne rend pas un vin liquide.
    expect(computeSummary(VINTAGE, [o('enchere_frais_inclus', 900, 1200)], NOW).summary.liquidity_score).toBeNull();
    const houses = ['Christie\'s', 'Sotheby\'s', 'Bonhams', 'Artcurial'];
    // Une ou deux ventes récentes : non calculée, comme la cote (même calcul que la fiche).
    expect(computeSummary(VINTAGE, [o('enchere_frais_inclus', 900, 1)], NOW).summary.liquidity_score).toBeNull();
    expect(
      computeSummary(VINTAGE, [o('enchere_frais_inclus', 900, 1), o('enchere_frais_inclus', 900, 20, { venue: houses[1] })], NOW).summary
        .liquidity_score,
    ).toBeNull();
    const sparse = computeSummary(
      VINTAGE,
      [10, 300, 600].map((days, i) => o('enchere_frais_inclus', 900, days, { venue: houses[i] })),
      NOW,
    ).summary.liquidity_score!;
    const regular = computeSummary(
      VINTAGE,
      Array.from({ length: 24 }, (_, i) => o('enchere_frais_inclus', 900, 5 + i * 15, { venue: houses[i % 4] })),
      NOW,
    ).summary.liquidity_score;
    expect(sparse).toBeGreaterThan(0);
    expect(sparse).toBeLessThan(50);
    expect(regular).toBe(100);
  });

  it('indices : PB-ES et régions espagnoles à partir de 3 cotes seulement (#197)', async () => {
    const store = new MemoryMarketStore();
    const cote = (region: string, name: string, price: number) => {
      const wine = store.addWine({ name, producer: name, vintages: ['2015'] });
      wine.region = region;
      store.summaries.set(wine.vintages[0].id, { wine_vintage_id: wine.vintages[0].id, basis: 'ventes-comparables', estimate_mid: price } as SummaryRow);
    };
    cote('Rioja', 'La Rioja Alta Gran Reserva 904', 120);
    cote('Rioja', 'Contador', 300);
    cote('RiberaDelDuero', 'Vega Sicilia Único', 450);
    cote('Bordeaux', 'Château Margaux', 900);
    await store.refreshIndices(new Date('2026-11-17T00:00:00Z'));
    const constituents = Object.fromEntries(store.indexPoints.map((p) => [p.indexCode, p.constituents]));
    // PB-RIOJA (2 cotes), PB-RIBERADELDUERO et PB-BORDEAUX (1) attendent leur 3e cote (#252 : même seuil partout).
    expect(constituents).toEqual({ 'PB-ALL': 4, 'PB-ES': 3 });
  });

  it('écrit synthèses, historique (si ventes) et rafraîchit les indices', async () => {
    const store = new MemoryMarketStore();
    const wine = store.addWine({ name: 'Château Margaux', producer: 'Château Margaux', vintages: ['2015', '2016'] });
    const [v2015, v2016] = wine.vintages.map((v) => v.id);
    for (const [i, price] of [900, 920, 940].entries()) {
      store.observations.push({
        id: `x${i}`,
        source_id: 'sothebys',
        sync_run_id: null,
        wine_vintage_id: v2015,
        kind: 'enchere_frais_inclus',
        raw_name: 'Château Margaux 2015',
        match_confidence: 1,
        price,
        currency: 'EUR',
        fx_rate_per_eur: 1,
        price_eur: price,
        price_eur_75cl: price,
        includes_buyer_premium: true,
        buyer_premium_pct: null,
        includes_vat: null,
        format: 'bouteille',
        volume_ml: 750,
        lot_quantity: 1,
        observed_at: daysAgo(10 + i),
        country: null,
        venue: null,
        sale_name: null,
        lot_number: null,
        external_ref: null,
        url: null,
        provenance: null,
        license: 'test',
        raw: {},
        dedup_key: `k${i}`,
        excluded: false,
        ingested_at: NOW.toISOString(),
      });
    }
    const report = await new MarketSummaryService(store).recompute([v2015, v2016], { now: () => NOW });
    // Indices recalculés en mémoire : une seule cote, sous le seuil de 3 → aucun indice publié (#252).
    expect(report).toMatchObject({ recomputed: 2, valuationsRecorded: 1, indicesUpdated: 0 });
    expect(store.indexRefreshes).toBe(1);
    expect(store.indexPoints).toEqual([]);
    expect(store.summaries.get(v2015)).toMatchObject({ basis: 'ventes-comparables', estimate_mid: 920 });
    expect(store.summaries.get(v2016)).toMatchObject({ basis: 'donnees-insuffisantes', comparables_count: 0 });
    // Recalcul sans nouvelle preuve : pas de nouvelle ligne d'historique.
    await new MarketSummaryService(store).recompute([v2015], { now: () => NOW });
    expect(store.valuations).toHaveLength(1);
  });
});
