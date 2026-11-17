import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import { resolve } from 'path';
import { REFERENTIEL_APPELLATIONS, REFERENTIEL_PRODUCERS, REFERENTIEL_WINES } from '../market-data/referentiel.data';
import { REGION_INFO, REGIONS, regionColor, regionLabel } from './regions';

/** Valeurs de l'enum `public.wine_region`, dans l'ordre, rejouées depuis les migrations. */
function sqlEnumValues(): string[] {
  const dir = resolve(__dirname, '../../../supabase/migrations');
  const values: string[] = [];
  for (const file of readdirSync(dir).sort()) {
    const sql = readFileSync(resolve(dir, file), 'utf8');
    const created = sql.match(/create type public\.wine_region as enum \(([^)]*)\)/);
    if (created) values.push(...[...created[1].matchAll(/'([^']+)'/g)].map((m) => m[1]));
    for (const [, value, before] of sql.matchAll(/alter type public\.wine_region add value if not exists '([^']+)' before '([^']+)'/g)) {
      if (!values.includes(value)) values.splice(values.indexOf(before), 0, value);
    }
  }
  return values;
}

describe('regions', () => {
  it("reprend exactement l'enum SQL wine_region, dans le même ordre", () => {
    expect(REGIONS).toEqual(sqlEnumValues());
  });

  it('a des codes ASCII sans espace, utilisables comme code d’indice PB-<CODE>', () => {
    for (const region of REGIONS) expect(region).toMatch(/^[A-Za-z]+$/);
  });

  it('référentiel : chaque entrée est dans une région de son pays, aucun vin espagnol en « Autre »', () => {
    const entries = [...REFERENTIEL_APPELLATIONS, ...REFERENTIEL_PRODUCERS, ...REFERENTIEL_WINES];
    const misplaced = entries.filter(
      (entry) => (REGION_INFO[entry.region].country ?? entry.country) !== entry.country || (entry.country === 'ES' && entry.region === 'Autre'),
    );
    expect(misplaced.map((entry) => entry.name)).toEqual([]);
  });

  it('donne libellé et couleur, avec repli pour un code inconnu', () => {
    expect(regionLabel('RiberaDelDuero')).toBe('Ribera del Duero');
    expect(regionLabel('Bourgogne', 'es')).toBe('Borgoña');
    expect(regionLabel('Inconnue')).toBe('Inconnue');
    expect(regionColor('Inconnue')).toBe(regionColor('Autre'));
  });
});
