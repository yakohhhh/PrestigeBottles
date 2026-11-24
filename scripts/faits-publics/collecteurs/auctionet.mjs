/**
 * Auctionet (plateforme, Stockholm) — objets vendus des maisons espagnoles
 * (Arce Auctions, Balclis, Barcelona Auctions), devise d'origine EUR.
 *
 * Méthode (collecte manuelle du 2026-11-23, _tools/auctionet.py) : l'archive
 * publique de la catégorie « Wine, Port & Spirits » filtrée par maison
 * (`/en/search/170-wine-port-spirits?company_id=…&is=ended&page=n`) embarque
 * ses objets en JSON (`data-react-props` : id, titre, devise, « Hammered
 * <date> », url). La page de l'objet embarque `window.vipDataAtPageLoad`
 * (état « sold », enchères, `original_currency`, `ends_at`) : seule la
 * dernière enchère d'un objet « sold » est un prix. Les montants des objets
 * d'une autre devise d'origine sont convertis par la plateforme à un taux
 * inconnu : écartés.
 *
 * Frais acheteur : la page d'aide publique dit « max 25% incl. VAT plus a
 * hammer fee of 8 EUR » pour ces maisons ; le taux exact n'est affiché
 * qu'après connexion. Les lignes gardent donc `buyer_premium_pct: 25` comme
 * **taux maximal publié**, portent `a_valider: true` et le disent dans `notes`
 * (`buyer_premium_basis: maximum_publie`) pour que le runner et la PR les
 * signalent au relecteur plutôt que de les laisser passer pour un taux exact.
 *
 * Titres traduits automatiquement par la plateforme (« VEGA-SICILY “UNIQUE” ») :
 * aucun rattachement n'est deviné ; ces lots espagnols vont dans
 * `horsReferentiel` (ajouter l'alias au référentiel si le relecteur le valide).
 */
import { eur75, MAX_PER_SALE, minEur75 } from '../regles.mjs';
import { ErreurCollecte, externalRef, formatDepuisLibelle, prixParBouteille } from './commun.mjs';
import { creerRapprochement } from './munich-wine-company.mjs';

export const source = {
  id: 'auctionet',
  fiche: 'auctionet',
  hotes: ['auctionet.com'],
  nature: 'enchères',
  license: 'Fait public publié sur Auctionet (page de l’objet terminé, dernière enchère), cité avec sa source',
};

export const URL_FRAIS = 'https://auctionet.com/en/help/22-buyer-fees';
export const MAISONS = [
  { id: 491, nom: 'Arce Auctions', country: 'ES' },
  { id: 223, nom: 'Balclis', country: 'ES' },
  { id: 248, nom: 'Barcelona Auctions', country: 'ES' },
];
const CATEGORIE = '170-wine-port-spirits';
const FRAIS_MAX_PCT = 25;
const FRAIS_FIXE_EUR = 8;
const PHRASE_FRAIS = /max 25\s?% incl\. VAT plus a hammer fee of 8 EUR/i;
const NV_TYPES = new Set(['champagne', 'vin_effervescent', 'vin_mute']);
const MOIS = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12' };
const NOMBRES = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
/** Indices d'un vin espagnol dans un titre non rattaché (pour `horsReferentiel` seulement). */
const INDICES_ESPAGNE = /\b(rioja|ribera del duero|priorat|toro|bierzo|jerez|sherry|penedes|cava|rias baixas|vega[- ]sicil\w*|valbuena|tondonia|ygay|murrieta|pingus|unico|bodegas?|vi[nñ]a|reserva|gran reserva|spain|spanish|espa[nñ]a|espagne)\b/i;

export const urlListe = (maisonId, page) => `https://auctionet.com/en/search/${CATEGORIE}?company_id=${maisonId}&is=ended&page=${page}`;

const decoderEntites = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/** Objets d'une page d'archive : JSON `data-react-props` contenant `items`. */
export function extraireListe(html) {
  const re = /data-react-props="([^"]*)"/g;
  let m;
  while ((m = re.exec(html))) {
    if (!m[1].includes('&quot;items&quot;')) continue;
    let props;
    try {
      props = JSON.parse(decoderEntites(m[1]));
    } catch {
      continue;
    }
    if (Array.isArray(props.items)) {
      return {
        items: props.items.map((it) => ({
          id: Number(it.id),
          titre: String(it.longTitle ?? it.shortTitle ?? '').replace(/^\d+\.\s*/, ''),
          devise: it.currency,
          date: dateHammered(it.auctionEndTime),
          url: it.url ? new URL(it.url, 'https://auctionet.com').href : `https://auctionet.com/en/${it.id}`,
        })),
        suivante: /rel="next"/.test(html) || /[?&]page=\d+#results">(Next|Suivant|›|&raquo;)/.test(html),
      };
    }
  }
  return { items: [], suivante: false };
}

/** « Hammered 14 Apr 2025 » → « 2025-04-14 » ; null si illisible (objet pas encore adjugé). */
export function dateHammered(texte) {
  const m = String(texte ?? '').match(/Hammered\s+(\d{1,2})\s+([A-Za-z]{3})\w*\s+(\d{4})/);
  if (!m) return null;
  const mois = MOIS[m[2].toLowerCase()];
  return mois ? `${m[3]}-${mois}-${m[1].padStart(2, '0')}` : null;
}

/** Page d'un objet : JSON `window.vipDataAtPageLoad`, titre (h1), maison (fil d'Ariane). */
export function extraireObjet(html) {
  const marqueur = 'window.vipDataAtPageLoad = ';
  const debut = html.indexOf(marqueur);
  if (debut < 0) throw new ErreurCollecte('page d’objet sans JSON vipDataAtPageLoad');
  let profondeur = 0;
  let fin = debut + marqueur.length;
  for (; fin < html.length; fin += 1) {
    if (html[fin] === '{') profondeur += 1;
    else if (html[fin] === '}') {
      profondeur -= 1;
      if (profondeur === 0) {
        fin += 1;
        break;
      }
    }
  }
  let json;
  try {
    json = JSON.parse(html.slice(debut + marqueur.length, fin));
  } catch (erreur) {
    throw new ErreurCollecte(`JSON de l'objet illisible : ${erreur.message}`);
  }
  const titre = decoderEntites((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? '').replace(/<[^>]+>/g, '')).trim();
  const maison = html.match(/company_id=(\d+)&amp;is=ended"><span itemprop="name">([^<]+)</);
  return { item: json.item ?? {}, titre, maisonId: maison ? Number(maison[1]) : null, maisonNom: maison ? decoderEntites(maison[2]).trim() : null };
}

/** Quantité et format lus dans le titre ; null quand ni « bottle » ni une contenance n'y figure. */
export function quantiteEtFormat(titre) {
  const t = titre.toLowerCase().replace(/[“”«»"]/g, ' ');
  if (/\b(mixed|various|assorted|lot of (wines|different)|and other|together with)\b/.test(t)) return { mixte: true };
  let quantite = 1;
  const mq = t.match(/\b(\d{1,2}|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s*(?:x\s*)?(bottles|botellas|flaschen|bouteilles|magnums|half[- ]bottles)\b/);
  if (mq) quantite = /^\d+$/.test(mq[1]) ? Number(mq[1]) : NOMBRES[mq[1]];
  else {
    const mq2 = titre.trim().match(/\((\d{1,2})\)\s*\.?\s*$/);
    if (mq2) quantite = Number(mq2[1]);
  }
  const contenance = t.match(/\b(\d{1,3}(?:[.,]\d{1,3})?)\s?(cl|ml|l)\b/);
  let format = null;
  let lu = null;
  if (contenance) {
    lu = formatDepuisLibelle(`${contenance[1]} ${contenance[2]}`);
    format = lu?.format ?? null;
  } else if (/\b(double magnum)\b/.test(t)) format = 'double-magnum';
  else if (/\bmagnums?\b/.test(t)) format = 'magnum';
  else if (/\b(half[- ]bottles?|media botella)\b/.test(t)) format = 'demi-bouteille';
  else if (/\b(bottles?|botellas?|bouteilles?|wine bottle)\b/.test(t)) format = 'bouteille';
  return { quantite, format, contenancePubliee: Boolean(contenance), volumeMl: lu?.volume_ml ?? null };
}

const jourUtc = (secondes) => new Date(Number(secondes) * 1000).toISOString().slice(0, 10);

/** Voir CONTRAT.md : `collecter({ depuis, jusqu, referentiel, http, log, maxRequetes })`. */
export async function collecter(ctx) {
  const { depuis, jusqu, referentiel, http, log = () => {}, maxRequetes = 400 } = ctx;
  const notes = [];
  const compteurs = {};
  const compter = (k) => {
    compteurs[k] = (compteurs[k] ?? 0) + 1;
  };
  let pagesLues = 0;
  const budget = () => http.requetes < maxRequetes;
  const lignes = [];
  const horsReferentiel = [];
  const parVente = new Map();
  const fin = () => {
    notes.push(`compteurs : ${JSON.stringify(compteurs)}`);
    return { lignes, horsReferentiel, pagesLues, notes };
  };

  if (!budget()) {
    notes.push(`plafond de ${maxRequetes} requêtes atteint avant la page des frais`);
    return fin();
  }
  const aide = await http.get(URL_FRAIS);
  pagesLues += 1;
  // la phrase vit dans un attribut `data-react-props` (page rendue par React) : entités décodées, balises conservées
  if (!PHRASE_FRAIS.test(decoderEntites(aide.texte))) {
    throw new ErreurCollecte('page d’aide Auctionet : la phrase « max 25% incl. VAT plus a hammer fee of 8 EUR » a changé, taux à revoir', { url: URL_FRAIS });
  }
  notes.push(`frais acheteur : taux maximal publié (${FRAIS_MAX_PCT} % TTC + ${FRAIS_FIXE_EUR} €, ${URL_FRAIS}), taux exact des maisons non public → lignes marquées a_valider`);

  const rapprocher = creerRapprochement(referentiel);
  const nvAutorise = new Map(referentiel.map((v) => [v.name, Boolean(v.nvAllowed) || NV_TYPES.has(v.wineType)]));

  for (const maison of MAISONS) {
    let page = 1;
    let plafond = false;
    for (;;) {
      if (!budget()) {
        plafond = true;
        break;
      }
      const reponse = await http.get(urlListe(maison.id, page));
      pagesLues += 1;
      const liste = extraireListe(reponse.texte);
      if (!liste.items.length) break;
      let tousAnciens = true;
      for (const it of liste.items) {
        compter('objets listés');
        if (!it.date) {
          compter('non adjugé (listé sans date)');
          tousAnciens = false;
          continue;
        }
        if (it.date > jusqu) {
          tousAnciens = false;
          compter('après le relevé');
          continue;
        }
        if (it.date < depuis) {
          compter('hors fenêtre');
          continue;
        }
        tousAnciens = false;
        if (it.devise !== 'EUR') {
          compter(`devise convertie par la plateforme (${it.devise})`);
          continue;
        }
        const vin = rapprocher(it.titre) ?? rapprocherSegments(rapprocher, it.titre);
        if (!vin && !INDICES_ESPAGNE.test(it.titre)) {
          compter('hors référentiel (titre sans indice espagnol)');
          continue;
        }
        if (!budget()) {
          plafond = true;
          break;
        }
        const pageObjet = await http.get(it.url);
        pagesLues += 1;
        const objet = extraireObjet(pageObjet.texte);
        const ligne = construireLigne({ objet, maison, vin, url: pageObjet.url ?? it.url, nvAutorise, compter });
        if (!ligne) continue;
        const cle = `${maison.id}|${ligne.observed_at}|${ligne.wine_name}|${ligne.vintage}`;
        parVente.set(cle, (parVente.get(cle) ?? 0) + 1);
        if (parVente.get(cle) > MAX_PER_SALE) {
          compter(`au-delà de ${MAX_PER_SALE} lots par vente et vin × millésime`);
          continue;
        }
        if (vin) {
          lignes.push(ligne);
          compter('appariés');
        } else {
          horsReferentiel.push(ligne);
          compter('hors référentiel (espagnols)');
        }
      }
      if (plafond || tousAnciens || !liste.suivante) break;
      page += 1;
    }
    log(`auctionet : ${maison.nom}, ${page} page(s) d'archive lue(s)${plafond ? ', plafond atteint' : ''}`);
    if (plafond) {
      notes.push(`plafond de ${maxRequetes} requêtes atteint pendant ${maison.nom} : collecte partielle`);
      break;
    }
  }
  return fin();
}

/** Titre « Wine / Red Wine, Château Mouton Rothschild, 1973, France. » : chaque segment est essayé tel quel. */
function rapprocherSegments(rapprocher, titre) {
  for (const segment of titre.split(/[,.;:()—–]+/)) {
    const vin = segment.trim() && rapprocher(segment, titre);
    if (vin) return vin;
  }
  return null;
}

function construireLigne({ objet, maison, vin, url, nvAutorise, compter }) {
  const { item, titre } = objet;
  if (item.state !== 'sold') {
    compter('non vendu');
    return null;
  }
  if (objet.maisonId !== null && objet.maisonId !== maison.id) {
    compter('maison différente de la liste');
    return null;
  }
  if (item.original_currency !== 'EUR') {
    compter(`devise d'origine ${item.original_currency}`);
    return null;
  }
  const encheres = Array.isArray(item.bids) ? item.bids.map((b) => Number(b.amount)).filter(Number.isFinite) : [];
  if (!encheres.length) {
    compter('sans enchère publiée');
    return null;
  }
  const marteau = Math.max(...encheres);
  const date = jourUtc(item.ends_at);
  const qf = quantiteEtFormat(titre);
  if (qf.mixte) {
    compter('lot mixte');
    return null;
  }
  if (!qf.format) {
    compter(qf.volumeMl ? `format non retenu : ${qf.volumeMl} ml` : 'format non publié');
    return null;
  }
  const millesimes = [...new Set(titre.match(/(?<!\d)(1[89]\d\d|20[0-2]\d)(?!\d)/g) ?? [])];
  let vintage;
  if (millesimes.length === 1) vintage = millesimes[0];
  else if (!millesimes.length && vin && nvAutorise.get(vin.name)) vintage = 'NV';
  else {
    compter('millésime absent ou multiple');
    return null;
  }
  const price = prixParBouteille(marteau, qf.quantite);
  if (eur75({ price, currency: 'EUR', format: qf.format }) < minEur75('EUR')) {
    compter('sous le seuil');
    return null;
  }
  const base = {
    vintage,
    kind: 'enchere_marteau',
    price,
    currency: 'EUR',
    format: qf.format,
    lot_quantity: qf.quantite,
    buyer_premium_pct: FRAIS_MAX_PCT,
    observed_at: date,
    country: maison.country,
    venue: `${maison.nom} (via Auctionet)`,
    sale_name: `Auctionet online auction (${maison.nom}), lots ended ${date}`,
    lot_number: String(item.id),
    url,
    license: source.license,
    source_title: titre,
    source_published_at: date,
    evidence: `${titre} — sold, highest bid ${marteau} EUR, ended ${item.ends_at_string ?? date}`.split(/\s+/).slice(0, 15).join(' '),
    notes:
      `Dernière enchère (marteau) ${marteau} EUR ÷ ${qf.quantite}, état « sold », devise d'origine EUR ; ` +
      `buyer_premium_basis: maximum_publie — frais acheteur = taux maximal publié (« max 25% incl. VAT plus a hammer fee of 8 EUR », ${URL_FRAIS}), taux exact de ${maison.nom} non public, à valider ; ` +
      `quantité et format lus dans le titre « ${titre.slice(0, 90)} »${qf.contenancePubliee ? '' : ' (« bottle », contenance non écrite)'}`,
    a_valider: true,
  };
  const complete = vin
    ? { wine_name: vin.name, producer: vin.producer, wine_type: vin.wineType, ...base }
    : { wine_name: titre, producer: '', producer_publie: '', appellation_publiee: '', ...base };
  return { ...complete, external_ref: externalRef(complete) };
}
