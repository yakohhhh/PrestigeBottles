/**
 * Collecteur Bonhams (CONTRAT.md) : résultats publics « Past lots » de la
 * recherche du site, frais acheteur inclus (« Sold for … inc. premium »).
 *
 * Méthode (collecte manuelle du 2026-11-23, portée ici) :
 *  1. liste des vacations « Wine & Whisky » terminées
 *     (`/auctions/results/?categories=Wine%20%26%20Whisky&page=N`) → titre,
 *     lieu, pays, drapeau « charité » ; lue du plus récent au plus ancien
 *     jusqu'à `depuis` ;
 *  2. une requête par producteur et par cuvée du référentiel (Espagne d'abord)
 *     sur la page publique `/search/?query=…&chronology=past&departments=Wine
 *     &sortBy=lots_virtual_sort_hammertime_desc&page=N` (45 lots par page, du
 *     plus récent au plus ancien ; arrêt dès que la page passe sous `depuis`) ;
 *  3. chaque page embarque ses données dans `<script id="__NEXT_DATA__">`
 *     (statut, prix marteau et frais inclus, devise, heure de marteau, fuseau)
 *     et affiche une carte par lot (titre + « Sold for <montant> inc. premium »)
 *     : la carte est la citation (`evidence`), les données servent au calcul ;
 *     les deux doivent concorder, sinon le lot est écarté ;
 *  4. quantité et format lus dans la parenthèse du titre (« (12 x 750ml) »,
 *     « (3 magnums) », « (6) » = bouteilles de 75 cl, convention des catalogues
 *     Bonhams, notée) ; lots mixtes (plusieurs parenthèses, plusieurs
 *     millésimes, formats composés « 2 x 750ml & 1 x Magnum ») écartés ;
 *  5. rapprochement exact (nom, alias, « producteur + nom ») sur les segments
 *     du titre, jamais approché ; cuvées espagnoles non rattachées → `horsReferentiel`.
 *
 * Prix : « Sold for » = frais inclus (`enchere_frais_inclus`) ; le marteau
 * publié dans les données donne `buyer_premium_pct` (déduit, noté). Aucune
 * donnée personnelle : les titres de vacation nommant un vendeur sont
 * anonymisés (`anonymiserTitre`).
 */
import { ErreurCollecte, externalRef, formatDepuisLibelle, indexerReferentiel, nombreDepuisLibelle, normaliserNom, prixParBouteille } from './commun.mjs';

export const source = {
  id: 'bonhams',
  fiche: 'bonhams',
  hotes: ['bonhams.com'],
  nature: 'enchères',
  license: 'Résultat public de vente publié par Bonhams, cité avec sa source',
};

const BASE = 'https://www.bonhams.com';
const LOTS_PAR_PAGE = 45;
const VACATIONS_PAR_PAGE = 24;
const MAX_PAGES_PAR_REQUETE = 40;

/** Lieux de vente par code de salle Bonhams (données publiques du site). */
const LIEUX = {
  HK: 'Bonhams, Hong Kong',
  ONHK: 'Bonhams, Hong Kong (vente en ligne)',
  BS: 'Bonhams, Londres (New Bond Street)',
  ONBS: 'Bonhams, Londres (vente en ligne)',
  PAH: 'Bonhams Cornette de Saint Cyr, Paris',
  PARI: 'Bonhams Cornette de Saint Cyr, Paris',
  ONPAH: 'Bonhams Cornette de Saint Cyr, Paris (vente en ligne)',
  BOS: 'Bonhams Skinner, Boston',
  BOS2: 'Bonhams Skinner, Boston',
  ONBOS2: 'Bonhams Skinner, Boston (vente en ligne)',
  MRL: 'Bonhams Skinner, Marlborough (Massachusetts)',
  NY: 'Bonhams, New York',
  ONNY: 'Bonhams, New York (vente en ligne)',
  LA: 'Bonhams, Los Angeles',
  ONLA: 'Bonhams, Los Angeles (vente en ligne)',
  SF: 'Bonhams, San Francisco',
  ONSF: 'Bonhams, San Francisco (vente en ligne)',
};

/** Indices espagnols (appellations et maisons) pour `horsReferentiel`. */
const APPELLATIONS_ES = [
  ['ribera del duero', 'Ribera del Duero'], ['rioja', 'Rioja'], ['priorat', 'Priorat'], ['priorato', 'Priorat'], ['toro', 'Toro'],
  ['bierzo', 'Bierzo'], ['montsant', 'Montsant'], ['rueda', 'Rueda'], ['jerez', 'Jerez'], ['sherry', 'Jerez'], ['cava', 'Cava'],
  ['penedes', 'Penedès'], ['navarra', 'Navarra'], ['rias baixas', 'Rías Baixas'], ['ribeira sacra', 'Ribeira Sacra'], ['montilla', 'Montilla-Moriles'],
];
const MAISONS_ES = [
  ['vega sicilia', 'Vega Sicilia'], ['pintia', 'Vega Sicilia (Bodegas Pintia)'], ['macan', 'Bodegas Benjamin de Rothschild & Vega Sicilia'],
  ['pingus', 'Dominio de Pingus'], ['lopez de heredia', 'R. López de Heredia Viña Tondonia'], ['tondonia', 'R. López de Heredia Viña Tondonia'],
  ['pesquera', 'Tinto Pesquera'], ['contador', 'Bodega Contador'], ['benjamin romeo', 'Bodega Contador'], ['murrieta', 'Marqués de Murrieta'],
  ['ygay', 'Marqués de Murrieta'], ['ganuza', 'Remírez de Ganuza'], ['cvne', 'CVNE'], ['cune', 'CVNE'], ['artadi', 'Artadi'], ['muga', 'Bodegas Muga'],
  ['rioja alta', 'La Rioja Alta'], ['alvaro palacios', 'Álvaro Palacios'], ['aalto', 'Bodegas Aalto'], ['mauro', 'Bodegas Mauro'],
  ['numanthia', 'Bodega Numanthia'], ['teso la monja', 'Bodega Teso La Monja'], ['roda', 'Bodegas Roda'], ['clos mogador', 'Clos Mogador'],
  ['clos erasmus', 'Clos i Terrasses'], ['torres', 'Familia Torres'], ['riscal', 'Marqués de Riscal'], ['abadia retuerta', 'Abadía Retuerta'],
  ['sierra cantabria', 'Sierra Cantabria'], ['emilio moro', 'Emilio Moro'], ['carraovejas', 'Pago de Carraovejas'], ['vall llach', 'Vall Llach'],
  ['mas doix', 'Mas Doix'], ['alion', 'Bodegas y Viñedos Alión'], ['alvear', 'Alvear'], ['gramona', 'Gramona'], ['recaredo', 'Recaredo'],
  ['raventos', 'Raventós i Blanc'], ['palacios remondo', 'Palacios Remondo'], ['descendientes', 'Descendientes de J. Palacios'],
  ['san roman', 'Bodegas San Román'], ['terroir al limit', 'Terroir al Límit'], ['matarromera', 'Matarromera'], ['protos', 'Protos'], ['arzuaga', 'Arzuaga'],
];
const MOTS_ES = ['espagne', 'spain', 'spanish', 'espana', 'bodegas', 'bodega', 'vinedos', 'tempranillo', 'garnacha', 'mencia', 'godello', 'monastrell', 'gran reserva', 'crianza'];

const contientMot = (texte, mot) => new RegExp(`(?<![a-z0-9])${mot.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9])`).test(texte);

/** Indices espagnols d'un titre normalisé : `{ producer_publie, appellation_publiee }` ou null. */
export function indicesEspagnols(titreNormalise) {
  const appellation = APPELLATIONS_ES.find(([mot]) => contientMot(titreNormalise, mot))?.[1] ?? '';
  const maison = MAISONS_ES.find(([mot]) => contientMot(titreNormalise, mot))?.[1] ?? '';
  const autre = MOTS_ES.some((mot) => contientMot(titreNormalise, mot));
  if (!appellation && !maison && !autre) return null;
  return { producer_publie: maison, appellation_publiee: appellation };
}

const ENTITES = {
  nbsp: ' ', quot: '"', apos: "'", lt: '<', gt: '>', euro: '€', deg: '°', ordm: 'º', ordf: 'ª', hellip: '…', ndash: '–', mdash: '—',
  rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', laquo: '«', raquo: '»', middot: '·', frac12: '½', oelig: 'œ', OElig: 'Œ',
  eacute: 'é', egrave: 'è', ecirc: 'ê', euml: 'ë', agrave: 'à', acirc: 'â', auml: 'ä', icirc: 'î', iuml: 'ï', ocirc: 'ô', ouml: 'ö',
  ugrave: 'ù', ucirc: 'û', uuml: 'ü', ccedil: 'ç', ntilde: 'ñ', aacute: 'á', iacute: 'í', oacute: 'ó', uacute: 'ú',
  Eacute: 'É', Egrave: 'È', Ecirc: 'Ê', Agrave: 'À', Acirc: 'Â', Ccedil: 'Ç', Ocirc: 'Ô', Icirc: 'Î', Ugrave: 'Ù', Ntilde: 'Ñ',
};

/** Entités HTML usuelles (numériques et nommées, dont les accents français) → texte ; partagé par les trois collecteurs. */
export const decoderEntites = (texte) =>
  String(texte ?? '')
    .replace(/<!--.*?-->/gs, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([A-Za-z]+\d*);/g, (tout, nom) => ENTITES[nom] ?? tout)
    .replace(/&amp;/g, '&');
/** Texte affiché d'un fragment HTML (balises retirées, entités décodées, espaces réduits). */
export const texteBrut = (html) => decoderEntites(String(html ?? '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

/**
 * Lecteur de pages d'un collecteur : compte les requêtes, s'arrête au plafond
 * (`ctx.maxRequetes`, défaut 400) sans lever, compte les pages non lues.
 * Renvoie `{ lire(url) → texte | null, etat: { requetes, pagesLues, plafondAtteint, nonLues } }`.
 */
export function creerLecteur(ctx) {
  const maxRequetes = Number.isInteger(ctx.maxRequetes) ? ctx.maxRequetes : 400;
  const etat = { requetes: 0, pagesLues: 0, plafondAtteint: false, nonLues: 0, maxRequetes };
  const lire = async (url) => {
    if (etat.requetes >= maxRequetes) {
      etat.plafondAtteint = true;
      return null;
    }
    etat.requetes += 1;
    let reponse;
    try {
      reponse = await ctx.http.get(url, { accept: 'text/html' });
    } catch (erreur) {
      if (erreur instanceof ErreurCollecte && erreur.details?.maxRequetes !== undefined) {
        etat.plafondAtteint = true;
        return null;
      }
      throw erreur;
    }
    if (!reponse || reponse.status !== 200 || !reponse.texte) {
      etat.nonLues += 1;
      return null;
    }
    etat.pagesLues += 1;
    return reponse.texte;
  };
  return { lire, etat };
}

/** Données embarquées `__NEXT_DATA__` d'une page du site (application Next.js rendue côté serveur). */
export function donneesNext(html) {
  const m = String(html ?? '').match(/<script id="__NEXT_DATA__" type="application\/json">(.*?)<\/script>/s);
  if (!m) return null;
  try {
    return JSON.parse(m[1]);
  } catch {
    return null;
  }
}

/**
 * Cartes de lots d'une page de recherche : `{ cle, url, titre, prix, entete }`
 * (texte affiché ; `prix` = « Sold for HK$25,000 inc. premium » ou l'estimation).
 */
export function cartesDeLots(html) {
  const cartes = new Map();
  for (const m of String(html ?? '').matchAll(/<a href="(\/auction\/(\d+)\/lot\/([^/"]+)\/[^"]*)">(.*?)<\/a>/gs)) {
    const [, chemin, auctionId, lotId, contenu] = m;
    if (contenu.includes('<img')) continue;
    const titre = contenu.match(/<h3[^>]*>(.*?)<\/h3>/s);
    const prix = contenu.match(/<div data-testid="lot-price"[^>]*>(.*?)<\/div>/s);
    if (!titre || !prix) continue;
    const cle = `${auctionId}-${lotId}`;
    if (cartes.has(cle)) continue;
    const entete = contenu.match(/<span data-testid="lot-card-title-heading"[^>]*>(.*?)<\/span>/s);
    cartes.set(cle, {
      cle,
      url: `${BASE}${chemin}`,
      titre: texteBrut(titre[1].replace(/<\/div>\s*<div/g, '</div> <div')),
      prix: texteBrut(prix[1]),
      entete: entete ? texteBrut(entete[1]) : '',
      sansReserve: /Offered without reserve/i.test(contenu),
    });
  }
  return cartes;
}

/** Date locale (AAAA-MM-JJ) d'une heure de marteau dans le fuseau du lieu de vente. */
export function dateLocale(hammerTime) {
  const iso = hammerTime?.datetime;
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  let timeZone = hammerTime.timezone?.iana || 'UTC';
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone });
  } catch {
    timeZone = 'UTC';
  }
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

const SINGULIERS = [
  [/\bmagnums\b/g, 'magnum'], [/\bbottles\b/g, 'bottle'], [/\bhalves\b/g, 'half bottle'], [/\bhalf[- ]bottles\b/g, 'half bottle'],
  [/\bimperials\b/g, 'imperial'], [/\bjeroboams\b/g, 'jeroboam'], [/\bmethuselahs\b/g, 'methuselah'], [/\bdouble[- ]magnums\b/g, 'double magnum'],
  [/\blitres?\b|\bliters?\b/g, 'l'], [/\bowc\b|\boc\b/g, ''],
];

/**
 * Parenthèse d'un titre Bonhams → `{ quantite, format, volume_ml, convention }`
 * ou null quand elle n'est pas lisible (format composé, contenance inconnue).
 * `convention` : nombre seul = bouteilles de 75 cl (catalogues Bonhams).
 */
export function analyserParenthese(parenthese) {
  let texte = normaliserNom(parenthese).replace(/(\d) (\d{3})ml\b/g, '$1$2ml');
  if (!texte) return null;
  if (/\b(and|et)\b|&/.test(String(parenthese))) return null;
  if (/\d\s*x\b[^,]*,\s*\d+\s*x\b/.test(texte)) return null;
  for (const [motif, remplacement] of SINGULIERS) texte = texte.replace(motif, remplacement);
  texte = texte.replace(/\s+/g, ' ').trim();
  let quantite = 1;
  const m = texte.match(/^(\d+)\s*(?:x\s*)?(.*)$/);
  if (m) {
    quantite = Number(m[1]);
    texte = m[2].trim();
    if (!Number.isInteger(quantite) || quantite < 1) return null;
    if (!texte) return { quantite, format: 'bouteille', volume_ml: 750, convention: true };
  } else if (!/^(bottle|half bottle|magnum|double magnum|jeroboam|imperial|methuselah)$/.test(texte)) {
    return null;
  }
  if (/\bbottle\b/.test(texte) && !/\d/.test(texte) && !/half/.test(texte)) texte = texte.replace(/\bbottle\b/, '').trim() || 'bottle';
  const reste = texte.replace(/^bottle[,\s]+/, '');
  const lu = formatDepuisLibelle(reste);
  if (!lu) return null;
  if (lu.format === 'rehoboam') return null;
  return { quantite, format: lu.format, volume_ml: lu.volume_ml, convention: false };
}

const ANNEE_MAX = new Date().getUTCFullYear();

/**
 * Titre d'un lot → `{ libelle, millesime, parenthese }` ou `{ raison }`.
 * Un seul groupe de parenthèses (sinon lot mixte), un seul millésime.
 */
export function analyserTitre(titre) {
  const texte = decoderEntites(titre).replace(/\s+/g, ' ').trim();
  const groupes = [...texte.matchAll(/\(([^)]*)\)/g)].map((m) => m[1].trim());
  if (groupes.length === 0) return { raison: 'pas de quantité publiée' };
  if (groupes.length > 1) return { raison: 'lot mixte (plusieurs vins ou millésimes)' };
  const libelle = texte.replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim().replace(/^[,;\s]+|[,;\s]+$/g, '');
  const annees = [...new Set([...libelle.matchAll(/(?<!\d)(1[89]\d\d|20\d\d)(?!\d)/g)].map((m) => m[1]).filter((a) => Number(a) <= ANNEE_MAX))];
  if (annees.length > 1) return { raison: 'plusieurs millésimes' };
  const nv = /(?<![a-z])nv(?![a-z])|non vintage/.test(normaliserNom(libelle));
  return { libelle, millesime: annees[0] ?? (nv ? 'NV' : null), parenthese: groupes[0] };
}

/**
 * Candidats au rapprochement exact d'un libellé de catalogue (sans millésime
 * ni « NV ») : le libellé entier, chaque segment séparé par une virgule, deux
 * segments voisins réunis, les expressions entre guillemets. Chaque candidat
 * est `{ cle, compose }` (`compose` : plusieurs segments réunis, donc plus
 * précis qu'un segment seul). Partagé par les trois collecteurs ; à déplacer
 * dans `commun.mjs` quand son responsable le souhaitera.
 */
export function candidatsLibelle(libelle) {
  const sansAnnee = String(libelle)
    .replace(/(?<!\d)(1[89]\d\d|20\d\d)(?!\d)/g, ' ')
    .replace(/(?<![A-Za-z])NV(?![A-Za-z])|non[- ]vintage/gi, ' ');
  const segments = sansAnnee
    .split(/[,;|]/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const candidats = [];
  const ajouter = (c, compose, premier) => {
    const cle = normaliserNom(c);
    if (cle && !candidats.some((x) => x.cle === cle)) candidats.push({ cle, compose, premier });
  };
  if (segments.length > 1) ajouter(segments.join(' '), true, true);
  for (let i = 0; i + 1 < segments.length; i += 1) ajouter(`${segments[i]} ${segments[i + 1]}`, true, i === 0);
  segments.forEach((s, i) => ajouter(s, false, i === 0));
  for (const q of sansAnnee.matchAll(/["“«']([^"”»']{3,})["”»']/g)) ajouter(q[1], false, false);
  return candidats;
}

/**
 * Rapprochement exact d'un libellé : `{ vin }` quand un seul vin du référentiel
 * correspond, `{ ambigu: [noms] }` quand plusieurs restent possibles, `{}` sinon.
 * Deux départages déterministes quand plusieurs vins correspondent : un
 * candidat composé (plusieurs segments, ex. « Dom Pérignon Rosé ») l'emporte
 * sur un segment seul (« Dom Pérignon ») ; un vin trouvé seulement par le nom
 * du producteur d'un autre vin trouvé s'efface (« Château Margaux, Pavillon
 * Rouge » → Pavillon Rouge). Jamais de rapprochement approché. `premierSegment`
 * dit si le vin retenu a été trouvé par un candidat comprenant le premier segment
 * du libellé (désignation principale) ou seulement par un segment suivant.
 */
export function rapprocher(index, libelle) {
  const trouves = new Map();
  for (const { cle, compose, premier } of candidatsLibelle(libelle)) {
    const vin = index.chercher(cle);
    if (!vin) continue;
    const t = trouves.get(vin.name) ?? { vin, cles: [], compose: false, premierSegment: false };
    t.cles.push(cle);
    t.compose = t.compose || compose;
    t.premierSegment = t.premierSegment || premier;
    trouves.set(vin.name, t);
  }
  let restants = [...trouves.values()];
  if (restants.length > 1 && restants.some((t) => t.compose)) restants = restants.filter((t) => t.compose);
  if (restants.length > 1) {
    const producteursDesAutres = (t) => new Set(restants.filter((autre) => autre !== t).map((autre) => normaliserNom(autre.vin.producer)));
    const sansProducteurSeul = restants.filter((t) => !t.cles.every((cle) => producteursDesAutres(t).has(cle)));
    if (sansProducteurSeul.length >= 1) restants = sansProducteurSeul;
  }
  if (restants.length === 1) return { vin: restants[0].vin, premierSegment: restants[0].premierSegment };
  return restants.length > 1 ? { ambigu: restants.map((t) => t.vin.name).sort() } : {};
}

const PARTICULES = '(?:de|van|von|du|da|le|la|di|del|der)';
const PRENOM = "[A-ZÀ-Ý][\\p{L}'’.-]+";
/**
 * Titre de vacation sans nom de personne (aucune donnée personnelle) :
 * civilités suivies d'un nom, « Collection/Cellar of Prénom Nom »,
 * « featuring the Prénom Nom Collection ». Renvoie `{ titre, anonymise }`.
 */
export function anonymiserTitre(titre) {
  const original = String(titre ?? '').replace(/\s+/g, ' ').trim();
  const MASQUE = '[nom du vendeur retiré]';
  let texte = original;
  texte = texte.replace(new RegExp(`\\b(?:Dr|Mr|Mrs|Ms|Sir|Dame|Lady|Lord|Chef|Prof|Professor|Baron|Baroness|Count|Countess)\\.?\\s+${PRENOM}(?:\\s+(?:${PARTICULES}\\s+)?${PRENOM}){0,2}`, 'gu'), MASQUE);
  texte = texte.replace(new RegExp(`\\b((?:Collection|Cellar|Cellars|Estate|Legacy|Library)\\s+of\\s+(?:the\\s+late\\s+)?)(${PRENOM}(?:\\s+(?:${PARTICULES}\\s+)?${PRENOM}){1,3})(?![\\p{L}])`, 'gu'), (tout, prefixe, nom) => (/^(?:Domaine|Château|Chateau|Bodegas?|Maison|Tenuta|Castello|Weingut|Clos|Hostellerie|Restaurant|Hotel|Hôtel)\b/u.test(nom) ? tout : `${prefixe}${MASQUE}`));
  texte = texte.replace(new RegExp(`\\b((?:featuring|with|from)\\s+the\\s+)(${PRENOM}(?:\\s+(?:${PARTICULES}\\s+)?${PRENOM}){1,3})(\\s+(?:Collection|Cellar))`, 'giu'), `$1${MASQUE}$3`);
  texte = texte.replace(new RegExp(`\\b(${PRENOM}(?:\\s+(?:${PARTICULES}\\s+)?${PRENOM}){1,2})(?:'s|’s)\\s+(Cellar|Collection|Wines|Wine)\\b`, 'gu'), (tout, nom, suite) => (/^(?:Fine|Finest|Rare|Rarest|Private|Best|Great)\b/u.test(nom) ? tout : `${MASQUE}'s ${suite}`));
  return { titre: texte, anonymise: texte !== original };
}

/** Titre lisible depuis un slug d'URL (secours quand la liste des vacations ne connaît pas la vente). */
const titreDepuisSlug = (slug) =>
  String(slug ?? '')
    .split('-')
    .filter(Boolean)
    .map((mot, i) => (i === 0 ? mot[0].toUpperCase() + mot.slice(1) : mot))
    .join(' ');

/** Requêtes de recherche (producteur, puis cuvée quand elle ne contient pas le producteur), Espagne d'abord. */
export function requetesDuReferentiel(referentiel) {
  const vins = [...referentiel].sort((a, b) => Number(b.country === 'ES') - Number(a.country === 'ES'));
  const requetes = [];
  const vues = new Set();
  const ajouter = (q) => {
    const cle = normaliserNom(q);
    if (!cle || vues.has(cle)) return;
    vues.add(cle);
    requetes.push(q);
  };
  for (const vin of vins) {
    ajouter(vin.producer);
    if (!normaliserNom(vin.name).includes(normaliserNom(vin.producer))) ajouter(vin.name);
  }
  return requetes;
}

const urlRecherche = (requete, page) => {
  const u = new URL('/search/', BASE);
  u.searchParams.set('query', requete);
  u.searchParams.set('chronology', 'past');
  u.searchParams.set('departments', 'Wine');
  u.searchParams.set('sortBy', 'lots_virtual_sort_hammertime_desc');
  if (page > 1) u.searchParams.set('page', String(page));
  return u.toString();
};
const urlVacations = (page) => {
  const u = new URL('/auctions/results/', BASE);
  u.searchParams.set('categories', 'Wine & Whisky');
  if (page > 1) u.searchParams.set('page', String(page));
  return u.toString();
};

/** Vacations d'une page de résultats : `{ id, titre, lieu, pays, charite, fin }`. */
export function vacationsDePage(html) {
  const d = donneesNext(html);
  const pages = d?.props?.pageProps?.pagesOfAuctions;
  if (!Array.isArray(pages)) return null;
  const vacations = [];
  for (const a of pages.flat()) {
    if (!a?.id) continue;
    const code = a.venue?.code;
    vacations.push({
      id: String(a.id),
      titre: String(a.auctionTitle ?? a.auctionHeading ?? '').trim(),
      lieu: LIEUX[code] ?? `Bonhams, ${a.venue?.name ?? a.country?.name ?? ''}`.replace(/, $/, ''),
      pays: a.country?.code ?? null,
      charite: Boolean(a.flags?.isCharity),
      fin: dateLocale(a.dates?.end ?? a.hammerTime ?? a.dates?.start),
      enLigne: a.auctionType === 'ONLINE',
    });
  }
  return vacations;
}

function formaterMontant(symbole, montant) {
  const n = Number(montant);
  const texte = Number.isInteger(n) ? n.toLocaleString('en-US') : n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${symbole ?? ''}${texte}`;
}

/**
 * Collecte Bonhams. Voir CONTRAT.md pour `ctx` et le format des lignes.
 */
export async function collecter(ctx) {
  const { depuis, jusqu, referentiel, http, log = () => {} } = ctx;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(depuis ?? '') || !/^\d{4}-\d{2}-\d{2}$/.test(jusqu ?? '')) throw new ErreurCollecte('fenêtre invalide (depuis/jusqu AAAA-MM-JJ attendus)');
  if (!Array.isArray(referentiel) || referentiel.length === 0) throw new ErreurCollecte('référentiel vide');
  if (!http || typeof http.get !== 'function') throw new ErreurCollecte('client http absent');
  const index = indexerReferentiel(referentiel);
  const sansMillesime = new Map(referentiel.map((v) => [v.name, Boolean(v.nvAllowed)]));
  const nvAutorise = new Map(referentiel.map((v) => [v.name, v.wineType === 'champagne' || v.wineType === 'vin_effervescent']));

  const lignes = [];
  const horsReferentiel = [];
  const notes = [];
  const compteurs = {};
  const compter = (cle) => {
    compteurs[cle] = (compteurs[cle] ?? 0) + 1;
  };
  const { lire, etat } = creerLecteur(ctx);

  // 1. Vacations terminées « Wine & Whisky », du plus récent au plus ancien.
  const vacations = new Map();
  for (let page = 1; page <= 20; page += 1) {
    const html = await lire(urlVacations(page));
    if (!html) break;
    const liste = vacationsDePage(html);
    if (liste === null) throw new ErreurCollecte('page des résultats de vacations illisible (pas de données Next)', { url: urlVacations(page) });
    for (const v of liste) vacations.set(v.id, v);
    const plusAncienne = liste.map((v) => v.fin).filter(Boolean).sort()[0];
    if (liste.length < VACATIONS_PAR_PAGE || (plusAncienne && plusAncienne < depuis)) break;
  }
  log(`bonhams : ${vacations.size} vacations connues (${etat.pagesLues} pages)`);

  // 2. Lots : une requête par producteur puis par cuvée du référentiel.
  const requetes = requetesDuReferentiel(referentiel);
  const lotsVus = new Set();
  const couverture = [];
  let requetesTraitees = 0;
  for (const requete of requetes) {
    if (etat.plafondAtteint) break;
    let precedent = null;
    let plusAncien = null;
    let pages = 0;
    for (let page = 1; page <= MAX_PAGES_PAR_REQUETE; page += 1) {
      const url = urlRecherche(requete, page);
      const html = await lire(url);
      if (!html) break;
      pages += 1;
      const donnees = donneesNext(html);
      const lots = donnees?.props?.pageProps?.lotData?.auctionLots;
      if (!Array.isArray(lots)) throw new ErreurCollecte('page de recherche illisible (pas de données Next)', { url });
      if (lots.length === 0) break;
      const premier = `${lots[0].auctionId}-${lots[0].lotId}`;
      if (premier === precedent) break;
      precedent = premier;
      const cartes = cartesDeLots(html);
      let oldest = null;
      for (const lot of lots) {
        const date = dateLocale(lot.hammerTime);
        if (date && (!oldest || date < oldest)) oldest = date;
        const cle = `${lot.auctionId}-${lot.lotId}`;
        if (lotsVus.has(cle)) continue;
        lotsVus.add(cle);
        traiterLot({ lot, carte: cartes.get(cle), date, urlPage: url });
      }
      plusAncien = oldest;
      if (lots.length < LOTS_PAR_PAGE || (oldest && oldest < depuis)) break;
    }
    requetesTraitees += 1;
    couverture.push({ requete, pages, plusAncien });
  }

  function traiterLot({ lot, carte, date, urlPage }) {
    compter('lots lus');
    if (!date) return compter('écarté : date de marteau absente');
    if (date < depuis || date > jusqu) return compter('hors fenêtre');
    if (lot.status !== 'SOLD' || !(Number(lot.price?.hammerPremium) > 0)) return compter('non vendu ou résultat non publié');
    const titreLot = decoderEntites(lot.title ?? '').replace(/\s+/g, ' ').trim();
    const titreNormalise = normaliserNom(titreLot);
    const analyse = analyserTitre(titreLot);
    if (analyse.raison) return compter(`écarté : ${analyse.raison}`);
    const lecture = analyserParenthese(analyse.parenthese);
    if (!lecture) return compter('écarté : format non reconnu');
    if (!carte) return compter('écarté : carte absente de la page');
    if (!/inc\. premium/i.test(carte.prix) || !/^Sold for/i.test(carte.prix)) return compter('écarté : prix sans mention « Sold for … inc. premium »');
    if (carte.titre !== titreLot) return compter('écarté : titre de la carte différent du titre du lot');
    const montantCarte = nombreDepuisLibelle(carte.prix.replace(/^Sold for\s*/i, '').replace(/inc\. premium.*$/i, ''));
    if (!(Math.abs(montantCarte - Number(lot.price.hammerPremium)) < 0.01)) return compter('écarté : montant de la carte différent des données');
    const vacation = vacations.get(String(lot.auctionId));
    if (vacation?.charite || /\bcharity\b/i.test(carte.entete)) return compter('écarté : vente de charité');

    const rapprochement = rapprocher(index, analyse.libelle);
    if (rapprochement.ambigu) return compter('écarté : plusieurs vins du référentiel possibles');
    const vin = rapprochement.vin ?? null;
    let millesime = analyse.millesime;
    let noteNv = '';
    if (vin && sansMillesime.get(vin.name)) {
      // Cuvée commercialisée sans millésime : l'année du libellé est celle de la mise en vente.
      if (millesime && millesime !== 'NV') noteNv = ` Cuvée multi-millésime (NV) : l'année ${millesime} du libellé est celle de la mise en vente, pas un millésime.`;
      millesime = 'NV';
    } else if (vin && !millesime && nvAutorise.get(vin.name)) {
      millesime = 'NV';
    }
    if (!millesime) return compter('écarté : millésime absent');
    const quantite = lecture.quantite;
    const prix = prixParBouteille(Number(lot.price.hammerPremium), quantite);
    const marteau = Number(lot.price?.hammerPrice);
    const frais = marteau > 0 ? Math.round((Number(lot.price.hammerPremium) / marteau - 1) * 1000) / 10 : null;
    const symbole = decoderEntites(lot.price?.currencySymbol ?? lot.currency?.bonhams_code ?? '');
    const devise = lot.currency?.iso_code;
    if (!devise) return compter('écarté : devise absente');
    const format = lecture.format ?? `${lecture.volume_ml}ml`;
    const lotNo = String(typeof lot.lotNo === 'object' ? lot.lotNo?.full ?? lot.lotNo?.number ?? lot.lotId : lot.lotNo ?? lot.lotId);
    const motsEvidence = `${carte.titre} ${carte.prix}`.split(/\s+/);
    const evidence = motsEvidence.length <= 15 ? motsEvidence.join(' ') : carte.prix.split(/\s+/).slice(0, 15).join(' ');
    const titreVacation = vacation ? anonymiserTitre(vacation.titre) : anonymiserTitre(titreDepuisSlug(lot.auctionSlug) || `Vente Bonhams n° ${lot.auctionId}`);
    const lieu = vacation?.lieu ?? `Bonhams, ${lot.country?.name ?? ''}`.replace(/, $/, '');
    const pays = vacation?.pays ?? lot.country?.code ?? null;
    const enLigne = vacation ? vacation.enLigne : lot.auctionType === 'ONLINE';
    const bond = (lot.symbols ?? []).some((s) => s?.symbol === 'Δ' || /lying in bond/i.test(s?.shortDescription ?? ''));
    let note = `Lot de ${quantite} (${analyse.parenthese}) adjugé ${formaterMontant(symbole, lot.price.hammerPremium)} frais inclus (« Sold for … inc. premium »), soit ${prix} par ${format}`;
    if (marteau > 0) note += ` ; marteau publié ${formaterMontant(symbole, marteau)}, frais acheteur ${frais} % déduits des deux montants publiés`;
    note += `. Lu sur la page publique de recherche « Past lots » ${urlPage} (mêmes données que la page du lot). Vente ${enLigne ? 'en ligne' : 'en salle'}.`;
    if (lecture.convention) note += ' Format : nombre seul entre parenthèses = bouteilles de 75 cl selon la convention des catalogues Bonhams.';
    if (bond) note += ' Symbole Δ : « Wine lying in bond », droits et TVA britanniques non compris dans le prix.';
    if (carte.entete && /\b(taxable|bond|vat|duty|reserve)\b/i.test(carte.entete)) note += ` Mention de la page : « ${anonymiserTitre(carte.entete).titre.slice(0, 160)} ».`;
    if (carte.sansReserve) note += ' « Offered without reserve ».';
    if (titreVacation.anonymise) note += ' Titre de la vacation anonymisé (nom du vendeur retiré).';
    if (!vacation) note += ` Vacation absente de la liste des résultats lue : ${lot.auctionSlug ? 'titre reconstitué depuis l’adresse de la vente' : 'désignée par son numéro'}, lieu déduit du pays du lot.`;
    note += noteNv;

    const base = {
      vintage: millesime,
      kind: 'enchere_frais_inclus',
      price: prix,
      currency: devise,
      format,
      lot_quantity: quantite,
      includes_buyer_premium: true,
      ...(frais !== null ? { buyer_premium_pct: frais } : {}),
      observed_at: date,
      country: pays,
      venue: lieu,
      sale_name: titreVacation.titre,
      lot_number: lotNo,
      url: carte.url,
      license: source.license,
      source_title: `${carte.titre} | Bonhams`,
      source_published_at: date,
      evidence,
      notes: note,
    };
    if (lecture.format === null) base.volume_ml = lecture.volume_ml;
    if (vin) {
      const ligne = { wine_name: vin.name, producer: vin.producer, ...base };
      ligne.external_ref = externalRef({ ...ligne, lot_number: `${lot.auctionId}-${lotNo}` });
      lignes.push(ligne);
      compter(`lignes ${vin.country}`);
      return undefined;
    }
    const indices = indicesEspagnols(titreNormalise);
    if (!indices) return compter('hors référentiel (non espagnol)');
    const libelleSansAnnee = analyse.libelle.replace(/(?<!\d)(1[89]\d\d|20\d\d)(?!\d)/g, '').replace(/\s+/g, ' ').replace(/^[,;\s]+|[,;\s]+$/g, '');
    const ligne = { wine_name: libelleSansAnnee, producer: '', ...indices, ...base };
    ligne.external_ref = externalRef({ ...ligne, lot_number: `${lot.auctionId}-${lotNo}` });
    horsReferentiel.push(ligne);
    return compter('hors référentiel (Espagne)');
  }

  if (etat.plafondAtteint) notes.push(`Plafond de ${etat.maxRequetes} requêtes atteint : ${requetesTraitees} requêtes de recherche sur ${requetes.length} traitées.`);
  if (etat.nonLues) notes.push(`${etat.nonLues} page(s) non lue(s) (statut HTTP autre que 200).`);
  const incompletes = couverture.filter((c) => c.plusAncien && c.plusAncien > depuis && c.pages >= MAX_PAGES_PAR_REQUETE);
  if (incompletes.length) notes.push(`Fenêtre non entièrement couverte (plafond de ${MAX_PAGES_PAR_REQUETE} pages) : ${incompletes.map((c) => `${c.requete} (plus ancien lu ${c.plusAncien})`).join(' ; ')}.`);
  notes.push(`${requetesTraitees} requêtes de recherche, ${vacations.size} vacations connues, ${lotsVus.size} lots distincts lus.`);
  notes.push(`Tri : ${Object.entries(compteurs).map(([k, v]) => `${k} ${v}`).join(' ; ')}.`);
  if (index.ambigus.length) notes.push(`Libellés ambigus du référentiel ignorés : ${index.ambigus.join(', ')}.`);
  log(`bonhams : ${lignes.length} lignes, ${horsReferentiel.length} hors référentiel, ${etat.pagesLues} pages, ${etat.requetes} requêtes`);
  return { lignes, horsReferentiel, pagesLues: etat.pagesLues, notes };
}
