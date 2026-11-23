import { describe, expect, it } from 'vitest';
import { canonicalFromMarketObservation, toCanonical } from '../market-data/canonical';
import type { MarketObservation, ObservationKind } from '../market-data/contract';
import { FAITS_PUBLICS } from '../market-data/faits-publics.data';
import { mapObservation } from '../market-data/market-query.service';
import type { SummaryObservation } from '../market-data/store';
import { computeSummary } from '../market-data/summary';
import {
  computeCote,
  latestPerSheet,
  priceTaxBasisOf,
  productIdOf,
  retailSheetKey,
  taxRegimeLabel,
  taxRegimeOf,
  type CoteLot,
} from './cote';
import { computeExplainableEstimate } from './explainable-estimate';

/**
 * #199 : base fiscale par observation, prix HT / in bond hors des cotes,
 * fenêtre de 90 jours des prix de détail partout, une fiche de monopole =
 * lieu + numéro d'article, pays et régime de chaque repère, repères étrangers
 * signalés.
 */

const NOW = new Date('2026-11-01T12:00:00Z');
const daysAgo = (days: number) => new Date(Date.parse('2026-11-01T00:00:00Z') - days * 86_400_000).toISOString();

interface Shelf {
  id: string;
  price: number;
  days: number;
  url: string;
  venue?: string;
  country?: string;
}

/** Prix de détail relu (API) → entrée canonique de l'estimation, comme la fiche marché. */
function shelf(row: Shelf): MarketObservation {
  return mapObservation({
    id: row.id,
    source_id: 'faits-publics',
    kind: 'prix_marchand',
    raw_name: 'Pingus 2022',
    price: row.price,
    currency: 'EUR',
    price_eur: row.price,
    price_eur_75cl: row.price,
    includes_buyer_premium: null,
    buyer_premium_pct: null,
    includes_vat: true,
    format: 'bouteille',
    lot_quantity: 1,
    observed_at: daysAgo(row.days),
    country: row.country ?? 'SE',
    venue: row.venue ?? 'Systembolaget',
    sale_name: null,
    lot_number: null,
    url: row.url,
    provenance: null,
  });
}

const estimateOf = (rows: MarketObservation[]) =>
  computeExplainableEstimate(
    rows.map((row) => ({ ...canonicalFromMarketObservation(row, '2022'), id: row.id })),
    { now: NOW },
  );

describe('base fiscale d’une observation', () => {
  it('déduite de la TVA publiée et de la nature, la valeur déclarée primant', () => {
    expect(priceTaxBasisOf({ kind: 'transaction_bourse', includesVat: false })).toBe('in_bond');
    expect(priceTaxBasisOf({ kind: 'enchere_frais_inclus', includesVat: false })).toBe('ht');
    expect(priceTaxBasisOf({ kind: 'enchere_frais_inclus', includesVat: true })).toBe('ttc');
    expect(priceTaxBasisOf({ kind: 'enchere_frais_inclus' })).toBe('inconnu');
    expect(priceTaxBasisOf({ kind: 'prix_marchand' })).toBe('ttc');
    expect(priceTaxBasisOf({ kind: 'enchere_marteau', priceTaxBasis: 'ht' })).toBe('ht');
    expect(taxRegimeOf({ kind: 'transaction_bourse', includesVat: false, country: 'GB' })).toEqual({ taxCountry: null, priceTaxBasis: 'in_bond', includesExcise: false });
    expect(taxRegimeOf({ kind: 'prix_marchand', includesVat: true, country: 'se' })).toEqual({ taxCountry: 'SE', priceTaxBasis: 'ttc', includesExcise: true });
    expect(taxRegimeOf({ kind: 'enchere_frais_inclus', country: 'HK' })).toEqual({ taxCountry: 'HK', priceTaxBasis: 'inconnu', includesExcise: null });
    expect(taxRegimeLabel({ taxCountry: 'SE', priceTaxBasis: 'ttc', includesExcise: true })).toBe('SE, TTC, accises incluses');
    expect(taxRegimeLabel({ taxCountry: null, priceTaxBasis: 'in_bond', includesExcise: false })).toBe('pays inconnu, in bond (hors droits et TVA), hors accises');
  });

  it('portée par le schéma canonique dès l’import (tax_country, price_tax_basis, includes_excise)', () => {
    const base = { wineName: 'Château Margaux', vintage: '2015', price: 500, currency: 'GBP', observedAt: '2026-09-01', license: 'x' };
    expect(toCanonical({ ...base, kind: 'transaction_bourse', includesVat: false, country: 'GB' }, 'liv-ex', NOW)).toMatchObject({
      taxCountry: null,
      priceTaxBasis: 'in_bond',
      includesExcise: false,
    });
    expect(toCanonical({ ...base, kind: 'prix_marchand', includesVat: true, country: 'NO' }, 'faits-publics', NOW)).toMatchObject({
      taxCountry: 'NO',
      priceTaxBasis: 'ttc',
      includesExcise: true,
    });
  });
});

describe('cote : prix HT et in bond écartés', () => {
  const lot = (id: string, price: number, days: number, kind: ObservationKind, extra: Partial<CoteLot> = {}): CoteLot => ({
    id,
    sourceId: kind === 'transaction_bourse' ? 'liv-ex' : 'faits-publics',
    kind,
    priceEur75cl: price,
    observedAt: daysAgo(days),
    format: 'bouteille',
    venue: kind === 'transaction_bourse' ? 'Liv-ex' : `Maison ${id}`,
    saleName: null,
    country: null,
    currency: 'EUR',
    reference: id,
    ...extra,
  });

  it('une transaction in bond ne compte ni comme lot ni comme vente distincte', () => {
    const lots = [
      lot('a', 1000, 10, 'enchere_frais_inclus'),
      lot('b', 1050, 40, 'enchere_frais_inclus'),
      lot('c', 800, 20, 'transaction_bourse', { priceTaxBasis: 'in_bond' }),
    ];
    const cote = computeCote(lots, { asOf: NOW });
    expect(cote).toMatchObject({ basis: 'donnees-insuffisantes', lotsCount: 2, salesCount: 2, excluded: { untaxed: 1 } });
    expect(cote.explanation.join('\n')).toContain('1 hors taxes ou in bond');
    // Option de mesure (backtest) : la règle d'avant #199 les admettait.
    expect(computeCote(lots, { asOf: NOW, includeUntaxed: true })).toMatchObject({ basis: 'ventes-conclues', lotsCount: 3 });
    // Sans base déclarée, un prix d'enchère reste admis (`inconnu`) ; un HT déclaré est écarté.
    expect(computeCote([lot('d', 1000, 5, 'enchere_marteau', { priceTaxBasis: 'ht' })], { asOf: NOW }).excluded.untaxed).toBe(1);
  });

  it('la synthèse de marché applique la même règle (transaction Liv-ex `includes_vat: false`)', () => {
    const o = (id: string, kind: ObservationKind, days: number, includesVat: boolean | null, venue: string): SummaryObservation => ({
      id,
      wineVintageId: 'v',
      sourceId: kind === 'transaction_bourse' ? 'liv-ex' : 'faits-publics',
      kind,
      priceEur: 1000,
      priceEur75cl: 1000,
      format: 'bouteille',
      observedAt: daysAgo(days),
      venue,
      provenance: null,
      externalRef: id,
      includesBuyerPremium: null,
      buyerPremiumPct: null,
      stat: null,
      includesVat,
    });
    const { summary } = computeSummary('v', [o('a', 'enchere_frais_inclus', 10, null, 'Acker'), o('b', 'enchere_frais_inclus', 30, null, 'Zachys'), o('c', 'transaction_bourse', 20, false, 'Liv-ex')], NOW);
    expect(summary).toMatchObject({ basis: 'donnees-insuffisantes', comparables_count: 2 });
  });
});

describe('prix de détail : une fiche par lieu + numéro d’article, 90 jours', () => {
  it('Systembolaget 9038501 à deux adresses = une seule fiche', () => {
    expect(productIdOf('https://www.systembolaget.se/9038501')).toBe('9038501');
    expect(productIdOf('https://www.systembolaget.se/produkt/vin/pingus-9038501/')).toBe('9038501');
    expect(productIdOf('https://www.vinmonopolet.no/Land/Spania/Ribera-del-Duero/Vega-Sicilia-Valbuena-5%C2%B0-2021/p/4348701')).toBe('4348701');
    expect(productIdOf('https://www.lcbo.com/en/unico-47069')).toBe('47069');
    expect(productIdOf('pas une adresse')).toBeNull();
    const a = { id: 'a', sourceId: 'faits-publics', venue: 'Systembolaget', url: 'https://www.systembolaget.se/9038501', observedAt: '2026-10-19' };
    const b = { ...a, id: 'b', url: 'https://www.systembolaget.se/produkt/vin/pingus-9038501/', observedAt: '2026-11-01' };
    expect(retailSheetKey(a)).toBe(retailSheetKey(b));
    expect(retailSheetKey(a)).toBe('fiche:systembolaget:9038501');
    expect(latestPerSheet([a, b])).toEqual([b]);
    // Hors monopole, chaque prix reste le sien (statistiques d'un agrégateur, relevés en magasin).
    expect(retailSheetKey({ ...a, venue: 'Wine-Searcher', sourceId: 'wine-searcher' })).not.toBe(retailSheetKey({ ...b, venue: 'Wine-Searcher', sourceId: 'wine-searcher' }));

    // Fiche marché : deux relevés de la même fiche ne font pas les 2 prix d'un repère.
    const sameSheet = estimateOf([
      shelf({ id: 'p1', price: 950, days: 13, url: 'https://www.systembolaget.se/9038501' }),
      shelf({ id: 'p2', price: 950, days: 0, url: 'https://www.systembolaget.se/produkt/vin/pingus-9038501/' }),
    ]);
    expect(sameSheet).toMatchObject({ basis: 'donnees-insuffisantes', mid: null });
    expect(sameSheet.explanation.join('\n')).toContain("1 relevé(s) d'une fiche déjà retenue");
  });

  it('un prix de détail de plus de 90 jours est exclu, à la fiche marché comme dans la synthèse', () => {
    const rows = [
      shelf({ id: 'p1', price: 900, days: 10, url: 'https://www.systembolaget.se/9038501' }),
      shelf({ id: 'p2', price: 980, days: 20, url: 'https://www.vinmonopolet.no/p/12392601', venue: 'Vinmonopolet', country: 'NO' }),
      shelf({ id: 'p3', price: 5000, days: 91, url: 'https://www.saq.com/en/15509977', venue: 'SAQ', country: 'CA' }),
    ];
    const estimate = estimateOf(rows);
    expect(estimate).toMatchObject({ basis: 'prix-de-detail', observationsCount: 2, high: 980 });
    expect(estimate.explanation.join('\n')).toContain('1 de plus de 90 jours');
    const summaryRows: SummaryObservation[] = rows.map((row) => ({
      id: row.id,
      wineVintageId: 'v',
      sourceId: row.sourceId,
      kind: row.kind,
      priceEur: row.priceEur,
      priceEur75cl: row.priceEur75cl,
      format: row.format,
      observedAt: row.observedAt,
      venue: row.venue,
      provenance: null,
      externalRef: row.id,
      includesBuyerPremium: null,
      buyerPremiumPct: null,
      stat: null,
      url: row.url,
    }));
    expect(computeSummary('v', summaryRows, NOW).summary).toMatchObject({ retail_offers_count: 2, retail_max_eur: 980, retail_min_eur: 900 });
    // Même fiche relevée deux fois : un seul prix dans la synthèse.
    const twice = [...summaryRows.slice(0, 1), { ...summaryRows[0], id: 'p4', observedAt: daysAgo(2), url: 'https://www.systembolaget.se/produkt/vin/pingus-9038501/', priceEur75cl: 940 }];
    expect(computeSummary('v', twice, NOW).summary).toMatchObject({ retail_offers_count: 1, retail_avg_eur: 940 });
  });

  it('chaque repère expose son pays et son régime ; les repères étrangers sont signalés', () => {
    const estimate = estimateOf([
      shelf({ id: 'p1', price: 900, days: 10, url: 'https://www.systembolaget.se/9038501' }),
      shelf({ id: 'p2', price: 980, days: 20, url: 'https://www.vinmonopolet.no/p/12392601', venue: 'Vinmonopolet', country: 'NO' }),
    ]);
    expect(estimate.benchmarks).toEqual([
      expect.objectContaining({ venue: 'Systembolaget', taxCountry: 'SE', priceTaxBasis: 'ttc', includesExcise: true, foreign: true, regimeLabel: 'SE, TTC, accises incluses' }),
      expect.objectContaining({ venue: 'Vinmonopolet', taxCountry: 'NO', priceTaxBasis: 'ttc', foreign: true }),
    ]);
    const text = estimate.explanation.join('\n');
    expect(text).toContain('Repères : Systembolaget (SE, TTC, accises incluses) : 1 ; Vinmonopolet (NO, TTC, accises incluses) : 1.');
    expect(text).toContain("Repère étranger (NO, SE) : prix de détail hors de France");
    const french = estimateOf([
      shelf({ id: 'f1', price: 90, days: 5, url: 'https://exemple.fr/a', venue: 'Caviste', country: 'FR' }),
      shelf({ id: 'f2', price: 95, days: 6, url: 'https://exemple.fr/b', venue: 'Caviste 2', country: 'FR' }),
    ]);
    expect(french.benchmarks!.every((b) => !b.foreign)).toBe(true);
    expect(french.explanation.join('\n')).not.toContain('Repère étranger');
  });
});

describe('jeu « faits publics » : aucune fiche de monopole en double (#187)', () => {
  it('123 prix de monopoles = 123 fiches (lieu + numéro d’article)', () => {
    const shelves = FAITS_PUBLICS.filter((row) => row.kind === 'prix_marchand').map((row) => ({
      id: row.external_ref,
      sourceId: 'faits-publics',
      venue: row.venue,
      url: row.url,
      observedAt: row.observed_at,
    }));
    const keys = shelves.map(retailSheetKey);
    const duplicates = keys.filter((key, i) => keys.indexOf(key) !== i);
    expect(duplicates).toEqual([]);
    expect(keys.every((key) => key.startsWith('fiche:'))).toBe(true);
    expect(new Set(keys).size).toBe(shelves.length);
  });
});
