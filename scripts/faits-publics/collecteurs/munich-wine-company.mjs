/**
 * Munich Wine Company (Taufkirchen / Munich) — dernière vente en ligne close.
 *
 * Méthode (collecte manuelle du 2026-11-23, _tools/mwc.py) : l'API publique
 * `cms.munichwinecompany.eu/api/auctions` donne la vente en ligne courante ou
 * dernière (`online` : id, nom, `date_end`) ; la page publique
 * `/en/onlineauction` embarque tous ses lots en JSON (`localStorage.setItem('lots', …)`)
 * avec le prix marteau (`bid`, null si invendu), le nombre de bouteilles, la
 * contenance, le millésime, le producteur, le vin et le pays. Les frais
 * acheteur sont publiés sur la même page : 15 % du marteau + 5 € par lot, ces
 * frais étant soumis à 19 % de TVA. Seule la dernière vente est consultable :
 * une lecture mensuelle accumule les ventes.
 *
 * Rapprochement au référentiel : nom ou alias exact après normalisation
 * (`indexerReferentiel`), sinon la clé exacte la plus longue qui ouvre ou ferme
 * le libellé publié « producteur + vin » (mots de titre « Ch. », « Bodegas »…
 * ignorés ; une clé d'un seul mot exige le producteur complet). Une clé en
 * tête n'est retenue que si chaque mot qui la suit est expliqué par ce vin
 * (`motsExpliques` : mots vides et mentions génériques, producteur,
 * appellation, classement, millésime, sa couleur, sa mention de
 * vieillissement) ; un qualificatif d'un autre vin (« Blanc », « Rosé »,
 * « Riserva », « Reserva Especial », « Gran Reserva » d'un vin sans cette
 * mention, nom de second vin…) fait refuser le rapprochement. Un lot rapproché
 * sur son seul producteur (« Ch. Lafite Rothschild » + « Pauillac 1er Cru
 * Classe ») n'est retenu que si ce vin explique aussi chaque mot du champ
 * « vin » : « Ch. Haut-Brion » + « Blanc », « Ch. Mouton Rothschild » +
 * « Aile d'Argent » sont refusés. Jamais approché.
 */
import { eur75, MAX_PER_SALE, minEur75 } from '../regles.mjs';
import { ErreurCollecte, externalRef, formatDepuisLibelle, indexerReferentiel, motifRapprochementRefuse, motsExpliques, motsNonExpliques, normaliserNom, prixParBouteille } from './commun.mjs';

export const source = {
  id: 'munich-wine-company',
  fiche: 'munich-wine-company',
  hotes: ['munichwinecompany.com', 'cms.munichwinecompany.eu'],
  nature: 'enchères',
  license: 'Fait public publié par Munich Wine Company (page de la vente en ligne, prix marteau), cité avec sa source',
};

export const URL_API_VENTES = 'https://cms.munichwinecompany.eu/api/auctions';
export const URL_VENTE = 'https://www.munichwinecompany.com/en/onlineauction';
const VENUE = 'Munich Wine Company, Taufkirchen (Munich)';
const FRAIS_PCT = 15;
const FRAIS_FIXE_EUR = 5;
const TVA_FRAIS_PCT = 19;
const NV_TYPES = new Set(['champagne', 'vin_effervescent', 'vin_mute']);

const MOTS_TITRE = new Set(['chateau', 'domaine', 'bodegas', 'bodega', 'tenuta', 'maison', 'weingut']);
const ABREVIATIONS = { ch: 'chateau', dom: 'domaine', bod: 'bodegas' };
const MILLESIME = /^(1[89]|20)\d\d$/;

/**
 * Rapprochement exact (nom, alias, producteur + nom) au début ou à la fin d'un
 * libellé publié ; voir l'en-tête. Renvoie `(libelle, contexte?, reste?) => { vin, proche }` :
 * `vin` (ou null) comme `creerRapprochement`, et `proche`, quand rien n'est
 * retenu, le premier vin dont la clé ouvre le libellé mais que des mots en plus
 * contredisent (`{ name, producer, country, wineType, mots }`, pour
 * `hors-referentiel.json`) : « Ch. Latour à Pomerol » n'est pas Château Latour.
 * `reste` : texte publié à côté du libellé essayé seul (champ « vin » d'un lot
 * rapproché sur son seul producteur) ; le vin retenu doit en expliquer chaque
 * mot, sinon il devient `proche` : « Ch. Haut-Brion » + « Blanc » n'est pas
 * Château Haut-Brion.
 */
export function creerRapprochementDetaille(referentiel) {
  const { chercher } = indexerReferentiel(referentiel);
  const cles = [];
  // Second vin : nom qui ne commence pas par le producteur, chez un producteur dont un autre vin le fait (Carruades / Château Lafite Rothschild).
  const grandVin = new Set(referentiel.filter((vin) => normaliserNom(vin.name).startsWith(normaliserNom(vin.producer))).map((vin) => vin.producer));
  const expliques = new Map(
    referentiel.map((vin) => [vin, motsExpliques(vin, { secondVin: grandVin.has(vin.producer) && !normaliserNom(vin.name).startsWith(normaliserNom(vin.producer)) })]),
  );
  for (const vin of referentiel) {
    for (const libelle of [vin.name, ...(vin.aliases ?? []), `${vin.producer} ${vin.name}`]) {
      const cle = normaliserNom(libelle);
      if (cle.length >= 4 && chercher(cle)?.name === vin.name) cles.push({ cle, vin });
    }
  }
  cles.sort((a, b) => b.cle.length - a.cle.length);
  const mots = (texte) => normaliserNom(texte).split(' ').filter(Boolean).map((m) => ABREVIATIONS[m] ?? m);
  const parVin = new Map(referentiel.map((vin) => [`${vin.producer}|${vin.name}`, vin]));
  const rapprocherLibelle = (libelle, contexte) => {
    const exact = chercher(libelle);
    if (exact) return { vin: exact, proche: null };
    const liste = mots(libelle);
    while (liste.length && (MOTS_TITRE.has(liste[0]) || MILLESIME.test(liste[0]))) liste.shift();
    const texte = liste.join(' ');
    const complet = ` ${mots(contexte).join(' ')} `;
    let proche = null;
    for (const { cle, vin } of cles) {
      const unSeulMot = !cle.includes(' ');
      const producteur = normaliserNom(vin.producer).split(' ');
      const motDuProducteur = (m) => producteur.some((p) => p === m || (m.length >= 3 && p.startsWith(m)));
      // en tête : une clé d'un seul mot (« Latour », « Unico ») exige le producteur complet dans le libellé ;
      // les mots qui suivent la clé doivent tous être expliqués par ce vin (jamais un qualificatif d'un autre vin).
      if (texte === cle || texte.startsWith(`${cle} `)) {
        if (unSeulMot && !complet.includes(` ${normaliserNom(vin.producer)} `)) continue;
        const enTrop = motsNonExpliques(texte.slice(cle.length).split(' ').filter(Boolean), expliques.get(vin));
        if (!enTrop.length) return { vin: chercher(cle), proche: null };
        proche ??= { ...chercher(cle), mots: enTrop.join(' ') };
        continue;
      }
      // en queue : les mots sautés sont des mots de titre ou du producteur (« San Guido Sassicaia », « Ch. Latour »)
      if (texte.endsWith(` ${cle}`)) {
        const sautes = texte.slice(0, -cle.length - 1).split(' ');
        if (sautes.every((m) => MOTS_TITRE.has(m) || motDuProducteur(m)) && (!unSeulMot || sautes.some(motDuProducteur))) return { vin: chercher(cle), proche: null };
      }
    }
    return { vin: null, proche };
  };
  return (libelle, contexte = libelle, reste = '') => {
    const resultat = rapprocherLibelle(libelle, contexte);
    if (!resultat.vin || !String(reste).trim()) return resultat;
    const enTrop = motsNonExpliques(mots(reste), expliques.get(parVin.get(`${resultat.vin.producer}|${resultat.vin.name}`)));
    return enTrop.length ? { vin: null, proche: { ...resultat.vin, mots: enTrop.join(' ') } } : resultat;
  };
}

/** Rapprochement exact : `(libelle, contexte?) => vin | null` (voir `creerRapprochementDetaille`). */
export function creerRapprochement(referentiel) {
  const rapprocher = creerRapprochementDetaille(referentiel);
  return (libelle, contexte = libelle) => rapprocher(libelle, contexte).vin;
}

/**
 * Vin d'un lot publié en deux champs (`producer`, `wine`) : libellé entier, puis
 * le vin seul, puis le producteur seul ; rapproché sur son seul producteur, le
 * lot n'est retenu que si ce vin explique chaque mot du champ « vin »
 * (« Ch. Haut-Brion » + « Blanc » : refusé). Renvoie `{ vin, proche }`
 * (`rapprocher` : `creerRapprochementDetaille`).
 */
export function rapprocherLot(rapprocher, lot) {
  const producteur = String(lot.producer ?? '');
  const nom = String(lot.wine ?? '');
  const libelle = `${producteur} ${nom}`.trim();
  let proche = null;
  for (const [essai, reste] of [[libelle, ''], [nom, ''], [producteur, nom]]) {
    const resultat = rapprocher(essai, libelle, reste);
    if (resultat.vin) return { vin: resultat.vin, proche: null };
    proche ??= resultat.proche;
  }
  return { vin: null, proche };
}

/** Tableau des lots embarqué dans la page (`localStorage.setItem('lots', "<littéral JSON échappé>")`). */
export function extraireLots(html) {
  const marqueur = "localStorage.setItem('lots', \"";
  const debut = html.indexOf(marqueur);
  if (debut < 0) throw new ErreurCollecte('page de la vente sans tableau des lots (localStorage « lots » absent)', { url: URL_VENTE });
  let i = debut + marqueur.length;
  for (; i < html.length; i += 1) {
    if (html[i] === '\\') i += 1;
    else if (html[i] === '"') break;
  }
  if (i >= html.length) throw new ErreurCollecte('tableau des lots non terminé', { url: URL_VENTE });
  let lots;
  try {
    lots = JSON.parse(JSON.parse(`"${html.slice(debut + marqueur.length, i)}"`));
  } catch (erreur) {
    throw new ErreurCollecte(`tableau des lots illisible : ${erreur.message}`, { url: URL_VENTE });
  }
  if (!Array.isArray(lots)) throw new ErreurCollecte('tableau des lots : pas un tableau', { url: URL_VENTE });
  return lots;
}

/** Les frais acheteur publiés sur la page : 15 % du marteau, 5 € par lot, TVA 19 % sur ces frais. Refus si la page a changé. */
export function verifierFraisPublies(html) {
  const texte = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const pct = /Buyers Premium\s*15\s?% from the hammer price/i.test(texte);
  const fixe = /€\s?5\s*Lot Fee/i.test(texte);
  const tva = /subject to 19\s?% VAT/i.test(texte);
  if (!pct || !fixe || !tva) {
    throw new ErreurCollecte('frais acheteur publiés introuvables ou différents de 15 % + 5 €, TVA 19 % : collecteur à revoir', { pct, fixe, tva, url: URL_VENTE });
  }
}

/** « 3 Flaschen OHK » → 3 ; « 2 Flaschen, 1 Halbflasche » (formats mêlés) → null. */
export function quantiteDuLot(bottleCount) {
  const texte = String(bottleCount ?? '').trim();
  if (!texte || texte.includes(',')) return null;
  const m = texte.match(/^(\d{1,3})\s+(Flasche|Flaschen|Halbflasche|Halbflaschen|Magnum|Doppelmagnum|Jeroboam|Imperiale|Methusalem)\b/);
  return m ? Number(m[1]) : null;
}

/** Format du pipeline depuis la contenance publiée (« 0,75l », « 1,5l », « 3l »…) ; null si mêlée ou hors pipeline. */
export function formatDuLot(bottleSize, bottleCount) {
  const taille = String(bottleSize ?? '').trim();
  if (!taille || taille.includes(',', taille.indexOf('l'))) return null; // « 0,75l, 0,5l » : deux contenances
  const lu = formatDepuisLibelle(taille);
  if (!lu?.format) return null;
  if (lu.format === 'mathusalem' && /Imperiale/i.test(String(bottleCount ?? ''))) return 'imperiale';
  return lu.format;
}

const jourUtc = (iso) => new Date(iso).toISOString().slice(0, 10);

/** Voir CONTRAT.md : `collecter({ depuis, jusqu, referentiel, http, log, maxRequetes })`. */
export async function collecter(ctx) {
  const { depuis, jusqu, referentiel, http, log = () => {}, maxRequetes = 400 } = ctx;
  const notes = [];
  const compteurs = {};
  const compter = (k) => {
    compteurs[k] = (compteurs[k] ?? 0) + 1;
  };
  const budget = () => http.requetes < maxRequetes;
  const resultat = (lignes, horsReferentiel, pagesLues) => {
    notes.push(`compteurs : ${JSON.stringify(compteurs)}`);
    return { lignes, horsReferentiel, pagesLues, notes };
  };

  if (!budget()) {
    notes.push(`plafond de ${maxRequetes} requêtes atteint avant la lecture de l'API`);
    return resultat([], [], 0);
  }
  const api = await http.json(URL_API_VENTES);
  const vente = api?.data?.online;
  if (!vente?.id || !vente.date_end) throw new ErreurCollecte('API des ventes : pas de vente en ligne (data.online)', { url: URL_API_VENTES });
  const dateFin = jourUtc(vente.date_end);
  const saleName = `${vente.desc_en ?? vente.name} (${vente.name}, n° ${vente.id})`;
  if (dateFin > jusqu) {
    notes.push(`vente ${saleName} encore ouverte (clôture ${dateFin} > ${jusqu}) : rien à relever`);
    return resultat([], [], 1);
  }
  if (dateFin < depuis) {
    notes.push(`vente ${saleName} close le ${dateFin}, avant ${depuis} : rien à relever`);
    return resultat([], [], 1);
  }
  if (!budget()) {
    notes.push(`plafond de ${maxRequetes} requêtes atteint avant la page de la vente`);
    return resultat([], [], 1);
  }
  const page = await http.get(URL_VENTE);
  verifierFraisPublies(page.texte);
  const lots = extraireLots(page.texte).filter((l) => String(l.auction_id) === String(vente.id));
  if (!lots.length) throw new ErreurCollecte(`aucun lot de la vente ${vente.id} dans la page`, { url: URL_VENTE });
  log(`munich-wine-company : ${saleName}, close le ${dateFin}, ${lots.length} lots`);

  const rapprocher = creerRapprochementDetaille(referentiel);
  const nvAutorise = new Map(referentiel.map((v) => [v.name, Boolean(v.nvAllowed) || NV_TYPES.has(v.wineType)]));
  const parVin = new Map();
  const lignes = [];
  const horsReferentiel = [];
  // vins espagnols d'abord (priorité du projet), puis les autres
  const ordonnes = [...lots].sort((a, b) => Number(b.iso === 'ES') - Number(a.iso === 'ES') || Number(a.catalogue_nr) - Number(b.catalogue_nr));
  for (const lot of ordonnes) {
    compter('lots');
    if (lot.bid === null || lot.bid === undefined || lot.bid === '') {
      compter('invendu');
      continue;
    }
    if (Number(lot.mixed)) {
      compter('lot mixte');
      continue;
    }
    const quantite = quantiteDuLot(lot.bottle_count);
    if (!quantite) {
      compter('nombre de bouteilles illisible ou formats mêlés');
      continue;
    }
    const format = formatDuLot(lot.bottle_size, lot.bottle_count);
    if (!format) {
      compter(`format non retenu : ${String(lot.bottle_size ?? '').trim() || '?'}`);
      continue;
    }
    const libelle = `${lot.producer ?? ''} ${lot.wine ?? ''}`.trim();
    const { vin, proche } = rapprocherLot(rapprocher, lot);
    let vintage = String(lot.year ?? '').trim();
    if (!MILLESIME.test(vintage)) {
      if (vintage.toUpperCase() === 'NV' && vin && nvAutorise.get(vin.name)) vintage = 'NV';
      else {
        compter('millésime non retenu');
        continue;
      }
    }
    const price = prixParBouteille(lot.bid, quantite);
    if (eur75({ price, currency: 'EUR', format }) < minEur75('EUR')) {
      compter('sous le seuil');
      continue;
    }
    const marteau = Number(lot.bid);
    const ligne = {
      vintage,
      kind: 'enchere_marteau',
      price,
      currency: 'EUR',
      format,
      lot_quantity: quantite,
      buyer_premium_pct: FRAIS_PCT,
      buyer_premium_vat_pct: TVA_FRAIS_PCT,
      observed_at: dateFin,
      country: 'DE',
      venue: VENUE,
      sale_name: saleName,
      lot_number: String(lot.catalogue_nr),
      url: page.url ?? URL_VENTE,
      license: source.license,
      source_title: 'Online Wine Auction — Munich Wine Company (auction finished)',
      source_published_at: dateFin,
      evidence: `Lot ${lot.catalogue_nr} ${libelle} ${lot.year ?? ''} ${lot.bottle_count} ${lot.bottle_size} bid ${marteau.toFixed(2)}`.split(/\s+/).slice(0, 15).join(' '),
      notes:
        `Prix marteau (« bid ») du lot ${marteau.toFixed(2)} € ÷ ${quantite} (« ${lot.bottle_count} », « ${lot.bottle_size} ») ; ` +
        `frais acheteur publiés sur la page : « Buyers Premium 15% from the hammer price », « €${FRAIS_FIXE_EUR} Lot Fee », « subject to 19% VAT » (buyer_premium_vat_pct) ; ` +
        `vente en ligne close le ${dateFin} (API publique des ventes : date_end ${vente.date_end}) ; ` +
        `niveau publié « ${lot.bottle_fill ?? ''} » ; étiquette « ${String(lot.bottle_label ?? '').slice(0, 60)} » ; pays publié ${lot.country ?? ''} / ${lot.area ?? ''}`,
    };
    if (lot.bottle_fill) ligne.condition_ullage = lot.bottle_fill;
    if (lot.bottle_label) ligne.condition_label = String(lot.bottle_label).slice(0, 120);
    if (vin) {
      const cle = `${vin.name}|${vintage}`;
      parVin.set(cle, (parVin.get(cle) ?? 0) + 1);
      if (parVin.get(cle) > MAX_PER_SALE) {
        compter(`au-delà de ${MAX_PER_SALE} lots par vente et vin × millésime`);
        continue;
      }
      const complete = { wine_name: vin.name, producer: vin.producer, wine_type: vin.wineType, ...ligne };
      lignes.push({ ...complete, external_ref: externalRef(complete) });
      compter('appariés');
    } else if (lot.iso === 'ES' || proche) {
      const complete = { wine_name: libelle, producer: '', producer_publie: lot.producer ?? '', appellation_publiee: lot.area ?? '', ...ligne };
      horsReferentiel.push({ ...complete, ...(proche ? { rapprochement_refuse: motifRapprochementRefuse(proche) } : {}), external_ref: externalRef(complete) });
      compter(lot.iso === 'ES' ? 'hors référentiel (espagnols)' : 'hors référentiel (libellé plus précis qu’un vin du référentiel)');
    } else compter('hors référentiel (autres)');
  }
  return resultat(lignes, horsReferentiel, 2);
}
