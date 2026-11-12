import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sourceDefinition } from './registry';

const root = resolve(__dirname, '../../..');
const migrations = readdirSync(join(root, 'supabase/migrations'))
  .filter((name) => name.endsWith('.sql'))
  .sort()
  .map((name) => readFileSync(join(root, 'supabase/migrations', name), 'utf8'));
const doc = readFileSync(join(root, 'docs/dictionnaire-donnees.md'), 'utf8');
const dictionary = readFileSync(join(root, 'supabase/migrations/20261112000200_dictionnaire_colonnes.sql'), 'utf8');

/** Tables couvertes : celles qui portent un `comment on table` dans la migration du dictionnaire. */
const covered = [...dictionary.matchAll(/comment on table public\.([a-z0-9_]+) is/g)].map((m) => m[1]);

/** « table.colonne » → commentaire SQL (le dernier l'emporte). */
function sqlComments(): Map<string, string> {
  const out = new Map<string, string>();
  for (const sql of migrations) {
    for (const m of sql.matchAll(/comment on column public\.([a-z0-9_]+)\.([a-z0-9_]+) is\s*'((?:[^']|'')*)';/g)) {
      if (covered.includes(m[1])) out.set(`${m[1]}.${m[2]}`, m[3].replace(/''/g, "'"));
    }
  }
  return out;
}

/** « table.colonne » → description lue dans la doc (lignes `| \`col\` | \`type\` | description |` sous `## table`). */
function docEntries(): Map<string, string> {
  const out = new Map<string, string>();
  let table: string | null = null;
  for (const line of doc.split('\n')) {
    const heading = line.match(/^## ([a-z0-9_]+)$/);
    if (heading) table = heading[1];
    const row = line.match(/^\| `([a-z0-9_]+)` \| `[^`]+` \| (.*) \|$/);
    if (row && table) out.set(`${table}.${row[1]}`, row[2].replace(/\\\|/g, '|'));
  }
  return out;
}

describe('dictionnaire des données (#200)', () => {
  it('couvre les tables principales', () => {
    expect(covered).toEqual([
      'producers', 'appellations', 'wines', 'wine_vintages', 'market_sources',
      'sync_runs', 'fx_rates', 'market_observations', 'wine_market_summary', 'wine_valuations',
    ]);
  });

  it('chaque colonne commentée en SQL est documentée, et réciproquement, avec le même texte', () => {
    const sql = sqlComments();
    const documented = docEntries();
    expect([...sql.keys()].filter((key) => !documented.has(key))).toEqual([]);
    expect([...documented.keys()].filter((key) => !sql.has(key))).toEqual([]);
    for (const [key, text] of sql) expect(documented.get(key), key).toBe(text);
    expect(sql.size).toBeGreaterThan(140);
  });

  it('chaque colonne des tables couvertes est commentée, et la doc est à jour (générateur --check)', () => {
    expect(() =>
      execFileSync(process.execPath, [join(root, 'scripts/generer-dictionnaire.mjs'), '--check'], { stdio: 'pipe' }),
    ).not.toThrow();
  });

  it('les notes de licence de la migration reprennent celles du registre', () => {
    for (const m of dictionary.matchAll(/set license_note = '((?:[^']|'')*)'\s+where id = '([a-z0-9-]+)';/g)) {
      expect(m[1].replace(/''/g, "'"), m[2]).toBe(sourceDefinition(m[2])?.licenseNote);
    }
    expect([...dictionary.matchAll(/where id = '([a-z0-9-]+)'/g)].map((m) => m[1]).sort()).toEqual(['ebay', 'faits-publics', 'idealwine', 'lwin']);
  });
});
