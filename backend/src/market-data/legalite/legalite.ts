/**
 * Fiches de légalité des sources (#69) : types et contrôles, sans import ni
 * syntaxe TypeScript non effaçable (lu tel quel par Node, comme
 * `faits-publics.data.ts`, par `scripts/faits-publics/mettre-a-jour.mjs`).
 *
 * Une fiche décrit ce qui a été LU sur la source (conditions d'utilisation,
 * robots.txt, réserve de fouille de textes et de données), avec la date, la
 * clause citée et l'URL, puis la décision. Rien n'est supposé : une
 * vérification impossible s'écrit « non vérifié » et mène à « à demander ».
 *
 * Décisions (règle appliquée, à valider par un juriste) :
 * - `autorisé` : conditions lues (ou absence de conditions constatée), aucune
 *   clause n'interdit la collecte automatisée, l'extraction ou l'usage
 *   commercial des données ; robots.txt n'interdit pas les pages lues ; pas
 *   de réserve TDM lisible par machine. Seuls des faits (prix, date, lot,
 *   maison) et la référence de la page sont repris ;
 * - `à demander` : conditions illisibles (403, page en JavaScript), ou
 *   extraction, collecte automatisée ou réutilisation soumises à une
 *   autorisation écrite, ou réserve TDM (directive 2019/790, art. 4) alors que
 *   la collecte passe par des agents ;
 * - `refusé` : clause interdisant l'extraction ou l'usage commercial des
 *   données sans voie d'autorisation prévue, ou refus de l'éditeur ;
 * - `exclu` : écarté par choix du projet (eBay hors des cotes, site qui
 *   n'est plus une source de vin).
 *
 * Une fiche `autorisé` vaut 12 mois à compter de sa revue : au-delà, la
 * source est refusée par l'outil de collecte et par le connecteur jusqu'à une
 * nouvelle revue.
 *
 * Une fiche relue par un agent seul (`typeRelecteur: 'agent'`) est
 * PROVISOIRE : elle ne vaut pas 12 mois mais au plus jusqu'au
 * `FIN_PROVISOIRE` (2026-12-31) inclus, le temps de la relecture par une
 * personne nommée (#69, #207). `verifierSource` la refuse ensuite.
 */

export type DecisionLegalite = 'autorisé' | 'à demander' | 'refusé' | 'exclu';
/** Qui a relu la fiche : un agent seul (fiche provisoire) ou une personne nommée. */
export type TypeRelecteur = 'agent' | 'humain';
export type ModeCollecte = 'manuel' | 'agent' | 'API' | 'flux';
/**
 * Usage de la source dans le produit. `referentiel` : données de référence
 * sans prix (LWIN, registre des IG, liste du MAPA) ; une telle fiche n'admet
 * jamais une ligne de prix, même « autorisé » (`verifierSource`).
 */
export type PerimetreSource = 'faits-publics' | 'connecteur' | 'referentiel' | 'espagne';

export interface ClauseCitee {
  /** Texte exact, langue d'origine (≤ 80 mots), copié de la page lue. */
  texte: string;
  sujet: string;
}

export interface FicheLegalite {
  id: string;
  nom: string;
  /** Hôtes couverts, sans « www. » (comparaison exacte). */
  hotes: string[];
  perimetre: PerimetreSource;
  /** Entité juridique telle que publiée, ou « non vérifié ». */
  editeur: string;
  /** Pays (ISO 3166-1), « UE », ou « non vérifié ». */
  pays: string;
  /** Ce que la source publie et ce que le projet en reprend. */
  nature: string;
  cgu: {
    url: string | null;
    /** Date de lecture (AAAA-MM-JJ). */
    lu: string;
    statutHttp: number | null;
    clauses: ClauseCitee[];
    /** Constat de la lecture (clause sur l'extraction trouvée ou non). */
    constat: string;
  };
  robots: {
    statutHttp: number | null;
    /** Les pages lues sont-elles interdites pour `User-agent: *` ? null : non vérifié. */
    pagesInterdites: boolean | null;
    /** Groupes visant les robots d'IA ou de fouille, tels que lus. */
    robotsIa: string;
  };
  /** Réserve de fouille de textes et de données (directive 2019/790, art. 4, par. 3). */
  reserveTdm: {
    /** `/.well-known/tdmrep.json`, en-tête `tdm-reservation`, balise meta, clause des conditions. */
    constat: string;
    /** true : réserve exprimée ; false : aucune trouvée ; null : non vérifié. */
    reserve: boolean | null;
  };
  /** Lignes et pages du jeu `faits-publics` au moment de la revue (avant décision). */
  volume: { lignes: number; pages: number; releve: string } | null;
  modeCollecte: ModeCollecte[];
  donneesPersonnelles: string;
  /** Conditions de réaffichage sur le site (source citée, lien…). */
  reaffichage: string;
  decision: DecisionLegalite;
  motif: string;
  /** Prochaine étape et tickets liés (#195 : demandes d'accès). */
  prochaineEtape: string | null;
  relecteur: string;
  /** `agent` : relecture par un agent seul, fiche provisoire (`FIN_PROVISOIRE`) ; `humain` : personne nommée dans `relecteur`. */
  typeRelecteur: TypeRelecteur;
  /** Date de la revue (AAAA-MM-JJ) : une fiche `autorisé` vaut 12 mois (provisoire : jusqu'au `FIN_PROVISOIRE`). */
  revue: string;
  validationJuridique: 'à valider par un juriste' | 'validé';
}

/** Durée de validité d'une fiche `autorisé`, en mois. */
export const VALIDITE_MOIS = 12;

/**
 * Dernier jour de validité d'une fiche relue par un agent seul (revue de
 * #225) : la relecture humaine est attendue avant (tickets #69 et #207).
 */
export const FIN_PROVISOIRE = '2026-12-31';

/** Fiche provisoire : relue par un agent seul, sans personne nommée. */
export function estProvisoire(fiche: Pick<FicheLegalite, 'typeRelecteur'>): boolean {
  return fiche.typeRelecteur !== 'humain';
}

/** Hôte normalisé (minuscules, sans « www. ») d'une URL ou d'un nom d'hôte. */
export function hoteDe(urlOuHote: string): string | null {
  try {
    const host = urlOuHote.includes('://') ? new URL(urlOuHote).hostname : urlOuHote;
    const clean = host.trim().toLowerCase().replace(/^www\./, '');
    return clean || null;
  } catch {
    return null;
  }
}

export function ficheDeHote(hote: string, fiches: readonly FicheLegalite[]): FicheLegalite | null {
  const wanted = hoteDe(hote);
  if (!wanted) return null;
  return fiches.find((fiche) => fiche.hotes.includes(wanted)) ?? null;
}

/** Date de fin de validité d'une revue (revue + 12 mois) : premier jour où elle ne vaut plus. */
export function finDeValidite(revue: string): string {
  const [year, month, day] = revue.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 + VALIDITE_MOIS, day)).toISOString().slice(0, 10);
}

/** Lendemain d'un jour AAAA-MM-JJ. */
function lendemain(jour: string): string {
  const [year, month, day] = jour.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
}

/**
 * Premier jour où la fiche ne vaut plus : revue + 12 mois ; fiche provisoire,
 * au plus tard le lendemain du `FIN_PROVISOIRE`.
 */
export function finDeValiditeFiche(fiche: Pick<FicheLegalite, 'revue' | 'typeRelecteur'>): string {
  const douzeMois = finDeValidite(fiche.revue);
  if (!estProvisoire(fiche)) return douzeMois;
  const provisoire = lendemain(FIN_PROVISOIRE);
  return douzeMois < provisoire ? douzeMois : provisoire;
}

export type VerdictSource = { ok: true; fiche: FicheLegalite } | { ok: false; motif: string; fiche: FicheLegalite | null };

/**
 * Une page peut-elle entrer dans le jeu à la date `jour` (AAAA-MM-JJ) ? Il
 * faut une fiche `autorisé` couvrant son hôte (pour une ligne de prix, `usage`
 * par défaut, hors périmètre `referentiel`), revue depuis moins de 12 mois
 * et, si elle n'a été relue que par un agent, au plus tard le `FIN_PROVISOIRE`.
 * Appelée par l'outil de collecte (`mettre-a-jour.mjs`) et, à chaque
 * synchronisation, par le connecteur `faits-publics` (date du jour).
 */
export function verifierSource(
  url: string,
  jour: string,
  fiches: readonly FicheLegalite[],
  usage: 'prix' | 'referentiel' = 'prix',
): VerdictSource {
  const hote = hoteDe(url);
  if (!hote) return { ok: false, motif: 'URL illisible', fiche: null };
  const fiche = ficheDeHote(hote, fiches);
  if (!fiche) return { ok: false, motif: `aucune fiche de légalité pour ${hote}`, fiche: null };
  // Une autorisation de référentiel (noms, appellations) ne couvre pas des prix publiés sur le même hôte.
  if (usage === 'prix' && fiche.perimetre === 'referentiel') return { ok: false, motif: `fiche ${fiche.id} : source de référentiel, aucun prix`, fiche };
  if (fiche.decision !== 'autorisé') return { ok: false, motif: `fiche ${fiche.id} : ${fiche.decision}`, fiche };
  if (jour >= finDeValidite(fiche.revue)) return { ok: false, motif: `fiche ${fiche.id} revue le ${fiche.revue}, plus de ${VALIDITE_MOIS} mois`, fiche };
  if (jour >= finDeValiditeFiche(fiche)) {
    return { ok: false, motif: `fiche ${fiche.id} provisoire (relue par un agent seul), valable jusqu'au ${FIN_PROVISOIRE} : relecture humaine à faire (#69, #207)`, fiche };
  }
  return { ok: true, fiche };
}

/** Problèmes de forme d'une fiche (champs vides, dates, cohérence de la décision). */
export function problemesFiche(fiche: FicheLegalite): string[] {
  const out: string[] = [];
  const day = /^\d{4}-\d{2}-\d{2}$/;
  if (!/^[a-z0-9-]+$/.test(fiche.id)) out.push('id');
  if (!fiche.nom || !fiche.editeur || !fiche.pays || !fiche.nature || !fiche.motif || !fiche.relecteur) out.push('champ vide');
  if (fiche.typeRelecteur !== 'agent' && fiche.typeRelecteur !== 'humain') out.push('type de relecteur');
  // Une relecture humaine nomme la personne : un agent ou un « à faire » laisse la fiche provisoire.
  if (fiche.typeRelecteur === 'humain' && /agent|claude|à faire/i.test(fiche.relecteur)) out.push('relecteur humain non nommé');
  if (!day.test(fiche.revue) || !day.test(fiche.cgu.lu)) out.push('date');
  if (fiche.cgu.url !== null && !/^https:\/\//.test(fiche.cgu.url)) out.push('URL des conditions');
  if (fiche.hotes.some((hote) => hote !== hoteDe(hote))) out.push('hôte non normalisé');
  for (const clause of fiche.cgu.clauses) {
    if (!clause.texte.trim() || !clause.sujet.trim()) out.push('clause vide');
    if (clause.texte.split(/\s+/).length > 90) out.push('clause trop longue');
  }
  if (fiche.decision === 'autorisé') {
    // Une autorisation suppose une lecture effective : conditions lues (ou absence constatée), robots.txt lu.
    if (fiche.cgu.statutHttp !== 200 && fiche.cgu.url !== null) out.push('autorisé sans conditions lues');
    if (fiche.hotes.length > 0 && fiche.robots.pagesInterdites !== false) out.push('autorisé sans robots.txt vérifié');
    if (fiche.reserveTdm.reserve !== false && fiche.modeCollecte.includes('agent')) out.push('autorisé malgré une réserve TDM non levée');
  } else if (!fiche.prochaineEtape) {
    out.push('prochaine étape manquante');
  }
  return out;
}
