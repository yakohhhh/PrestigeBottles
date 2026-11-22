import { describe, expect, it } from 'vitest';
import { agingMentionCompatible, agingMentionOf } from './aging-mention';
import { WineMatcher } from './matcher';
import { slugify } from './normalize';
import type { WineIndexEntry, WineSearchHit } from './store';

const entry = (name: string, extra: Partial<WineIndexEntry> = {}): WineIndexEntry => ({
  wineId: `id-${slugify(name)}`,
  name,
  slug: slugify(name),
  producerId: 'p-lopez-de-heredia',
  producerName: 'R. López de Heredia Viña Tondonia',
  lwin7: null,
  classification: null,
  aliases: [],
  vintages: [],
  ...extra,
});
const hit = (wine: WineIndexEntry, similarity: number): WineSearchHit => ({
  wineId: wine.wineId,
  wineName: wine.name,
  producerName: wine.producerName,
  similarity,
});

const granReserva = entry('López de Heredia Viña Tondonia Gran Reserva', {
  aliases: ['Viña Tondonia Gran Reserva'],
  agingMention: 'gran_reserva',
});
const reserva = entry('López de Heredia Viña Tondonia Reserva', { aliases: ['Viña Tondonia Reserva'], agingMention: 'reserva' });

describe('mention de vieillissement espagnole', () => {
  it('lit la mention du libellé, accents, casse et millésime ignorés', () => {
    expect(agingMentionOf('Viña Tondonia Reserva 2012')).toBe('reserva');
    expect(agingMentionOf('VIÑA TONDONIA GRAN RESERVA 2001')).toBe('gran_reserva');
    expect(agingMentionOf('Marqués de Murrieta Castillo Ygay Gran Reserva Especial')).toBe('gran_reserva');
    expect(agingMentionOf('Muga Crianza')).toBe('crianza');
    expect(agingMentionOf('Pesquera Roble')).toBe('roble');
    expect(agingMentionOf('Viña Tondonia')).toBeNull();
  });

  it('« Reserva Especial » (Vega Sicilia Único) n\'est pas la mention « Reserva »', () => {
    expect(agingMentionOf('Vega Sicilia Único Reserva Especial')).toBeNull();
    expect(agingMentionCompatible('Unico Reserva Especial', null)).toBe(true);
    expect(agingMentionCompatible('Vega Sicilia Unico Reserva', null)).toBe(false);
  });

  it('un libellé sans mention reste compatible, une mention différente ne l\'est pas', () => {
    expect(agingMentionCompatible('Viña Tondonia', 'gran_reserva')).toBe(true);
    expect(agingMentionCompatible('Viña Tondonia Reserva', 'gran_reserva')).toBe(false);
    expect(agingMentionCompatible('Viña Tondonia Gran Reserva', 'reserva')).toBe(false);
  });
});

describe('appariement discriminé par la mention (#196)', () => {
  it('une Reserva n\'est jamais appariée à la Gran Reserva, même très proche', async () => {
    const matcher = new WineMatcher([granReserva], async () => [hit(granReserva, 0.82)]);
    expect(await matcher.match({ wineName: 'Viña Tondonia Reserva 2012' })).toBeNull();
    expect(await matcher.match({ wineName: 'Lopez de Heredia Vina Tondonia Reserva', producer: 'Lopez de Heredia' })).toBeNull();
  });

  it('une Gran Reserva n\'est jamais appariée à la Reserva', async () => {
    const matcher = new WineMatcher([reserva], async () => [hit(reserva, 0.85)]);
    expect(await matcher.match({ wineName: 'Tondonia Gran Reserva 2001' })).toBeNull();
  });

  it('les deux cuvées connues : chaque libellé rejoint sa mention, sans ambiguïté', async () => {
    const both = [granReserva, reserva];
    const matcher = new WineMatcher(both, async () => [hit(granReserva, 0.8), hit(reserva, 0.79)]);
    expect(await matcher.match({ wineName: 'Tondonia Reserva 2012' })).toMatchObject({ wineId: reserva.wineId, method: 'trigram' });
    expect(await matcher.match({ wineName: 'Tondonia Gran Reserva 2001' })).toMatchObject({ wineId: granReserva.wineId, method: 'trigram' });
    expect(await matcher.match({ wineName: 'Viña Tondonia Gran Reserva 2001' })).toMatchObject({ wineId: granReserva.wineId, method: 'exact' });
  });

  it('sans mention déclarée, la mention du nom du vin candidat s\'applique', async () => {
    const legacy = entry('López de Heredia Viña Tondonia Gran Reserva');
    const matcher = new WineMatcher([legacy], async () => [hit(legacy, 0.82)]);
    expect(await matcher.match({ wineName: 'Viña Tondonia Reserva 2012' })).toBeNull();
  });
  it('lit les abréviations « Rva » et « Gr. Rva » (catalogues, maisons de ventes)', () => {
    expect(agingMentionOf('López de Heredia Viña Tondonia Rva 2012')).toBe('reserva');
    expect(agingMentionOf('La Rioja Alta 904 Gr. Rva 2010')).toBe('gran_reserva');
    expect(agingMentionOf('CVNE Imperial Gran Rva')).toBe('gran_reserva');
  });
});
