import { taxRegimeOf } from '../market/cote';
import { FORMAT_VOLUMES_ML, formatFromVolume, looksLikeSpirit, type BottleFormatName } from '../shared/eligibility';
import type { MarketObservation, ObservationKind, PriceTaxBasis, WineTypeCode } from './contract';
import { EXTERNAL_REF_MAX_LENGTH } from './dataset-withdrawal';
import { isoDay, normalizeCountry, normalizeCurrency, parseVintage, round2 } from './normalize';
import type { RawObservation } from './types';

/**
 * Schéma canonique d'une observation de prix (docs/pipeline-donnees.md).
 *
 * Toute source (connecteur, import de fichier) est ramenée à ce même
 * enregistrement typé AVANT d'entrer dans le pipeline : `toCanonical()` →
 * `validateCanonical()` (nettoyage) → `normalizeCanonical()` (change, 75 cl,
 * prix net comparable) → rapprochement, dédoublonnage, stockage.
 *
 * Convention de prix (une seule, appliquée partout) : le **prix net
 * comparable** est le prix payé par l'acheteur, TTC, hors transport et
 * livraison, converti en euros au taux BCE du jour d'observation et ramené à
 * une bouteille de 75 cl.
 * - enchère « frais inclus » : prix publié (frais acheteur déjà compris) ;
 * - prix marteau + taux de frais acheteur connu : prix × (1 + taux) ; le taux
 *   (`buyer_premium_pct`) est TTC par défaut ; une maison qui publie un taux
 *   HT + TVA (Espagne : commission + IVA 21 %) le donne avec
 *   `buyer_premium_vat_pct`, ramené à un taux TTC à l'import
 *   (`buyerPremiumPctInclVat`) ;
 * - prix marteau sans taux connu : prix marteau, signalé `inconnus` (borne basse) ;
 * - prix de détail (rayon, ticket, caviste) : prix affiché au consommateur,
 *   TTC par obligation d'affichage (directive 98/6/CE) ;
 * - autres natures : prix publié, TVA telle que déclarée par la source.
 */

/** Nature de l'observation, au sens de l'utilisateur. */
export type ObservationNature = 'vente-conclue' | 'prix-de-detail' | 'offre' | 'annonce';

export const NATURE_BY_KIND: Readonly<Record<ObservationKind, ObservationNature>> = {
  enchere_marteau: 'vente-conclue',
  enchere_frais_inclus: 'vente-conclue',
  transaction_bourse: 'vente-conclue',
  vente_marketplace: 'vente-conclue',
  vente_plateforme: 'vente-conclue',
  prix_marchand: 'prix-de-detail',
  offre_bourse: 'offre',
  demande_bourse: 'offre',
  annonce_marketplace: 'annonce',
};

/**
 * Frais acheteur dans le prix net comparable :
 * `inclus` (déjà dans le prix publié), `ajoutes` (taux connu, ajouté),
 * `inconnus` (prix marteau sans taux : borne basse), `sans-objet` (pas une enchère).
 */
export type BuyerPremiumStatus = 'inclus' | 'ajoutes' | 'inconnus' | 'sans-objet';

/** TVA du prix publié : `ttc`, `ht`, ou `inconnue` (non déclarée par la source). */
export type VatStatus = 'ttc' | 'ht' | 'inconnue';

/** Origine du format retenu : publié, déduit de la contenance, ou supposé (75 cl). */
export type FormatSource = 'publie' | 'deduit-du-volume' | 'par-defaut';

/** État de la bouteille : jamais « parfait » par défaut. */
export interface BottleConditionInfo {
  /** Niveau (« base du goulot », « haute épaule »…). */
  ullage: string | null;
  label: string | null;
  capsule: string | null;
  status: 'renseigne' | 'non-renseigne';
}

/** Taux BCE appliqué : 1 EUR = `ratePerEur` unités de la devise, publié le `date`. */
export interface FxQuote {
  ratePerEur: number;
  date: string;
  source: string;
}

export interface CanonicalObservation {
  sourceId: string;
  // ── Identification du vin ──────────────────────────────────────────────
  producer: string | null;
  appellation: string | null;
  /** Cuvée telle que publiée (libellé de la source). */
  cuvee: string;
  /** « 2015 », « NV » (non millésimé) ; null = inconnu ou invalide. */
  vintage: string | null;
  wineType: WineTypeCode | null;
  region: string | null;
  /** Libellé complet publié (producteur, cuvée, titre) : contrôle des spiritueux. */
  publishedLabel: string;
  // ── Contenant et état ─────────────────────────────────────────────────
  format: BottleFormatName | null;
  volumeMl: number | null;
  formatSource: FormatSource | null;
  lotQuantity: number;
  condition: BottleConditionInfo;
  provenance: string | null;
  // ── Observation ───────────────────────────────────────────────────────
  /** Date de la vente ou du relevé (ISO 8601, telle que publiée). */
  observedAt: string;
  nature: ObservationNature;
  kind: ObservationKind;
  // ── Prix ──────────────────────────────────────────────────────────────
  /** Prix brut d'UNE bouteille du format, dans la devise publiée. */
  rawPrice: number;
  /** Code ISO 4217, null si illisible. */
  currency: string | null;
  buyerPremium: { status: BuyerPremiumStatus; pct: number | null };
  vat: VatStatus;
  // ── Base fiscale (#199) ───────────────────────────────────────────────
  /** Pays dont la fiscalité s'applique au prix (lieu de vente) ; null in bond ou inconnu. */
  taxCountry: string | null;
  /** `ttc`, `ht`, `in_bond` (hors droits et TVA) ou `inconnu`. */
  priceTaxBasis: PriceTaxBasis;
  /** Accises comprises dans le prix : vrai (détail TTC), faux (in bond), null si inconnu. */
  includesExcise: boolean | null;
  /** Renseignés à la normalisation. */
  fx: FxQuote | null;
  priceEur: number | null;
  /** Prix publié converti et ramené à 75 cl (sert au seuil de 50 €). */
  priceEur75cl: number | null;
  /** Prix net comparable : € TTC payés par l'acheteur, hors transport, pour 75 cl. */
  netComparableEur75cl: number | null;
  // ── Source ────────────────────────────────────────────────────────────
  license: string;
  externalRef: string | null;
  url: string | null;
  venue: string | null;
  /** Pays du lieu d'observation (ISO 3166-1 alpha-2). */
  country: string | null;
  saleName: string | null;
  lotNumber: string | null;
  lwin: string | null;
  barcode: string | null;
  // ── Rattachement déjà connu (requête par vin suivi) ───────────────────
  wineVintageId: string | null;
  matchConfidence: number | null;
  /** Ligne du fichier importé (1 = première ligne de données). */
  line: number | null;
}

const AUCTION_KINDS = new Set<ObservationKind>(['enchere_marteau', 'enchere_frais_inclus']);

function clean(value: string | null | undefined, max = 500): string | null {
  const text = typeof value === 'string' ? value.trim() : '';
  return text ? text.slice(0, max) : null;
}

/** Contenance publiée plausible (187 ml à 30 l), arrondie au ml. */
function plausibleVolume(volumeMl: number | null | undefined): number | null {
  return typeof volumeMl === 'number' && volumeMl >= 187 && volumeMl <= 30_000 ? Math.round(volumeMl) : null;
}

/**
 * Taux de frais acheteur TTC depuis un taux publié HT et la TVA sur ces frais
 * (IVA espagnole : 20 % HT + IVA 21 % → 24,2 % TTC). Sans TVA, le taux est
 * déjà TTC. Arrondi à 2 décimales (colonne `numeric(5, 2)`).
 */
export function buyerPremiumPctInclVat(pct: number, vatPct: number | null | undefined): number {
  return round2(pct * (1 + (vatPct ?? 0) / 100));
}

/** Statut des frais acheteur d'après la nature et ce que publie la source. */
export function buyerPremiumStatus(input: {
  kind: ObservationKind;
  includesBuyerPremium?: boolean | null;
  buyerPremiumPct?: number | null;
}): { status: BuyerPremiumStatus; pct: number | null } {
  if (!AUCTION_KINDS.has(input.kind)) return { status: 'sans-objet', pct: null };
  const pct = typeof input.buyerPremiumPct === 'number' && input.buyerPremiumPct >= 0 && input.buyerPremiumPct <= 60 ? input.buyerPremiumPct : null;
  const included = input.includesBuyerPremium ?? (input.kind === 'enchere_frais_inclus');
  if (included) return { status: 'inclus', pct };
  return pct !== null ? { status: 'ajoutes', pct } : { status: 'inconnus', pct: null };
}

/** TVA du prix publié ; un prix de détail affiché au consommateur est TTC. */
export function vatStatus(kind: ObservationKind, includesVat: boolean | null | undefined): VatStatus {
  if (includesVat === true) return 'ttc';
  if (includesVat === false) return 'ht';
  return kind === 'prix_marchand' ? 'ttc' : 'inconnue';
}

/**
 * Prix net comparable (€ / 75 cl) depuis le prix publié converti et ramené à
 * 75 cl : frais acheteur ajoutés quand le prix est un prix marteau au taux
 * connu (même règle que `realizedPriceEur` de la synthèse).
 */
export function netComparablePrice(priceEur75cl: number, buyerPremium: { status: BuyerPremiumStatus; pct: number | null }): number {
  if (buyerPremium.status === 'ajoutes' && buyerPremium.pct) return round2(priceEur75cl * (1 + buyerPremium.pct / 100));
  return round2(priceEur75cl);
}

/**
 * Observation brute d'une source → enregistrement canonique. Pure : aucun
 * appel réseau, aucun refus (la validation est l'étape suivante).
 */
export function toCanonical(raw: RawObservation, sourceId: string, now: Date = new Date()): CanonicalObservation {
  const cuvee = typeof raw.wineName === 'string' ? raw.wineName.trim() : '';
  const producer = clean(raw.producer, 200);
  const title = typeof raw.raw?.title === 'string' ? raw.raw.title : '';
  const condition = raw.condition ?? null;
  const ullage = clean(condition?.ullage, 100);
  const label = clean(condition?.label, 100);
  const capsule = clean(condition?.capsule, 100);
  return {
    sourceId,
    producer,
    appellation: clean(raw.appellation, 200),
    cuvee,
    vintage: parseVintage(raw.vintage, now),
    wineType: raw.wineType ?? null,
    region: clean(raw.region, 100),
    // Même libellé que le contrôle historique (producteur brut, nom, titre d'annonce).
    publishedLabel: [raw.producer, cuvee, title].filter(Boolean).join(' '),
    format: raw.format ?? null,
    volumeMl: plausibleVolume(raw.volumeMl),
    formatSource: null,
    lotQuantity: Math.min(10_000, Math.max(1, Math.round(raw.lotQuantity ?? 1))),
    condition: { ullage, label, capsule, status: ullage || label || capsule ? 'renseigne' : 'non-renseigne' },
    provenance: clean(raw.provenance),
    observedAt: raw.observedAt,
    nature: NATURE_BY_KIND[raw.kind],
    kind: raw.kind,
    rawPrice: raw.price,
    currency: normalizeCurrency(raw.currency),
    buyerPremium: buyerPremiumStatus(raw),
    vat: vatStatus(raw.kind, raw.includesVat),
    ...taxRegimeOf({ kind: raw.kind, includesVat: raw.includesVat, country: normalizeCountry(raw.country) }),
    fx: null,
    priceEur: null,
    priceEur75cl: null,
    netComparableEur75cl: null,
    license: (raw.license ?? '').slice(0, 500),
    externalRef: clean(raw.externalRef, EXTERNAL_REF_MAX_LENGTH),
    url: raw.url && /^https:\/\/\S+$/.test(raw.url) ? raw.url.slice(0, 2000) : null,
    venue: clean(raw.venue, 200),
    country: normalizeCountry(raw.country),
    saleName: clean(raw.saleName, 300),
    lotNumber: clean(raw.lotNumber, 50),
    lwin: clean(raw.lwin, 20),
    barcode: clean(raw.barcode, 20),
    wineVintageId: raw.wineVintageId ?? null,
    matchConfidence: raw.matchConfidence ?? null,
    line: raw.line ?? null,
  };
}

/** Motifs de refus de l'étape de nettoyage (noms historiques de `rejection_reasons`). */
export type CanonicalRejection =
  | 'ligne_invalide'
  | 'millesime_invalide'
  | 'date_invalide'
  | 'devise_invalide'
  | 'prix_invalide'
  | 'spiritueux'
  | 'hors_perimetre';

/**
 * Nettoyage : un enregistrement canonique est-il exploitable ? Renvoie le
 * motif du premier contrôle en échec, ou null. `productRefusal` : refus
 * établi par les catégories du produit à code-barres (spiritueux, hors périmètre).
 */
export function validateCanonical(observation: CanonicalObservation, now: Date, productRefusal?: string): CanonicalRejection | null {
  if (!observation.cuvee || !Number.isFinite(observation.rawPrice)) return 'ligne_invalide';
  // Produit hors périmètre d'après ses catégories : jamais rattaché par son seul nom.
  if (productRefusal === 'spiritueux' || productRefusal === 'hors_perimetre') return productRefusal;
  if (!observation.vintage) return 'millesime_invalide';
  const observedAt = new Date(observation.observedAt);
  if (Number.isNaN(observedAt.getTime()) || observedAt.getTime() > now.getTime() + 86_400_000) return 'date_invalide';
  if (!observation.currency) return 'devise_invalide';
  if (observation.rawPrice <= 0) return 'prix_invalide';
  if (looksLikeSpirit(observation.publishedLabel)) return 'spiritueux';
  return null;
}

/**
 * Normalisation : format et contenance (la contenance publiée prime ; à
 * défaut 75 cl, signalé `par-defaut`), conversion en euros au taux fourni,
 * équivalent 75 cl et prix net comparable.
 */
export function normalizeCanonical(observation: CanonicalObservation, fx: FxQuote): CanonicalObservation {
  const format: BottleFormatName = observation.format ?? (observation.volumeMl ? formatFromVolume(observation.volumeMl) : 'bouteille');
  const formatSource: FormatSource = observation.format ? 'publie' : observation.volumeMl ? 'deduit-du-volume' : 'par-defaut';
  const volumeMl = observation.volumeMl ?? FORMAT_VOLUMES_ML[format];
  const priceEur = round2(observation.rawPrice / fx.ratePerEur);
  const priceEur75cl = round2((priceEur * 750) / volumeMl);
  return {
    ...observation,
    format,
    formatSource,
    volumeMl,
    fx,
    priceEur,
    priceEur75cl,
    netComparableEur75cl: netComparablePrice(priceEur75cl, observation.buyerPremium),
  };
}

/**
 * Observation stockée (API de lecture) → enregistrement canonique, pour les
 * calculs à la lecture (estimation explicable). Le taux de change appliqué
 * n'est pas relu (`fx: null`) : les prix en euros sont ceux de l'ingestion.
 */
export function canonicalFromMarketObservation(observation: MarketObservation, vintage: string | null = null): CanonicalObservation {
  const format = (observation.format in FORMAT_VOLUMES_ML ? observation.format : 'bouteille') as BottleFormatName;
  const buyerPremium = buyerPremiumStatus(observation);
  return {
    sourceId: observation.sourceId,
    producer: null,
    appellation: null,
    cuvee: observation.rawName,
    vintage,
    wineType: null,
    region: null,
    publishedLabel: observation.rawName,
    format,
    volumeMl: FORMAT_VOLUMES_ML[format],
    formatSource: 'publie',
    lotQuantity: observation.lotQuantity,
    condition: { ullage: null, label: null, capsule: null, status: 'non-renseigne' },
    provenance: observation.provenance,
    observedAt: observation.observedAt,
    nature: NATURE_BY_KIND[observation.kind],
    kind: observation.kind,
    rawPrice: observation.price,
    currency: observation.currency,
    buyerPremium,
    vat: vatStatus(observation.kind, null),
    taxCountry: observation.taxCountry ?? null,
    priceTaxBasis: observation.priceTaxBasis ?? 'inconnu',
    includesExcise: observation.includesExcise ?? null,
    fx: null,
    priceEur: observation.priceEur,
    priceEur75cl: observation.priceEur75cl,
    netComparableEur75cl: observation.priceEur75cl > 0 ? netComparablePrice(observation.priceEur75cl, buyerPremium) : null,
    license: '',
    externalRef: null,
    url: observation.url,
    venue: observation.venue,
    country: observation.country,
    saleName: observation.saleName,
    lotNumber: observation.lotNumber,
    lwin: null,
    barcode: null,
    wineVintageId: null,
    matchConfidence: null,
    line: null,
  };
}

/** Jour d'observation (AAAA-MM-JJ) d'un enregistrement canonique, ou null. */
export function observationDay(observation: Pick<CanonicalObservation, 'observedAt'>): string | null {
  return isoDay(observation.observedAt);
}
