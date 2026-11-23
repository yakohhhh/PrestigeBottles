import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Historique des cotes (`wine_valuations`, revue de #225) : `comparables`
 * recopie source, prix, date, maison et référence de chaque vente retenue.
 * La RLS cache aux visiteurs les observations exclues, pas ces copies : la
 * colonne n'est lisible que par le serveur (clé secrète). Contrôle statique
 * des migrations ; le contrôle réel (PostgREST, clé publique) est dans
 * `scripts/test-supabase.mjs`.
 */

const dir = resolve(__dirname, '../../../supabase/migrations');
const migrations = readdirSync(dir)
  .filter((name) => name.endsWith('.sql'))
  .sort()
  .map((name) => ({ name, sql: readFileSync(join(dir, name), 'utf8').replace(/--.*$/gm, '') }));

/** Colonnes de `wine_valuations` : `create table` puis `alter table … add column`. */
function valuationColumns(): string[] {
  const columns: string[] = [];
  for (const { sql } of migrations) {
    const body = sql.match(/create table if not exists public\.wine_valuations \(\n([\s\S]*?)\n\);/)?.[1];
    for (const line of body?.split('\n') ?? []) {
      const name = line.trim().match(/^([a-z_][a-z0-9_]*)\s/)?.[1];
      if (name && !['constraint', 'unique', 'primary', 'foreign', 'check'].includes(name)) columns.push(name);
    }
    for (const m of sql.matchAll(/alter table public\.wine_valuations[^;]*?add column if not exists ([a-z_][a-z0-9_]*)/g)) columns.push(m[1]);
  }
  return columns;
}

describe('historique des cotes : comparables lisibles par le serveur seul (revue de #225)', () => {
  it('la lecture de table est retirée à anon et authenticated, puis rendue colonne par colonne, sauf `comparables`', () => {
    const columns = valuationColumns();
    expect(columns).toContain('comparables');
    expect(columns).toContain('estimate_mid');

    const revokes = migrations.filter(({ sql }) => /revoke select on public\.wine_valuations from anon, authenticated;/.test(sql));
    expect(revokes.map(({ name }) => name)).toEqual(['20261123000400_historique_cotes_comparables_prive.sql']);
    const revokedAt = migrations.findIndex(({ name }) => name === revokes[0].name);

    // Aucune migration postérieure ne rend la table entière lisible (grant select / grant all sur la table).
    for (const { name, sql } of migrations.slice(revokedAt + 1)) {
      expect(sql, name).not.toMatch(/grant\s+(select|all)(\s+privileges)?\s+on\s+(table\s+)?public\.wine_valuations\b/);
    }

    const grants = [...revokes[0].sql.matchAll(/grant select \(([^)]*)\) on public\.wine_valuations (to [^;]+;)/g)];
    expect(grants).toHaveLength(1);
    const [, list, to] = grants[0];
    expect(to).toBe('to anon, authenticated;');
    const granted = list.split(',').map((column) => column.trim()).filter(Boolean);
    expect(granted).not.toContain('comparables');
    // Toutes les autres colonnes restent lisibles : une colonne ajoutée doit être ajoutée (ou non) consciemment ici.
    expect([...granted].sort()).toEqual(columns.filter((column) => column !== 'comparables').sort());
  });
});
