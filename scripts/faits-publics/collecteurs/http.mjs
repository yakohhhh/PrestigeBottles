/**
 * Client HTTP des collecteurs (CONTRAT.md, « Client http »). Un collecteur ne
 * touche jamais au réseau directement : ce client applique, pour chaque hôte,
 * la fiche de légalité (`verifierSource`, usage « prix », au jour du relevé),
 * robots.txt (lu une fois par hôte : `Disallow`/`Allow`, `Crawl-delay`,
 * `Visit-time` en UTC, contrôlé avant chaque requête), une cadence minimale, le User-Agent de la veille, deux nouvelles tentatives sur
 * 429/5xx, un plafond de requêtes et un journal `requests.log`
 * (date, hôte, chemin, statut, ms : aucune donnée personnelle, pas de
 * paramètres d'URL). Aucun cookie n'est envoyé ni conservé ; les redirections
 * sont suivies à la main pour que chaque hôte traversé passe les mêmes contrôles.
 */
import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ErreurCollecte } from './commun.mjs';

export const UA_VEILLE = 'PrestigeBottles-veille/1.0 (+https://github.com/yakohhhh/PrestigeBottles)';
/** Jeton du User-Agent recherché dans robots.txt (groupe dédié avant `*`). */
const UA_JETON = 'prestigebottles-veille';
export const CADENCE_MS = 2000;
export const MAX_REQUETES = 400;
const NOUVELLES_TENTATIVES = 2;
const MAX_REDIRECTIONS = 5;
const DELAI_MS = 30_000;

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

/** Erreur HTTP d'une page (statut final après les nouvelles tentatives). */
export class ErreurHttp extends ErreurCollecte {
  constructor(message, status, url) {
    super(message, { status, url: sansParametres(url) });
    this.name = 'ErreurHttp';
    this.status = status;
  }
}

/** Requête hors du créneau `Visit-time` de robots.txt : le runner ignore la source avec ce motif. */
export class ErreurHorsCreneau extends ErreurCollecte {
  constructor(message, details) {
    super(message, details);
    this.name = 'ErreurHorsCreneau';
  }
}

/** URL sans paramètres ni fragment (journal, messages d'erreur). */
export function sansParametres(url) {
  try {
    const u = new URL(url);
    return `${u.origin}${u.pathname}`;
  } catch {
    return String(url);
  }
}

/** Hôte normalisé (minuscules, sans « www. »), comme `hoteDe` du module de légalité. */
export const hoteDe = (url) => new URL(url).hostname.toLowerCase().replace(/^www\./, '');

/**
 * Charge `verifierSource` et les fiches depuis le backend (TypeScript lu par
 * Node, comme `mettre-a-jour.mjs`) : `(url, jour) => verdict`, usage « prix ».
 */
export async function chargerVerifierSource() {
  const { verifierSource } = await import(pathToFileURL(resolve(root, 'backend/src/market-data/legalite/legalite.ts')).href);
  const { FICHES_LEGALITE } = await import(pathToFileURL(resolve(root, 'backend/src/market-data/legalite/fiches.data.ts')).href);
  return (url, jour) => verifierSource(url, jour, FICHES_LEGALITE, 'prix');
}

/**
 * Créneau `Visit-time` (« 0000-0500 » ou « 00:00-05:00 », UTC) en minutes.
 * Illisible : bornes NaN, donc jamais ouvert (prudence, comme un robots.txt indisponible).
 */
function analyserCreneau(texte) {
  const m = texte.match(/^([01]\d|2[0-3]):?([0-5]\d)\s*-\s*(?:([01]\d|2[0-3]):?([0-5]\d)|24:?00)$/);
  return { texte, debut: m ? Number(m[1]) * 60 + Number(m[2]) : NaN, fin: !m ? NaN : m[3] ? Number(m[3]) * 60 + Number(m[4]) : 1440 };
}

/** L'instant (ms) est-il dans un des créneaux (début inclus, fin exclue, minuit franchi possible) ? Aucun créneau : toujours. */
export function dansCreneau(creneaux, instant) {
  const date = new Date(instant);
  const t = date.getUTCHours() * 60 + date.getUTCMinutes();
  return !creneaux.length || creneaux.some(({ debut, fin }) => (debut <= fin ? t >= debut && t < fin : t >= debut || t < fin));
}

/**
 * Règles de robots.txt pour notre agent : groupe `prestigebottles-veille` s'il
 * existe, sinon `*`. Renvoie
 * `{ regles: [{ autorise, motif }], crawlDelayMs, creneaux: [{ texte, debut, fin }] }`.
 * Correspondance : règle la plus longue l'emporte ; `Allow` gagne à égalité.
 */
export function analyserRobots(texte) {
  const groupes = [];
  let courant = null;
  let dernierEtaitAgent = false;
  for (const brute of String(texte ?? '').split(/\r?\n/)) {
    const ligne = brute.replace(/#.*$/, '').trim();
    if (!ligne) continue;
    const m = ligne.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const champ = m[1].toLowerCase();
    const valeur = m[2].trim();
    if (champ === 'user-agent') {
      if (!dernierEtaitAgent || !courant) {
        courant = { agents: [], regles: [], crawlDelay: null, creneaux: [] };
        groupes.push(courant);
      }
      courant.agents.push(valeur.toLowerCase());
      dernierEtaitAgent = true;
      continue;
    }
    dernierEtaitAgent = false;
    if (!courant) continue;
    if (champ === 'allow' || champ === 'disallow') courant.regles.push({ autorise: champ === 'allow', motif: valeur });
    else if (champ === 'crawl-delay') {
      const secondes = Number(valeur.replace(',', '.'));
      if (Number.isFinite(secondes) && secondes > 0) courant.crawlDelay = secondes;
    } else if (champ === 'visit-time' && valeur) courant.creneaux.push(analyserCreneau(valeur));
  }
  // Plusieurs groupes pour le même agent se fusionnent (RFC 9309, § 2.2.1) : la
  // règle la plus longue l'emporte ensuite (cms.munichwinecompany.eu : « Disallow: / »
  // puis « Allow: /api/ » → l'API est permise).
  const propres = groupes.filter((g) => g.agents.some((a) => a.includes(UA_JETON)));
  const retenus = propres.length ? propres : groupes.filter((g) => g.agents.includes('*'));
  const regles = retenus.flatMap((g) => g.regles);
  const crawlDelay = retenus.map((g) => g.crawlDelay).filter(Boolean).sort((a, b) => b - a)[0] ?? null;
  return { regles, crawlDelayMs: crawlDelay ? Math.round(crawlDelay * 1000) : 0, creneaux: retenus.flatMap((g) => g.creneaux) };
}

function motifRobots(motif) {
  const echappe = motif.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(`^${echappe.endsWith('\\$') ? `${echappe.slice(0, -2)}$` : echappe}`);
}

/** Le chemin (avec ses paramètres) est-il permis par les règles de robots.txt ? */
export function cheminAutorise(regles, chemin) {
  let meilleure = null;
  for (const regle of regles) {
    if (!regle.motif) continue;
    if (!motifRobots(regle.motif).test(chemin)) continue;
    const longueur = regle.motif.length;
    if (!meilleure || longueur > meilleure.longueur || (longueur === meilleure.longueur && regle.autorise && !meilleure.autorise)) meilleure = { longueur, autorise: regle.autorise };
  }
  return meilleure ? meilleure.autorise : true;
}

const attendre = (ms) => new Promise((resolveMs) => setTimeout(resolveMs, ms));

/**
 * Client des collecteurs.
 *   ua           User-Agent (défaut : UA_VEILLE)
 *   cadenceMs    délai minimal entre deux requêtes vers un même hôte (défaut 2 000 ms ; robots `Crawl-delay` plus long respecté)
 *   maxRequetes  plafond de requêtes du client, robots.txt et nouvelles tentatives comprises (défaut 400)
 *   journal      chemin de `requests.log` (ajout) ou fonction `(ligne) => void` ; null : pas de journal
 *   fetchImpl    `fetch` (tests : simulé)
 *   jour         AAAA-MM-JJ du contrôle des fiches (défaut : aujourd'hui)
 *   verifier     `(url, jour) => { ok, motif }` (défaut : `chargerVerifierSource()`)
 *   dormir       `(ms) => Promise` (tests : horloge simulée) ; maintenant : `() => ms`
 */
export function creerHttp({
  ua = UA_VEILLE,
  cadenceMs = CADENCE_MS,
  maxRequetes = MAX_REQUETES,
  journal = null,
  fetchImpl = globalThis.fetch,
  jour = new Date().toISOString().slice(0, 10),
  verifier = null,
  dormir = attendre,
  maintenant = () => Date.now(),
} = {}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(jour)) throw new ErreurCollecte(`jour invalide : ${jour}`);
  const robotsParHote = new Map();
  const dernierePar = new Map();
  const hotesVerifies = new Map();
  let verifierPromis = verifier ? Promise.resolve(verifier) : null;
  const etat = { requetes: 0, refus: [] };

  const consigner = (hote, chemin, statut, ms) => {
    if (!journal) return;
    const ligne = `${new Date(maintenant()).toISOString()}\t${hote}\t${chemin}\t${statut}\t${ms}\n`;
    if (typeof journal === 'function') journal(ligne.trimEnd());
    else {
      mkdirSync(dirname(journal), { recursive: true });
      appendFileSync(journal, ligne);
    }
  };

  async function verifierHote(url) {
    const hote = hoteDe(url);
    if (!hotesVerifies.has(hote)) {
      verifierPromis ??= chargerVerifierSource();
      const verdict = (await verifierPromis)(url, jour);
      hotesVerifies.set(hote, verdict);
    }
    const verdict = hotesVerifies.get(hote);
    if (!verdict.ok) {
      etat.refus.push({ hote, motif: verdict.motif });
      throw new ErreurCollecte(`hôte refusé (${hote}) : ${verdict.motif}`, { hote, motif: verdict.motif });
    }
  }

  /** Une requête brute : cadence, plafond, journal ; renvoie la réponse telle quelle (redirections non suivies). */
  async function requete(url, accept) {
    if (etat.requetes >= maxRequetes) throw new ErreurCollecte(`plafond de ${maxRequetes} requêtes atteint`, { maxRequetes });
    const hote = hoteDe(url);
    const robots = robotsParHote.get(hote);
    const cadence = Math.max(cadenceMs, robots?.crawlDelayMs ?? 0);
    const derniere = dernierePar.get(hote);
    if (derniere !== undefined) {
      const reste = derniere + cadence - maintenant();
      if (reste > 0) await dormir(reste);
    }
    // Après l'attente : le créneau peut se fermer pendant la collecte ou entre deux tentatives.
    const creneaux = robots?.creneaux ?? [];
    if (!dansCreneau(creneaux, maintenant())) {
      const motif = `hors du créneau Visit-time ${creneaux.map((c) => c.texte).join(', ')} (UTC) de robots.txt, à ${new Date(maintenant()).toISOString().slice(11, 16)} UTC`;
      etat.refus.push({ hote, motif });
      throw new ErreurHorsCreneau(`${hote} : ${motif}`, { hote, motif });
    }
    etat.requetes += 1;
    const debut = maintenant();
    dernierePar.set(hote, debut);
    let reponse;
    try {
      reponse = await fetchImpl(url, { headers: { 'user-agent': ua, accept }, redirect: 'manual', credentials: 'omit', signal: AbortSignal.timeout(DELAI_MS) });
    } catch (erreur) {
      consigner(hote, new URL(url).pathname, 'erreur', maintenant() - debut);
      throw new ErreurHttp(`${sansParametres(url)} : ${erreur instanceof Error ? erreur.message : erreur}`, 0, url);
    }
    consigner(hote, new URL(url).pathname, reponse.status, maintenant() - debut);
    return reponse;
  }

  /** Requête avec nouvelles tentatives sur 429/5xx (2, délai doublé ; `Retry-After` en secondes respecté s'il est plus long). */
  async function requeteAvecReprises(url, accept) {
    let reponse;
    for (let tentative = 0; ; tentative += 1) {
      reponse = await requete(url, accept);
      const reprendre = reponse.status === 429 || reponse.status >= 500;
      if (!reprendre || tentative >= NOUVELLES_TENTATIVES) return reponse;
      const retryAfter = Number(reponse.headers.get('retry-after'));
      const backoff = cadenceMs * 2 ** tentative;
      await dormir(Math.max(backoff, Number.isFinite(retryAfter) ? retryAfter * 1000 : 0));
    }
  }

  async function robotsDe(url) {
    const hote = hoteDe(url);
    if (robotsParHote.has(hote)) return robotsParHote.get(hote);
    const robotsUrl = `${new URL(url).protocol}//${new URL(url).host}/robots.txt`;
    let regles;
    try {
      const reponse = await requeteAvecReprises(robotsUrl, 'text/plain');
      if (reponse.status >= 200 && reponse.status < 300) regles = analyserRobots(await reponse.text());
      else if (reponse.status >= 400 && reponse.status < 500) regles = { regles: [], crawlDelayMs: 0 };
      // 5xx persistant ou redirection : prudence, l'hôte est considéré fermé.
      else regles = { regles: [{ autorise: false, motif: '/' }], crawlDelayMs: 0, indisponible: reponse.status };
    } catch (erreur) {
      if (!(erreur instanceof ErreurHttp)) throw erreur;
      regles = { regles: [{ autorise: false, motif: '/' }], crawlDelayMs: 0, indisponible: 'erreur' };
    }
    robotsParHote.set(hote, regles);
    return regles;
  }

  async function lire(url, accept) {
    let courante = new URL(url).href;
    for (let saut = 0; ; saut += 1) {
      if (!/^https:$/.test(new URL(courante).protocol)) throw new ErreurCollecte(`URL non https : ${sansParametres(courante)}`);
      await verifierHote(courante);
      const robots = await robotsDe(courante);
      const u = new URL(courante);
      if (!cheminAutorise(robots.regles, `${u.pathname}${u.search}`)) {
        const motif = robots.indisponible ? `robots.txt indisponible (${robots.indisponible})` : 'robots.txt interdit ce chemin';
        etat.refus.push({ hote: hoteDe(courante), motif });
        throw new ErreurCollecte(`${motif} : ${sansParametres(courante)}`, { url: sansParametres(courante) });
      }
      const reponse = await requeteAvecReprises(courante, accept);
      if ([301, 302, 303, 307, 308].includes(reponse.status)) {
        const location = reponse.headers.get('location');
        if (!location || saut >= MAX_REDIRECTIONS) throw new ErreurHttp(`redirection sans destination ou trop de sauts : ${sansParametres(courante)}`, reponse.status, courante);
        courante = new URL(location, courante).href;
        continue;
      }
      if (reponse.status === 429 || reponse.status >= 500) throw new ErreurHttp(`HTTP ${reponse.status} après ${NOUVELLES_TENTATIVES} nouvelles tentatives : ${sansParametres(courante)}`, reponse.status, courante);
      if (reponse.status >= 400) throw new ErreurHttp(`HTTP ${reponse.status} : ${sansParametres(courante)}`, reponse.status, courante);
      return { reponse, url: courante };
    }
  }

  const enTetesDe = (reponse) => Object.fromEntries([...reponse.headers.entries()].filter(([nom]) => !/cookie/i.test(nom)));

  const http = {
    ua,
    jour,
    get requetes() {
      return etat.requetes;
    },
    get refus() {
      return [...etat.refus];
    },
    async get(url, { accept = 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8' } = {}) {
      const { reponse, url: finale } = await lire(url, accept);
      return { status: reponse.status, texte: await reponse.text(), url: finale, enTetes: enTetesDe(reponse) };
    },
    async json(url) {
      const { reponse } = await lire(url, 'application/json');
      const texte = await reponse.text();
      try {
        return JSON.parse(texte);
      } catch {
        throw new ErreurCollecte(`réponse non JSON : ${sansParametres(url)}`, { url: sansParametres(url) });
      }
    },
    async pdfTexte(url) {
      const { reponse } = await lire(url, 'application/pdf');
      const octets = new Uint8Array(await reponse.arrayBuffer());
      return extrairePdfTexte(octets);
    },
  };
  return http;
}

/** Texte d'un PDF (pdfjs-dist, sans worker ni rendu), pages séparées par `\f`. */
export async function extrairePdfTexte(octets) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const tache = pdfjs.getDocument({ data: octets, useSystemFonts: true, isEvalSupported: false, disableFontFace: true });
  const pages = [];
  try {
    const document = await tache.promise;
    for (let n = 1; n <= document.numPages; n += 1) {
      const page = await document.getPage(n);
      const contenu = await page.getTextContent();
      let ligne = '';
      const lignes = [];
      for (const item of contenu.items) {
        if (!('str' in item)) continue;
        ligne += item.str;
        if (item.hasEOL) {
          lignes.push(ligne);
          ligne = '';
        }
      }
      if (ligne) lignes.push(ligne);
      pages.push(lignes.join('\n'));
    }
  } finally {
    await tache.destroy();
  }
  return pages.join('\f');
}
