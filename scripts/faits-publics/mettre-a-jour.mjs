#!/usr/bin/env node
/**
 * Ajoute au jeu `faits-publics` les lignes d'une collecte (docs/donnees-faits-publics.md,
 * « Veille mensuelle automatique » ; collecte produite par `collecter.mjs` ou à la main).
 * Node ≥ 22.18 lit directement les modules TypeScript.
 *
 *   node scripts/faits-publics/mettre-a-jour.mjs                                  # bilan du jeu, sans collecte (dossier temporaire neuf)
 *   node scripts/faits-publics/mettre-a-jour.mjs --collecte <dossier>             # essai : artefacts seulement
 *   node scripts/faits-publics/mettre-a-jour.mjs --collecte <dossier> --ecrire    # après la vérification signée
 *   node scripts/faits-publics/mettre-a-jour.mjs --sortie <dossier> --ecrire      # retrait de légalité, sans collecte (--sortie exigé)
 *
 * <dossier> : fichiers JSON de la collecte (tableaux de lignes au format de collecte :
 * gabarit d'import + source_title, source_published_at, evidence ≤ 15 mots, notes),
 * hors du dépôt. Les lignes déjà dans le jeu restent telles quelles ; les nouvelles
 * passent les règles de `regles.mjs`, puis sont dédoublonnées contre le jeu existant
 * (prix de monopole : une ligne par fiche, lieu + numéro d'article).
 *
 * Légalité (#69) : une ligne n'entre que si l'hôte de sa page a une fiche
 * `autorisé` valide à la date `--jour` : 12 mois, ou jusqu'au 2026-12-31 pour
 * une fiche provisoire relue par un agent seul (`backend/src/market-data/legalite/`) ;
 * les lignes existantes dont la fiche ne l'est pas (ou plus) sont retirées à
 * l'écriture et listées dans les rejets.
 *
 * Artefacts versionnés (#200) dans `donnees/collectes/AAAA-MM/` (mois du relevé,
 * avec --collecte ; ou --sortie ; sans ni l'un ni l'autre : dossier temporaire neuf,
 * jamais donnees/collectes, #261) : `rapport.json` (volumes, motifs, compteurs Espagne / euros / sous le seuil de 50 €, cotes, couverture espagnole),
 * `rejets.json` (lignes écartées ou retirées, avec motif), `echantillon.json`
 * (lignes à relire, sans citation, tirées par source et par nature avec une
 * graine fixe), `verification.json` (gabarit « à signer » par
 * un vérificateur qui n'a pas collecté), `durees.json` (durée de chaque étape).
 * `audit.json` (citations ≤ 15 mots, jamais versionnées) reste dans <dossier>.
 *
 * Seuil d'arrêt : une vérification signée où plus de 25 % de l'échantillon n'est
 * pas confirmé arrête l'outil (code 3), rien n'est écrit. Signée, la vérification
 * porte sur l'échantillon publié (`echantillon.json` de --sortie), jamais sur un
 * nouveau tirage. Les lignes infirmées ou
 * non vérifiables sont retirées ; --ecrire exige une vérification signée dès
 * qu'une ligne est ajoutée (code 2 sinon).
 *
 * Vérification existante (#261) : une `verification.json` signée n'est jamais
 * remplacée par un autre contenu, et une vérification non signée garde ses lignes
 * déjà renseignées (verdict ou note), son vérificateur, sa date et un statut
 * saisi ; sinon l'outil refuse (code 4) avant d'écrire quoi que ce soit dans le
 * dossier de sortie.
 *
 * Options : --echantillon N (défaut 20), --retirer <refs.txt> (références ou URL à
 * écarter), --verification <fichier> (défaut : <sortie>/verification.json),
 * --version AAAA-MM-JJ (date du relevé, défaut : aujourd'hui), --jour AAAA-MM-JJ
 * (contrôle des fiches de légalité, défaut : aujourd'hui) : dates qui existent,
 * sinon arrêt (code 1), --sortie <dossier>,
 * --jeu <fichier> (module de données, défaut : faits-publics.data.ts).
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import {
  MAX_PER_SALE,
  approxEur75,
  cleanRow,
  compareRows,
  externalRef,
  ficheDeMonopole,
  isPrimarySource,
  mergeIdenticalLots,
  normalizeCandidate,
  quotedVintages,
  reportCounters,
  saleKey,
  sameFact,
  spanishFirst,
  spanishWineKeys,
} from './regles.mjs';
import { estJour, jourValide } from './dates.mjs';
import { couvertureEspagne } from './ventes-distinctes.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DATA = resolve(root, 'backend/src/market-data/faits-publics.data.ts');
const REFERENTIEL = resolve(root, 'backend/src/market-data/referentiel.data.ts');
const DOC = resolve(root, 'docs/donnees-faits-publics.md');
const LEGALITE = resolve(root, 'backend/src/market-data/legalite/legalite.ts');
const FICHES = resolve(root, 'backend/src/market-data/legalite/fiches.data.ts');
const COLLECTES = resolve(root, 'donnees/collectes');
/** Fichiers produits par l'outil, par le contrôle ou par le runner de veille (`collecte.json`), jamais lus comme collecte. */
const OUTPUT = /^((rapport|audit|echantillon|verification|rejets|durees)[^/]*|collecte)\.json$/;
/** Part maximale de l'échantillon non confirmée par le vérificateur (#200). */
export const SEUIL_ARRET = 0.25;
export const CODE_ARRET = 3;
export const CODE_NON_SIGNE = 2;
/** Vérification existante qu'un passage remplacerait en perdant une signature ou des verdicts (#261). */
export const CODE_REFUS_VERIFICATION = 4;

export function args(argv) {
  const out = { ecrire: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--ecrire') out.ecrire = true;
    else if (['--collecte', '--version', '--echantillon', '--retirer', '--jour', '--sortie', '--verification', '--jeu'].includes(arg)) out[arg.slice(2)] = argv[++i];
    else throw new Error(`Argument inconnu : ${arg}`);
  }
  const today = new Date().toISOString().slice(0, 10);
  // Option donnée : date réelle exigée (#261) ; absente : aujourd'hui.
  out.version = 'version' in out ? jourValide(out.version, '--version') : today;
  out.jour = 'jour' in out ? jourValide(out.jour, '--jour') : today;
  out.echantillon = Number(out.echantillon ?? 20);
  if (!(Number.isInteger(out.echantillon) && out.echantillon >= 0)) throw new Error('--echantillon attend un entier');
  for (const option of ['collecte', 'sortie', 'verification', 'jeu', 'retirer']) {
    if (option in out && !out[option]) throw new Error(`--${option} attend un chemin`);
  }
  // Une écriture sans collecte (retrait de légalité) laisse des artefacts à versionner :
  // jamais dans un dossier temporaire perdu.
  if (out.ecrire && !out.collecte && !out.sortie) throw new Error('--ecrire sans --collecte exige --sortie (dossier versionné des artefacts, ex. donnees/collectes/AAAA-MM/retrait-<source>)');
  // Sans --sortie : le dossier du mois seulement pour une collecte ; un simple bilan
  // (sans --collecte) va dans un dossier temporaire neuf (créé par `main`), jamais
  // dans donnees/collectes (#261 : un bilan effaçait la vérification « à signer » du mois).
  if (out.sortie) out.sortie = resolve(out.sortie);
  else if (out.collecte) out.sortie = join(COLLECTES, out.version.slice(0, 7));
  else out.sortie = null;
  out.verification = out.verification ? resolve(out.verification) : null;
  return out;
}

// Le backend est en CommonJS : Node signale qu'il relit le module en ESM (sans effet ici).
const emitWarning = process.emitWarning.bind(process);
process.emitWarning = (warning, ...rest) => {
  const code = typeof rest[0] === 'object' ? rest[0]?.code : rest[1];
  if (code === 'MODULE_TYPELESS_PACKAGE_JSON' || String(warning).includes('MODULE_TYPELESS_PACKAGE_JSON')) return;
  emitWarning(warning, ...rest);
};

const quote = (value) => `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, ' ')}'`;
const literal = (value) => (typeof value === 'string' ? quote(value) : String(value));
const GROUPS = [
  ['wine_name', 'producer', 'vintage', 'wine_type'],
  ['kind', 'price', 'currency', 'format', 'lot_quantity', 'includes_buyer_premium', 'buyer_premium_pct', 'buyer_premium_basis', 'includes_vat'],
  ['observed_at', 'country', 'venue', 'sale_name', 'lot_number'],
  ['url'],
  ['external_ref'],
  ['license'],
  ['source_title', 'source_published_at'],
  ['notes'],
];

/** Réécrit le module de données : en-tête et types repris du fichier actuel, lignes régénérées. */
export function renderDataModule(current, rows, version) {
  const start = current.indexOf('export const FAITS_PUBLICS_VERSION');
  if (start < 0) throw new Error('FAITS_PUBLICS_VERSION introuvable dans faits-publics.data.ts');
  const head = current.slice(0, start).replace(/\/\*\* Date du dernier relevé[^\n]*\n$/, '');
  const body = rows
    .map((row) => {
      const lines = GROUPS.map((group) => group.filter((key) => row[key] !== undefined).map((key) => `${key}: ${literal(row[key])}`).join(', ')).filter(Boolean);
      return `  {\n${lines.map((line) => `    ${line},`).join('\n')}\n  },`;
    })
    .join('\n');
  return `${head}/** Date du dernier relevé : aucune ligne n'est postérieure. */\nexport const FAITS_PUBLICS_VERSION = '${version}';\n\nexport const FAITS_PUBLICS: readonly FaitPublic[] = [\n${body}\n];\n`;
}

const KIND_LABEL = {
  enchere_frais_inclus: 'Enchère, frais acheteur inclus',
  enchere_marteau: 'Enchère, prix marteau (+ taux de frais publié)',
  transaction_bourse: 'Transaction de bourse (in bond)',
  prix_marchand: 'Prix public de monopole (TTC)',
};
const HOUSES = /^(Millon|Acker|Sotheby's|Christie's|Bonhams|Baghera\/wines|Zachys|Waddington's|Hart Davis Hart|Strauss & Co|K&L Wine Merchants|Langton's|Finarte|Liv-ex|Systembolaget|Vinmonopolet|Alko|SAQ|LCBO|[^,(–]+)/;

/**
 * Lignes autorisées par leur fiche de légalité à la date `jour` ; les autres,
 * avec le motif. `verifier(url, jour)` : `verifierSource` du module de légalité.
 */
export function appliquerLegalite(rows, jour, verifier) {
  const kept = [];
  const removed = [];
  for (const row of rows) {
    const verdict = verifier(row.url, jour);
    if (verdict.ok) kept.push(row);
    else removed.push({ row, motif: verdict.motif });
  }
  return { kept, removed };
}

/** Phrase de couverture espagnole (ventes distinctes : maison + date + vacation). */
export function renderSpanishCoverage(rows, referentiel, version) {
  const es = couvertureEspagne(rows, referentiel, version);
  const list = (items) => (items.length ? items.map(([key, n]) => `${key} (${n})`).join(', ') : 'aucun');
  return (
    `Vins d'Espagne (${es.cuveesReferentiel} cuvées au référentiel, ${es.lignesVentes} vente${es.lignesVentes > 1 ? 's' : ''} conclue${es.lignesVentes > 1 ? 's' : ''} sur 36 mois) avec au moins 3 ventes distinctes ` +
    `(maison + date + vacation) sur 36 mois : ${es.cuvees.length} cuvée${es.cuvees.length > 1 ? 's' : ''} (${list(es.cuvees)}) ; ` +
    `${es.couples.length} couple${es.couples.length > 1 ? 's' : ''} vin × millésime (${list(es.couples)}).`
  );
}

/** Tableaux de couverture du jeu (bloc généré de la doc). */
export function renderCoverage(rows, version, referentiel = []) {
  const now = Date.parse(`${version}T12:00:00Z`);
  const recent = (row) => now - Date.parse(row.observed_at) <= 3 * 365 * 86_400_000;
  const count = (list, key) => {
    const map = new Map();
    for (const row of list) map.set(key(row), (map.get(key(row)) ?? 0) + 1);
    return [...map].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
  };
  const out = ['| Nature | Lignes | Dont 36 derniers mois |', '| --- | ---: | ---: |'];
  for (const [kind, n] of count(rows, (row) => row.kind)) out.push(`| ${KIND_LABEL[kind]} (\`${kind}\`) | ${n} | ${rows.filter((row) => row.kind === kind && recent(row)).length} |`);
  out.push(`| **Total** | **${rows.length}** | **${rows.filter(recent).length}** |`, '');
  const years = count(rows, (row) => row.observed_at.slice(0, 4)).sort((a, b) => a[0].localeCompare(b[0]));
  out.push(`Répartition par année : ${years.map(([year, n]) => `${year} (${n})`).join(', ')}.`, '');
  const houses = count(rows, (row) => row.venue.match(HOUSES)[1].trim());
  out.push(`Maisons de ventes, bourse et monopoles (${houses.length}) : ${houses.map(([house, n]) => `${house} (${n})`).join(', ')}.`, '');
  const hosts = count(rows, (row) => new URL(row.url).hostname.replace(/^www\./, ''));
  out.push(`Pages sources par site (${hosts.length} sites, ${new Set(rows.map((row) => row.url)).size} pages) : ${hosts.map(([host, n]) => `${host} (${n})`).join(', ')}.`, '');
  out.push(`${new Set(rows.map((row) => row.wine_name)).size} vins du référentiel, ${new Set(rows.map((row) => `${row.wine_name}|${row.vintage}`)).size} couples vin × millésime.`, '');
  const quoted = quotedVintages(rows, version);
  out.push(`Couples vin × millésime avec au moins 3 ventes conclues sur 36 mois (donc une cote publiée) : ${quoted.length ? quoted.map(([key, n]) => `${key} (${n})`).join(', ') : 'aucun'}.`);
  if (referentiel.length) out.push('', renderSpanishCoverage(rows, referentiel, version));
  return out.join('\n');
}

export function injectCoverage(doc, coverage) {
  const block = `<!-- couverture:debut (généré depuis faits-publics.data.ts) -->\n\n${coverage}\n\n<!-- couverture:fin -->`;
  const next = doc.replace(/<!-- couverture:debut[\s\S]*?<!-- couverture:fin -->/, block);
  if (next === doc && !doc.includes(block)) throw new Error('bloc de couverture introuvable dans la doc');
  return next;
}

/** Source d'une ligne pour le tirage : hôte de sa page, sans « www. » (stable quel que soit le découpage de la collecte en fichiers). */
export function sourceDuTirage(row) {
  try {
    return new URL(row.url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return String(row.venue ?? '');
  }
}

/**
 * Échantillon réparti par source (hôte de la page) et par nature, graine fixe :
 * le même ensemble de lignes donne le même tirage, qu'il soit lu dans les
 * fichiers bruts de la collecte (`<id>-<n>.json`) ou dans les lignes retenues
 * (`collecte/retenues.json`) au rejeu après signature.
 */
export function tirerEchantillon(rows, n, seed = 20261019) {
  let state = seed;
  const random = () => (state = (state * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
  const strata = new Map();
  for (const row of rows) {
    const key = `${sourceDuTirage(row)}|${row.kind}`;
    strata.set(key, [...(strata.get(key) ?? []), row]);
  }
  const picked = [];
  for (const key of [...strata.keys()].sort()) {
    const list = [...strata.get(key)];
    const quota = Math.max(2, Math.round((list.length / rows.length) * n));
    for (let i = 0; i < quota && list.length; i += 1) picked.push(list.splice(Math.floor(random() * list.length), 1)[0]);
  }
  return picked.map((row) => ({
    external_ref: row.external_ref,
    url: row.url,
    wine: `${row.wine_name} ${row.vintage}`,
    claim: `${row.kind} ${row.price} ${row.currency} par ${row.format} (lot de ${row.lot_quantity} au total) le ${row.observed_at}, ${row.venue}${row.lot_number ? `, lot ${row.lot_number}` : ''}${row.buyer_premium_pct ? `, frais acheteur ${row.buyer_premium_pct} %` : ''}`,
    notes: row.notes ?? null,
  }));
}

/**
 * Échantillon auquel s'appliquent les verdicts : signée, la vérification porte
 * sur l'échantillon publié avec la collecte (`echantillon.json` du dossier de
 * sortie, à défaut les lignes de la vérification), jamais sur un nouveau
 * tirage ; sinon, le tirage du passage. `tirage` dit lequel et si le tirage du
 * passage le redonne à l'identique ; `absentes` : lignes de l'échantillon qui
 * ne sont plus parmi les lignes ajoutées (non écrites, verdict compris).
 */
export function echantillonVerifie({ tire, publie, verification, ajoutees }) {
  const refs = (lignes) => (lignes ?? []).map((ligne) => ligne.external_ref);
  const signee = verificationSignee(verification);
  const reference = signee ? (Array.isArray(publie) ? publie : (verification.lignes ?? []).map(({ external_ref, url }) => ({ external_ref, url }))) : null;
  const echantillon = reference ?? tire;
  const presentes = new Set(refs(ajoutees));
  return {
    echantillon,
    tirage: reference ? (Array.isArray(publie) ? 'publié' : 'vérification') : 'nouveau',
    identique: reference ? JSON.stringify([...refs(reference)].sort()) === JSON.stringify([...refs(tire)].sort()) : true,
    absentes: refs(echantillon).filter((ref) => !presentes.has(ref)),
  };
}

const VERDICTS = new Set(['confirmé', 'infirmé', 'non vérifiable']);

/** Champ d'en-tête d'une vérification ; absent, vide ou blanc : null (rien de saisi). */
const champ = (verification, nom) => {
  const valeur = verification?.[nom] ?? null;
  return typeof valeur === 'string' && !valeur.trim() ? null : valeur;
};

/**
 * Gabarit de vérification « à signer » pour un échantillon ; les verdicts déjà
 * saisis pour une ligne toujours tirée sont gardés, comme le nom du vérificateur
 * et la date déjà saisis. Une vérification signée n'est jamais remplacée.
 */
export function gabaritVerification(echantillon, precedent = null, version) {
  if (precedent && verificationSignee(precedent)) return precedent;
  // Passage sans nouvelle ligne (bilan, retrait de légalité) : le gabarit « à signer »
  // d'une collecte précédente garde ses lignes au lieu d'être vidé (#261).
  if (echantillon.length === 0 && precedent?.lignes?.length) return precedent;
  const deja = new Map((precedent?.lignes ?? []).map((ligne) => [ligne.external_ref, ligne]));
  return {
    statut: 'à signer',
    releve: version,
    consigne:
      "À remplir par un vérificateur qui n'a pas collecté : relire chaque ligne sur sa page (vin, millésime, prix ramené à la bouteille, devise, format, date, vente conclue), verdict « confirmé », « infirmé » ou « non vérifiable », puis statut « signé », nom et date.",
    verificateur: champ(precedent, 'verificateur'),
    date: champ(precedent, 'date'),
    lignes: echantillon.map((ligne) => ({
      external_ref: ligne.external_ref,
      url: ligne.url,
      verdict: deja.get(ligne.external_ref)?.verdict ?? null,
      note: deja.get(ligne.external_ref)?.note ?? null,
    })),
  };
}

/** Signée : statut « signé », vérificateur nommé, date AAAA-MM-JJ qui existe. */
export function verificationSignee(verification) {
  return Boolean(
    verification && verification.statut === 'signé' && typeof verification.verificateur === 'string' && verification.verificateur.trim() && estJour(verification.date),
  );
}

const saisie = (ligne) => (ligne?.verdict ?? null) !== null || (ligne?.note ?? null) !== null;

/**
 * Motif de refus si écrire `suivante` à la place de la vérification `precedente`
 * en perdrait quelque chose (#261), sinon null. Une vérification signée n'est
 * jamais remplacée par un autre contenu ; une vérification non signée garde
 * chaque ligne déjà renseignée (verdict ou note) : la ligne doit rester dans
 * l'échantillon, avec sa saisie (une version signée peut trancher autrement),
 * et une signature saisie mais non valide (statut « signé » daté d'un jour qui
 * n'existe pas, sans nom…) n'est jamais effacée en silence.
 * Un gabarit « à signer » sans aucune saisie peut être régénéré.
 */
export function remplacementVerification(precedente, suivante) {
  if (!precedente) return null;
  if (verificationSignee(precedente)) {
    if (JSON.stringify(precedente) === JSON.stringify(suivante)) return null;
    return `elle est signée (${precedente.verificateur}, ${precedente.date}) et ne serait plus la même`;
  }
  const suite = new Map((suivante?.lignes ?? []).map((ligne) => [ligne.external_ref, ligne]));
  const signee = verificationSignee(suivante);
  const perdues = (precedente.lignes ?? []).filter((ligne) => {
    if (!saisie(ligne)) return false;
    const reprise = suite.get(ligne.external_ref);
    if (!reprise) return true;
    return !signee && ((reprise.verdict ?? null) !== (ligne.verdict ?? null) || (reprise.note ?? null) !== (ligne.note ?? null));
  });
  // En-tête saisi (statut autre que « à signer », vérificateur, date) qu'une version non signée effacerait.
  const entetePerdu = signee
    ? []
    : ['statut', 'verificateur', 'date'].filter((nom) => {
        const valeur = champ(precedente, nom);
        if (valeur === null || (nom === 'statut' && valeur === 'à signer')) return false;
        return valeur !== champ(suivante, nom);
      });
  const motifs = [];
  if (perdues.length) {
    const exemples = perdues.slice(0, 3).map((ligne) => ligne.external_ref).join(', ');
    motifs.push(`${perdues.length} ligne(s) déjà renseignée(s) (verdict ou note) seraient perdues (${exemples}${perdues.length > 3 ? ', …' : ''})`);
  }
  if (entetePerdu.length) {
    const valeur = (nom) => (champ(precedente, nom) === null ? 'aucun' : `« ${champ(precedente, nom)} »`);
    motifs.push(
      `sa signature saisie mais non valide (statut ${valeur('statut')}, vérificateur ${valeur('verificateur')}, date ${valeur('date')}) serait effacée : la compléter (statut « signé », vérificateur nommé, date AAAA-MM-JJ qui existe)`,
    );
  }
  return motifs.length ? motifs.join(' ; ') : null;
}

/**
 * Bilan d'une vérification sur l'échantillon : une ligne absente, sans verdict ou
 * au verdict inconnu compte comme non confirmée. `depasse` : plus de 25 % non
 * confirmé (seuil d'arrêt) ; `aRetirer` : lignes infirmées ou non vérifiables.
 */
export function evaluerVerification(echantillon, verification) {
  const verdicts = new Map((verification?.lignes ?? []).map((ligne) => [ligne.external_ref, ligne.verdict]));
  const nonConfirmees = echantillon.filter((ligne) => verdicts.get(ligne.external_ref) !== 'confirmé').map((ligne) => ligne.external_ref);
  const aRetirer = echantillon.filter((ligne) => ['infirmé', 'non vérifiable'].includes(verdicts.get(ligne.external_ref))).map((ligne) => ligne.external_ref);
  const invalides = [...verdicts.values()].filter((verdict) => verdict !== null && !VERDICTS.has(verdict)).length;
  const taux = echantillon.length ? nonConfirmees.length / echantillon.length : 0;
  return {
    signee: verificationSignee(verification),
    total: echantillon.length,
    confirmees: echantillon.length - nonConfirmees.length,
    nonConfirmees,
    aRetirer,
    invalides,
    taux: Math.round(taux * 1000) / 1000,
    depasse: taux > SEUIL_ARRET,
  };
}

const readJson = (path) => (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null);
const writeJson = (path, value) => writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);

/** Erreur avec code de sortie (seuil d'arrêt, vérification non signée). */
class ArretCollecte extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

async function main() {
  const options = args(process.argv.slice(2));
  const temporaire = !options.sortie;
  if (temporaire) options.sortie = mkdtempSync(join(tmpdir(), `faits-publics-bilan-${options.version}-`));
  options.verification ??= join(options.sortie, 'verification.json');
  const started = performance.now();
  const durees = [];
  let mark = started;
  const etape = (nom, details = {}) => {
    const now = performance.now();
    durees.push({ etape: nom, ms: Math.round((now - mark) * 10) / 10, ...details });
    mark = now;
  };

  const dataPath = options.jeu ? resolve(options.jeu) : DATA;
  const { REFERENTIEL_WINES } = await import(pathToFileURL(REFERENTIEL).href);
  const { FAITS_PUBLICS } = await import(pathToFileURL(dataPath).href);
  const { verifierSource } = await import(pathToFileURL(LEGALITE).href);
  const { FICHES_LEGALITE } = await import(pathToFileURL(FICHES).href);
  const verifier = (url, jour) => verifierSource(url, jour, FICHES_LEGALITE);
  const retire = options.retirer ? new Set(readFileSync(options.retirer, 'utf8').split('\n').map((line) => line.trim()).filter(Boolean)) : new Set();
  const dir = options.collecte ? resolve(options.collecte) : null;
  const files = dir ? readdirSync(dir).filter((name) => name.endsWith('.json') && !OUTPUT.test(name)).sort() : [];
  const lus = files.map((file) => {
    const data = JSON.parse(readFileSync(join(dir, file), 'utf8'));
    return { file, list: Array.isArray(data) ? data : (data.rows ?? []) };
  });
  const read = lus.reduce((sum, { list }) => sum + list.length, 0);
  etape('lecture', { fichiers: files.length, lignes: read });

  const legal = appliquerLegalite(FAITS_PUBLICS.map((row) => ({ ...row })), options.jour, verifier);
  const existing = legal.kept;
  const dropped = [];
  const raws = lus.flatMap(({ list }) => list);
  let candidates = [];
  for (const { file, list } of lus) {
    list.forEach((raw, index) => {
      const result = normalizeCandidate(raw, { referentiel: REFERENTIEL_WINES, version: options.version });
      if ('drop' in result) {
        dropped.push({ file, line: index + 1, reason: result.drop, wine: raw?.wine_name, vintage: raw?.vintage, url: raw?.url });
        return;
      }
      const verdict = verifier(result.row.url, options.jour);
      if (!verdict.ok) dropped.push({ file, line: index + 1, reason: `source sans fiche de légalité valide : ${verdict.motif}`, wine: raw?.wine_name, vintage: raw?.vintage, url: raw?.url });
      else candidates.push({ ...result.row, _file: file, _evidence: result.evidence });
    });
  }
  etape('regles-et-legalite', { retenues: candidates.length, ecartees: dropped.length, retireesDuJeu: legal.removed.length });

  const merged = mergeIdenticalLots(candidates);
  for (const row of merged.removed) dropped.push({ file: row._file, reason: 'lot identique fusionné', wine: row.wine_name, vintage: row.vintage, url: row.url });
  // Sources primaires d'abord, puis vins espagnols d'abord (plafond par vente : « Espagne d'abord »).
  const espagneDAbord = spanishFirst(spanishWineKeys(REFERENTIEL_WINES));
  candidates = merged.rows.sort((a, b) => Number(isPrimarySource(b)) - Number(isPrimarySource(a)) || espagneDAbord(a, b));

  const kept = [];
  const perSale = new Map();
  for (const row of existing) if (row.kind !== 'prix_marchand') perSale.set(saleKey(row), (perSale.get(saleKey(row)) ?? 0) + 1);
  // Une fiche de monopole (lieu + numéro d'article, `retailSheetKey`) n'a qu'une ligne dans le jeu (#187, base-fiscale.spec.ts) :
  // `lot_number` (vide dans les relevés d'avant la veille, numéro de produit ensuite) ni la forme de l'URL ne la distinguent.
  const fichesDuJeu = new Map(existing.map((row) => [ficheDeMonopole(row), row]).filter(([fiche]) => fiche));
  const fichesRetenues = new Map();
  for (const row of candidates) {
    const fiche = ficheDeMonopole(row);
    const memeFiche = fiche && fichesDuJeu.get(fiche);
    if (memeFiche) {
      dropped.push({
        file: row._file,
        reason:
          memeFiche.price === row.price && memeFiche.currency === row.currency
            ? `déjà dans le jeu (${memeFiche.external_ref} : même fiche de monopole ${fiche}, même prix)`
            : `fiche de monopole déjà dans le jeu (${memeFiche.external_ref} : ${memeFiche.price} ${memeFiche.currency} le ${memeFiche.observed_at}, ${row.price} ${row.currency} le ${row.observed_at}) : la ligne existante reste telle quelle`,
        wine: row.wine_name,
        vintage: row.vintage,
        url: row.url,
      });
      continue;
    }
    if (fiche && fichesRetenues.has(fiche)) {
      dropped.push({ file: row._file, reason: `même fiche de monopole que ${fichesRetenues.get(fiche).url}`, wine: row.wine_name, vintage: row.vintage, url: row.url });
      continue;
    }
    const known = existing.find(
      (old) => sameFact(old, row) || (old.url === row.url && old.wine_name === row.wine_name && old.vintage === row.vintage && old.format === row.format && (old.lot_number ?? '') === (row.lot_number ?? '') && old.price === row.price),
    );
    if (known) {
      dropped.push({ file: row._file, reason: `déjà dans le jeu (${known.external_ref})`, wine: row.wine_name, vintage: row.vintage, url: row.url });
      continue;
    }
    const twin = kept.find((other) => sameFact(other, row));
    if (twin) {
      dropped.push({ file: row._file, reason: `même fait que ${twin.url}`, wine: row.wine_name, vintage: row.vintage, url: row.url });
      continue;
    }
    if (row.kind !== 'prix_marchand') {
      const n = perSale.get(saleKey(row)) ?? 0;
      if (n >= MAX_PER_SALE) {
        dropped.push({ file: row._file, reason: `au-delà de ${MAX_PER_SALE} lots pour la vente ${row.venue} ${row.observed_at}`, wine: row.wine_name, vintage: row.vintage, url: row.url });
        continue;
      }
      perSale.set(saleKey(row), n + 1);
    }
    if (fiche) fichesRetenues.set(fiche, row);
    kept.push(row);
  }

  const taken = new Set(existing.map((row) => row.external_ref));
  let added = [];
  for (const row of kept.sort(compareRows)) {
    row.external_ref = externalRef(row, taken);
    if (retire.has(row.external_ref) || retire.has(row.url)) {
      dropped.push({ file: row._file, reason: 'retiré après relecture', wine: row.wine_name, vintage: row.vintage, url: row.url });
      continue;
    }
    added.push(row);
  }
  etape('dedoublonnage', { ajoutees: added.length });

  // Échantillon tiré sur les lignes ajoutées (graine fixe, par source : même tirage d'une exécution à l'autre) ;
  // une vérification signée s'applique à l'échantillon publié qu'elle a relu (#291 : un nouveau tirage sur
  // `collecte/retenues.json` ne retrouvait que 9 des 23 lignes vérifiées).
  const audit = new Map(added.map((row) => [row.external_ref, { external_ref: row.external_ref, url: row.url, evidence: row._evidence ?? null, eur75: approxEur75(row), file: row._file }]));
  const tire = options.echantillon > 0 && added.length ? tirerEchantillon(added, options.echantillon) : [];
  const verification = readJson(options.verification);
  const { echantillon, tirage, identique, absentes } = echantillonVerifie({ tire, publie: readJson(join(options.sortie, 'echantillon.json')), verification, ajoutees: added });
  const bilan = evaluerVerification(echantillon, verification);
  if (bilan.signee) {
    const aRetirer = new Set(bilan.aRetirer);
    for (const row of added.filter((r) => aRetirer.has(r.external_ref))) {
      dropped.push({ file: row._file, reason: 'retiré après relecture', wine: row.wine_name, vintage: row.vintage, url: row.url });
    }
    added = added.filter((row) => !aRetirer.has(row.external_ref));
  }
  etape('verification', { echantillon: echantillon.length, tirage, signee: bilan.signee, nonConfirmees: bilan.nonConfirmees.length });

  const finalRows = [...existing, ...added.map(cleanRow)].sort(compareRows);
  const version = [options.version, ...finalRows.map((row) => row.observed_at)].sort().at(-1);
  const reasons = {};
  for (const item of dropped) {
    const key = item.reason.replace(/ \(.*$/, '').replace(/ : .*$/, '').replace(/ https?:\/\/\S+/, '');
    reasons[key] = (reasons[key] ?? 0) + 1;
  }
  const arret = bilan.signee && bilan.depasse;
  const report = {
    version,
    mode: dir ? 'collecte' : 'bilan',
    fichiers: files,
    lignesLues: read,
    existantesAvant: FAITS_PUBLICS.length,
    retireesLegalite: legal.removed.length,
    existantes: existing.length,
    ajoutees: added.length,
    total: finalRows.length,
    ecartees: dropped.length,
    motifs: reasons,
    compteurs: reportCounters(raws, added, dropped),
    motifsLegalite: Object.fromEntries(
      [...legal.removed.reduce((map, { motif }) => map.set(motif, (map.get(motif) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
    ),
    ventesConclues: finalRows.filter((row) => row.kind !== 'prix_marchand').length,
    prixDeDetail: finalRows.filter((row) => row.kind === 'prix_marchand').length,
    cotes: quotedVintages(finalRows, version).length,
    nouvellesCotes: quotedVintages(finalRows, version).filter(([key]) => !quotedVintages(existing, version).some(([old]) => old === key)),
    cotesPerduesLegalite: quotedVintages(FAITS_PUBLICS, version).filter(([key]) => !quotedVintages(finalRows, version).some(([k]) => k === key)).map(([key]) => key),
    espagne: couvertureEspagne(finalRows, REFERENTIEL_WINES, version),
    verification: {
      fichier: options.verification,
      signee: bilan.signee,
      echantillon: bilan.total,
      confirmees: bilan.confirmees,
      nonConfirmees: bilan.nonConfirmees.length,
      taux: bilan.taux,
      seuil: SEUIL_ARRET,
      arret,
      tirage,
      tirageIdentique: identique,
      lignesAbsentes: absentes.length,
    },
    ajouts: added.map(cleanRow),
  };
  const rejets = {
    collecte: dropped,
    retraitsLegalite: legal.removed.map(({ row, motif }) => ({ external_ref: row.external_ref, url: row.url, wine: `${row.wine_name} ${row.vintage}`, motif })),
  };

  const out = options.sortie;
  const relative = (path) => path.replace(`${root}/`, '');
  const template = join(out, 'verification.json');
  const precedente = readJson(template);
  // Une vérification signée ailleurs est versionnée avec la collecte ; sinon, gabarit « à signer ».
  const suivante = bilan.signee ? (options.verification !== template ? verification : precedente) : gabaritVerification(echantillon, precedente, version);
  // Contrôle avant toute écriture dans le dossier : rien n'est remplacé en cas de refus (#261).
  const refus = remplacementVerification(precedente, suivante);
  if (refus) {
    throw new ArretCollecte(
      `${relative(template)} n'est pas remplacée : ${refus}. Rien n'est écrit dans ${relative(out)} ; choisir un autre --sortie, ou archiver puis retirer cette vérification.`,
      CODE_REFUS_VERIFICATION,
    );
  }
  mkdirSync(out, { recursive: true });
  if (temporaire) console.log(`Bilan sans collecte : artefacts dans ${out}`);
  report.verification.fichier = relative(report.verification.fichier);
  writeJson(join(out, 'rapport.json'), report);
  writeJson(join(out, 'rejets.json'), rejets);
  writeJson(join(out, 'echantillon.json'), echantillon);
  if (suivante !== precedente) writeJson(template, suivante);
  if (dir) writeJson(join(dir, 'audit.json'), [...audit.values()]);
  const ecrireDurees = () => {
    const previous = readJson(join(out, 'durees.json'));
    writeJson(join(out, 'durees.json'), {
      releve: version,
      totalMs: Math.round((performance.now() - started) * 10) / 10,
      outil: durees,
      humain: previous?.humain ?? {
        collecteMinutes: null,
        verificationMinutes: null,
        consigne: 'Temps passé à collecter et à vérifier (minutes), saisi par le collecteur et le vérificateur.',
      },
    });
  };

  if (arret) {
    etape('arret');
    ecrireDurees();
    throw new ArretCollecte(
      `Seuil d'arrêt : ${bilan.nonConfirmees.length}/${bilan.total} lignes de l'échantillon non confirmées (${Math.round(bilan.taux * 100)} % > ${SEUIL_ARRET * 100} %) : rien n'est écrit, collecte à reprendre.`,
      CODE_ARRET,
    );
  }
  if (options.ecrire && added.length > 0 && !bilan.signee) {
    etape('arret');
    ecrireDurees();
    throw new ArretCollecte(`--ecrire : ${added.length} ligne(s) à ajouter, mais ${relative(options.verification)} n'est pas signée.`, CODE_NON_SIGNE);
  }
  if (options.ecrire) {
    writeFileSync(dataPath, renderDataModule(readFileSync(dataPath, 'utf8'), finalRows, version));
    if (!options.jeu && existsSync(DOC)) writeFileSync(DOC, injectCoverage(readFileSync(DOC, 'utf8'), renderCoverage(finalRows, version, REFERENTIEL_WINES)));
  }
  etape('ecriture', { ecrit: options.ecrire });

  ecrireDurees();
  const { ajouts, ...resume } = report;
  console.log(JSON.stringify({ ...resume, ajouts: ajouts.length, sortie: relative(out) }, null, 2));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(error instanceof ArretCollecte ? error.code : 1);
  });
}
