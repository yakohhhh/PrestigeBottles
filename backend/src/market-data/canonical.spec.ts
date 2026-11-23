import { describe, expect, it } from 'vitest';
import {
  buyerPremiumPctInclVat,
  canonicalFromMarketObservation,
  normalizeCanonical,
  toCanonical,
  validateCanonical,
  type FxQuote,
} from './canonical';
import { mapOpenPricesItems, OPEN_PRICES_LICENSE, type OpenPricesItem } from './connectors/open-prices.connector';
import type { MarketObservation } from './contract';
import { parseTemplateRow } from './import-template';
import type { SummaryObservation } from './store';
import { realizedPriceEur } from './summary';
import type { RawObservation } from './types';

const NOW = new Date('2026-10-19T08:00:00Z');
const EUR: FxQuote = { ratePerEur: 1, date: '2026-09-24', source: 'EUR (aucune conversion)' };

/** Prix tel que renvoyé par /api/v1/prices (champs utiles, réduits). */
const OPEN_PRICES_ITEM: OpenPricesItem = {
  id: 335008,
  type: 'PRODUCT',
  product_code: '3258438000001',
  product_name: 'LAURENT PERRIER CUVEE RSE 75CL',
  price: 79.9,
  price_is_discounted: false,
  price_without_discount: null,
  price_per: null,
  currency: 'EUR',
  date: '2026-09-24',
  duplicate_of: null,
  proof: { type: 'PRICE_TAG' },
  location: { osm_name: 'U Express Lyon Université', osm_brand: 'Super U', osm_address_country_code: 'FR' },
  product: {
    code: '3258438000001',
    product_name: 'Champagne cuvée rosé brut',
    brands: 'Laurent Perrier',
    product_quantity: 750,
    product_quantity_unit: 'ml',
    quantity: '75 cl',
    categories_tags: ['en:wines', 'en:sparkling-wines', 'en:champagnes', 'en:rose-wines'],
  },
};

function templateRow(values: Record<string, string>): RawObservation {
  const parsed = parseTemplateRow(
    { wine_name: 'Château Margaux', producer: 'Château Margaux', vintage: '2015', observed_at: '2026-06-12', license: 'Contrat test', ...values },
    1,
    { now: NOW },
  );
  if ('error' in parsed) throw new Error(parsed.error);
  return parsed;
}

describe('schéma canonique — Open Prices', () => {
  it('prix en rayon → prix de détail TTC, NV, état non renseigné, prix net comparable = prix affiché', () => {
    const [raw] = mapOpenPricesItems([OPEN_PRICES_ITEM]).observations;
    const canonical = toCanonical(raw, 'open-prices', NOW);
    expect(canonical).toMatchObject({
      sourceId: 'open-prices',
      producer: 'Laurent Perrier',
      cuvee: 'Champagne cuvée rosé brut',
      vintage: 'NV',
      wineType: 'champagne',
      nature: 'prix-de-detail',
      kind: 'prix_marchand',
      rawPrice: 79.9,
      currency: 'EUR',
      vat: 'ttc',
      buyerPremium: { status: 'sans-objet', pct: null },
      condition: { status: 'non-renseigne', ullage: null, label: null, capsule: null },
      volumeMl: 750,
      format: null,
      venue: 'U Express Lyon Université',
      country: 'FR',
      externalRef: '335008',
      url: 'https://prices.openfoodfacts.org/prices/335008',
      license: OPEN_PRICES_LICENSE,
      barcode: '3258438000001',
      observedAt: '2026-09-24T00:00:00.000Z',
    });
    expect(validateCanonical(canonical, NOW)).toBeNull();

    const normalized = normalizeCanonical(canonical, EUR);
    expect(normalized).toMatchObject({
      format: 'bouteille',
      formatSource: 'deduit-du-volume',
      volumeMl: 750,
      fx: EUR,
      priceEur: 79.9,
      priceEur75cl: 79.9,
      netComparableEur75cl: 79.9,
    });
  });

  it('prix en dollars : conversion au taux BCE fourni, ramené à 75 cl', () => {
    const [raw] = mapOpenPricesItems([{ ...OPEN_PRICES_ITEM, currency: 'USD', price: 110 }], { EUR: 1, USD: 1.1 }).observations;
    const normalized = normalizeCanonical(toCanonical(raw, 'open-prices', NOW), { ratePerEur: 1.1, date: '2026-09-24', source: 'test' });
    expect(normalized).toMatchObject({ currency: 'USD', priceEur: 100, priceEur75cl: 100, netComparableEur75cl: 100, fx: { ratePerEur: 1.1, date: '2026-09-24' } });
  });
});

describe('schéma canonique — gabarit d’import', () => {
  it('prix marteau avec frais acheteur connus : frais ajoutés au prix net comparable', () => {
    const raw = templateRow({ kind: 'enchere_marteau', price: '1600', format: 'magnum', buyer_premium_pct: '25', venue: "Sotheby's" });
    const normalized = normalizeCanonical(toCanonical(raw, 'sothebys', NOW), EUR);
    expect(normalized).toMatchObject({
      nature: 'vente-conclue',
      buyerPremium: { status: 'ajoutes', pct: 25 },
      vat: 'inconnue',
      format: 'magnum',
      formatSource: 'publie',
      volumeMl: 1500,
      priceEur75cl: 800,
      // 800 € / 75 cl × 1,25 : prix payé par l'acheteur.
      netComparableEur75cl: 1000,
    });
  });

  it('vente espagnole : 1 000 € marteau + 20 % de commission HT + IVA 21 % sur la commission → 1 242 € (#198)', () => {
    expect(buyerPremiumPctInclVat(20, 21)).toBe(24.2);
    // Sans TVA déclarée, le taux publié est déjà TTC.
    expect(buyerPremiumPctInclVat(25, null)).toBe(25);
    const raw = templateRow({ kind: 'enchere_marteau', price: '1000', buyer_premium_pct: '20', buyer_premium_vat_pct: '21', country: 'España' });
    expect(raw).toMatchObject({ buyerPremiumPct: 24.2, country: 'ES' });
    const normalized = normalizeCanonical(toCanonical(raw, 'subastas', NOW), EUR);
    expect(normalized.buyerPremium).toEqual({ status: 'ajoutes', pct: 24.2 });
    // 1 000 + 200 de commission + 42 d'IVA sur la commission.
    expect(normalized.netComparableEur75cl).toBe(1242);
    // Même prix réalisé dans la synthèse, qui relit le taux TTC stocké.
    expect(realizedPriceEur({ kind: 'enchere_marteau', priceEur: 1000, buyerPremiumPct: raw.buyerPremiumPct ?? null, includesBuyerPremium: false } as SummaryObservation)).toBe(1242);
  });

  it('prix marteau sans taux connu : pris tel quel et signalé « inconnus » (borne basse)', () => {
    const raw = templateRow({ kind: 'enchere_marteau', price: '900' });
    const normalized = normalizeCanonical(toCanonical(raw, 'sothebys', NOW), EUR);
    expect(normalized.buyerPremium).toEqual({ status: 'inconnus', pct: null });
    expect(normalized.netComparableEur75cl).toBe(900);
    expect(normalized.formatSource).toBe('par-defaut');
  });

  it('enchère frais inclus : aucun ajout, même avec un taux publié', () => {
    const raw = templateRow({ kind: 'enchere_frais_inclus', price: '1100', buyer_premium_pct: '25' });
    const normalized = normalizeCanonical(toCanonical(raw, 'christies', NOW), EUR);
    expect(normalized.buyerPremium).toEqual({ status: 'inclus', pct: 25 });
    expect(normalized.netComparableEur75cl).toBe(1100);
  });

  it('prix marchand : TTC par convention, appellation et état publiés repris', () => {
    const raw = templateRow({
      kind: 'prix_marchand',
      price: '120',
      appellation: 'Margaux',
      condition_ullage: 'base du goulot',
      condition_label: 'légèrement tachée',
    });
    const canonical = toCanonical(raw, 'import-manuel', NOW);
    expect(canonical).toMatchObject({
      nature: 'prix-de-detail',
      vat: 'ttc',
      appellation: 'Margaux',
      condition: { status: 'renseigne', ullage: 'base du goulot', label: 'légèrement tachée', capsule: null },
      line: 1,
    });
  });
});

describe('nettoyage (validateCanonical)', () => {
  const base = (overrides: Partial<RawObservation> = {}) =>
    toCanonical({ wineName: 'Château Margaux', vintage: '2015', kind: 'prix_marchand', price: 120, currency: 'EUR', observedAt: '2026-09-01', license: 'x', ...overrides }, 's', NOW);

  it('renvoie le premier motif en échec, avec les noms historiques', () => {
    expect(validateCanonical(base({ wineName: ' ' }), NOW)).toBe('ligne_invalide');
    expect(validateCanonical(base({ vintage: null }), NOW)).toBe('millesime_invalide');
    expect(validateCanonical(base({ vintage: '2031' }), NOW)).toBe('millesime_invalide');
    expect(validateCanonical(base({ observedAt: '2027-01-01' }), NOW)).toBe('date_invalide');
    expect(validateCanonical(base({ currency: 'euros' }), NOW)).toBe('devise_invalide');
    expect(validateCanonical(base({ price: 0 }), NOW)).toBe('prix_invalide');
    expect(validateCanonical(base({ wineName: 'Cognac XO' }), NOW)).toBe('spiritueux');
    expect(validateCanonical(base(), NOW, 'hors_perimetre')).toBe('hors_perimetre');
    expect(validateCanonical(base(), NOW)).toBeNull();
  });
});

describe('observation relue (API) → canonique', () => {
  it('applique la même convention de frais acheteur que la synthèse', () => {
    const stored: MarketObservation = {
      id: 'o1',
      sourceId: 'sothebys',
      sourceName: "Sotheby's",
      kind: 'enchere_marteau',
      rawName: 'Château Margaux 2015',
      price: 800,
      currency: 'EUR',
      priceEur: 800,
      priceEur75cl: 800,
      includesBuyerPremium: false,
      buyerPremiumPct: 25,
      format: 'bouteille',
      lotQuantity: 1,
      observedAt: '2026-06-12T00:00:00.000Z',
      country: 'FR',
      venue: "Sotheby's Paris",
      saleName: null,
      lotNumber: null,
      url: null,
      provenance: null,
      taxCountry: 'FR',
      priceTaxBasis: 'inconnu',
      includesExcise: null,
    };
    expect(canonicalFromMarketObservation(stored, '2015')).toMatchObject({
      vintage: '2015',
      nature: 'vente-conclue',
      buyerPremium: { status: 'ajoutes', pct: 25 },
      netComparableEur75cl: 1000,
      condition: { status: 'non-renseigne' },
    });
  });
});
