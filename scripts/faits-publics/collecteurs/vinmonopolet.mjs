/**
 * Vinmonopolet (monopole norvégien) — prix catalogue TTC des vins du référentiel.
 *
 * Aucune méthode manuelle documentée au 2026-11-23 : le site est lu par son API
 * publique de recherche, celle qu'appelle la page de recherche du site
 * (`/vmpws/v2/vmp/products/search?q=…&searchType=product&fields=FULL&pageSize=24&currentPage=n`,
 * JSON : `products[]` avec `code`, `name` (millésime en fin de nom), `price.value`
 * NOK TTC, `volume.value` en cl, `url` de la fiche publique, `main_country`,
 * `district`, `status`, `buyable`, `expired`, disponibilité ; `pagination.totalPages`).
 * Essai réel du 2026-11-23 : `pageSize` plafonné à 24 par le serveur.
 * robots.txt : `/vmpws/` n'est pas interdit ; `Crawl-delay: 10` et
 * `Visit-time: 0000-0500` (UTC) — cadence et créneau à respecter par le runner.
 *
 * Une requête par producteur du référentiel, espagnols d'abord, dans la limite
 * de `maxRequetes`. Un prix = `prix_marchand` TTC d'un produit actif et
 * achetable, jour du relevé = `observed_at`, `lot_number` = numéro de produit
 * (stabilité de `external_ref` quand un même vin existe sous plusieurs codes).
 * Rapprochement exact (nom, alias) après retrait du millésime final et de
 * l'abréviation « Bod. » du site ; un nom plus précis qu'un vin du référentiel
 * (« Ch. Latour à Pomerol », « Ch. Haut-Brion Blanc », « Brunello di
 * Montalcino Riserva ») n'est jamais rattaché à ce vin. Les produits non
 * rattachés vont dans `horsReferentiel` s'ils sont espagnols ou si un vin du
 * référentiel en est proche (`rapprochement_refuse` : vin et mots en plus).
 */
import { eur75, minEur75 } from '../regles.mjs';
import { ErreurCollecte, externalRef, formatDepuisLibelle, motifRapprochementRefuse, prixParBouteille } from './commun.mjs';
import { creerRapprochementDetaille } from './munich-wine-company.mjs';

export const source = {
  id: 'vinmonopolet',
  fiche: 'vinmonopolet',
  hotes: ['vinmonopolet.no'],
  nature: 'monopole',
  license: 'Fait public publié par Vinmonopolet (fiche produit), cité avec sa source',
};

const BASE = 'https://www.vinmonopolet.no';
const PAGE_SIZE = 24;
const NV_TYPES = new Set(['champagne', 'vin_effervescent', 'vin_mute']);
const MILLESIME = /^(1[89]|20)\d\d$/;

export const urlRecherche = (q, page = 0) => `${BASE}/vmpws/v2/vmp/products/search?q=${encodeURIComponent(q)}&searchType=product&fields=FULL&pageSize=${PAGE_SIZE}&currentPage=${page}`;

/** « Vega Sicilia Valbuena 5° 2021 » → `{ libelle: 'Vega Sicilia Valbuena 5°', vintage: '2021' }` ; « Bod. » retiré. */
export function decomposerNom(nom) {
  const mots = String(nom ?? '').trim().split(/\s+/);
  const dernier = mots[mots.length - 1];
  const vintage = MILLESIME.test(dernier) ? mots.pop() : null;
  const libelle = mots.join(' ').replace(/^Bod\.\s+/i, '');
  return { libelle, vintage };
}

/** Producteurs du référentiel, espagnols d'abord, chacun une fois. */
export function producteursOrdonnes(referentiel) {
  const vus = new Set();
  const liste = [];
  for (const vin of [...referentiel].sort((a, b) => Number(b.country === 'ES') - Number(a.country === 'ES'))) {
    if (!vus.has(vin.producer)) {
      vus.add(vin.producer);
      liste.push(vin.producer);
    }
  }
  return liste;
}

/** Voir CONTRAT.md : `collecter({ depuis, jusqu, referentiel, http, log, maxRequetes })` ; `depuis` sans effet (prix du jour). */
export async function collecter(ctx) {
  const { jusqu, referentiel, http, log = () => {}, maxRequetes = 400 } = ctx;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(jusqu ?? '')) throw new ErreurCollecte(`jour du relevé invalide : ${jusqu}`);
  const notes = ['robots.txt : Crawl-delay 10 s et « Visit-time: 0000-0500 » (UTC) — à respecter par la planification du runner', 'prix lus via l’API publique de recherche du site (vmpws/v2/vmp/products/search), fiche produit publique en url'];
  const compteurs = {};
  const compter = (k) => {
    compteurs[k] = (compteurs[k] ?? 0) + 1;
  };
  let pagesLues = 0;
  const budget = () => http.requetes < maxRequetes;
  const lignes = [];
  const horsReferentiel = [];
  const vus = new Set();
  const rapprocher = creerRapprochementDetaille(referentiel);
  const parNom = new Map(referentiel.map((v) => [v.name, v]));
  let plafond = false;

  for (const producteur of producteursOrdonnes(referentiel)) {
    for (let page = 0; ; page += 1) {
      if (!budget()) {
        plafond = true;
        break;
      }
      const reponse = await http.json(urlRecherche(producteur, page));
      pagesLues += 1;
      const produits = Array.isArray(reponse?.products) ? reponse.products : [];
      for (const produit of produits) {
        if (!produit?.code || vus.has(produit.code)) continue;
        vus.add(produit.code);
        compter('produits vus');
        traiterProduit({ produit, jusqu, rapprocher, parNom, compter, lignes, horsReferentiel });
      }
      const total = Number(reponse?.pagination?.totalPages ?? 1);
      if (!produits.length || page + 1 >= total) break;
    }
    if (plafond) break;
  }
  if (plafond) notes.push(`plafond de ${maxRequetes} requêtes atteint : producteurs restants non interrogés`);
  log(`vinmonopolet : ${pagesLues} pages de résultats, ${lignes.length} lignes, ${horsReferentiel.length} hors référentiel`);
  notes.push(`compteurs : ${JSON.stringify(compteurs)}`);
  return { lignes, horsReferentiel, pagesLues, notes };
}

function traiterProduit({ produit, jusqu, rapprocher, parNom, compter, lignes, horsReferentiel }) {
  const espagnol = String(produit.main_country?.code ?? '').toLowerCase() === 'spania';
  const { libelle, vintage: lu } = decomposerNom(produit.name);
  const { vin, proche } = rapprocher(libelle);
  if (!vin && !espagnol && !proche) {
    compter('hors référentiel (autres)');
    return;
  }
  if (produit.expired || produit.buyable === false || (produit.status && produit.status !== 'aktiv')) {
    compter('produit épuisé ou retiré');
    return;
  }
  const prix = Number(produit.price?.value);
  const volume = Number(produit.volume?.value);
  if (!(prix > 0) || !(volume > 0)) {
    compter('prix ou volume absent');
    return;
  }
  const format = formatDepuisLibelle(`${volume} cl`)?.format ?? null;
  if (!format) {
    compter(`format non retenu : ${volume} cl`);
    return;
  }
  let vintage = lu;
  if (!vintage) {
    const fiche = vin && parNom.get(vin.name);
    if (fiche && (fiche.nvAllowed || NV_TYPES.has(fiche.wineType))) vintage = 'NV';
    else {
      compter('millésime absent');
      return;
    }
  }
  const price = prixParBouteille(prix, 1);
  if (eur75({ price, currency: 'NOK', format }) < minEur75('NOK')) {
    compter('sous le seuil');
    return;
  }
  const dispo = [...(produit.productAvailability?.deliveryAvailability?.infos ?? []), ...(produit.productAvailability?.storesAvailability?.infos ?? [])].map((i) => i.readableValue).filter(Boolean);
  const base = {
    vintage,
    kind: 'prix_marchand',
    price,
    currency: 'NOK',
    format,
    lot_quantity: 1,
    includes_vat: true,
    observed_at: jusqu,
    country: 'NO',
    venue: 'Vinmonopolet',
    lot_number: String(produit.code),
    url: `${BASE}${produit.url ?? `/p/${produit.code}`}`,
    license: source.license,
    source_title: `${produit.name} - Vinmonopolet`,
    source_published_at: jusqu,
    evidence: `${produit.name} ${produit.price?.formattedValue ?? prix} ${produit.volume?.formattedValue ?? `${volume} cl`}`.split(/\s+/).slice(0, 15).join(' '),
    notes:
      `Prix catalogue TTC du produit ${produit.code} (lot_number = numéro de produit Vinmonopolet) relevé le ${jusqu} via l'API publique de recherche ; ` +
      `fiche « ${produit.name} », ${volume} cl, assortiment « ${produit.product_selection ?? ''} », pays publié ${produit.main_country?.name ?? ''} / ${produit.sub_District?.name ?? produit.district?.name ?? ''} ; ` +
      `disponibilité : ${dispo.join(', ') || 'non publiée'}`,
  };
  if (vin) {
    const complete = { wine_name: vin.name, producer: vin.producer, wine_type: vin.wineType, ...base };
    lignes.push({ ...complete, external_ref: externalRef(complete) });
    compter('appariés');
  } else {
    const complete = { wine_name: libelle, producer: '', producer_publie: '', appellation_publiee: produit.sub_District?.name ?? produit.district?.name ?? '', ...base };
    horsReferentiel.push({ ...complete, ...(proche ? { rapprochement_refuse: motifRapprochementRefuse(proche) } : {}), external_ref: externalRef(complete) });
    compter(espagnol ? 'hors référentiel (espagnols)' : 'hors référentiel (libellé plus précis qu’un vin du référentiel)');
  }
}
