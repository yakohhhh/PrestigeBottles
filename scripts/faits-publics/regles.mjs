/**
 * Règles de tri des faits publics collectés (docs/donnees-faits-publics.md) :
 * fonctions pures, partagées par `mettre-a-jour.mjs` et ses tests.
 *
 * Une ligne candidate suit le format de collecte (gabarit d'import + titre de
 * la page source, date de publication, citation courte `evidence`, `notes`).
 * Chaque règle écarte une ligne avec un motif lisible, ou la normalise.
 */

import { COTE_LOOKBACK_DAYS, COTE_MIN_DISTINCT_SALES, countDistinctSales, distinctSales, isCoteKind, meetsCoteRule, priceTaxBasisOf, retailSheetKey, UNTAXED_BASES } from '../../backend/src/market/cote.ts';

/** Premier jour des taux de référence de la BCE. */
export const FIRST_ECB_DAY = '1999-01-04';
/** Devises publiées par la BCE : conversion possible au taux du jour de la vente. */
export const ECB_CURRENCIES = new Set(['EUR', 'USD', 'GBP', 'CHF', 'HKD', 'SGD', 'JPY', 'AUD', 'CAD', 'CNY', 'SEK', 'NOK', 'DKK', 'NZD', 'KRW', 'ZAR']);
/**
 * Taux approximatifs (1 EUR = x) pour le seul contrôle de vraisemblance (BCE du
 * 16/10/2026 pour les 9 devises suivies, ordre de grandeur pour les autres) ;
 * le pipeline applique le taux BCE du jour de chaque vente.
 */
export const APPROX_RATES = {
  EUR: 1, USD: 1.1253, GBP: 0.84385, CHF: 0.9272, HKD: 8.8316, SGD: 1.4395, JPY: 177.82, AUD: 1.6171, CAD: 1.5935, CNY: 7.524,
  SEK: 11.2, NOK: 11.7, DKK: 7.46, NZD: 1.9, KRW: 1550, ZAR: 20,
};
export const FORMAT_ML = { 'demi-bouteille': 375, bouteille: 750, magnum: 1500, 'double-magnum': 3000, jeroboam: 4500, rehoboam: 4500, mathusalem: 6000, imperiale: 6000 };
export const KINDS = new Set(['enchere_frais_inclus', 'enchere_marteau', 'transaction_bourse', 'prix_marchand']);
/** Au plus 12 lots par vente : quelques lots, jamais le tableau de résultats d'une vente. */
export const MAX_PER_SALE = 12;
/** Seuil du pipeline : 50 € / 75 cl, appliqué tel quel à un prix en euros. */
export const MIN_EUR_75CL = 50;
/**
 * Seuil hors euro : le taux approximatif peut s'écarter du taux BCE du jour de
 * la vente, la marge évite de garder une ligne que le pipeline refuserait.
 */
export const MIN_EUR_75CL_HORS_EURO = 60;

const NV_WINE_TYPES = new Set(['champagne', 'vin_effervescent', 'vin_mute']);
const FORBIDDEN_HOSTS = [/(^|\.)vivino\.com$/, /(^|\.)cellartracker\.com$/];
const PRIMARY_HOSTS = /sothebys|christies|acker|zachys|hdhwine|bonhams|baghera|liv-ex|systembolaget|vinmonopolet|alko|saq|lcbo|drouot|millon|waddingtons|straussart/;

export const FIELD_ORDER = [
  'wine_name', 'producer', 'vintage', 'wine_type', 'kind', 'price', 'currency', 'format', 'lot_quantity', 'includes_buyer_premium',
  'buyer_premium_pct', 'buyer_premium_basis', 'includes_vat', 'observed_at', 'country', 'venue', 'sale_name', 'lot_number', 'url',
  'external_ref', 'license', 'source_title', 'source_published_at', 'notes',
];

const text = (value) => (value === null || value === undefined ? undefined : String(value).trim() || undefined);

export const slug = (value) =>
  String(value)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** Prix en € pour 75 cl, exact en euros, approximatif hors euro (contrôle de vraisemblance seulement). */
export function eur75(row) {
  return ((row.price / APPROX_RATES[row.currency]) * 750) / FORMAT_ML[row.format];
}

/** Prix approximatif en € pour 75 cl, arrondi à l'euro (affichage). */
export function approxEur75(row) {
  return Math.round(eur75(row));
}

/** Seuil appliqué à une ligne : 50 € exacts en euros, marge de change seulement hors euro. */
export function minEur75(currency) {
  return currency === 'EUR' ? MIN_EUR_75CL : MIN_EUR_75CL_HORS_EURO;
}

/** Note d'une ligne dont le taux de frais est le maximum publié par une plateforme, pas celui de la maison (Auctionet). */
const TAUX_A_VALIDER = /buyer_premium_basis: ?maximum_publie/i;

/**
 * Frais acheteur lus sur la page (`publie`) ou déduits (`deduit`) : un montant
 * égal à un prix marteau rond majoré du taux de la maison est une déduction.
 */
export function premiumBasis(row, evidence) {
  if (row.kind !== 'enchere_frais_inclus' && row.kind !== 'enchere_marteau') return undefined;
  const notes = row.notes ?? '';
  // Taux maximal publié par une plateforme (Auctionet : « max 25 % … plus a hammer fee ») : ni lu pour la vente, ni déduit.
  if (TAUX_A_VALIDER.test(notes)) return 'deduit';
  // « hammer fee » (frais fixe par lot) ne dit pas que le prix est un marteau.
  if (row.kind === 'enchere_marteau' && /adjug|adjudicad|remate|hammer(?! fee)|sans frais|hors frais/i.test(`${evidence ?? ''} ${notes}`)) return 'publie';
  const STATED = /including (the )?buyer['’]?s? premium|includes? (the )?buyer['’]?s? premium|inc\.? premium|incl\.? (buyer['’]?s )?premium|price includes buyer|including premium|premium included|frais (acheteur )?(compris|inclus)|commission acheteur incluse|realised including|realized including|including (vat and )?fees|inclus(ive)? of (the )?buyer|avec frais|hors frais|hammer price plus|buyers? premium: ?\d|comisi[oó]n incluida|con comisi[oó]n/i;
  const PAGE_LEVEL = /((prices?|prix|precios?)[^.;]{0,60}(include|includes|incluent|inclut|inclus|incluyen)[^.;]{0,60}(premium|prime|frais|comisi))|hammer price plus (the )?buyer|(page|communiqué|tableau|colonne|article)[^.]{0,60}(including|includes|inc\. premium|frais compris|frais inclus|Price Includes)|hors prime acheteur de \d/i;
  const OTHER_LOTS = /pour (plusieurs|d'autres|les autres) lots|pour le lot phare|lot jumeau|seulement pour|pour au moins un lot|autres lots de la vente|pour d'autres lots/i;
  const DEDUCED = /non mentionn|non précis|ne précise pas|ne dit rien|sans mention|pas de mention|inférence|inféré|déduit|déduction|marteau rond|× ?1[,.]\d|x ?1[,.]\d|paliers d'adjudication/i;
  if (evidence && STATED.test(evidence)) return 'publie';
  if (OTHER_LOTS.test(notes) || DEDUCED.test(notes)) return 'deduit';
  if (PAGE_LEVEL.test(notes)) return 'publie';
  return 'deduit';
}

/**
 * Taux de frais acheteur à valider : la ligne le signale (`a_valider`, posé par
 * le collecteur Auctionet) ou sa note le dit (`buyer_premium_basis:
 * maximum_publie`, taux maximal de la plateforme et non celui de la maison).
 */
export function tauxAValider(raw) {
  return raw?.a_valider === true || (typeof raw?.a_valider === 'string' && raw.a_valider.trim() !== '') || TAUX_A_VALIDER.test(String(raw?.notes ?? ''));
}

/** Motif d'écart d'une ligne dont le taux de frais reste à valider (docs/donnees-faits-publics.md, fiche de légalité Auctionet). */
export const MOTIF_TAUX_A_VALIDER = 'taux de frais à valider (maximum publié par la plateforme, pas le taux de la maison) : ligne gardée hors du jeu';

/**
 * Prix public d'un produit épuisé ou retiré de la vente : la fiche garde le
 * dernier prix sans dire de quand il date (SAQ notamment), ce n'est pas un
 * prix du jour. Une rupture de livraison avec achat en magasin reste un prix courant.
 */
export function isWithdrawnShelfPrice(notes = '') {
  return (
    /épuisé|sold out|date de fixation non indiquée|dernier prix public|peut être ancien/i.test(notes) ||
    (/not available online/i.test(notes) && /not available in stores/i.test(notes)) ||
    (/non disponible en ligne/i.test(notes) && /(non disponible en succursale|ni en succursale)/i.test(notes)) ||
    (/Kan ikke bestilles/i.test(notes) && /Ikke på lager i noen butikker/i.test(notes))
  );
}

/**
 * Normalise une ligne candidate ou l'écarte. `referentiel` : vins
 * `{ name, producer, wineType }` ; `version` : date du relevé (AAAA-MM-JJ).
 * Renvoie `{ row, evidence }` ou `{ drop: motif }`.
 */
export function normalizeCandidate(raw, { referentiel, version }) {
  if (!raw || typeof raw !== 'object') return { drop: 'ligne non objet' };
  const row = {
    wine_name: text(raw.wine_name),
    producer: text(raw.producer),
    vintage: text(raw.vintage)?.toUpperCase(),
    kind: text(raw.kind),
    price: typeof raw.price === 'number' ? raw.price : Number(String(raw.price ?? '').replace(/[\s,]/g, '')),
    currency: text(raw.currency)?.toUpperCase(),
    format: text(raw.format) ?? 'bouteille',
    lot_quantity: raw.lot_quantity === undefined || raw.lot_quantity === null ? 1 : Number(raw.lot_quantity),
    observed_at: text(raw.observed_at)?.slice(0, 10),
    country: text(raw.country)?.toUpperCase(),
    venue: text(raw.venue),
    sale_name: text(raw.sale_name),
    lot_number: text(raw.lot_number),
    url: text(raw.url),
    license: text(raw.license),
    source_title: text(raw.source_title),
    source_published_at: text(raw.source_published_at)?.slice(0, 10),
    notes: text(raw.notes),
  };
  if (typeof raw.buyer_premium_pct === 'number') {
    // Taux TTC ; publié HT avec sa TVA (Espagne : commission + IVA 21 %), il est ramené TTC.
    const vat = typeof raw.buyer_premium_vat_pct === 'number' ? raw.buyer_premium_vat_pct : 0;
    // Même borne que le gabarit d'import : une saisie « 121 » au lieu de 21 ne doit pas passer.
    if (vat < 0 || vat > 30) return { drop: `TVA de la commission hors bornes (0 à 30 %) : ${vat}` };
    row.buyer_premium_pct = Math.round(raw.buyer_premium_pct * (1 + vat / 100) * 100) / 100;
  }
  const evidence = text(raw.evidence);
  const notes = row.notes ?? '';
  // Drapeau du collecteur conservé jusqu'à la décision (ci-dessous) ; jamais écrit dans le jeu (`FIELD_ORDER`).
  if (tauxAValider(raw)) row.a_valider = true;

  // Référentiel : nom, producteur et type viennent de lui.
  const candidates = referentiel.filter((wine) => wine.name === row.wine_name);
  const wine = candidates.find((w) => w.producer === row.producer) ?? (candidates.length === 1 ? candidates[0] : null);
  if (!wine) return { drop: `hors référentiel : ${row.producer} / ${row.wine_name}` };
  row.producer = wine.producer;
  row.wine_type = wine.wineType;

  if (!/^(\d{4}|NV)$/.test(row.vintage ?? '')) return { drop: `millésime ${row.vintage}` };
  if (row.vintage !== 'NV' && Number(row.vintage) < 1800) return { drop: 'millésime antérieur à 1800 (refusé par le pipeline)' };
  // Non millésimés par nature : champagne, effervescent, vin muté (Jerez, porto) ; éditions de Reserva Especial.
  if (row.vintage === 'NV' && !NV_WINE_TYPES.has(row.wine_type) && !/Reserva Especial/.test(row.wine_name)) {
    return { drop: 'vin tranquille sans millésime lisible' };
  }
  if (!KINDS.has(row.kind)) return { drop: `nature ${row.kind}` };
  if (!(Number.isFinite(row.price) && row.price > 0)) return { drop: `prix ${raw.price}` };
  if (!ECB_CURRENCIES.has(row.currency)) return { drop: `devise ${row.currency} sans taux BCE` };
  if (!(row.format in FORMAT_ML)) return { drop: `format ${row.format}` };
  if (!(Number.isInteger(row.lot_quantity) && row.lot_quantity >= 1 && row.lot_quantity <= 10000)) return { drop: `lot ${raw.lot_quantity}` };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(row.observed_at ?? '') || Number.isNaN(Date.parse(row.observed_at))) return { drop: `date ${raw.observed_at}` };
  if (row.observed_at > version) return { drop: `date postérieure au relevé (${row.observed_at})` };
  if (row.observed_at < FIRST_ECB_DAY) return { drop: 'date antérieure aux taux BCE' };
  if (row.vintage !== 'NV' && Number(row.vintage) > Number(row.observed_at.slice(0, 4))) return { drop: 'millésime postérieur à la vente' };
  if (row.country !== undefined && !/^[A-Z]{2}$/.test(row.country)) return { drop: `pays ${raw.country}` };
  if (!row.venue) return { drop: 'lieu manquant' };
  if (!row.source_title) return { drop: 'titre de la page source manquant' };

  let url;
  try {
    url = new URL(row.url);
  } catch {
    return { drop: 'URL invalide' };
  }
  if (url.protocol !== 'https:') return { drop: 'URL non https' };
  if (FORBIDDEN_HOSTS.some((pattern) => pattern.test(url.hostname))) return { drop: `source exclue (${url.hostname})` };
  if (/^(wwtest|test|staging|preprod|dev)[.-]/i.test(url.hostname)) return { drop: 'sous-domaine de test' };
  if (/wine-searcher\.com$/.test(url.hostname) && !url.pathname.startsWith('/m/')) return { drop: 'page de prix Wine-Searcher' };
  // iDealwine : conditions interdisant la réutilisation sans accord écrit (source `idealwine` sous licence).
  if (/(^|\.)idealwine\.[a-z]+$/.test(url.hostname)) return { drop: 'iDealwine : réutilisation sur accord écrit uniquement' };
  if (/idealwine/i.test(notes)) return { drop: 'note appuyée sur une page iDealwine' };
  if (/^BC Liquor/i.test(row.venue)) return { drop: 'BC Liquor : prix hors taxes, date au mois' };
  if (/premium content/i.test(notes)) return { drop: "page réservée aux membres (« Premium content »)" };
  if (row.kind === 'prix_marchand' && isWithdrawnShelfPrice(notes)) return { drop: 'produit épuisé : prix affiché sans date' };
  if (row.kind === 'transaction_bourse' && /\bbetween\b/i.test(evidence ?? '')) return { drop: 'bourse : fourchette, pas une transaction' };
  if (/statut de réserve non affich|réserve non affich/i.test(notes)) return { drop: 'vente conclue non attestée' };
  if (row.kind === 'enchere_marteau' && typeof raw.buyer_premium_pct !== 'number') return { drop: 'prix marteau sans taux de frais acheteur publié' };
  if (/TVA (RECUPERABLE|récupérable)|TVA en sus|hors TVA|IVA no incluid/i.test(notes)) return { drop: 'TVA en sus du prix marteau' };
  if (row.kind !== 'transaction_bourse' && /(format|contenance)[^.;]{0,40}(non précisé|présumé|supposé|inconnu)|(bouteille|75 cl) (présumée|supposée)|assumed (75 ?cl|bottle)/i.test(notes)) {
    return { drop: 'format non publié (seulement présumé)' };
  }
  if (/(1er|premier|second|2e) semestre|année seule|only the year|year only|jour et mois inconnus/i.test(notes)) return { drop: "date connue seulement à l'année ou au semestre" };
  if (row.format === 'imperiale' && /mathusalem|methuselah/i.test(notes)) row.format = 'mathusalem';
  if (row.format === 'jeroboam') {
    if (/(\b3 ?L\b|300 ?cl|3 litres|bourguignon|champenois)/i.test(notes)) {
      row.format = 'double-magnum';
      row.notes = `Jéroboam de 3 L, classé double-magnum (même contenance). ${notes}`.trim();
    } else if (!/(4[,.]5 ?(L|litres)\b|450 ?cl)/i.test(notes)) {
      return { drop: /(\b5 ?L\b|5 litres|500 ?cl)/i.test(notes) ? 'jéroboam de 5 L (absent des formats du pipeline)' : 'jéroboam de contenance non publiée' };
    }
  }

  // Conventions par nature.
  if (row.kind === 'enchere_frais_inclus' || row.kind === 'enchere_marteau') {
    row.includes_buyer_premium = row.kind === 'enchere_frais_inclus';
    if (row.buyer_premium_pct !== undefined && !(row.buyer_premium_pct >= 0 && row.buyer_premium_pct <= 60)) delete row.buyer_premium_pct;
  } else {
    delete row.buyer_premium_pct;
  }
  if (row.kind === 'transaction_bourse') row.includes_vat = false;
  if (row.kind === 'prix_marchand') row.includes_vat = true;
  if (!row.license) row.license = `Fait public publié par ${row.venue}, cité avec sa source`;
  // Rejeu des lignes retenues (sans citation, `collecte/retenues.json`) : la base
  // des frais déjà établie à partir de la citation est conservée telle quelle.
  const basis = ['publie', 'deduit'].includes(raw.buyer_premium_basis) ? raw.buyer_premium_basis : premiumBasis(row, evidence);
  if (basis) row.buyer_premium_basis = basis;
  const min = minEur75(row.currency);
  if (eur75(row) < min) return { drop: `≈ ${approxEur75(row)} € / 75 cl (sous ${min})` };
  // Taux de frais à valider (fiche Auctionet : « valider le taux de frais retenu avant d'intégrer les lignes ») :
  // le pipeline appliquerait ce taux maximal comme taux exact (et ignorerait le frais fixe par lot) ;
  // la ligne, recevable par ailleurs, reste hors du jeu tant que le taux n'est pas validé.
  if (row.a_valider) return { drop: MOTIF_TAUX_A_VALIDER };
  return { row, evidence };
}

/** Lots identiques publiés sur la même page au même prix : une seule observation, quantités additionnées. */
export function mergeIdenticalLots(rows) {
  const merged = new Map();
  const removed = [];
  for (const row of rows) {
    const key = [row.url, row.wine_name, row.vintage, row.format, row.observed_at, row.kind, row.venue, row.price, row.currency].join('|');
    const first = merged.get(key);
    if (!first) {
      merged.set(key, { ...row });
      continue;
    }
    first.lot_quantity += row.lot_quantity;
    first._merged = (first._merged ?? 1) + 1;
    if (first.lot_number || row.lot_number) {
      first.lot_number = [...new Set([first.lot_number, row.lot_number].filter(Boolean).flatMap((lot) => lot.split(/,\s*/)))].join(', ').slice(0, 50);
    }
    removed.push(row);
  }
  const out = [...merged.values()].map((row) => {
    if (!row._merged) return row;
    const { _merged, ...rest } = row;
    const notes = (rest.notes ?? '').replace(/Lot \d+ sur \d+ \([^)]*\)\.?\s*/g, '');
    return {
      ...rest,
      notes: `${_merged} lots identiques publiés au même prix, regroupés en une observation (${rest.lot_quantity} ${rest.format === 'bouteille' ? 'bouteilles' : `× ${rest.format}`} au total). ${notes}`.trim(),
    };
  });
  return { rows: out, removed };
}

const eur = (row) => row.price / APPROX_RATES[row.currency];

/** Même fait rapporté par deux pages (maison et presse) : même vin, millésime, format, jour, nature, lot et prix à 1 % près. */
export function sameFact(a, b) {
  return (
    a.url !== b.url &&
    a.wine_name === b.wine_name &&
    a.vintage === b.vintage &&
    a.format === b.format &&
    a.observed_at === b.observed_at &&
    a.kind === b.kind &&
    (a.lot_number ?? '') === (b.lot_number ?? '') &&
    Math.abs(eur(a) - eur(b)) <= 0.01 * eur(a)
  );
}

/** Page de la maison ou du monopole plutôt que la presse, quand le même fait apparaît deux fois. */
/**
 * Ordre des candidats avant le plafond `MAX_PER_SALE` : « Espagne d'abord »
 * (docs/donnees-faits-publics.md, priorité du pilote). Dans une même vente, les
 * lots d'un vin espagnol du référentiel passent avant les autres ; à égalité,
 * l'ordre de lecture est conservé (tri stable). `spanish` : clés
 * `producer|wine_name` des vins du référentiel dont le pays est ES.
 */
export function spanishFirst(spanish) {
  const isSpanish = (row) => spanish.has(`${row.producer}|${row.wine_name}`);
  return (a, b) => Number(isSpanish(b)) - Number(isSpanish(a));
}

export function spanishWineKeys(referentiel) {
  return new Set(referentiel.filter((wine) => wine.country === 'ES').map((wine) => `${wine.producer}|${wine.name}`));
}

export function isPrimarySource(row) {
  return PRIMARY_HOSTS.test(new URL(row.url).hostname);
}

export const saleKey = (row) => `${row.venue}|${row.sale_name ?? ''}|${row.observed_at}`;

/**
 * Fiche de monopole d'un prix de détail (`fiche:<lieu>:<numéro d'article>`),
 * même clé que le pipeline et que `backend/src/market/base-fiscale.spec.ts`
 * (`retailSheetKey`, #187, #199) : lieu + numéro lu dans l'adresse, quelle que
 * soit sa forme (`/p/4348701` ou `/Land/…/p/4348701`) et que `lot_number` soit
 * renseigné ou non. Null hors des monopoles (prix sans fiche identifiable).
 */
export function ficheDeMonopole(row) {
  if (row.kind !== 'prix_marchand') return null;
  const key = retailSheetKey({ id: row.external_ref ?? '', sourceId: 'faits-publics', venue: row.venue ?? null, url: row.url ?? null });
  return key.startsWith('fiche:') ? key : null;
}

/** Référence stable `maison:date:lot-ou-vente:vin:millésime:format`, unique parmi `taken`. */
export function externalRef(row, taken) {
  const lot = row.lot_number ? `lot-${slug(row.lot_number)}` : slug(row.sale_name ?? 'vente').slice(0, 40);
  const base = [slug(row.venue), row.observed_at, lot, slug(row.wine_name), row.vintage.toLowerCase(), row.format].join(':').slice(0, 190);
  let ref = base;
  for (let n = 2; taken.has(ref); n += 1) ref = `${base}:${n}`;
  taken.add(ref);
  return ref;
}

/** Ordre du fichier : nature, producteur, vin, millésime, date, lieu, lot, prix. */
export function compareRows(a, b) {
  const order = { enchere_frais_inclus: 0, enchere_marteau: 0, transaction_bourse: 1, prix_marchand: 2 };
  return (
    order[a.kind] - order[b.kind] ||
    a.producer.localeCompare(b.producer, 'fr') ||
    a.wine_name.localeCompare(b.wine_name, 'fr') ||
    a.vintage.localeCompare(b.vintage) ||
    a.observed_at.localeCompare(b.observed_at) ||
    a.venue.localeCompare(b.venue) ||
    (a.lot_number ?? '').localeCompare(b.lot_number ?? '', 'en', { numeric: true }) ||
    a.price - b.price
  );
}

/** Champs dans l'ordre du fichier, sans champ vide ni champ de travail. */
export function cleanRow(row) {
  return Object.fromEntries(FIELD_ORDER.filter((key) => row[key] !== undefined && row[key] !== null).map((key) => [key, row[key]]));
}

/**
 * Compteurs du rapport mensuel pour suivre l'ouverture à l'Espagne : lignes
 * lues et ajoutées vendues en Espagne (`ES`) ou en euros (`EUR`), et lignes
 * écartées sous le seuil de 50 € / 75 cl (marge de change comprise hors euro).
 */
export function reportCounters(raws, added, dropped) {
  const tally = (rows) => ({
    ES: rows.filter((row) => text(row?.country)?.toUpperCase() === 'ES').length,
    EUR: rows.filter((row) => text(row?.currency)?.toUpperCase() === 'EUR').length,
  });
  return { lues: tally(raws), ajoutees: tally(added), sousSeuil: dropped.filter((item) => item.reason.startsWith('≈ ')).length };
}

/**
 * Couples vin × millésime cotés à la date `version` : même règle que le calcul
 * unique de la cote (`backend/src/market/cote.ts`, #194) — ventes conclues des
 * 36 mois précédents, au moins `COTE_MIN_LOTS` lots ET `minSales` ventes
 * distinctes (maison + date + vacation). Renvoie `[clé, ventes distinctes, lots]`,
 * du plus grand nombre de ventes au plus petit (`mettre-a-jour.mjs` affiche
 * `clé (ventes)` dans la couverture).
 */
export function quotedVintages(rows, version, minSales = COTE_MIN_DISTINCT_SALES, { includeUntaxed = false } = {}) {
  return [...recentLotsByVintage(rows, version, { includeUntaxed })]
    .map(([key, lots]) => [key, countDistinctSales(lots), lots.length])
    .filter(([, sales, lots]) => meetsCoteRule(lots, sales, { minDistinctSales: minSales }))
    .sort((a, b) => b[1] - a[1] || b[2] - a[2] || a[0].localeCompare(b[0], 'fr'));
}

/** Lots vendus des 36 mois précédant `version`, par couple vin × millésime (forme attendue par `cote.ts`). */
function recentLotsByVintage(rows, version, { includeUntaxed = false } = {}) {
  const now = Date.parse(`${version}T12:00:00Z`);
  const groups = new Map();
  for (const row of rows) {
    if (!isCoteKind(row.kind) || now - Date.parse(row.observed_at) > COTE_LOOKBACK_DAYS * 86_400_000) continue;
    // Base fiscale (#199) : une transaction in bond (hors droits et TVA) n'entre pas dans la cote.
    const priceTaxBasis = priceTaxBasisOf({ kind: row.kind, includesVat: row.includes_vat ?? null });
    if (!includeUntaxed && UNTAXED_BASES.has(priceTaxBasis)) continue;
    const key = `${row.wine_name} ${row.vintage}`;
    const lots = groups.get(key) ?? [];
    lots.push({
      id: row.external_ref ?? String(lots.length),
      sourceId: 'faits-publics',
      kind: row.kind,
      venue: row.venue,
      saleName: row.sale_name ?? null,
      observedAt: row.observed_at,
      reference: row.external_ref ?? null,
      priceTaxBasis,
    });
    groups.set(key, lots);
  }
  return groups;
}

/**
 * Liste des cotes retirées par la règle des ventes distinctes (#194), en
 * Markdown, déterministe : `docs/demo/cotes-retirees-194.md` (vérifié par
 * `backend/src/market/cote-parity.spec.ts`, régénéré avec `MAJ_RAPPORTS=1`).
 * Règle d'avant : au moins 3 lots sur 36 mois (une seule vente suffisait).
 */
export function renderRemovedCotes(rows, version, minSales = COTE_MIN_DISTINCT_SALES) {
  // Règle d'avant #194 : 3 lots, prix in bond compris (#199 les écarte ensuite).
  const before = quotedVintages(rows, version, 1, { includeUntaxed: true });
  const afterRows = quotedVintages(rows, version, minSales);
  const after = new Set(afterRows.map(([key]) => key));
  const lots = recentLotsByVintage(rows, version, { includeUntaxed: true });
  const byName = (a, b) => a[0].localeCompare(b[0], 'fr');
  const removed = before.filter(([key]) => !after.has(key)).sort(byName);
  const kept = [...afterRows].sort(byName);
  const label = (n) => `${n}${n === 1 ? " (règle d'avant : 3 lots suffisaient)" : ''}${n === minSales ? ' (retenu)' : ''}`;
  const out = [
    '# Cotes retirées par la règle des ventes distinctes (#194)',
    '',
    `Généré par \`renderRemovedCotes\` (\`scripts/faits-publics/regles.mjs\`) depuis \`backend/src/market-data/faits-publics.data.ts\` (version ${version}, ventes des 36 mois précédents). Vérifié par \`backend/src/market/cote-parity.spec.ts\` ; régénérer avec \`MAJ_RAPPORTS=1 npx vitest run backend/src/market/cote-parity.spec.ts\`.`,
    '',
    "Avant #194, une cote était publiée dès 3 **lots** vendus sur 36 mois, même tous adjugés dans la même vacation. Désormais il faut au moins 3 lots ET au moins N **ventes distinctes** (enchère : maison + date + vacation ; bourse : place + jour ; plateforme : annonce), calcul unique `backend/src/market/cote.ts`, et chaque vente pèse 1 dans la médiane.",
    '',
    'Depuis #199, les prix hors taxes ou in bond (transactions de bourse Liv-ex, hors droits et TVA) n’entrent plus dans la cote ; la colonne « in bond compris » donne la mesure de #194 seule.',
    '',
    '| Ventes distinctes minimales (N) | Cotes (in bond compris) | Cotes (in bond exclus, #199) |',
    '| --- | ---: | ---: |',
    ...[1, 2, 3].map((n) => `| ${label(n)} | ${quotedVintages(rows, version, n, { includeUntaxed: true }).length} | ${quotedVintages(rows, version, n).length} |`),
    '',
    `## Cotes retirées (${removed.length})`,
    '',
    '| Vin × millésime | Lots (in bond compris) | Ventes distinctes | Ventes (maison, date, vacation : lots) |',
    '| --- | ---: | ---: | --- |',
    ...removed.map(([key, sales, count]) => {
      const detail = distinctSales(lots.get(key))
        .map((sale) => `${sale.house}, ${sale.day}${sale.saleName ? `, « ${sale.saleName} »` : ''} : ${sale.lots.length}`)
        .join(' ; ');
      return `| ${key} | ${count} | ${sales} | ${detail.replace(/\|/g, '/')} |`;
    }),
    '',
    `## Cotes conservées (${kept.length})`,
    '',
    `Lots et ventes retenus par la règle de production (in bond exclus) : ${kept.map(([key, sales, count]) => `${key} (${count} lots, ${sales} ventes)`).join(', ')}.`,
    '',
  ];
  return out.join('\n');
}
