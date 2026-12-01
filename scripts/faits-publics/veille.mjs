#!/usr/bin/env node
/**
 * Aide du workflow `.github/workflows/veille-bouteilles.yml` : chaque mois, la
 * collecte automatique des bouteilles (`collecter.mjs`) puis le tri
 * (`mettre-a-jour.mjs`) ouvrent une PR « validez-vous cette veille ? » sur la
 * branche `donnees/veille-AAAA-MM`. Rien n'est fusionné ni écrit dans le jeu
 * sans vérification signée et approbation d'un responsable des données.
 *
 *   node scripts/faits-publics/veille.mjs mois [AAAA-MM]                        # → AAAA-MM (défaut : mois UTC courant)
 *   node scripts/faits-publics/veille.mjs branche AAAA-MM                       # → donnees/veille-AAAA-MM
 *   node scripts/faits-publics/veille.mjs dossier AAAA-MM                       # → donnees/collectes/AAAA-MM
 *   node scripts/faits-publics/veille.mjs releve AAAA-MM [AAAA-MM-JJ]           # → dernier jour du mois, borné à aujourd'hui
 *   node scripts/faits-publics/veille.mjs mois-de-branche donnees/veille-AAAA-MM
 *   node scripts/faits-publics/veille.mjs titre-pr AAAA-MM <rapport.json>
 *   node scripts/faits-publics/veille.mjs corps-pr AAAA-MM <rapport.json> <collecte.json> [echantillon.json]
 *   node scripts/faits-publics/veille.mjs publier <collecte> <dossier>          # copie collecte.json, <id>-<n>.json → collecte/, README, hors référentiel, journaux (jamais audit.json)
 *   node scripts/faits-publics/veille.mjs releve-collecte <collecte.json>       # → date du relevé de la collecte (AAAA-MM-JJ)
 *   node scripts/faits-publics/veille.mjs relecteurs                            # → logins CODEOWNERS de /donnees/ (séparés par des virgules)
 *   node scripts/faits-publics/veille.mjs statut-verification <verification.json>  # → « signé » ou « à signer »
 *   node scripts/faits-publics/veille.mjs journaux <dossier>                    # → chemins des requests.log publiables (format vérifié), un par ligne
 */
import { copyFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { fenetre } from './collecteurs/commun.mjs';
import { estJour, jourValide } from './dates.mjs';
import { verificationSignee } from './mettre-a-jour.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const REFERENTIEL = resolve(root, 'backend/src/market-data/referentiel.data.ts');
const CODEOWNERS = resolve(root, '.github/CODEOWNERS');
/** Fin de validité des fiches de légalité relues par un agent seul (#263). */
export const FIN_PROVISOIRE = '2026-12-31';
export const TICKET_LEGALITE = '#263';
export const PHRASE_APPROBATION = "Rien n'entre en base avant l'approbation d'un responsable des données (CODEOWNERS).";

/** Mois demandé (AAAA-MM) ou mois UTC de `now`. */
export function moisDuReleve(input, now = new Date()) {
  const value = (input ?? '').trim() || now.toISOString().slice(0, 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) throw new Error(`Mois invalide : « ${value} » (attendu AAAA-MM)`);
  return value;
}

export const brancheDuMois = (mois) => `donnees/veille-${moisDuReleve(mois)}`;
export const dossierDuMois = (mois) => `donnees/collectes/${moisDuReleve(mois)}`;
/** Date du relevé : dernier jour du mois, borné à aujourd'hui (même règle que la fenêtre des collecteurs). */
export const releveDuMois = (mois, aujourdhui = new Date()) =>
  fenetre(moisDuReleve(mois), typeof aujourdhui === 'string' ? jourValide(aujourdhui, 'releve : jour') : aujourdhui).jusqu;

/** Mois d'une branche `donnees/veille-AAAA-MM` (ou `refs/heads/…`). */
export function moisDeBranche(branche) {
  const m = String(branche ?? '')
    .replace(/^refs\/heads\//, '')
    .match(/^donnees\/veille-(\d{4}-\d{2})$/);
  if (!m) throw new Error(`Branche de veille attendue (donnees/veille-AAAA-MM) : « ${branche} »`);
  return moisDuReleve(m[1]);
}

/** Clés `producer|name` des vins d'Espagne du référentiel, et noms seuls. */
function espagne(referentiel) {
  const vins = referentiel.filter((wine) => wine.country === 'ES');
  return { couples: new Set(vins.map((wine) => `${wine.producer}|${wine.name}`)), noms: new Set(vins.map((wine) => wine.name)) };
}

/** Nombres de la veille lus dans le rapport du tri (#200) : lignes ajoutées, dont vins d'Espagne, nouvelles cotes dont espagnoles. */
export function compterVeille(rapport, referentiel = []) {
  const es = espagne(referentiel);
  const ajouts = rapport.ajouts ?? [];
  const nouvellesCotes = rapport.nouvellesCotes ?? [];
  return {
    ajoutees: rapport.ajoutees ?? ajouts.length,
    espagnoles: ajouts.filter((row) => es.couples.has(`${row.producer}|${row.wine_name}`)).length,
    nouvellesCotes: nouvellesCotes.length,
    nouvellesCotesEspagnoles: nouvellesCotes.filter(([key]) => es.noms.has(key.replace(/ \S+$/, ''))).length,
  };
}

/** Titre de la PR : « [DONNÉES] Veille bouteilles AAAA-MM : validez-vous ces N ventes (dont E espagnoles) ? ». */
export function titrePr(mois, rapport, referentiel = []) {
  const m = moisDuReleve(mois);
  const { ajoutees, espagnoles } = compterVeille(rapport, referentiel);
  if (ajoutees === 0) return `[DONNÉES] Veille bouteilles ${m} : aucune nouvelle vente, rapport à relire`;
  return `[DONNÉES] Veille bouteilles ${m} : validez-vous ces ${ajoutees} vente${ajoutees > 1 ? 's' : ''} (dont ${espagnoles} espagnole${espagnoles > 1 ? 's' : ''}) ?`;
}

const n = (value) => (typeof value === 'number' ? value.toLocaleString('fr-FR') : String(value ?? '—'));
const cellule = (value) => String(value ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
const duree = (msValue) => {
  const s = Math.round((msValue ?? 0) / 1000);
  return s >= 90 ? `${Math.round(s / 60)} min` : `${s} s`;
};

/** Ligne d'échantillon enrichie par la ligne ajoutée correspondante (vin, millésime, prix, URL). */
function ligneEchantillon(ligne, ajoutsParRef) {
  const row = ajoutsParRef.get(ligne.external_ref);
  if (row) {
    const format = row.format && row.format !== 'bouteille' ? ` / ${row.format}` : '';
    return { vin: row.wine_name, millesime: row.vintage, prix: `${n(row.price)} ${row.currency}${format}`, url: row.url ?? ligne.url };
  }
  const m = String(ligne.wine ?? '').match(/^(.*) (\S+)$/);
  const prix = String(ligne.claim ?? '').match(/\b(\d+(?:\.\d+)?) ([A-Z]{3}) par (\S+)/);
  return { vin: m?.[1] ?? ligne.wine ?? '', millesime: m?.[2] ?? '', prix: prix ? `${n(Number(prix[1]))} ${prix[2]}${prix[3] !== 'bouteille' ? ` / ${prix[3]}` : ''}` : '', url: ligne.url };
}

/**
 * Corps Markdown de la PR de veille : résumé, sources, échantillon à vérifier,
 * checklist de validation, rappel des règles et phrase d'approbation.
 */
export function corpsPr(mois, rapport, collecte, echantillon = [], referentiel = []) {
  const m = moisDuReleve(mois);
  const dossier = dossierDuMois(m);
  const compte = compterVeille(rapport, referentiel);
  const sources = Object.entries(collecte?.sources ?? {});
  const ignorees = Object.entries(collecte?.ignorees ?? {});
  const motifs = Object.entries(rapport.motifs ?? {}).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'));
  const ajoutsParRef = new Map((rapport.ajouts ?? []).map((row) => [row.external_ref, row]));
  const es = rapport.espagne ?? {};
  const liste = (items) => (items?.length ? items.map(([key, count]) => `${key} (${count})`).join(', ') : 'aucune');
  const out = [
    `## Veille bouteilles ${m}`,
    '',
    `Collecte automatique du ${collecte?.jour ?? rapport.version ?? m} (ventes publiées du ${collecte?.depuis ?? '—'} au ${collecte?.jusqu ?? rapport.version ?? '—'}, relevé daté du ${rapport.version ?? collecte?.releve ?? '—'}) par les collecteurs de \`scripts/faits-publics/collecteurs/\`, puis tri par \`mettre-a-jour.mjs\` (règles, fiches de légalité, doublons). Artefacts : \`${dossier}/\`.`,
    '',
    `**${PHRASE_APPROBATION}**`,
    '',
    '### Résumé',
    '',
    '| | |',
    '| --- | ---: |',
    `| Lignes lues | ${n(rapport.lignesLues)} |`,
    `| Lignes ajoutées (à valider) | **${n(compte.ajoutees)}** |`,
    `| dont vins d'Espagne | ${n(compte.espagnoles)} |`,
    `| dont vendues en Espagne / en euros | ${n(rapport.compteurs?.ajoutees?.ES)} / ${n(rapport.compteurs?.ajoutees?.EUR)} |`,
    `| Lignes écartées | ${n(rapport.ecartees)} |`,
    `| Lignes existantes retirées (légalité) | ${n(rapport.retireesLegalite)} |`,
    `| Jeu après écriture | ${n(rapport.total)} (${n(rapport.ventesConclues)} ventes conclues, ${n(rapport.prixDeDetail)} prix de détail) |`,
    `| Cotes publiées | ${n(rapport.cotes)}, dont ${n(compte.nouvellesCotes)} nouvelle${compte.nouvellesCotes > 1 ? 's' : ''} (${n(compte.nouvellesCotesEspagnoles)} espagnole${compte.nouvellesCotesEspagnoles > 1 ? 's' : ''}) |`,
    `| Sources / requêtes HTTP | ${n(sources.length)} / ${n(collecte?.totaux?.requetes)} |`,
    `| Durée de la collecte | ${duree(collecte?.totaux?.dureeMs)} |`,
    '',
    `Motifs d'écart : ${motifs.length ? motifs.map(([motif, count]) => `${motif} (${count})`).join(' ; ') : 'aucun'}.`,
    '',
    `Nouvelles cotes (vin millésime (ventes distinctes)) : ${liste(rapport.nouvellesCotes)}.`,
    '',
    `Couverture espagnole (3 ventes distinctes sur 36 mois) : ${n(es.cuvees?.length ?? 0)} cuvée${(es.cuvees?.length ?? 0) > 1 ? 's' : ''} sur ${n(es.cuveesReferentiel ?? 0)} au référentiel (${liste(es.cuvees)}) ; ${n(es.couples?.length ?? 0)} couple${(es.couples?.length ?? 0) > 1 ? 's' : ''} vin × millésime (${liste(es.couples)}).`,
    '',
    '### Sources',
    '',
    '| Source | Statut | Lignes | Hors référentiel | Pages lues | Requêtes | Durée |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: |',
    ...sources.map(([id, s]) => `| \`${id}\` | ${s.statut === 'ok' ? 'ok' : `échec : ${cellule(s.erreurs?.[0] ?? 'erreur')}`} | ${n(s.lignes)} | ${n(s.horsReferentiel)} | ${n(s.pagesLues)} | ${n(s.requetes)} | ${duree(s.dureeMs)} |`),
  ];
  if (!sources.length) out.push('| — | aucune source lancée | | | | | |');
  if (ignorees.length) out.push('', `Sources ignorées (fiche de légalité non autorisée au ${collecte?.jour ?? '—'}) : ${ignorees.map(([id, motif]) => `\`${id}\` (${cellule(motif)})`).join(' ; ')}.`);
  out.push('', `Détail par source : \`${dossier}/<source>/README.md\` ; vins vus mais absents du référentiel : \`${dossier}/<source>/hors-referentiel.json\`.`);

  out.push('', `### Échantillon à vérifier (${echantillon.length} ligne${echantillon.length > 1 ? 's' : ''})`, '');
  if (echantillon.length) {
    out.push('| # | Vin | Millésime | Prix (par bouteille du format) | Page |', '| ---: | --- | --- | ---: | --- |');
    echantillon.forEach((ligne, i) => {
      const l = ligneEchantillon(ligne, ajoutsParRef);
      out.push(`| ${i + 1} | ${cellule(l.vin)} | ${cellule(l.millesime)} | ${cellule(l.prix)} | ${l.url} |`);
    });
  } else {
    out.push("Aucune ligne ajoutée : pas d'échantillon, rien à écrire ; la PR ne porte que le rapport du mois.");
  }

  out.push(
    '',
    '### Validation',
    '',
    `- [ ] **Relire l'échantillon** : ouvrir chaque page ci-dessus, vérifier vin, millésime, prix ramené à la bouteille, devise, format, date et vente conclue, puis remplir \`${dossier}/verification.json\` (verdict « confirmé », « infirmé » ou « non vérifiable » par ligne).`,
    `- [ ] **Signer** : \`statut: "signé"\`, \`verificateur\` (nom), \`date\` (AAAA-MM-JJ), et pousser sur cette branche. Le workflow \`veille-bouteilles.yml\` (job \`ecrire\`) rejoue alors le tri avec \`--ecrire\` sur la collecte brute conservée (\`${dossier}/collecte/\`), écrit \`faits-publics.data.ts\` et la couverture de la doc, lance les tests et commente ici. Plus de 25 % de l'échantillon non confirmé : rien n'est écrit (code 3), collecte à reprendre.`,
    `- [ ] **Référentiel** : parcourir \`${dossier}/<source>/hors-referentiel.json\` (vins vus, surtout espagnols, absents du référentiel) et ouvrir un ticket pour les ajouter s'ils le méritent.`,
    `- [ ] **Durées humaines** : compléter \`${dossier}/durees.json\` (\`humain.verificationMinutes\`).`,
    '- [ ] **Approuver** (responsable des données, `.github/CODEOWNERS`) et fusionner : la base est synchronisée ensuite depuis `main`.',
    '',
    '### Règles',
    '',
    "- Une cote exige au moins **3 ventes distinctes** (maison + date + vacation) sur 36 mois ; les prix de détail (monopoles) sont comptés à part et n'en font pas partie.",
    `- Légalité : chaque hôte lu a une fiche « autorisé » (\`backend/src/market-data/legalite/fiches.data.ts\`), robots.txt respecté, cadence ≥ 2 s, au plus 400 requêtes par source. Les fiches relues par un agent seul sont **provisoires jusqu'au ${FIN_PROVISOIRE}** (${TICKET_LEGALITE}) : relecture humaine à faire avant, sinon ces sources seront refusées.`,
    '- Seules des données factuelles (prix, date, lot, maison, page) sont reprises ; les citations (`evidence`, 15 mots au plus) servent au tri et à la relecture, jamais au produit.',
    '- Procédure : `docs/donnees-faits-publics.md`, « Veille mensuelle automatique ».',
    '',
    PHRASE_APPROBATION,
  );
  return out.join('\n');
}

/** Logins (sans `@`) propriétaires d'un chemin dans CODEOWNERS (dernière règle exacte), équipes exclues. */
export function relecteursCodeowners(texte, chemin = '/donnees/') {
  const ligne = texte
    .split('\n')
    .filter((l) => l.trim() && !l.trim().startsWith('#'))
    .filter((l) => l.trim().split(/\s+/)[0] === chemin)
    .at(-1);
  if (!ligne) return [];
  return ligne
    .trim()
    .split(/\s+/)
    .slice(1)
    .filter((owner) => owner.startsWith('@') && !owner.includes('/'))
    .map((owner) => owner.slice(1));
}

const readJson = (path) => JSON.parse(readFileSync(resolve(path), 'utf8'));

/** Fichiers d'une source versionnés avec la veille (le journal ne contient ni paramètre d'URL ni donnée personnelle). */
const FICHIERS_SOURCE = ['README.md', 'hors-referentiel.json', 'requests.log'];

/**
 * Verse dans le dossier versionné du mois ce qui, dans la sortie du runner,
 * peut l'être : `collecte.json`, la collecte brute `<id>-<n>.json` dans
 * `collecte/` (pour que le job d'écriture rejoue le tri), et par source
 * README, hors référentiel et journal. Jamais `audit.json` (citations). Les
 * dossiers des sources et `collecte/` sont remplacés ; le reste du dossier
 * (rapport, vérification, sous-dossiers manuels) n'est pas touché.
 */
export function publierCollecte(collecteDir, dossier) {
  const resume = readJson(join(collecteDir, 'collecte.json'));
  const copies = [];
  const copier = (depuis, vers) => {
    mkdirSync(dirname(vers), { recursive: true });
    copyFileSync(depuis, vers);
    copies.push(vers.slice(resolve(dossier).length + 1));
  };
  rmSync(join(dossier, 'collecte'), { recursive: true, force: true });
  for (const [id, source] of Object.entries(resume.sources ?? {})) {
    if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`identifiant de source invalide : ${id}`);
    rmSync(join(dossier, id), { recursive: true, force: true });
    for (const fichier of source.fichiers ?? []) {
      if (!new RegExp(`^${id}-\\d+\\.json$`).test(fichier)) throw new Error(`fichier de collecte inattendu : ${fichier}`);
    }
    for (const nom of FICHIERS_SOURCE) if (existsSync(join(collecteDir, id, nom))) copier(join(collecteDir, id, nom), join(dossier, id, nom));
  }
  // Lignes retenues par le tri, sans citation (jamais versionnée) : le rejeu de
  // `--collecte collecte/ --ecrire` après signature redonne exactement le même jeu
  // (vérifié sur 1 088 lignes le 2026-11-23 : 0 champ différent). La collecte brute
  // complète (avec `evidence`) reste hors du dépôt.
  const rapport = readJson(join(dossier, 'rapport.json'));
  const retenues = (rapport?.ajouts ?? []).map(({ evidence: _evidence, ...ligne }) => ligne);
  mkdirSync(join(dossier, 'collecte'), { recursive: true });
  writeFileSync(join(dossier, 'collecte', 'retenues.json'), `${JSON.stringify(retenues, null, 1)}\n`);
  copies.push('collecte/retenues.json');
  copier(join(collecteDir, 'collecte.json'), join(dossier, 'collecte.json'));
  if (copies.some((c) => /audit\.json$/.test(c))) throw new Error('audit.json ne se versionne jamais');
  return copies.sort();
}

/**
 * Ligne du journal du client HTTP (`collecteurs/http.mjs`, `consigner`) :
 * horodatage ISO, hôte, chemin sans paramètre ni fragment, statut (ou
 * « erreur »), durée en ms, séparés par des tabulations. Ni en-tête, ni cookie,
 * ni paramètre d'URL (où vivraient les jetons) : publiable tel quel.
 */
const LIGNE_JOURNAL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z\t[a-z0-9.-]+\t\/[^\s?#@]*\t(\d{3}|erreur)\t\d+(\.\d+)?$/;
const SECRET = /token|secret|passw|sessionid|cookie|apikey|api_key|signature/i;

/**
 * Journaux `requests.log` d'un dossier de veille (`<source>/requests.log`),
 * publiables : chaque ligne a le format du client et ne contient rien qui
 * ressemble à un secret. Ignorés par `.gitignore` (`*.log`), le workflow les
 * ajoute un à un (`git add -f`) après ce contrôle, pour que robots.txt et la
 * cadence soient vérifiables. Une ligne non conforme arrête tout (rien n'est publié).
 */
export function journauxPubliables(dossier) {
  const chemins = [];
  if (!existsSync(dossier)) return chemins;
  for (const entree of readdirSync(dossier, { withFileTypes: true }).filter((e) => e.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
    const chemin = join(dossier, entree.name, 'requests.log');
    if (!existsSync(chemin)) continue;
    const lignes = readFileSync(chemin, 'utf8').split('\n').filter(Boolean);
    lignes.forEach((ligne, i) => {
      if (!LIGNE_JOURNAL.test(ligne) || SECRET.test(ligne)) throw new Error(`${entree.name}/requests.log, ligne ${i + 1} : format inattendu ou donnée sensible, journal non publié`);
    });
    chemins.push(chemin);
  }
  return chemins;
}

async function chargerReferentiel() {
  const emitWarning = process.emitWarning.bind(process);
  process.emitWarning = (warning, ...rest) => {
    const code = typeof rest[0] === 'object' ? rest[0]?.code : rest[1];
    if (code === 'MODULE_TYPELESS_PACKAGE_JSON' || String(warning).includes('MODULE_TYPELESS_PACKAGE_JSON')) return;
    emitWarning(warning, ...rest);
  };
  return (await import(pathToFileURL(REFERENTIEL).href)).REFERENTIEL_WINES;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, ...rest] = process.argv.slice(2);
  const commandes = {
    mois: async () => moisDuReleve(rest[0]),
    branche: async () => brancheDuMois(rest[0]),
    dossier: async () => dossierDuMois(rest[0]),
    releve: async () => releveDuMois(rest[0], rest[1] ?? new Date()),
    'mois-de-branche': async () => moisDeBranche(rest[0]),
    'titre-pr': async () => titrePr(rest[0], readJson(rest[1]), await chargerReferentiel()),
    'corps-pr': async () => {
      const rapport = readJson(rest[1]);
      const echantillonPath = rest[3] ?? join(dirname(resolve(rest[1])), 'echantillon.json');
      return corpsPr(rest[0], rapport, readJson(rest[2]), existsSync(echantillonPath) ? readJson(echantillonPath) : [], await chargerReferentiel());
    },
    publier: async () => publierCollecte(resolve(rest[0]), resolve(rest[1])).join('\n'),
    'releve-collecte': async () => {
      const releve = readJson(rest[0]).releve;
      if (!estJour(releve)) throw new Error(`collecte.json sans date de relevé lisible (AAAA-MM-JJ qui existe) : ${releve}`);
      return releve;
    },
    relecteurs: async () => relecteursCodeowners(readFileSync(CODEOWNERS, 'utf8')).join(','),
    'statut-verification': async () => (verificationSignee(readJson(rest[0])) ? 'signé' : 'à signer'),
    journaux: async () => journauxPubliables(rest[0]).join('\n'),
  };
  const run = commandes[command];
  if (!run) {
    console.error(`Commande attendue : ${Object.keys(commandes).join(' | ')}`);
    process.exit(1);
  }
  run()
    .then((out) => console.log(out))
    .catch((error) => {
      console.error(error instanceof Error ? error.message : error);
      process.exit(1);
    });
}
