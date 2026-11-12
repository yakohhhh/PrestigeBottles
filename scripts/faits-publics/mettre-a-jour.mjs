#!/usr/bin/env node
/**
 * Ajoute au jeu `faits-publics` les lignes d'une collecte (docs/donnees-faits-publics.md,
 * « Mise à jour mensuelle »). Node ≥ 22.18 lit directement les modules TypeScript.
 *
 *   node scripts/faits-publics/mettre-a-jour.mjs --collecte <dossier>            # essai : rapport seulement
 *   node scripts/faits-publics/mettre-a-jour.mjs --collecte <dossier> --echantillon 20
 *   node scripts/faits-publics/mettre-a-jour.mjs --collecte <dossier> --retirer <refs.txt> --ecrire
 *
 * <dossier> : fichiers JSON de la collecte (tableaux de lignes au format de collecte :
 * gabarit d'import + source_title, source_published_at, evidence ≤ 15 mots, notes).
 * Les lignes déjà dans le jeu restent telles quelles ; les nouvelles passent les
 * règles de `regles.mjs`, puis sont dédoublonnées contre le jeu existant.
 *
 * Légalité (#69) : une ligne n'entre que si l'hôte de sa page a une fiche
 * `autorisé` de moins de 12 mois (`backend/src/market-data/legalite/`) ; les
 * lignes existantes dont la fiche ne l'est pas (ou plus) sont retirées à
 * l'écriture et listées dans le rapport (`retireesLegalite`).
 *
 * Sorties dans <dossier> : `rapport.json` (retenues, écartées avec motif),
 * `audit.json` (citation et prix approché de chaque nouvelle ligne, jamais versionnés),
 * `echantillon-verification.json` (--echantillon N : lignes à faire relire par un
 * vérificateur indépendant). --retirer : fichier de références (`external_ref`) ou d'URL
 * à écarter après cette relecture. --ecrire : réécrit `faits-publics.data.ts` et le bloc
 * de couverture de la doc. --version AAAA-MM-JJ : date du relevé (défaut : aujourd'hui).
 * --jour AAAA-MM-JJ : date du contrôle des fiches de légalité (défaut : aujourd'hui).
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  MAX_PER_SALE,
  approxEur75,
  cleanRow,
  compareRows,
  externalRef,
  isPrimarySource,
  mergeIdenticalLots,
  normalizeCandidate,
  quotedVintages,
  saleKey,
  sameFact,
} from './regles.mjs';
import { couvertureEspagne } from './ventes-distinctes.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DATA = resolve(root, 'backend/src/market-data/faits-publics.data.ts');
const REFERENTIEL = resolve(root, 'backend/src/market-data/referentiel.data.ts');
const DOC = resolve(root, 'docs/donnees-faits-publics.md');
const LEGALITE = resolve(root, 'backend/src/market-data/legalite/legalite.ts');
const FICHES = resolve(root, 'backend/src/market-data/legalite/fiches.data.ts');
/** Fichiers produits par l'outil ou par le contrôle, jamais lus comme collecte. */
const OUTPUT = /^(rapport|audit|echantillon|verification)[^/]*\.json$/;

function args(argv) {
  const out = { ecrire: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--ecrire') out.ecrire = true;
    else if (['--collecte', '--version', '--echantillon', '--retirer', '--jour'].includes(arg)) out[arg.slice(2)] = argv[++i];
    else throw new Error(`Argument inconnu : ${arg}`);
  }
  if (!out.collecte) throw new Error('--collecte <dossier> est requis');
  out.version ??= new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(out.version)) throw new Error('--version attend AAAA-MM-JJ');
  out.jour ??= new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(out.jour)) throw new Error('--jour attend AAAA-MM-JJ');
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
    `Vins d'Espagne (${es.cuveesReferentiel} cuvées au référentiel, ${es.lignesVentes} ventes conclues sur 36 mois) avec au moins 3 ventes distinctes ` +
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

/** Échantillon réparti par fichier de collecte et par nature (graine fixe : reproductible). */
function sample(rows, audit, n, seed = 20261019) {
  let state = seed;
  const random = () => (state = (state * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
  const strata = new Map();
  for (const row of rows) {
    const key = `${audit.get(row.external_ref)?.file}|${row.kind}`;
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
    evidence_seen_by_collector: audit.get(row.external_ref)?.evidence ?? null,
  }));
}

async function main() {
  const options = args(process.argv.slice(2));
  const dir = resolve(options.collecte);
  const { REFERENTIEL_WINES } = await import(pathToFileURL(REFERENTIEL).href);
  const { FAITS_PUBLICS } = await import(pathToFileURL(DATA).href);
  const { verifierSource } = await import(pathToFileURL(LEGALITE).href);
  const { FICHES_LEGALITE } = await import(pathToFileURL(FICHES).href);
  const verifier = (url, jour) => verifierSource(url, jour, FICHES_LEGALITE);
  const legal = appliquerLegalite(FAITS_PUBLICS.map((row) => ({ ...row })), options.jour, verifier);
  const existing = legal.kept;
  const retire = options.retirer ? new Set(readFileSync(options.retirer, 'utf8').split('\n').map((line) => line.trim()).filter(Boolean)) : new Set();

  const dropped = [];
  let candidates = [];
  let read = 0;
  const files = readdirSync(dir).filter((name) => name.endsWith('.json') && !OUTPUT.test(name)).sort();
  for (const file of files) {
    const data = JSON.parse(readFileSync(join(dir, file), 'utf8'));
    const list = Array.isArray(data) ? data : (data.rows ?? []);
    read += list.length;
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

  const merged = mergeIdenticalLots(candidates);
  for (const row of merged.removed) dropped.push({ file: row._file, reason: 'lot identique fusionné', wine: row.wine_name, vintage: row.vintage, url: row.url });
  candidates = merged.rows.sort((a, b) => Number(isPrimarySource(b)) - Number(isPrimarySource(a)));

  const kept = [];
  const perSale = new Map();
  for (const row of existing) if (row.kind !== 'prix_marchand') perSale.set(saleKey(row), (perSale.get(saleKey(row)) ?? 0) + 1);
  for (const row of candidates) {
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
    kept.push(row);
  }

  const taken = new Set(existing.map((row) => row.external_ref));
  const added = [];
  for (const row of kept.sort(compareRows)) {
    row.external_ref = externalRef(row, taken);
    if (retire.has(row.external_ref) || retire.has(row.url)) {
      dropped.push({ file: row._file, reason: 'retiré après relecture', wine: row.wine_name, vintage: row.vintage, url: row.url });
      continue;
    }
    added.push(row);
  }

  const audit = new Map(added.map((row) => [row.external_ref, { external_ref: row.external_ref, url: row.url, evidence: row._evidence ?? null, eur75: approxEur75(row), file: row._file }]));
  const finalRows = [...existing, ...added.map(cleanRow)].sort(compareRows);
  const version = [options.version, ...finalRows.map((row) => row.observed_at)].sort().at(-1);
  const reasons = {};
  for (const item of dropped) {
    const key = item.reason.replace(/ \(.*$/, '').replace(/ : .*$/, '').replace(/ https?:\/\/\S+/, '');
    reasons[key] = (reasons[key] ?? 0) + 1;
  }
  const report = {
    version,
    fichiers: files,
    lignesLues: read,
    existantesAvant: FAITS_PUBLICS.length,
    retireesLegalite: legal.removed.length,
    existantes: existing.length,
    ajoutees: added.length,
    total: finalRows.length,
    ecartees: dropped.length,
    motifs: reasons,
    cotes: quotedVintages(finalRows, version).length,
    nouvellesCotes: quotedVintages(finalRows, version).filter(([key]) => !quotedVintages(existing, version).some(([old]) => old === key)),
    cotesPerduesLegalite: quotedVintages(FAITS_PUBLICS, version).filter(([key]) => !quotedVintages(finalRows, version).some(([kept]) => kept === key)).map(([key]) => key),
    espagne: couvertureEspagne(finalRows, REFERENTIEL_WINES, version),
    motifsLegalite: Object.fromEntries(
      [...legal.removed.reduce((map, { motif }) => map.set(motif, (map.get(motif) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
    ),
  };

  const retraits = legal.removed.map(({ row, motif }) => ({ external_ref: row.external_ref, url: row.url, wine: `${row.wine_name} ${row.vintage}`, motif }));
  writeFileSync(join(dir, 'rapport.json'), `${JSON.stringify({ ...report, ajouts: added.map(cleanRow), ecarts: dropped, retraitsLegalite: retraits }, null, 2)}\n`);
  writeFileSync(join(dir, 'audit.json'), `${JSON.stringify([...audit.values()], null, 2)}\n`);
  if (options.echantillon) {
    writeFileSync(join(dir, 'echantillon-verification.json'), `${JSON.stringify(sample(added, audit, Number(options.echantillon)), null, 2)}\n`);
  }
  if (options.ecrire) {
    writeFileSync(DATA, renderDataModule(readFileSync(DATA, 'utf8'), finalRows, version));
    if (existsSync(DOC)) writeFileSync(DOC, injectCoverage(readFileSync(DOC, 'utf8'), renderCoverage(finalRows, version, REFERENTIEL_WINES)));
  }
  console.log(JSON.stringify(report, null, 2));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
