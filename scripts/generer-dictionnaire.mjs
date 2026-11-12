#!/usr/bin/env node
/**
 * Génère `docs/dictionnaire-donnees.md` depuis les commentaires SQL des
 * migrations (`comment on table` / `comment on column`, le dernier l'emporte),
 * pour les tables principales du référentiel et des données de marché (#200).
 *
 *   node scripts/generer-dictionnaire.mjs          # écrit la doc
 *   node scripts/generer-dictionnaire.mjs --check  # échoue si la doc diffère ou si une colonne n'est pas commentée
 *
 * Les colonnes sont lues dans les `create table` et `alter table … add column`
 * des migrations : une colonne sans commentaire, ou un commentaire sur une
 * colonne inexistante, fait échouer `--check`.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MIGRATIONS = join(root, 'supabase/migrations');
const DOC = join(root, 'docs/dictionnaire-donnees.md');

/** Tables couvertes, dans l'ordre de la doc. */
export const TABLES_COUVERTES = [
  'producers',
  'appellations',
  'wines',
  'wine_vintages',
  'market_sources',
  'sync_runs',
  'fx_rates',
  'market_observations',
  'wine_market_summary',
  'wine_valuations',
];

const NOT_COLUMNS = /^(constraint|unique|primary|foreign|check|exclude)\b/;
const TYPE = /^([a-z_][a-z0-9_.]*(?:\s*\(\s*\d+(?:\s*,\s*\d+)?\s*\))?(?:\[\])?)/;

/** Colonnes (nom, type) par table, dans l'ordre des migrations. */
export function parseColumns(sqlFiles) {
  const tables = new Map();
  const add = (table, name, type) => {
    if (!tables.has(table)) tables.set(table, []);
    if (!tables.get(table).some((column) => column.name === name)) tables.get(table).push({ name, type });
  };
  for (const sql of sqlFiles) {
    for (const match of sql.matchAll(/create table if not exists public\.([a-z_]+) \(\n([\s\S]*?)\n\);/g)) {
      const [, table, body] = match;
      for (const line of body.split('\n')) {
        const text = line.replace(/--.*$/, '').trim();
        if (!text || NOT_COLUMNS.test(text)) continue;
        const column = text.match(/^([a-z_][a-z0-9_]*)\s+(.+)$/);
        if (!column) continue;
        add(table, column[1], column[2].match(TYPE)?.[1].replace(/\s+/g, ' ') ?? column[2]);
      }
    }
    // Une instruction `alter table` peut ajouter plusieurs colonnes, séparées par des virgules.
    for (const statement of sql.matchAll(/alter table public\.([a-z_]+)\s+((?:add column if not exists [^;]+?)(?:,\s*add column if not exists [^;]+?)*);/g)) {
      for (const match of statement[2].matchAll(/add column if not exists ([a-z_][a-z0-9_]*)\s+([^,\n;]+)/g)) {
        add(statement[1], match[1], match[2].match(TYPE)?.[1] ?? match[2].trim());
      }
    }
  }
  return tables;
}

/** Commentaires `{ tables: Map<table, texte>, columns: Map<"table.colonne", texte> }`, le dernier l'emporte. */
export function parseComments(sqlFiles) {
  const tables = new Map();
  const columns = new Map();
  for (const sql of sqlFiles) {
    for (const match of sql.matchAll(/comment on (table|column) public\.([a-z0-9_]+)(?:\.([a-z0-9_]+))? is\s*'((?:[^']|'')*)';/g)) {
      const [, kind, table, column, text] = match;
      const value = text.replace(/''/g, "'");
      if (kind === 'table') tables.set(table, value);
      else columns.set(`${table}.${column}`, value);
    }
  }
  return { tables, columns };
}

export function readMigrations(dir = MIGRATIONS) {
  return readdirSync(dir)
    .filter((name) => name.endsWith('.sql'))
    .sort()
    .map((name) => readFileSync(join(dir, name), 'utf8'));
}

/** Colonnes non commentées et commentaires orphelins des tables couvertes. */
export function audit(sqlFiles, covered = TABLES_COUVERTES) {
  const columns = parseColumns(sqlFiles);
  const comments = parseComments(sqlFiles);
  const missing = [];
  const orphans = [];
  for (const table of covered) {
    if (!comments.tables.has(table)) missing.push(table);
    for (const column of columns.get(table) ?? []) if (!comments.columns.has(`${table}.${column.name}`)) missing.push(`${table}.${column.name}`);
  }
  for (const key of comments.columns.keys()) {
    const [table, column] = key.split('.');
    if (covered.includes(table) && !(columns.get(table) ?? []).some((c) => c.name === column)) orphans.push(key);
  }
  return { columns, comments, missing, orphans };
}

const cell = (value) => String(value).replace(/\|/g, '\\|').replace(/\n/g, ' ');

export function renderDictionary(sqlFiles, covered = TABLES_COUVERTES) {
  const { columns, comments } = audit(sqlFiles, covered);
  const out = [
    '# Dictionnaire des données',
    '',
    '<!-- FICHIER GÉNÉRÉ depuis les commentaires SQL des migrations : node scripts/generer-dictionnaire.mjs (ne pas éditer à la main). -->',
    '',
    'Tables principales du référentiel et des données de marché, telles que les décrivent les',
    'commentaires `comment on table` / `comment on column` des migrations',
    '(`supabase/migrations/20261112000200_dictionnaire_colonnes.sql` pour l’essentiel).',
    'Pour modifier une description : changer le commentaire dans une nouvelle migration, puis',
    'relancer le script ; `backend/src/market-data/dictionnaire-donnees.spec.ts` échoue si une',
    'colonne n’est pas commentée ou si cette page diffère des commentaires.',
    '',
    `Tables couvertes (${covered.length}) : ${covered.map((table) => `[\`${table}\`](#${table})`).join(', ')}.`,
  ];
  for (const table of covered) {
    out.push('', `## ${table}`, '', comments.tables.get(table) ?? '', '', '| Colonne | Type | Description |', '| --- | --- | --- |');
    for (const column of columns.get(table) ?? []) {
      out.push(`| \`${column.name}\` | \`${cell(column.type)}\` | ${cell(comments.columns.get(`${table}.${column.name}`) ?? '')} |`);
    }
  }
  return `${out.join('\n')}\n`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const sqlFiles = readMigrations();
  const { missing, orphans } = audit(sqlFiles);
  const doc = renderDictionary(sqlFiles);
  if (process.argv.includes('--check')) {
    const problems = [];
    if (missing.length) problems.push(`sans commentaire : ${missing.join(', ')}`);
    if (orphans.length) problems.push(`commentaire sur une colonne inconnue : ${orphans.join(', ')}`);
    if (readFileSync(DOC, 'utf8') !== doc) problems.push('docs/dictionnaire-donnees.md diffère des commentaires : relancez node scripts/generer-dictionnaire.mjs');
    if (problems.length) {
      console.error(problems.join('\n'));
      process.exit(1);
    }
    console.log('dictionnaire-donnees.md à jour');
  } else {
    if (missing.length || orphans.length) console.warn(`Attention : ${[...missing, ...orphans].join(', ')}`);
    writeFileSync(DOC, doc);
    console.log(`docs/dictionnaire-donnees.md généré : ${TABLES_COUVERTES.length} tables`);
  }
}
