import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import { resolve } from 'path';
import { WINE_TYPE_CODES } from '../market-data/normalize';
import { eligibilityRejection, looksLikeSpirit, WINE_TYPES } from './eligibility';

/** Valeurs de l'enum `public.wine_type`, dans l'ordre, rejouées depuis les migrations. */
function sqlWineTypes(): string[] {
  const dir = resolve(__dirname, '../../../supabase/migrations');
  const values: string[] = [];
  for (const file of readdirSync(dir).sort()) {
    const sql = readFileSync(resolve(dir, file), 'utf8');
    const created = sql.match(/create type public\.wine_type as enum \(([^)]*)\)/);
    if (created) values.push(...[...created[1].matchAll(/'([^']+)'/g)].map((m) => m[1]));
    for (const [, value] of sql.matchAll(/alter type public\.wine_type add value if not exists '([^']+)';/g)) {
      if (!values.includes(value)) values.push(value);
    }
  }
  return values;
}

describe('périmètre vins et champagnes', () => {
  it("reprend exactement l'enum SQL wine_type, dans le même ordre, vin_mute compris (#198)", () => {
    expect(WINE_TYPES).toEqual(sqlWineTypes());
    expect(WINE_TYPE_CODES).toEqual(WINE_TYPES);
    expect(WINE_TYPES).toContain('vin_mute');
  });

  it('refuse les spiritueux espagnols : ron, orujo, pacharán, aguardiente, brandy de Jerez (#198)', () => {
    for (const label of ['Ron añejo', 'Ron Zacapa 23', 'Orujo de Galicia', 'Pacharán Zoco', 'Aguardiente de hierbas', 'Brandy de Jerez Cardenal Mendoza']) {
      expect(looksLikeSpirit(label), label).toBe(true);
    }
    expect(eligibilityRejection({ label: 'Ron añejo', priceEur75cl: 120 })).toBe('spiritueux');
  });

  it('garde les vins espagnols, Jerez compris (vin muté, pas spiritueux)', () => {
    for (const label of ['Tío Pepe Fino en Rama', 'Lustau Oloroso Jerez', 'Vega Sicilia Único Reserva Especial', 'Bodegas Muga Prado Enea', 'Château Margaux']) {
      expect(looksLikeSpirit(label), label).toBe(false);
    }
    expect(eligibilityRejection({ label: 'Lustau Oloroso Jerez', priceEur75cl: 55 })).toBeNull();
  });
});
