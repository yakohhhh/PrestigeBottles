import { BadRequestException, ConflictException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  accentInsensitivePattern,
  anyColumnMatches,
  fetchAll,
  fetchPage,
  foldText,
  isUuid,
  MAX_ROWS_PER_REQUEST,
  toIso,
  unwrap,
} from './postgrest';

afterEach(() => vi.restoreAllMocks());

describe('accentInsensitivePattern', () => {
  const matches = (needle: string, text: string) => new RegExp(accentInsensitivePattern(needle)!, 'i').test(text);

  it('trouve un libellé accentué depuis une saisie sans accents (et inversement)', () => {
    expect(matches('chateau', 'Château Margaux')).toBe(true);
    expect(matches('CÔTE ROTIE', 'Côte-Rôtie La Turque')).toBe(true);
    expect(matches("d'yquem", 'Château d’Yquem')).toBe(true);
    expect(matches('petrus', 'Château Latour')).toBe(false);
  });

  it('neutralise métacaractères et syntaxe de filtre PostgREST', () => {
    const pattern = accentInsensitivePattern('a.*b),or=(x"y\\z')!;
    expect(pattern).not.toMatch(/[.*),=("\\]/);
    expect(accentInsensitivePattern('%%%')).toBeNull();
    expect(accentInsensitivePattern('   ')).toBeNull();
  });

  it('forme un filtre or() entre guillemets', () => {
    expect(anyColumnMatches(['nom', 'appellation'], 'x')).toBe('nom.imatch."x",appellation.imatch."x"');
  });
});

describe('outils PostgREST', () => {
  it('normalise texte, UUID et horodatages', () => {
    expect(foldText('Côte-Rôtie')).toBe('cote-rotie');
    expect(isUuid('7d0f3b9a-2c4e-4f61-9a8b-1c2d3e4f5a6b')).toBe(true);
    expect(isUuid('dev-demo-user')).toBe(false);
    expect(toIso('2026-10-18T08:00:00.123456+00:00')).toBe('2026-10-18T08:00:00.123Z');
  });

  it('traduit les erreurs SQL en statuts HTTP sans exposer le détail', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => unwrap({ data: null, error: { code: '23505', message: 'dup' } }, 'test')).toThrow(ConflictException);
    expect(() => unwrap({ data: null, error: { code: '23514', message: 'check' } }, 'test')).toThrow(BadRequestException);
    expect(() => unwrap({ data: null, error: { code: 'XX000', message: 'secret SQL' } }, 'test')).toThrow('Erreur base de données (test)');
    expect(unwrap({ data: [1], error: null }, 'test')).toEqual([1]);
  });

  it('lit toutes les lignes au-delà de la limite max-rows', async () => {
    const calls: [number, number][] = [];
    const rows = await fetchAll<number>(async (from, to) => {
      calls.push([from, to]);
      const size = from === 0 ? MAX_ROWS_PER_REQUEST : 3;
      return { data: Array.from({ length: size }, (_, i) => from + i), error: null };
    }, 'test');
    expect(rows).toHaveLength(MAX_ROWS_PER_REQUEST + 3);
    expect(calls).toEqual([[0, 999], [1000, 1999]]);
  });

  it('renvoie le total exact avec la page, ou un comptage seul au-delà de la fin', async () => {
    expect(await fetchPage(async () => ({ data: ['a'], error: null, count: 7 }), async () => ({ data: null, error: null }), 'test'))
      .toEqual({ rows: ['a'], total: 7 });
    expect(await fetchPage(
      async () => ({ data: null, error: { code: 'PGRST103', message: 'range' } }),
      async () => ({ data: null, error: null, count: 7 }),
      'test',
    )).toEqual({ rows: [], total: 7 });
  });
});
