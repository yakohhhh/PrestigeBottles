#!/usr/bin/env node
/**
 * Export déterministe des cotes du jeu `faits-publics` et des ventes qui les
 * fondent, prix de détail à part (#200). Même jeu et même date : même octet
 * pour octet, quel que soit l'ordre des lignes du jeu.
 *
 *   npm run export:cotes                                   # JSON sur la sortie standard
 *   node scripts/export-cotes.mjs --sortie cotes.json      # JSON dans un fichier
 *   node scripts/export-cotes.mjs --csv <dossier>          # cotes-ventes.csv et prix-detail.csv
 *   node scripts/export-cotes.mjs --date AAAA-MM-JJ        # date de calcul (défaut : version du jeu ; date qui existe, sinon code 1)
 *   node scripts/export-cotes.mjs --jeu <module.ts>        # autre module de données (tests)
 *
 * Une cote = un couple vin × millésime avec au moins 3 ventes conclues dans les
 * 36 mois précédant la date (même règle que le moteur et la doc). Les prix
 * restent dans la devise publiée, par bouteille du format, avec l'équivalent
 * 75 cl (prix marteau majoré du taux de frais publié) : la conversion au taux BCE
 * du jour et la médiane pondérée sont calculées par le pipeline
 * (`wine_market_summary`), pas ici. Les prix de détail (`prix_marchand`) ne sont
 * jamais des ventes : ils sont exportés à part.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { jourValide } from './faits-publics/dates.mjs';
import { FORMAT_ML, quotedVintages } from './faits-publics/regles.mjs';
import { nombreVentesDistinctes, ventesRecentes } from './faits-publics/ventes-distinctes.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = resolve(root, 'backend/src/market-data/faits-publics.data.ts');
const REFERENTIEL = resolve(root, 'backend/src/market-data/referentiel.data.ts');

// Le backend est en CommonJS : Node signale qu'il relit le module en ESM (sans effet ici).
const emitWarning = process.emitWarning.bind(process);
process.emitWarning = (warning, ...rest) => {
  const code = typeof rest[0] === 'object' ? rest[0]?.code : rest[1];
  if (code === 'MODULE_TYPELESS_PACKAGE_JSON' || String(warning).includes('MODULE_TYPELESS_PACKAGE_JSON')) return;
  emitWarning(warning, ...rest);
};

const round2 = (value) => Math.round(value * 100) / 100;
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** Prix comparable d'une vente pour 75 cl, devise d'origine (marteau + frais publiés). */
export function prix75cl(row) {
  const premium = row.kind === 'enchere_marteau' && row.buyer_premium_pct && row.includes_buyer_premium !== true ? 1 + row.buyer_premium_pct / 100 : 1;
  return round2((row.price * premium * 750) / FORMAT_ML[row.format]);
}

const vente = (row) => ({
  date: row.observed_at,
  nature: row.kind,
  prix: row.price,
  devise: row.currency,
  format: row.format,
  prix75cl: prix75cl(row),
  fraisAcheteurPct: row.buyer_premium_pct ?? null,
  fraisInclus: row.includes_buyer_premium ?? null,
  lieu: row.venue,
  vacation: row.sale_name ?? null,
  lot: row.lot_number ?? null,
  quantite: row.lot_quantity,
  url: row.url,
  reference: row.external_ref,
});

const ordreVente = (a, b) => cmp(a.date, b.date) || cmp(a.lieu, b.lieu) || cmp(a.lot ?? '', b.lot ?? '') || cmp(a.reference, b.reference);

/**
 * Export : `{ source, version, date, methode, cotes, prixDeDetail }`. `referentiel` :
 * vins `{ name, producer, country }` (pays de la cuvée).
 */
export function exporterCotes(rows, { version, date, referentiel = [] }) {
  const pays = new Map(referentiel.map((wine) => [`${wine.producer}|${wine.name}`, wine.country]));
  const recent = ventesRecentes(rows, date);
  const quoted = new Set(quotedVintages(rows, date).map(([key]) => key));
  const groups = new Map();
  for (const row of recent) {
    const key = `${row.wine_name} ${row.vintage}`;
    if (!quoted.has(key)) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  const cotes = [...groups.values()]
    .map((list) => {
      const [first] = list;
      return {
        vin: first.wine_name,
        producteur: first.producer,
        millesime: first.vintage,
        pays: pays.get(`${first.producer}|${first.wine_name}`) ?? null,
        ventes: list.length,
        ventesDistinctes: nombreVentesDistinctes(list),
        devises: [...new Set(list.map((row) => row.currency))].sort(),
        detail: list.map(vente).sort(ordreVente),
      };
    })
    .sort((a, b) => cmp(a.producteur, b.producteur) || cmp(a.vin, b.vin) || cmp(a.millesime, b.millesime));
  const prixDeDetail = rows
    .filter((row) => row.kind === 'prix_marchand')
    .map((row) => ({ vin: row.wine_name, producteur: row.producer, millesime: row.vintage, ...vente(row), tva: row.includes_vat ?? null }))
    .sort((a, b) => cmp(a.producteur, b.producteur) || cmp(a.vin, b.vin) || cmp(a.millesime, b.millesime) || ordreVente(a, b));
  return {
    source: 'faits-publics',
    version,
    date,
    methode:
      'Cote : couple vin × millésime avec au moins 3 ventes conclues dans les 36 mois précédant la date. Prix dans la devise publiée, par bouteille du format, et équivalent 75 cl (prix marteau majoré du taux de frais publié) ; conversion BCE et médiane pondérée : pipeline (wine_market_summary). Prix de détail exportés à part, jamais comptés comme ventes.',
    totaux: { cotes: cotes.length, ventes: cotes.reduce((sum, cote) => sum + cote.ventes, 0), prixDeDetail: prixDeDetail.length },
    cotes,
    prixDeDetail,
  };
}

const csvCell = (value) => {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
const csv = (header, rows) => `${[header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n')}\n`;
const SALE_COLUMNS = ['date', 'nature', 'prix', 'devise', 'format', 'prix75cl', 'fraisAcheteurPct', 'fraisInclus', 'lieu', 'vacation', 'lot', 'quantite', 'url', 'reference'];

/** Deux CSV : ventes des cotes (une ligne par vente) et prix de détail. */
export function exportCsv(data) {
  return {
    'cotes-ventes.csv': csv(
      ['vin', 'producteur', 'millesime', 'pays', ...SALE_COLUMNS],
      data.cotes.flatMap((cote) => cote.detail.map((sale) => [cote.vin, cote.producteur, cote.millesime, cote.pays, ...SALE_COLUMNS.map((key) => sale[key])])),
    ),
    'prix-detail.csv': csv(['vin', 'producteur', 'millesime', ...SALE_COLUMNS, 'tva'], data.prixDeDetail.map((row) => [row.vin, row.producteur, row.millesime, ...SALE_COLUMNS.map((key) => row[key]), row.tva])),
  };
}

function args(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (['--sortie', '--csv', '--date', '--jeu'].includes(argv[i])) out[argv[i].slice(2)] = argv[++i];
    else throw new Error(`Argument inconnu : ${argv[i]}`);
  }
  // Date réelle exigée (#261) : « 2026-02-30 » était lu comme le 2 mars, en silence.
  if ('date' in out) jourValide(out.date, '--date');
  return out;
}

async function main() {
  const options = args(process.argv.slice(2));
  const { FAITS_PUBLICS, FAITS_PUBLICS_VERSION } = await import(pathToFileURL(options.jeu ? resolve(options.jeu) : DATA).href);
  const { REFERENTIEL_WINES } = await import(pathToFileURL(REFERENTIEL).href);
  const data = exporterCotes(FAITS_PUBLICS, { version: FAITS_PUBLICS_VERSION, date: options.date ?? FAITS_PUBLICS_VERSION, referentiel: REFERENTIEL_WINES });
  if (options.csv) {
    mkdirSync(resolve(options.csv), { recursive: true });
    for (const [name, content] of Object.entries(exportCsv(data))) writeFileSync(join(resolve(options.csv), name), content);
  }
  const json = `${JSON.stringify(data, null, 2)}\n`;
  if (options.sortie) writeFileSync(resolve(options.sortie), json);
  else if (!options.csv) process.stdout.write(json);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
