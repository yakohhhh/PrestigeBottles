import { describe, expect, it } from 'vitest';
import { parseCsv } from './csv';
import { parseDecimal, parseTemplateCsv, parseTemplateJson, TEMPLATE_COLUMNS } from './import-template';

const NOW = new Date('2026-10-18T12:00:00Z');
const HEADER = TEMPLATE_COLUMNS.join(',');

function line(values: Partial<Record<(typeof TEMPLATE_COLUMNS)[number], string>>): string {
  return TEMPLATE_COLUMNS.map((column) => {
    const value = values[column] ?? '';
    return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
  }).join(',');
}

describe('lecteur CSV', () => {
  it('gère guillemets, retours à la ligne, BOM, commentaires et point-virgule', () => {
    const table = parseCsv('﻿# commentaire\r\nnom;prix\r\n"Château ""X""";12,5\r\n"Ligne\nmulti";3\r\n\r\n');
    expect(table.headers).toEqual(['nom', 'prix']);
    expect(table.rows).toEqual([
      // Numéro de ligne du fichier : commentaire et en-tête comptent (#259).
      { line: 3, values: { nom: 'Château "X"', prix: '12,5' } },
      { line: 4, values: { nom: 'Ligne\nmulti', prix: '3' } },
    ]);
  });

  it('lit les nombres au format français ou anglais', () => {
    expect(parseDecimal('1 234,50')).toBe(1234.5);
    expect(parseDecimal('1,234.50')).toBe(1234.5);
    expect(parseDecimal('12 €')).toBe(12);
    expect(parseDecimal('abc')).toBeNaN();
  });
});

describe('gabarit d\'import', () => {
  const valid = {
    wine_name: 'Château Margaux',
    producer: 'Château Margaux',
    vintage: '2015',
    kind: 'enchere_frais_inclus',
    price: '1 950,00',
    currency: 'eur',
    format: 'Magnum',
    observed_at: '2026-06-12',
    venue: "Sotheby's",
    lot_number: '77',
    url: 'https://example.com/lot/77',
    license: 'Contrat de licence n° 2026-01',
  };

  it('convertit une ligne valide en observation brute', () => {
    const result = parseTemplateCsv([HEADER, line(valid)].join('\n'), { now: NOW });
    expect(result.errors).toEqual([]);
    expect(result.observations[0]).toMatchObject({
      wineName: 'Château Margaux',
      vintage: '2015',
      kind: 'enchere_frais_inclus',
      price: 1950,
      currency: 'EUR',
      format: 'magnum',
      lotQuantity: 1,
      observedAt: '2026-06-12T00:00:00.000Z',
      line: 2,
    });
  });

  it('signale chaque ligne invalide avec son numéro et son motif', () => {
    const csv = [
      HEADER,
      line(valid),
      line({ ...valid, vintage: '15' }),
      line({ ...valid, kind: 'estimation' }),
      line({ ...valid, price: '-3' }),
      line({ ...valid, url: 'http://insecure.example' }),
      line({ ...valid, license: '' }),
      line({ ...valid, observed_at: '2027-01-01' }),
      line({ ...valid, format: 'tonneau' }),
    ].join('\n');
    const result = parseTemplateCsv(csv, { now: NOW });
    expect(result.total).toBe(8);
    expect(result.observations).toHaveLength(1);
    // En-tête = ligne 1 : la première ligne invalide est la 3e du fichier.
    expect(result.errors.map((e) => e.line)).toEqual([3, 4, 5, 6, 7, 8, 9]);
    expect(result.errors[0].reason).toMatch(/vintage/);
    expect(result.errors[1].reason).toMatch(/kind inconnu/);
    expect(result.errors[3].reason).toMatch(/https/);
    expect(result.errors[4].reason).toMatch(/license/);
    expect(result.errors[5].reason).toMatch(/futur/);
  });

  it('refuse une nature non produite par la source', () => {
    const result = parseTemplateCsv([HEADER, line({ ...valid, kind: 'prix_marchand' })].join('\n'), {
      now: NOW,
      allowedKinds: ['enchere_frais_inclus', 'enchere_marteau'],
    });
    expect(result.errors[0]).toEqual({ line: 2, reason: 'kind « prix_marchand » non autorisé pour cette source' });
  });

  it('exige les colonnes obligatoires', () => {
    const result = parseTemplateCsv('wine_name,price\nX,100', { now: NOW });
    expect(result.errors[0].line).toBe(0);
    expect(result.errors[0].reason).toMatch(/vintage, kind, observed_at, license/);
  });

  it('accepte un tableau JSON ou { rows } et numérote les éléments', () => {
    const rows = [
      { ...valid, price: 1950, includes_buyer_premium: true, buyer_premium_pct: 25 },
      { ...valid, buyer_premium_pct: 80 },
      'pas un objet',
    ];
    const direct = parseTemplateJson(JSON.stringify(rows), { now: NOW });
    const wrapped = parseTemplateJson(JSON.stringify({ rows }), { now: NOW });
    expect(direct).toEqual(wrapped);
    expect(direct.observations[0]).toMatchObject({ includesBuyerPremium: true, buyerPremiumPct: 25 });
    expect(direct.errors).toEqual([
      { line: 2, reason: 'buyer_premium_pct doit être compris entre 0 et 60' },
      { line: 3, reason: expect.stringMatching(/wine_name/) },
    ]);
    expect(parseTemplateJson('{oops', { now: NOW }).errors[0].reason).toBe('JSON invalide');
  });

  it('commission TTC par défaut, ramenée TTC quand elle est publiée HT avec sa TVA (#198)', () => {
    const auction = { ...valid, kind: 'enchere_marteau', price: '1000' };
    const result = parseTemplateJson(
      JSON.stringify([
        { ...auction, buyer_premium_pct: 20 },
        { ...auction, buyer_premium_pct: 20, buyer_premium_vat_pct: 21 },
        { ...auction, buyer_premium_vat_pct: 21 },
        { ...auction, buyer_premium_pct: 20, buyer_premium_vat_pct: 45 },
        { ...auction, buyer_premium_pct: 55, buyer_premium_vat_pct: 21 },
      ]),
      { now: NOW },
    );
    expect(result.observations.map((o) => o.buyerPremiumPct)).toEqual([20, 24.2]);
    expect(result.errors).toEqual([
      { line: 3, reason: 'buyer_premium_vat_pct exige buyer_premium_pct' },
      { line: 4, reason: 'buyer_premium_vat_pct doit être compris entre 0 et 30' },
      { line: 5, reason: 'buyer_premium_pct doit être compris entre 0 et 60' },
    ]);
  });
});
