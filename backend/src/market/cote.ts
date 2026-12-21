/**
 * Calcul unique de la cote (#194) : estimation, confiance et explication,
 * appelé par la valorisation des caves (`market-valuation.service.ts`), la
 * synthèse de marché par millésime (`market-data/summary.ts`), la fiche
 * marché (`explainable-estimate.ts`) et le décompte des cotes du jeu « faits
 * publics » (`scripts/faits-publics/regles.mjs`).
 *
 * Module sans import d'exécution (seulement `import type`, effacés à la
 * lecture) : Node le lit tel quel depuis un script `.mjs` (Node ≥ 22.18).
 * Fonction pure : mêmes lots + même `asOf` ⇒ même résultat, au caractère
 * près ; aucune horloge n'est lue ici.
 *
 * Règle : une cote exige au moins `COTE_MIN_LOTS` lots ET au moins
 * `COTE_MIN_DISTINCT_SALES` ventes distinctes conclues sur 36 mois. Une vente
 * distincte (`saleKeyOf`) est :
 * - enchère : maison (table libellé → maison) + jour + vacation (nom de la
 *   vente normalisé) ; des lots sans nom de vacation rejoignent la vacation
 *   nommée de la même maison le même jour (règle prudente) ;
 * - bourse : place de cotation + jour (les transactions d'un même jour sur une
 *   même place forment un seul prix de marché) ;
 * - plateforme (marketplace, ventes Prestige Bottles) : plateforme + jour +
 *   annonce (une annonce vendue en plusieurs bouteilles reste une vente).
 * Chaque vente pèse 1 (× récence × format) : ses lots se partagent ce poids.
 */
import type { ObservationKind, PriceTaxBasis } from '../market-data/contract';
import type { CodedReason, ReasonCode, ReasonParamsByCode } from './reason-codes';

export const COTE_METHOD_VERSION = 'cote-v2';
/** Lots minimaux pour une cote. */
export const COTE_MIN_LOTS = 3;
/**
 * Ventes distinctes minimales pour une cote. Mesuré sur le jeu « faits
 * publics » du 2026-11-01 (N = 1 / 2 / 3) : 29 / 24 / 19 cotes avant les
 * retraits de légalité (546 lignes), 16 / 14 / 12 après le registre (#69,
 * 257 lignes), 0 / 0 / 0 depuis le retrait de Waddington's (167 lignes,
 * docs/demo/cotes-retirees-194.md). N = 3 : « 3 ventes » veut dire trois
 * ventes, comme la règle publiée (docs/valuation.md) et le décompte des
 * cuvées espagnoles demandé par #69.
 */
export const COTE_MIN_DISTINCT_SALES = 3;
/** Fenêtre des ventes retenues (36 mois). */
export const COTE_LOOKBACK_DAYS = 3 * 365;
/** Demi-vie de la pondération par récence (une vente d'il y a un an pèse moitié moins). */
export const RECENCY_HALF_LIFE_DAYS = 365;
/** Poids d'un format autre que la bouteille 75 cl (marché distinct). */
export const NON_STANDARD_FORMAT_WEIGHT = 0.7;
/** Tolérance sur une date « dans le futur » (fuseaux horaires des sources). */
export const FUTURE_TOLERANCE_DAYS = 1;
/** Plafond de confiance sans données suffisantes. */
export const INSUFFICIENT_CONFIDENCE_CAP = 20;
/** Plafond de confiance d'un repère « prix de détail » : jamais « élevée ». */
export const RETAIL_CONFIDENCE_CAP = 60;

/** Natures qui portent un prix réellement payé (miroir de `REALIZED_KINDS`, testé). */
export const COTE_KINDS: readonly ObservationKind[] = [
  'enchere_marteau',
  'enchere_frais_inclus',
  'transaction_bourse',
  'vente_marketplace',
  'vente_plateforme',
];
const COTE_KIND_SET = new Set<string>(COTE_KINDS);

/**
 * Sources dont les prix n'entrent dans AUCUNE cote (#69), quelle que soit leur
 * nature : la licence de l'API eBay interdit de s'en servir pour modéliser
 * des prix (« model prices », eBay API License Agreement). Une observation eBay
 * (annonce ou vente Marketplace Insights) reste affichée comme contexte, jamais
 * dans une cote, une tendance ou une liquidité. Les ventes de la plateforme
 * (`vente_plateforme`, source `prestige-bottles`) restent admises.
 */
export const COTE_EXCLUDED_SOURCES: Readonly<Record<string, string>> = {
  ebay: "licence de l'API eBay : pas de modélisation de prix",
};
/** Maisons (table libellé → maison) exclues de même, quelle que soit la source qui rapporte le prix. */
const COTE_EXCLUDED_HOUSES = new Set(['eBay']);
const AUCTION_KINDS = new Set<string>(['enchere_marteau', 'enchere_frais_inclus']);
const EXCHANGE_KINDS = new Set<string>(['transaction_bourse']);
const MARKETPLACE_KINDS = new Set<string>(['vente_marketplace', 'vente_plateforme']);

const DAY = 86_400_000;

export type CoteBasis = 'ventes-conclues' | 'donnees-insuffisantes';
export type CoteConfidenceLevel = 'faible' | 'moyen' | 'eleve';

/** Un lot vendu (une observation de prix), tel que le voit le calcul de la cote. */
export interface CoteLot {
  /** Identifiant de l'observation (ou référence externe à défaut). */
  id: string;
  sourceId: string;
  /** Nature ; null = vente conclue de nature non précisée (jeu de tests local). */
  kind: ObservationKind | null;
  /** Prix net comparable (€ TTC payés / 75 cl, frais acheteur inclus) ; null = inconnu. */
  priceEur75cl: number | null;
  /** Date de la vente (ISO 8601 ou AAAA-MM-JJ). */
  observedAt: string;
  format: string | null;
  /** Lieu publié (maison de ventes, place, plateforme). */
  venue: string | null;
  /** Nom de la vente ou vacation. */
  saleName: string | null;
  /** Pays du lieu de vente (ISO 3166-1 alpha-2). */
  country: string | null;
  /** Devise publiée. */
  currency: string | null;
  /** Référence externe (lot, annonce) pour l'auditabilité. */
  reference: string | null;
  provenance?: string | null;
  /** Prix marteau sans taux de frais acheteur connu (borne basse). */
  buyerPremiumUnknown?: boolean;
  /** Base fiscale du prix (#199) ; absente = déduite de la nature (`priceTaxBasisOf`). */
  priceTaxBasis?: PriceTaxBasis | null;
}

/** Un lot retenu, avec sa vente et son poids. */
export interface CoteComparable {
  id: string;
  sourceId: string;
  kind: ObservationKind | null;
  priceEur75cl: number;
  day: string;
  format: string;
  venue: string | null;
  house: string;
  saleName: string | null;
  saleKey: string;
  country: string | null;
  currency: string | null;
  reference: string | null;
  provenance: string | null;
  /** Lots de la même vente (qui se partagent son poids). */
  lotsInSale: number;
  /** Poids du lot = 0,5^(âge / demi-vie) × format ÷ lots de la vente. */
  weight: number;
  ageDays: number;
}

export interface CoteConfidence {
  score: number;
  level: CoteConfidenceLevel;
  reasons: string[];
  /** Code et paramètres de chaque raison, même ordre que `reasons` (#204). */
  reasonCodes: CodedReason[];
}

export interface CoteExclusions {
  /** Natures qui ne sont pas des ventes conclues (prix de détail, offres, annonces). */
  notRealized: number;
  /** Sources dont la licence interdit la modélisation de prix (eBay, #69). */
  licence: number;
  /** Prix hors taxes ou in bond (#199), non comparables à un prix TTC payé. */
  untaxed: number;
  withoutPrice: number;
  tooOld: number;
  future: number;
}

export interface CoteResult {
  basis: CoteBasis;
  /** P25 / médiane / P75 pondérés (€ / 75 cl) ; null si données insuffisantes. */
  low: number | null;
  mid: number | null;
  high: number | null;
  lotsCount: number;
  /** Ventes distinctes retenues (c'est elles que compte la règle). */
  salesCount: number;
  sourcesCount: number;
  housesCount: number;
  countries: string[];
  currencies: string[];
  /** Âge médian des ventes (jours), null sans vente. */
  medianAgeDays: number | null;
  /** (P75 − P25) / médiane, null si non calculable. */
  dispersion: number | null;
  dateRange: { from: string; to: string } | null;
  /** Lots retenus (ou trouvés, si données insuffisantes), plus récents d'abord. */
  comparables: CoteComparable[];
  excluded: CoteExclusions;
  confidence: CoteConfidence;
  /** Décision codée (#70) : abstention, indicative ou confirmée. */
  decision: CoteDecision;
  /** Présent si données insuffisantes : pourquoi aucune cote n'est publiée. */
  insufficientReason: string | null;
  insufficientReasonCode: CodedReason | null;
  /** Étapes du calcul, en clair, avec les chiffres. */
  explanation: string[];
  /** Code et paramètres de chaque étape, même ordre que `explanation` (#204). */
  explanationCodes: CodedReason[];
  asOf: string;
  rule: { minLots: number; minDistinctSales: number; lookbackDays: number; halfLifeDays: number };
  methodVersion: string;
}

export interface CoteOptions {
  /** Date d'estimation : les ventes postérieures sont écartées. */
  asOf: Date | number | string;
  minLots?: number;
  minDistinctSales?: number;
  lookbackDays?: number;
  halfLifeDays?: number;
  /** Tolérance (jours) sur une date postérieure à `asOf` ; 0 pour un rejeu sans fuite. */
  futureToleranceDays?: number;
  /**
   * `vente` (défaut) : chaque vente pèse 1, ses lots se partagent ce poids.
   * `lot` : chaque lot pèse 1 (règle antérieure à #194, pour le backtest).
   */
  weighting?: 'vente' | 'lot';
  /**
   * Admettre les prix hors taxes ou in bond (#199). Défaut : non — la cote est
   * en € TTC payés, un prix HT ou in bond (hors droits et TVA) n'y est pas comparable.
   */
  includeUntaxed?: boolean;
  /** Langue des raisons et de l'explication (#203) ; défaut : français. */
  lang?: CoteLang;
}

/** Paramètre plutôt qu'import de `common/lang` : le module reste sans import d'exécution (#203). */
export type CoteLang = 'fr' | 'es';

function sayIn(lang: CoteLang) {
  return (fr: string, es: string) => (lang === 'es' ? es : fr);
}

/** Raisons en clair et leurs codes (#204), tenus dans le même ordre. */
export function reasonList(lang: CoteLang) {
  const texts: string[] = [];
  const codes: CodedReason[] = [];
  return {
    texts,
    codes,
    add<C extends ReasonCode>(code: C, params: ReasonParamsByCode[C], fr: string, es: string): void {
      texts.push(lang === 'es' ? es : fr);
      codes.push({ code, params } as CodedReason);
    },
  };
}

// ─── Utilitaires ─────────────────────────────────────────────────────────────

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** « 1 234,50 € » : séparateurs fixes (pas d'Intl), pour un texte reproductible. */
export function formatEuro(value: number): string {
  const [whole, decimals] = Math.abs(value).toFixed(2).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${value < 0 ? '-' : ''}${grouped},${decimals} €`;
}

export function decimal(value: number, digits: number): string {
  return value.toFixed(digits).replace('.', ',');
}

export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count} ${count > 1 ? pluralForm : singular}`;
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Quantile pondéré : première valeur (triée) dont le poids cumulé atteint le quantile. */
export function weightedQuantile(entries: { value: number; weight: number }[], quantile: number): number {
  const sorted = [...entries].sort((a, b) => a.value - b.value);
  const totalWeight = sorted.reduce((sum, e) => sum + e.weight, 0);
  if (totalWeight === 0 || sorted.length === 0) return 0;
  let cumulative = 0;
  for (const entry of sorted) {
    cumulative += entry.weight;
    if (cumulative / totalWeight >= quantile - 1e-12) return entry.value;
  }
  return sorted[sorted.length - 1].value;
}

function slug(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function toTime(value: Date | number | string): number {
  return value instanceof Date ? value.getTime() : typeof value === 'number' ? value : Date.parse(value);
}

/** Jour (AAAA-MM-JJ) d'une date publiée, ou null si illisible. */
export function dayOf(observedAt: string): string | null {
  if (/^\d{4}-\d{2}-\d{2}/.test(observedAt)) return observedAt.slice(0, 10);
  const time = Date.parse(observedAt);
  return Number.isNaN(time) ? null : new Date(time).toISOString().slice(0, 10);
}

// ─── Maisons et ventes distinctes ────────────────────────────────────────────

/**
 * Table libellé → maison : les lieux publiés varient d'une page à l'autre
 * (« Millon – Salle VV, 3 rue Rossini », « Acker Hong Kong », « Waddington's,
 * Toronto (vente en ligne) ») ; une vente se reconnaît à sa maison. Premier
 * motif qui correspond ; à défaut, le libellé jusqu'à la première virgule,
 * parenthèse ou tiret, et sans libellé la source.
 */
export const HOUSE_TABLE: readonly (readonly [RegExp, string])[] = [
  [/^acker\b/i, 'Acker'],
  [/^baghera/i, 'Baghera/wines'],
  [/^bonhams\b/i, 'Bonhams'],
  [/^christie/i, "Christie's"],
  [/^finarte\b/i, 'Finarte'],
  [/^(hart davis hart|hdh)\b/i, 'Hart Davis Hart'],
  [/^h[ôo]tel des ventes de lyon|lyon ench[èe]res|b[ée]rard[- ]p[ée]ron/i, 'Hôtel des Ventes de Lyon'],
  [/quinconces/i, 'Hôtel des Ventes Bordeaux Quinconces'],
  [/^h[ôo]tel des ventes d'avignon|avignon ench[èe]res/i, "Hôtel des ventes d'Avignon"],
  [/^langton/i, "Langton's"],
  [/^liv-?ex\b/i, 'Liv-ex'],
  [/^millon\b/i, 'Millon'],
  [/^sotheby/i, "Sotheby's"],
  [/^strauss\b/i, 'Strauss & Co'],
  [/^waddington/i, "Waddington's"],
  [/^zachys\b/i, 'Zachys'],
  [/^drouot\b/i, 'Drouot'],
  [/^idealwine\b/i, 'iDealwine'],
  [/^winebid\b/i, 'WineBid'],
  [/^k&l\b/i, 'K&L Wine Merchants'],
  [/^ebay\b/i, 'eBay'],
  [/^prestige bottles\b/i, 'Prestige Bottles'],
  [/^systembolaget\b/i, 'Systembolaget'],
  [/^vinmonopolet\b/i, 'Vinmonopolet'],
  [/^alko\b/i, 'Alko'],
  [/^saq\b/i, 'SAQ'],
  [/^lcbo\b/i, 'LCBO'],
];

/** Maison d'un lieu publié (table libellé → maison). */
export function houseOf(venue: string | null | undefined, sourceId = ''): string {
  const text = (venue ?? '').trim();
  if (!text) return sourceId || 'inconnue';
  for (const [pattern, house] of HOUSE_TABLE) if (pattern.test(text)) return house;
  const head = text.split(/,|\(| [–—-] /)[0].trim();
  return head || text;
}

/** Nom de vacation normalisé : sans parenthèses (dates, modalités), sans accents ni ponctuation. */
export function vacationOf(saleName: string | null | undefined): string {
  return slug((saleName ?? '').replace(/\([^)]*\)/g, ' '));
}

/**
 * Clé de vente distincte d'un lot (voir l'en-tête du module). Pour une
 * enchère sans nom de vacation, la clé est provisoire : `computeCote` la
 * rattache à la vacation nommée de la même maison le même jour.
 */
export function saleKeyOf(lot: Pick<CoteLot, 'kind' | 'venue' | 'saleName' | 'observedAt' | 'sourceId' | 'reference' | 'id'>): string {
  const house = slug(houseOf(lot.venue, lot.sourceId)) || 'inconnue';
  const day = dayOf(lot.observedAt) ?? 'date-inconnue';
  if (lot.kind && EXCHANGE_KINDS.has(lot.kind)) return `bourse:${house}:${day}`;
  if (lot.kind && MARKETPLACE_KINDS.has(lot.kind)) return `plateforme:${house}:${day}:${slug(lot.reference ?? lot.id) || lot.id}`;
  return `enchere:${house}:${day}:${vacationOf(lot.saleName) || '-'}`;
}

/** Rattache les enchères sans vacation à la première vacation nommée (ordre alphabétique) de la même maison, le même jour. */
function resolveSaleKeys(keys: string[]): string[] {
  const named = new Map<string, string>();
  for (const key of [...keys].sort()) {
    if (!key.startsWith('enchere:') || key.endsWith(':-')) continue;
    const prefix = key.slice(0, key.lastIndexOf(':'));
    if (!named.has(prefix)) named.set(prefix, key);
  }
  return keys.map((key) => (key.startsWith('enchere:') && key.endsWith(':-') ? (named.get(key.slice(0, -2)) ?? key) : key));
}

type SaleKeyInput = Pick<CoteLot, 'kind' | 'venue' | 'saleName' | 'observedAt' | 'sourceId' | 'reference' | 'id'>;

/** Nombre de ventes distinctes d'une liste de lots (même rattachement que `computeCote`). */
export function countDistinctSales(lots: SaleKeyInput[]): number {
  return new Set(resolveSaleKeys(lots.map(saleKeyOf))).size;
}

/** Ventes distinctes d'une liste de lots, triées par clé : maison, jour, vacation publiée et lots. */
export function distinctSales<T extends SaleKeyInput>(lots: T[]): { saleKey: string; house: string; day: string; saleName: string | null; lots: T[] }[] {
  const keys = resolveSaleKeys(lots.map(saleKeyOf));
  const groups = new Map<string, T[]>();
  keys.forEach((key, i) => groups.set(key, [...(groups.get(key) ?? []), lots[i]]));
  return [...groups.keys()].sort().map((saleKey) => {
    const members = groups.get(saleKey)!;
    const named = members.map((lot) => lot.saleName).find((name): name is string => Boolean(name)) ?? null;
    return { saleKey, house: houseOf(members[0].venue, members[0].sourceId), day: dayOf(members[0].observedAt) ?? '', saleName: named, lots: members };
  });
}

/** La règle de publication : au moins `minLots` lots ET `minDistinctSales` ventes distinctes. */
export function meetsCoteRule(lots: number, sales: number, rule: { minLots?: number; minDistinctSales?: number } = {}): boolean {
  return lots >= (rule.minLots ?? COTE_MIN_LOTS) && sales >= (rule.minDistinctSales ?? COTE_MIN_DISTINCT_SALES);
}

/**
 * Motif d'exclusion d'un lot par sa licence (#69), ou null : source exclue
 * (`COTE_EXCLUDED_SOURCES`) ou lieu ramené à une maison exclue (eBay).
 */
export function licenceExclusion(lot: Pick<CoteLot, 'sourceId' | 'venue'>): string | null {
  const bySource = COTE_EXCLUDED_SOURCES[lot.sourceId];
  if (bySource) return bySource;
  return lot.venue && COTE_EXCLUDED_HOUSES.has(houseOf(lot.venue, lot.sourceId)) ? COTE_EXCLUDED_SOURCES.ebay : null;
}

// ─── Base fiscale et repères de détail (#199) ────────────────────────────────

/** Bases fiscales d'un prix (`PriceTaxBasis`, définie une seule fois dans `market-data/contract.ts`). */
export const PRICE_TAX_BASES: readonly PriceTaxBasis[] = ['ttc', 'ht', 'in_bond', 'inconnu'];
/** Bases écartées des cotes : pas comparables à un prix TTC payé. */
export const UNTAXED_BASES: ReadonlySet<string> = new Set<PriceTaxBasis>(['ht', 'in_bond']);
/**
 * Marché de référence des repères : Prestige Bottles vend en France (ventes
 * de la plateforme `FR`, euros, TTC). Un repère d'un autre pays est « étranger » :
 * son prix porte la fiscalité et les marges de ce pays (TVA, accises, monopole).
 */
export const REFERENCE_TAX_COUNTRY = 'FR';

/**
 * Base fiscale d'une observation : la valeur déclarée prime ; sinon la TVA
 * publiée (`includesVat`) : vrai → `ttc`, faux → `in_bond` pour une bourse
 * (Liv-ex : hors droits et TVA), `ht` sinon ; non publiée → `ttc` pour un prix
 * de détail (affichage TTC obligatoire au consommateur), `inconnu` sinon.
 */
export function priceTaxBasisOf(input: { kind: string | null; includesVat?: boolean | null; priceTaxBasis?: string | null }): PriceTaxBasis {
  if (input.priceTaxBasis && (PRICE_TAX_BASES as readonly string[]).includes(input.priceTaxBasis) && input.priceTaxBasis !== 'inconnu') {
    return input.priceTaxBasis as PriceTaxBasis;
  }
  if (input.includesVat === true) return 'ttc';
  if (input.includesVat === false) return input.kind === 'transaction_bourse' ? 'in_bond' : 'ht';
  return input.kind === 'prix_marchand' ? 'ttc' : 'inconnu';
}

/**
 * Régime fiscal d'une observation (#199) : pays dont la fiscalité s'applique
 * (pays du lieu de vente ; aucun pour un prix in bond, sous douane) et
 * accises comprises (vrai pour un prix de détail TTC, faux in bond, inconnu
 * sinon).
 */
export function taxRegimeOf(input: { kind: string | null; includesVat?: boolean | null; priceTaxBasis?: string | null; country?: string | null }): {
  taxCountry: string | null;
  priceTaxBasis: PriceTaxBasis;
  includesExcise: boolean | null;
} {
  const priceTaxBasis = priceTaxBasisOf(input);
  const country = typeof input.country === 'string' && /^[A-Za-z]{2}$/.test(input.country.trim()) ? input.country.trim().toUpperCase() : null;
  return {
    taxCountry: priceTaxBasis === 'in_bond' ? null : country,
    priceTaxBasis,
    includesExcise: priceTaxBasis === 'in_bond' ? false : priceTaxBasis === 'ttc' && input.kind === 'prix_marchand' ? true : null,
  };
}

const TAX_BASIS_LABELS: Readonly<Record<PriceTaxBasis, string>> = { ttc: 'TTC', ht: 'HT', in_bond: 'in bond (hors droits et TVA)', inconnu: 'base fiscale inconnue' };
const TAX_BASIS_LABELS_ES: Readonly<Record<PriceTaxBasis, string>> = { ttc: 'con IVA', ht: 'sin IVA', in_bond: 'in bond (sin impuestos especiales ni IVA)', inconnu: 'base fiscal desconocida' };

/** « SE, TTC, accises incluses » : pays et régime d'un prix, lisibles. */
export function taxRegimeLabel(
  regime: { taxCountry: string | null; priceTaxBasis: PriceTaxBasis; includesExcise: boolean | null },
  lang: CoteLang = 'fr',
): string {
  const say = sayIn(lang);
  const excise =
    regime.includesExcise === true ? say(', accises incluses', ', impuestos especiales incluidos') : regime.includesExcise === false ? say(', hors accises', ', sin impuestos especiales') : '';
  return `${regime.taxCountry ?? say('pays inconnu', 'país desconocido')}, ${(lang === 'es' ? TAX_BASIS_LABELS_ES : TAX_BASIS_LABELS)[regime.priceTaxBasis]}${excise}`;
}

/** Monopoles d'État : une fiche produit par article, identifiée par son numéro. */
export const MONOPOLY_HOUSES: ReadonlySet<string> = new Set(['Systembolaget', 'Vinmonopolet', 'Alko', 'SAQ', 'LCBO']);

/**
 * Numéro d'article d'une fiche de monopole lu dans son adresse : derniers
 * chiffres du chemin (`/9038501`, `/produkt/vin/pingus-9038501/`, `/p/4348701`,
 * `/en/unico-47069`). Null sans numéro.
 */
export function productIdOf(url: string | null | undefined): string | null {
  if (!url) return null;
  let path: string;
  try {
    path = new URL(url).pathname;
  } catch {
    return null;
  }
  const match = path.match(/(?:^|[/-])(\d{4,})\/?$/);
  return match ? match[1] : null;
}

/**
 * Identité d'un prix de détail (#199) : une fiche de monopole = lieu +
 * numéro d'article, quelle que soit la forme de son adresse (deux relevés de
 * la même fiche ne font qu'un repère, le plus récent). Les autres prix
 * (relevés en magasin, statistiques d'agrégateur) restent chacun le leur.
 */
export function retailSheetKey(observation: { id: string; sourceId: string; venue: string | null; url: string | null }): string {
  const house = houseOf(observation.venue, observation.sourceId);
  const product = MONOPOLY_HOUSES.has(house) ? productIdOf(observation.url) : null;
  return product ? `fiche:${slug(house)}:${product}` : `prix:${observation.sourceId}:${observation.id}`;
}

/**
 * Un repère par fiche (#199) : garde, pour chaque fiche, l'observation la
 * plus récente (à date égale, le plus grand identifiant). Ordre conservé.
 */
export function latestPerSheet<T extends { id: string; sourceId: string; venue: string | null; url: string | null; observedAt: string }>(observations: readonly T[]): T[] {
  const best = new Map<string, T>();
  for (const observation of observations) {
    const key = retailSheetKey(observation);
    const current = best.get(key);
    if (!current || observation.observedAt > current.observedAt || (observation.observedAt === current.observedAt && observation.id > current.id)) {
      best.set(key, observation);
    }
  }
  const kept = new Set(best.values());
  return observations.filter((observation) => kept.has(observation));
}

/** Nature admise dans une cote (vente conclue). Null : vente de nature non précisée (jeu local). */
export function isCoteKind(kind: string | null | undefined): boolean {
  return kind === null || kind === undefined || COTE_KIND_SET.has(kind);
}

/**
 * Prix net comparable d'une vente (€ / 75 cl) : un prix marteau dont la
 * commission acheteur n'est pas incluse et dont le taux est connu est majoré
 * de ce taux. Même règle que `netComparablePrice` du schéma canonique.
 */
export function netPriceEur75cl(input: {
  kind: string | null;
  priceEur75cl: number;
  includesBuyerPremium?: boolean | null;
  buyerPremiumPct?: number | null;
}): number {
  const auction = input.kind !== null && AUCTION_KINDS.has(input.kind);
  const included = input.includesBuyerPremium ?? input.kind === 'enchere_frais_inclus';
  const pct = typeof input.buyerPremiumPct === 'number' && input.buyerPremiumPct >= 0 && input.buyerPremiumPct <= 60 ? input.buyerPremiumPct : null;
  if (auction && !included && pct) return round2(input.priceEur75cl * (1 + pct / 100));
  return round2(input.priceEur75cl);
}

// ─── Confiance ───────────────────────────────────────────────────────────────

export interface MarketConfidenceInputs {
  basis: 'ventes-conclues' | 'prix-de-detail' | 'donnees-insuffisantes';
  /** Ventes distinctes (cote) ou prix retenus (repère de détail). */
  count: number;
  sources: number;
  /** Maisons distinctes (cote) ou lieux de relevé distincts (repère de détail). */
  venues: number;
  medianAgeDays: number | null;
  dispersion: number | null;
  unknownPremiums: number;
}

/**
 * Barème de confiance unique (0-100), uniquement fondé sur les données :
 * - volume (≤ 30), en ventes distinctes : 1 → 4, 2 → 8, 3-4 → 16, 5-9 → 24, ≥ 10 → 30 ;
 * - indépendance (≤ 25) : sources distinctes 1 → 4, 2 → 10, ≥ 3 → 15, plus
 *   maisons (ou lieux) distincts 2 → +3, 3-4 → +6, ≥ 5 → +10 ;
 * - fraîcheur (≤ 20), âge médian : ≤ 90 j → 20, ≤ 180 → 15, ≤ 365 → 10, ≤ 730 → 5 ;
 * - dispersion (≤ 15), (P75 − P25) / médiane, seulement avec ≥ 3 ventes
 *   d'au moins 2 maisons : ≤ 10 % → 15, ≤ 25 % → 10, ≤ 50 % → 5 ;
 * - nature (≤ 10) : ventes conclues → 10 ;
 * - − 5 si des prix marteau n'ont pas de frais acheteur connus.
 * Plafonds : 60 pour un repère « prix de détail », 20 sans données
 * suffisantes. Niveau : ≥ 70 élevée, ≥ 45 moyenne, sinon faible.
 */
export function marketConfidence(input: MarketConfidenceInputs, lang: CoteLang = 'fr'): CoteConfidence {
  const reasons = reasonList(lang);
  let score = 0;
  const sales = input.basis !== 'prix-de-detail';

  const n = input.count;
  const volume = n >= 10 ? 30 : n >= 5 ? 24 : n >= 3 ? 16 : n === 2 ? 8 : n === 1 ? 4 : 0;
  score += volume;
  reasons.add('confiance.volume', { nombre: n, unite: sales ? 'ventes' : 'observations', points: volume, max: 30 },
    `Volume : ${sales ? plural(n, 'vente distincte retenue', 'ventes distinctes retenues') : plural(n, 'observation retenue', 'observations retenues')} (+${volume}/30)`,
    `Volumen: ${sales ? plural(n, 'venta distinta seleccionada', 'ventas distintas seleccionadas') : plural(n, 'observación seleccionada', 'observaciones seleccionadas')} (+${volume}/30)`,
  );

  const sourcePoints = input.sources >= 3 ? 15 : input.sources === 2 ? 10 : input.sources === 1 ? 4 : 0;
  const venuePoints = input.venues >= 5 ? 10 : input.venues >= 3 ? 6 : input.venues === 2 ? 3 : 0;
  score += sourcePoints + venuePoints;
  reasons.add('confiance.independance', { sources: input.sources, lieux: input.venues, unite: sales ? 'maisons' : 'lieux', points: sourcePoints + venuePoints, max: 25 },
    `Indépendance : ${plural(input.sources, 'source')}, ${sales ? plural(input.venues, 'maison distincte', 'maisons distinctes') : plural(input.venues, 'lieu distinct', 'lieux distincts')} (+${sourcePoints + venuePoints}/25)` +
      (input.sources <= 1 ? ' — pas de recoupement entre sources' : ''),
    `Independencia: ${plural(input.sources, 'fuente', 'fuentes')}, ${sales ? plural(input.venues, 'casa distinta', 'casas distintas') : plural(input.venues, 'lugar distinto', 'lugares distintos')} (+${sourcePoints + venuePoints}/25)` +
      (input.sources <= 1 ? ' — sin contraste entre fuentes' : ''),
  );

  const age = input.medianAgeDays;
  const freshness = age === null ? 0 : age <= 90 ? 20 : age <= 180 ? 15 : age <= 365 ? 10 : age <= 730 ? 5 : 0;
  score += freshness;
  reasons.add('confiance.fraicheur', { ageMedianJours: age === null ? null : Math.round(age), points: freshness, max: 20 },
    age === null ? 'Fraîcheur : aucune observation datée (+0/20)' : `Fraîcheur : âge médian ${Math.round(age)} j (+${freshness}/20)`,
    age === null ? 'Actualidad: ninguna observación fechada (+0/20)' : `Actualidad: antigüedad mediana ${Math.round(age)} días (+${freshness}/20)`,
  );

  const d = input.dispersion;
  const measurable = n >= 3 && input.venues >= 2 && d !== null;
  const dispersion = !measurable ? 0 : d <= 0.1 ? 15 : d <= 0.25 ? 10 : d <= 0.5 ? 5 : 0;
  score += dispersion;
  const dispersionParams = { ratio: measurable ? d : null, unite: sales ? 'ventes' : 'observations', points: dispersion, max: 15 } as const;
  if (measurable) {
    reasons.add('confiance.dispersion', { ...dispersionParams, motif: null },
      `Dispersion : (P75 − P25) / médiane = ${decimal(d * 100, 0)} % (+${dispersion}/15)`,
      `Dispersión: (P75 − P25) / mediana = ${decimal(d * 100, 0)} % (+${dispersion}/15)`,
    );
  } else if (n < 3) {
    reasons.add('confiance.dispersion', { ...dispersionParams, motif: 'trop-peu' },
      `Dispersion : non mesurable sous 3 ${sales ? 'ventes distinctes' : 'observations'} (+0/15)`,
      `Dispersión: no medible con menos de 3 ${sales ? 'ventas distintas' : 'observaciones'} (+0/15)`,
    );
  } else {
    reasons.add('confiance.dispersion', { ...dispersionParams, motif: 'lieu-unique' },
      sales ? 'Dispersion : non significative, une seule maison (+0/15)' : 'Dispersion : non significative, un seul lieu de relevé (+0/15)',
      sales ? 'Dispersión: no significativa, una sola casa (+0/15)' : 'Dispersión: no significativa, un solo lugar de observación (+0/15)',
    );
  }

  const nature = input.basis === 'ventes-conclues' ? 10 : 0;
  score += nature;
  const natureText = {
    'ventes-conclues': ['Nature : ventes conclues, prix réellement payés (+10/10)', 'Naturaleza: ventas cerradas, precios realmente pagados (+10/10)'],
    'prix-de-detail': ['Nature : prix de détail en magasin, pas une valeur de revente (+0/10)', 'Naturaleza: precio minorista en tienda, no un valor de reventa (+0/10)'],
    'donnees-insuffisantes': ['Nature : données insuffisantes (+0/10)', 'Naturaleza: datos insuficientes (+0/10)'],
  }[input.basis];
  reasons.add('confiance.nature', { nature: input.basis, points: nature, max: 10 }, natureText[0], natureText[1]);

  if (input.unknownPremiums > 0) {
    score -= 5;
    reasons.add('confiance.frais-inconnus', { lots: input.unknownPremiums, points: -5 },
      `${plural(input.unknownPremiums, 'prix marteau')} sans frais acheteur connus : borne basse (−5)`,
      `${plural(input.unknownPremiums, 'precio de martillo', 'precios de martillo')} sin comisión del comprador conocida: límite inferior (−5)`,
    );
  }

  score = Math.max(0, Math.min(100, score));
  if (input.basis === 'prix-de-detail' && score > RETAIL_CONFIDENCE_CAP) {
    score = RETAIL_CONFIDENCE_CAP;
    reasons.add('confiance.plafond', { plafond: RETAIL_CONFIDENCE_CAP, nature: input.basis }, `Plafond ${RETAIL_CONFIDENCE_CAP}/100 : un prix de détail n'est jamais une cote`, `Tope ${RETAIL_CONFIDENCE_CAP}/100: un precio minorista nunca es una cotización`);
  }
  if (input.basis === 'donnees-insuffisantes' && score > INSUFFICIENT_CONFIDENCE_CAP) {
    score = INSUFFICIENT_CONFIDENCE_CAP;
    reasons.add('confiance.plafond', { plafond: INSUFFICIENT_CONFIDENCE_CAP, nature: input.basis }, `Plafond ${INSUFFICIENT_CONFIDENCE_CAP}/100 : données insuffisantes`, `Tope ${INSUFFICIENT_CONFIDENCE_CAP}/100: datos insuficientes`);
  }
  const level: CoteConfidenceLevel = score >= 70 ? 'eleve' : score >= 45 ? 'moyen' : 'faible';
  return { score, level, reasons: reasons.texts, reasonCodes: reasons.codes };
}

export const CONFIDENCE_LABELS: Readonly<Record<CoteConfidenceLevel, string>> = { faible: 'faible', moyen: 'moyenne', eleve: 'élevée' };
export const CONFIDENCE_LABELS_ES: Readonly<Record<CoteConfidenceLevel, string>> = { faible: 'baja', moyen: 'media', eleve: 'alta' };

// ─── Décision (#70) ──────────────────────────────────────────────────────────

/** Ce que l'on fait d'une cote : ne rien publier, la publier comme indicative, ou confirmée. */
export type CoteDecision = 'abstention' | 'indicatif' | 'confirmee';

/** Seuils de la table de décision (score de confiance 0-100), mêmes bornes que les niveaux. */
export const DECISION_THRESHOLDS = { confirmee: 70, indicatif: 45 } as const;

export const DECISION_LABELS: Readonly<Record<CoteDecision, string>> = {
  abstention: 'Abstention : aucune cote publiée',
  indicatif: 'Cote indicative : à confirmer par une expertise',
  confirmee: 'Cote confirmée',
};
const DECISION_LABELS_ES: Readonly<Record<CoteDecision, string>> = {
  abstention: 'Abstención: no se publica ninguna cotización',
  indicatif: 'Cotización indicativa: debe confirmarla un peritaje',
  confirmee: 'Cotización confirmada',
};

/**
 * Table de décision codée (#70), appliquée à la confiance mesurée :
 *
 * | Base                  | Confiance            | Décision    |
 * | --------------------- | -------------------- | ----------- |
 * | données insuffisantes | —                    | abstention  |
 * | ventes conclues       | score ≥ 70 (élevée)  | confirmée   |
 * | ventes conclues       | score < 70           | indicative  |
 *
 * Le seuil de 45 (moyenne / faible) ne change pas la décision : le backtest
 * (docs/demo/backtest-cotes.md) ne mesure pas d'écart d'erreur entre ces
 * niveaux (n trop petit) ; une cote faible reste indicative et le dit.
 */
export function coteDecision(
  basis: CoteBasis | 'prix-de-detail',
  confidence: Pick<CoteConfidence, 'score'>,
  lang: CoteLang = 'fr',
): { decision: CoteDecision; label: string } {
  const decision: CoteDecision = basis !== 'ventes-conclues' ? 'abstention' : confidence.score >= DECISION_THRESHOLDS.confirmee ? 'confirmee' : 'indicatif';
  return { decision, label: (lang === 'es' ? DECISION_LABELS_ES : DECISION_LABELS)[decision] };
}

// ─── Calcul ──────────────────────────────────────────────────────────────────

function ruleText(minLots: number, minSales: number, lookbackDays: number, lang: 'fr' | 'es' = 'fr'): string {
  const years = decimal(lookbackDays / 365, 0);
  return lang === 'es'
    ? `mínimo ${minLots} lotes y ${minSales} ventas distintas en ${years} años`
    : `minimum ${minLots} lots et ${minSales} ventes distinctes sur ${years} ans`;
}

/** Mention des prix écartés par leur licence (eBay, #69), à la suite d'un motif. */
export function licenceNote(count: number, lang: 'fr' | 'es' = 'fr'): string {
  if (count <= 0) return '';
  return lang === 'es'
    ? ` ${plural(count, 'precio de eBay descartado', 'precios de eBay descartados')}: la licencia de la API de eBay prohíbe modelizar precios.`
    : ` ${plural(count, 'prix eBay non retenu', 'prix eBay non retenus')} : la licence de l'API eBay interdit la modélisation de prix.`;
}

/**
 * Motif lisible de l'absence de cote (« données insuffisantes »). `lang` :
 * paramètre plutôt qu'import, le module restant sans import d'exécution (#203).
 */
export function insufficientCoteReason(
  lots: number,
  sales: number,
  rule: { minLots?: number; minDistinctSales?: number; lookbackDays?: number } = {},
  lang: 'fr' | 'es' = 'fr',
): string {
  const minLots = rule.minLots ?? COTE_MIN_LOTS;
  const minSales = rule.minDistinctSales ?? COTE_MIN_DISTINCT_SALES;
  const text = ruleText(minLots, minSales, rule.lookbackDays ?? COTE_LOOKBACK_DAYS, lang);
  if (lang === 'es') {
    if (lots === 0) return `Datos insuficientes: no se ha encontrado ninguna venta cerrada (${text}). No se estima ninguna cotización.`;
    const from = sales === 1 ? 'de una sola venta' : `de ${sales} ventas distintas`;
    return `Datos insuficientes: ${plural(lots, 'lote vendido', 'lotes vendidos')} ${from} (${text}). No se estima ninguna cotización.`;
  }
  if (lots === 0) return `Données insuffisantes : aucune vente conclue trouvée (${text}). Aucune cote n'est estimée.`;
  const from = sales === 1 ? "d'une seule vente" : `de ${sales} ventes distinctes`;
  return `Données insuffisantes : ${plural(lots, 'lot vendu', 'lots vendus')} ${from} (${text}). Aucune cote n'est estimée.`;
}

/**
 * Cote d'UN vin × millésime à la date `asOf`, depuis ses lots vendus (toutes
 * natures acceptées : seules les ventes conclues sont retenues).
 */
export function computeCote(lots: readonly CoteLot[], options: CoteOptions): CoteResult {
  const asOfTime = toTime(options.asOf);
  if (Number.isNaN(asOfTime)) throw new Error('computeCote : date asOf invalide');
  const asOf = new Date(asOfTime).toISOString();
  const minLots = options.minLots ?? COTE_MIN_LOTS;
  const minSales = options.minDistinctSales ?? COTE_MIN_DISTINCT_SALES;
  const lookbackDays = options.lookbackDays ?? COTE_LOOKBACK_DAYS;
  const halfLifeDays = options.halfLifeDays ?? RECENCY_HALF_LIFE_DAYS;
  const tolerance = (options.futureToleranceDays ?? FUTURE_TOLERANCE_DAYS) * DAY;
  const bySale = (options.weighting ?? 'vente') === 'vente';
  const lang = options.lang ?? 'fr';
  const say = sayIn(lang);
  const years = decimal(lookbackDays / 365, 0);

  const excluded: CoteExclusions = { notRealized: 0, licence: 0, untaxed: 0, withoutPrice: 0, tooOld: 0, future: 0 };
  const kept: { lot: CoteLot; price: number; time: number; day: string }[] = [];
  for (const lot of lots) {
    if (licenceExclusion(lot)) {
      excluded.licence += 1;
      continue;
    }
    if (!isCoteKind(lot.kind)) {
      excluded.notRealized += 1;
      continue;
    }
    if (!options.includeUntaxed && UNTAXED_BASES.has(priceTaxBasisOf({ kind: lot.kind, priceTaxBasis: lot.priceTaxBasis }))) {
      excluded.untaxed += 1;
      continue;
    }
    const price = lot.priceEur75cl;
    const day = dayOf(lot.observedAt);
    // Une vente est datée au jour : âge et fenêtres se mesurent depuis 00:00 UTC de ce jour.
    const time = day ? Date.parse(`${day}T00:00:00Z`) : Number.NaN;
    if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0 || Number.isNaN(time) || !day) {
      excluded.withoutPrice += 1;
      continue;
    }
    if (tolerance > 0 ? time > asOfTime + tolerance : time >= asOfTime) {
      excluded.future += 1;
      continue;
    }
    if ((asOfTime - time) / DAY > lookbackDays) {
      excluded.tooOld += 1;
      continue;
    }
    kept.push({ lot, price: round2(price), time, day });
  }
  // Ordre canonique : le résultat ne dépend pas de l'ordre d'entrée.
  kept.sort((a, b) => b.day.localeCompare(a.day) || a.price - b.price || a.lot.id.localeCompare(b.lot.id));

  const keys = resolveSaleKeys(kept.map((k) => saleKeyOf(k.lot)));
  const lotsPerSale = new Map<string, number>();
  for (const key of keys) lotsPerSale.set(key, (lotsPerSale.get(key) ?? 0) + 1);

  const comparables: CoteComparable[] = kept.map(({ lot, price, time, day }, i) => {
    const ageDays = Math.max(0, (asOfTime - time) / DAY);
    const format = lot.format || 'bouteille';
    const formatWeight = format === 'bouteille' ? 1 : NON_STANDARD_FORMAT_WEIGHT;
    const share = bySale ? lotsPerSale.get(keys[i])! : 1;
    return {
      id: lot.id,
      sourceId: lot.sourceId,
      kind: lot.kind,
      priceEur75cl: price,
      day,
      format,
      venue: lot.venue,
      house: houseOf(lot.venue, lot.sourceId),
      saleName: lot.saleName,
      saleKey: keys[i],
      country: lot.country,
      currency: lot.currency,
      reference: lot.reference,
      provenance: lot.provenance ?? null,
      lotsInSale: lotsPerSale.get(keys[i])!,
      weight: Number(((Math.pow(0.5, ageDays / halfLifeDays) * formatWeight) / share).toFixed(6)),
      ageDays: Number(ageDays.toFixed(3)),
    };
  });

  const lotsCount = comparables.length;
  const salesCount = lotsPerSale.size;
  const sources = new Set(comparables.map((c) => c.sourceId)).size;
  const houses = new Set(comparables.map((c) => c.house)).size;
  const countries = [...new Set(comparables.map((c) => c.country).filter((c): c is string => Boolean(c)))].sort();
  const currencies = [...new Set(comparables.map((c) => c.currency).filter((c): c is string => Boolean(c)))].sort();
  const saleAges = [...lotsPerSale.keys()].map((key) => Math.min(...comparables.filter((c) => c.saleKey === key).map((c) => c.ageDays)));
  const medianAge = median(saleAges);
  const medianAgeDays = medianAge === null ? null : Math.round(medianAge);
  const days = comparables.map((c) => c.day).sort();
  const dateRange = days.length ? { from: days[0], to: days[days.length - 1] } : null;
  const basis: CoteBasis = meetsCoteRule(lotsCount, salesCount, { minLots, minDistinctSales: minSales }) ? 'ventes-conclues' : 'donnees-insuffisantes';
  const unknownPremiums = kept.filter((k) => k.lot.buyerPremiumUnknown).length;

  const steps = reasonList(lang);
  steps.add('cote.observations', { recues: lots.length, lotsRetenus: lotsCount, fenetreJours: lookbackDays },
    `${plural(lots.length, 'observation reçue', 'observations reçues')} ; ` +
      `${plural(lotsCount, 'lot vendu retenu', 'lots vendus retenus')} (vente conclue, prix net comparable connu, moins de ${years} ans).`,
    `${plural(lots.length, 'observación recibida', 'observaciones recibidas')}; ` +
      `${plural(lotsCount, 'lote vendido seleccionado', 'lotes vendidos seleccionados')} (venta cerrada, precio neto comparable conocido, menos de ${years} años).`,
  );
  const dropped = [
    excluded.notRealized ? say(`${excluded.notRealized} qui ne sont pas des ventes conclues`, `${excluded.notRealized} que no son ventas cerradas`) : '',
    excluded.licence ? say(`${excluded.licence} eBay (licence de l'API : pas de modélisation de prix)`, `${excluded.licence} de eBay (licencia de la API: sin modelización de precios)`) : '',
    excluded.untaxed
      ? say(
          `${excluded.untaxed} hors taxes ou in bond (prix hors droits et TVA, non comparable à un prix TTC)`,
          `${excluded.untaxed} sin impuestos o in bond (precio sin impuestos especiales ni IVA, no comparable con un precio con IVA)`,
        )
      : '',
    excluded.withoutPrice ? say(`${excluded.withoutPrice} sans prix comparable`, `${excluded.withoutPrice} sin precio comparable`) : '',
    excluded.tooOld ? say(`${excluded.tooOld} de plus de ${years} ans`, `${excluded.tooOld} de más de ${years} años`) : '',
    excluded.future ? say(`${excluded.future} postérieure(s) à la date d'estimation`, `${excluded.future} posterior(es) a la fecha de estimación`) : '',
  ].filter(Boolean);
  if (dropped.length) {
    steps.add('cote.ecartees', {
      nonConclues: excluded.notRealized, licence: excluded.licence, horsTaxes: excluded.untaxed,
      sansPrix: excluded.withoutPrice, tropAnciennes: excluded.tooOld, futures: excluded.future, fenetreJours: lookbackDays,
    }, `Écartées : ${dropped.join(', ')}.`, `Descartadas: ${dropped.join(', ')}.`);
  }
  if (lotsCount > 0) {
    steps.add('cote.ventes-distinctes', { lots: lotsCount, ventes: salesCount, maisons: houses },
      `Ventes distinctes : ${plural(lotsCount, 'lot', 'lots')} issus de ${plural(salesCount, 'vente', 'ventes')} ` +
        `(maison + date + vacation ; bourse : place + jour ; plateforme : annonce), ${plural(houses, 'maison', 'maisons')}.`,
      `Ventas distintas: ${plural(lotsCount, 'lote', 'lotes')} procedentes de ${plural(salesCount, 'venta', 'ventas')} ` +
        `(casa + fecha + sesión; bolsa: plaza + día; plataforma: anuncio), ${plural(houses, 'casa', 'casas')}.`,
    );
  }

  let low: number | null = null;
  let mid: number | null = null;
  let high: number | null = null;
  let dispersion: number | null = null;
  let insufficientReason: string | null = null;
  let insufficientReasonCode: CodedReason | null = null;
  if (basis === 'ventes-conclues') {
    steps.add('cote.base', { ventes: salesCount, lots: lotsCount, minVentes: minSales, minLots },
      `Base : ${plural(salesCount, 'vente distincte', 'ventes distinctes')} (minimum ${minSales}) et ${plural(lotsCount, 'lot')} (minimum ${minLots}) — une cote fondée sur des prix réellement payés.`,
      `Base: ${plural(salesCount, 'venta distinta', 'ventas distintas')} (mínimo ${minSales}) y ${plural(lotsCount, 'lote', 'lotes')} (mínimo ${minLots}): una cotización basada en precios realmente pagados.`,
    );
    const entries = comparables.map((c) => ({ value: c.priceEur75cl, weight: c.weight }));
    low = weightedQuantile(entries, 0.25);
    mid = weightedQuantile(entries, 0.5);
    high = weightedQuantile(entries, 0.75);
    dispersion = mid > 0 ? Number(((high - low) / mid).toFixed(4)) : null;
    const values = comparables.map((c) => c.priceEur75cl);
    const newest = comparables[0];
    const oldest = comparables[comparables.length - 1];
    const priceRange = `${formatEuro(Math.min(...values))} ${say('à', 'a')} ${formatEuro(Math.max(...values))}`;
    steps.add('cote.prix-nets', { minEur: Math.min(...values), maxEur: Math.max(...values) },
      `Prix nets comparables (€ TTC payés / 75 cl, frais acheteur inclus) : de ${priceRange}.`,
      `Precios netos comparables (€ con IVA pagados / 75 cl, comisión del comprador incluida): de ${priceRange}.`,
    );
    steps.add('cote.ponderation', {
      demiVieJours: halfLifeDays, poidsAutreFormat: NON_STANDARD_FORMAT_WEIGHT, parVente: bySale,
      plusRecente: newest.day, poidsPlusRecente: newest.weight, plusAncienne: oldest.day, poidsPlusAncienne: oldest.weight,
    },
      `Pondération : chaque vente pèse 0,5^(âge en jours / ${halfLifeDays}) × (1 en 75 cl, ${decimal(NON_STANDARD_FORMAT_WEIGHT, 1)} pour un autre format)` +
        `${bySale ? ', partagé entre ses lots' : ' (règle « un lot = un poids »)'} ; ` +
        `plus récente le ${newest.day} (poids ${decimal(newest.weight, 3)}), plus ancienne le ${oldest.day} (poids ${decimal(oldest.weight, 3)}).`,
      `Ponderación: cada venta pesa 0,5^(antigüedad en días / ${halfLifeDays}) × (1 en 75 cl, ${decimal(NON_STANDARD_FORMAT_WEIGHT, 1)} para otro formato)` +
        `${bySale ? ', repartido entre sus lotes' : ' (regla «un lote = un peso»)'}; ` +
        `la más reciente el ${newest.day} (peso ${decimal(newest.weight, 3)}), la más antigua el ${oldest.day} (peso ${decimal(oldest.weight, 3)}).`,
    );
    steps.add('cote.fourchette', { basEur: low, medianeEur: mid, hautEur: high },
      `Fourchette = quantiles pondérés P25 / médiane / P75 : ${formatEuro(low)} / ${formatEuro(mid)} / ${formatEuro(high)}.`,
      `Horquilla = cuantiles ponderados P25 / mediana / P75: ${formatEuro(low)} / ${formatEuro(mid)} / ${formatEuro(high)}.`,
    );
    if (dispersion !== null) {
      steps.add('cote.dispersion', { ratio: dispersion }, `Dispersion (P75 − P25) / médiane : ${decimal(dispersion * 100, 0)} %.`, `Dispersión (P75 − P25) / mediana: ${decimal(dispersion * 100, 0)} %.`);
    }
    if (countries.length || currencies.length) {
      steps.add('cote.lieux', { pays: countries, devises: currencies },
        `Lieux de vente : ${countries.length ? countries.join(', ') : 'pays non publié'} ; devises publiées : ${currencies.length ? currencies.join(', ') : 'non précisées'}.`,
        `Lugares de venta: ${countries.length ? countries.join(', ') : 'país no publicado'}; divisas publicadas: ${currencies.length ? currencies.join(', ') : 'no indicadas'}.`,
      );
    }
  } else {
    const abstention = (l: CoteLang) =>
      insufficientCoteReason(lotsCount, salesCount, { minLots, minDistinctSales: minSales, lookbackDays }, l) + licenceNote(excluded.licence, l);
    insufficientReason = abstention(lang);
    const params = { lots: lotsCount, ventes: salesCount, minLots, minVentes: minSales, fenetreJours: lookbackDays, prixEbayEcartes: excluded.licence };
    insufficientReasonCode = { code: 'cote.insuffisante', params };
    steps.add('cote.insuffisante', params, abstention('fr'), abstention('es'));
  }
  if (unknownPremiums > 0) {
    steps.add('cote.frais-inconnus', { lots: unknownPremiums },
      `${plural(unknownPremiums, 'prix marteau')} sans taux de frais acheteur connu : pris tels quels (borne basse).`,
      `${plural(unknownPremiums, 'precio de martillo', 'precios de martillo')} sin tasa de comisión del comprador conocida: se toman tal cual (límite inferior).`,
    );
  }

  const confidence = marketConfidence({
    basis,
    count: salesCount,
    sources,
    venues: houses,
    medianAgeDays: medianAge,
    dispersion,
    unknownPremiums,
  }, lang);
  steps.add('cote.confiance', { score: confidence.score, niveau: confidence.level },
    `Confiance ${confidence.score}/100 (${CONFIDENCE_LABELS[confidence.level]}).`,
    `Confianza ${confidence.score}/100 (${CONFIDENCE_LABELS_ES[confidence.level]}).`,
  );
  const decision = coteDecision(basis, confidence, lang);
  steps.add('cote.decision', { decision: decision.decision }, `Décision : ${decision.label}.`, `Decisión: ${decision.label}.`);

  return {
    basis,
    low,
    mid,
    high,
    lotsCount,
    salesCount,
    sourcesCount: sources,
    housesCount: houses,
    countries,
    currencies,
    medianAgeDays,
    dispersion,
    dateRange,
    comparables,
    excluded,
    confidence,
    decision: decision.decision,
    insufficientReason,
    insufficientReasonCode,
    explanation: steps.texts,
    explanationCodes: steps.codes,
    asOf,
    rule: { minLots, minDistinctSales: minSales, lookbackDays, halfLifeDays },
    methodVersion: COTE_METHOD_VERSION,
  };
}
