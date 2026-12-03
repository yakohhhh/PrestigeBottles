#!/usr/bin/env node
/**
 * Veille mensuelle des bouteilles : lance les collecteurs
 * (`scripts/faits-publics/collecteurs/<id>.mjs`, contrat dans CONTRAT.md) et
 * écrit une collecte au format attendu par `mettre-a-jour.mjs --collecte`.
 *
 *   node scripts/faits-publics/collecter.mjs [--mois AAAA-MM] [--sortie <dossier>] [--sources a,b] [--max-requetes N] [--jour AAAA-MM-JJ]
 *
 *   --mois          mois du relevé (défaut : mois UTC courant) ; fenêtre : 36 mois avant la fin du mois → dernier jour du mois, borné à aujourd'hui
 *   --sortie        dossier de sortie (défaut : dossier temporaire)
 *   --sources       collecteurs à lancer (défaut : tous ceux de `collecteurs/*.mjs` dont la fiche de légalité est autorisée)
 *   --max-requetes  plafond de requêtes par source, robots.txt et nouvelles tentatives comprises (défaut 400)
 *   --jour          jour du contrôle des fiches de légalité (défaut : aujourd'hui)
 *
 * Sortie : `<id>-<n>.json` (400 lignes au plus par fichier, lus par le tri),
 * `<id>/hors-referentiel.json` (vins vus mais absents du référentiel, sans citation : versionnable),
 * `<id>/README.md` (pages lues, requêtes, durée, notes), `<id>/requests.log`
 * (journal du client HTTP) et `collecte.json` (résumé par source : lignes,
 * hors référentiel, requêtes, durée, erreurs). Une source sans fiche autorisée
 * ou hors du créneau `Visit-time` de son robots.txt est ignorée avec son motif.
 * Une source qui échoue n'arrête pas les autres ; code de sortie 0 si au moins une source a réussi, 1 sinon.
 */
import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ErreurCollecte, fenetre } from './collecteurs/commun.mjs';
import { ErreurHorsCreneau, MAX_REQUETES, chargerVerifierSource, creerHttp, hoteDe } from './collecteurs/http.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const REFERENTIEL = resolve(root, 'backend/src/market-data/referentiel.data.ts');
const COLLECTEURS = resolve(root, 'scripts/faits-publics/collecteurs');
/** Lignes au plus par fichier `<id>-<n>.json`. */
export const LIGNES_PAR_FICHIER = 400;
/** Modules du dossier des collecteurs qui ne sont pas des collecteurs. */
const NON_COLLECTEURS = new Set(['commun.mjs', 'http.mjs']);

// Le backend est en CommonJS : Node signale qu'il relit le module en ESM (sans effet ici).
const emitWarning = process.emitWarning.bind(process);
process.emitWarning = (warning, ...rest) => {
  const code = typeof rest[0] === 'object' ? rest[0]?.code : rest[1];
  if (code === 'MODULE_TYPELESS_PACKAGE_JSON' || String(warning).includes('MODULE_TYPELESS_PACKAGE_JSON')) return;
  emitWarning(warning, ...rest);
};

export function args(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (['--mois', '--sortie', '--sources', '--max-requetes', '--jour', '--collecteurs'].includes(arg)) out[arg.slice(2).replace('-r', 'R')] = argv[++i];
    else throw new Error(`Argument inconnu : ${arg}`);
  }
  const today = new Date().toISOString().slice(0, 10);
  out.mois ??= today.slice(0, 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(out.mois)) throw new Error('--mois attend AAAA-MM');
  out.jour ??= today;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(out.jour)) throw new Error('--jour attend AAAA-MM-JJ');
  out.maxRequetes = Number(out.maxRequetes ?? MAX_REQUETES);
  if (!(Number.isInteger(out.maxRequetes) && out.maxRequetes > 0)) throw new Error('--max-requetes attend un entier positif');
  out.sources = out.sources ? out.sources.split(',').map((s) => s.trim()).filter(Boolean) : null;
  if (out.sources?.some((id) => !/^[a-z0-9-]+$/.test(id))) throw new Error('--sources attend des identifiants a-z0-9-');
  out.collecteurs = resolve(out.collecteurs ?? COLLECTEURS);
  return out;
}

/** Identifiants des collecteurs présents dans un dossier (`<id>.mjs`, hors modules communs et tests). */
export function listerCollecteurs(dossier) {
  if (!existsSync(dossier)) return [];
  return readdirSync(dossier)
    .filter((name) => name.endsWith('.mjs') && !name.endsWith('.node-test.mjs') && !NON_COLLECTEURS.has(name))
    .map((name) => basename(name, '.mjs'))
    .sort();
}

/** Lignes découpées en fichiers `<id>-<n>.json` de `taille` lignes au plus. */
export function decouper(lignes, taille = LIGNES_PAR_FICHIER) {
  const lots = [];
  for (let i = 0; i < lignes.length; i += taille) lots.push(lignes.slice(i, i + taille));
  return lots;
}

const writeJson = (path, value) => writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
const ms = (value) => Math.round(value * 10) / 10;

/** README d'une source : ce qui a été lu, en combien de requêtes et de temps, les notes et les erreurs. */
export function renderReadme(id, resume, { mois, depuis, jusqu, jour }) {
  const out = [
    `# Veille ${mois} — ${id}`,
    '',
    `Relevé du ${jour} ; ventes du ${depuis} au ${jusqu}. Fiche de légalité \`${resume.fiche ?? id}\` (hôtes : ${(resume.hotes ?? []).join(', ') || 'aucun'}).`,
    '',
    '| | |',
    '| --- | ---: |',
    `| Pages lues | ${resume.pagesLues} |`,
    `| Requêtes HTTP | ${resume.requetes} |`,
    `| Durée | ${Math.round(resume.dureeMs / 1000)} s |`,
    `| Lignes au référentiel | ${resume.lignes} |`,
    `| Vins hors référentiel | ${resume.horsReferentiel} |`,
    '',
    `Fichiers : ${resume.fichiers.length ? resume.fichiers.map((f) => `\`${f}\``).join(', ') : 'aucun'}.`,
  ];
  if (resume.notes.length) out.push('', '## Notes', '', ...resume.notes.map((note) => `- ${note}`));
  if (resume.erreurs.length) out.push('', '## Erreurs', '', ...resume.erreurs.map((e) => `- ${e}`));
  out.push('', 'Journal des requêtes : `requests.log` (date, hôte, chemin, statut, ms ; aucune donnée personnelle).');
  return `${out.join('\n')}\n`;
}

/**
 * Lance les collecteurs et écrit la collecte. `options` : `args()` + `fetchImpl`,
 * `verifier`, `dormir`, `maintenant`, `referentiel`, `log` (tests). Renvoie le
 * résumé écrit dans `collecte.json`.
 */
export async function executer(options) {
  const log = options.log ?? ((msg) => console.error(msg));
  const sortie = resolve(options.sortie ?? mkdtempSync(join(tmpdir(), `collecte-${options.mois}-`)));
  mkdirSync(sortie, { recursive: true });
  const { depuis, jusqu } = fenetre(options.mois, options.jour);
  const referentiel = options.referentiel ?? (await import(pathToFileURL(REFERENTIEL).href)).REFERENTIEL_WINES;
  const verifier = options.verifier ?? (await chargerVerifierSource());
  const presents = listerCollecteurs(options.collecteurs);
  const demandes = options.sources ?? presents;
  const resume = { mois: options.mois, jour: options.jour, depuis, jusqu, releve: jusqu, genereLe: new Date().toISOString(), sortie, sources: {}, ignorees: {}, totaux: {} };

  for (const id of demandes) {
    const debut = performance.now();
    const source = { fiche: null, hotes: [], nature: null, license: null, lignes: 0, horsReferentiel: 0, pagesLues: 0, requetes: 0, dureeMs: 0, fichiers: [], notes: [], erreurs: [], statut: 'échec' };
    const dossier = join(sortie, id);
    let http = null;
    try {
      if (!presents.includes(id)) throw new ErreurCollecte(`collecteur introuvable : ${join(options.collecteurs, `${id}.mjs`)}`);
      const collecteur = await import(pathToFileURL(join(options.collecteurs, `${id}.mjs`)).href);
      const decl = collecteur.source;
      if (!decl || decl.id !== id || !Array.isArray(decl.hotes) || !decl.hotes.length || typeof collecteur.collecter !== 'function') {
        throw new ErreurCollecte(`collecteur ${id} : export \`source\` (id, fiche, hotes) ou \`collecter\` manquant ou incohérent`);
      }
      Object.assign(source, { fiche: decl.fiche, hotes: decl.hotes, nature: decl.nature, license: decl.license });
      // Chaque hôte déclaré doit avoir une fiche « autorisé » valide au jour du relevé ; sinon la source est ignorée.
      const refus = decl.hotes.map((hote) => ({ hote, verdict: verifier(`https://${hote}/`, options.jour) })).filter(({ verdict }) => !verdict.ok);
      if (refus.length) {
        const motif = refus.map(({ hote, verdict }) => `${hote} : ${verdict.motif}`).join(' ; ');
        resume.ignorees[id] = motif;
        log(`[${id}] ignoré, fiche de légalité non autorisée au ${options.jour} : ${motif}`);
        continue;
      }
      mkdirSync(dossier, { recursive: true });
      http = creerHttp({
        maxRequetes: options.maxRequetes,
        journal: join(dossier, 'requests.log'),
        jour: options.jour,
        verifier,
        ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
        ...(options.dormir ? { dormir: options.dormir } : {}),
        ...(options.maintenant ? { maintenant: options.maintenant } : {}),
      });
      log(`[${id}] collecte ${depuis} → ${jusqu} (au plus ${options.maxRequetes} requêtes)`);
      const resultat = await collecteur.collecter({ depuis, jusqu, referentiel, http, log: (msg) => log(`[${id}] ${msg}`), maxRequetes: options.maxRequetes });
      const lignes = Array.isArray(resultat?.lignes) ? resultat.lignes : [];
      // Hors référentiel : versionné avec la veille (vins à ajouter), donc sans citation `evidence`.
      const horsReferentiel = (Array.isArray(resultat?.horsReferentiel) ? resultat.horsReferentiel : []).map((l) => Object.fromEntries(Object.entries(l ?? {}).filter(([cle]) => cle !== 'evidence')));
      source.pagesLues = Number(resultat?.pagesLues ?? 0);
      source.notes = Array.isArray(resultat?.notes) ? resultat.notes.map(String) : [];
      // Une ligne ne peut venir que d'un hôte déclaré par la source (sa fiche de légalité).
      const hotes = new Set(decl.hotes.map((h) => h.toLowerCase().replace(/^www\./, '')));
      const gardees = [];
      for (const ligne of lignes) {
        let hote = null;
        try {
          hote = hoteDe(ligne?.url);
        } catch {
          hote = null;
        }
        if (hote && hotes.has(hote)) gardees.push(ligne);
        else source.erreurs.push(`ligne écartée, URL hors des hôtes déclarés : ${String(ligne?.url ?? '(aucune)').replace(/\?.*$/, '')}`);
      }
      decouper(gardees).forEach((lot, i) => {
        const nom = `${id}-${i + 1}.json`;
        writeJson(join(sortie, nom), lot);
        source.fichiers.push(nom);
      });
      writeJson(join(dossier, 'hors-referentiel.json'), horsReferentiel);
      source.lignes = gardees.length;
      source.horsReferentiel = horsReferentiel.length;
      source.statut = 'ok';
      log(`[${id}] ${gardees.length} ligne(s), ${horsReferentiel.length} hors référentiel, ${http.requetes} requête(s)`);
    } catch (erreur) {
      const message = erreur instanceof Error ? erreur.message : String(erreur);
      if (erreur instanceof ErreurHorsCreneau) {
        resume.ignorees[id] = `${message} ; ${http.requetes} requête(s) déjà faite(s), aucune ligne gardée`;
        log(`[${id}] ignoré, ${resume.ignorees[id]}`);
      } else {
        source.erreurs.push(message);
        log(`[${id}] échec : ${message}`);
      }
    } finally {
      source.requetes = http?.requetes ?? 0;
      source.dureeMs = ms(performance.now() - debut);
      if (!(id in resume.ignorees)) {
        resume.sources[id] = source;
        if (existsSync(dossier)) writeFileSync(join(dossier, 'README.md'), renderReadme(id, source, { ...options, depuis, jusqu }));
      }
    }
  }

  const liste = Object.values(resume.sources);
  resume.totaux = {
    sources: liste.length,
    reussies: liste.filter((s) => s.statut === 'ok').length,
    echouees: liste.filter((s) => s.statut !== 'ok').length,
    ignorees: Object.keys(resume.ignorees).length,
    lignes: liste.reduce((n, s) => n + s.lignes, 0),
    horsReferentiel: liste.reduce((n, s) => n + s.horsReferentiel, 0),
    requetes: liste.reduce((n, s) => n + s.requetes, 0),
    dureeMs: ms(liste.reduce((n, s) => n + s.dureeMs, 0)),
  };
  writeJson(join(sortie, 'collecte.json'), resume);
  return resume;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  executer(args(process.argv.slice(2)))
    .then((resume) => {
      console.log(JSON.stringify({ sortie: resume.sortie, releve: resume.releve, totaux: resume.totaux, ignorees: resume.ignorees }, null, 2));
      process.exit(resume.totaux.reussies > 0 ? 0 : 1);
    })
    .catch((error) => {
      console.error(error instanceof Error ? error.message : error);
      process.exit(1);
    });
}
