import { describe, expect, it } from 'vitest';
import { dedupKey } from './dedup';
import { WineMatcher } from './matcher';
import {
  looksLikeFortifiedWine,
  lotQuantityFromTitle,
  matchKey,
  normalizeCountry,
  normalizeCurrency,
  parseFormat,
  parseVintage,
  parseVolumeMl,
  regionFromText,
  slugify,
  titleMatchConfidence,
  vintageFromTitle,
} from './normalize';
import type { WineIndexEntry } from './store';
import type { RawObservation } from './types';

const NOW = new Date('2026-10-18T12:00:00Z');

describe('normalisation des libellés', () => {
  it('rend les clés insensibles aux accents, abréviations et millésimes', () => {
    expect(matchKey('Château Lafite-Rothschild 2009')).toBe('chateau lafite rothschild');
    expect(matchKey('Ch. Lafite Rothschild')).toBe('chateau lafite rothschild');
    expect(matchKey('DRC La Tâche')).toBe('domaine de la romanee conti la tache');
    expect(slugify("Château d'Yquem 2015")).toBe('chateau-d-yquem-2015');
  });

  it('lit millésimes, formats, volumes et lots', () => {
    expect(parseVintage('2015', NOW)).toBe('2015');
    expect(parseVintage('n.v.', NOW)).toBe('NV');
    expect(parseVintage('2031', NOW)).toBeNull();
    expect(parseVintage('15', NOW)).toBeNull();
    expect(vintageFromTitle('Petrus 2010 Pomerol x1', NOW)).toBe('2010');
    expect(parseFormat('Magnum')).toBe('magnum');
    expect(parseFormat('150cl')).toBe('magnum');
    expect(parseFormat('1,5 L')).toBe('magnum');
    expect(parseFormat('Champagne demi-sec')).toBeNull();
    expect(parseVolumeMl('Tokaji 50cl')).toBe(500);
    expect(lotQuantityFromTitle('Château Margaux 2015 - 6 bouteilles')).toBe(6);
    expect(lotQuantityFromTitle('Margaux 2015 x 12')).toBe(12);
    expect(lotQuantityFromTitle('Margaux 2015 75cl')).toBe(1);
  });

  it('normalise devises, pays et régions', () => {
    expect(normalizeCurrency('gbp')).toBe('GBP');
    expect(normalizeCurrency('€')).toBe('EUR');
    expect(normalizeCurrency('euros')).toBeNull();
    expect(normalizeCountry('UK')).toBe('GB');
    expect(normalizeCountry('United States')).toBe('US');
    expect(regionFromText('Pauillac, Gironde')).toBe('Bordeaux');
    expect(regionFromText('Bouches-du-Rhône')).toBe('Provence');
    expect(regionFromText('Côte-Rôtie')).toBe('Rhone');
    expect(regionFromText('Mendoza')).toBe('Autre');
  });

  it('classe les vins espagnols par région, jamais en « Autre » (#197)', () => {
    expect(regionFromText('Rioja Alavesa')).toBe('Rioja');
    expect(regionFromText('D.O. Ribera del Duero')).toBe('RiberaDelDuero');
    expect(regionFromText('Ribera del Duero', 'ES')).toBe('RiberaDelDuero');
    // Région administrative et DO : la DO l'emporte (LWIN « Castilla y Leon » / « Toro »).
    expect(regionFromText('Castilla y Leon Toro', 'ES')).toBe('Toro');
    expect(regionFromText('Vino de la Tierra de Castilla y León')).toBe('CastillaYLeon');
    expect(regionFromText('Priorato')).toBe('Priorat');
    expect(regionFromText('Jerez-Xérès-Sherry')).toBe('Jerez');
    expect(regionFromText('Penedès')).toBe('Penedes');
    expect(regionFromText('Rueda', 'ES')).toBe('EspagneAutre');
    expect(regionFromText(null, 'ES')).toBe('EspagneAutre');
    // Le pays restreint les régions candidates.
    expect(regionFromText('Rioja', 'FR')).toBe('Autre');
    expect(regionFromText('Pauillac', 'ES')).toBe('EspagneAutre');
    expect(regionFromText('Barolo', 'IT')).toBe('Autre');
    expect(regionFromText('Pauillac', 'FR')).toBe('Bordeaux');
  });

  it('lit le vocabulaire espagnol : pays, formats, lots (#198)', () => {
    expect(normalizeCountry('España')).toBe('ES');
    expect(normalizeCountry('ESPAÑA')).toBe('ES');
    expect(normalizeCountry('Reino Unido')).toBe('GB');
    expect(normalizeCountry('Francia')).toBe('FR');
    expect(parseFormat('botella')).toBe('bouteille');
    expect(parseFormat('Botella 75 cl')).toBe('bouteille');
    expect(parseFormat('mágnum')).toBe('magnum');
    expect(parseFormat('Magnum')).toBe('magnum');
    expect(parseFormat('Doble mágnum')).toBe('double-magnum');
    expect(parseFormat('Media botella')).toBe('demi-bouteille');
    expect(lotQuantityFromTitle('Vega Sicilia Único 2011, 6 botellas')).toBe(6);
    expect(lotQuantityFromTitle('Pingus 2015 caja de 6')).toBe(6);
    expect(lotQuantityFromTitle('Lote de 3 botellas Viña Tondonia')).toBe(3);
    expect(lotQuantityFromTitle('Viña Tondonia Reserva 2010 botella')).toBe(1);
  });

  it('reconnaît les vins mutés : Jerez et ses styles, porto, madère (#198)', () => {
    expect(looksLikeFortifiedWine('Jerez-Xérès-Sherry')).toBe(true);
    expect(looksLikeFortifiedWine('Tío Pepe Fino en Rama')).toBe(true);
    expect(looksLikeFortifiedWine('Lustau Amontillado')).toBe(true);
    expect(looksLikeFortifiedWine('González Byass Palo Cortado')).toBe(true);
    expect(looksLikeFortifiedWine('Taylor’s Vintage Porto 2017')).toBe(true);
    expect(looksLikeFortifiedWine('Vega Sicilia Único')).toBe(false);
    expect(looksLikeFortifiedWine('Château Margaux')).toBe(false);
    // Vins tranquilles dont le nom contient « Porto » : jamais mutés.
    expect(looksLikeFortifiedWine('Domaine de Torraccia Corse Porto-Vecchio rouge')).toBe(false);
    expect(looksLikeFortifiedWine('Vin de Corse Porto Vecchio rosé')).toBe(false);
    expect(looksLikeFortifiedWine('Domaine Porto Carras Château Porto Carras')).toBe(false);
    expect(looksLikeFortifiedWine(null)).toBe(false);
  });

  it('mesure la correspondance entre un titre d\'annonce et un vin suivi', () => {
    expect(titleMatchConfidence('Château Margaux', 'CHATEAU MARGAUX 2015 1er GCC 75cl')).toBe(1);
    expect(titleMatchConfidence('Château Margaux', 'Pavillon Rouge du Château 2015')).toBe(0);
  });
});

describe('clé de déduplication', () => {
  const base: RawObservation = {
    wineName: 'Château Margaux',
    vintage: '2015',
    kind: 'enchere_frais_inclus',
    price: 900,
    currency: 'EUR',
    observedAt: '2026-09-01T10:00:00Z',
    venue: "Sotheby's",
    license: 'test',
  };

  it('utilise la référence externe quand elle existe', () => {
    expect(dedupKey('sothebys', { ...base, externalRef: 'L2603-77' })).toBe('sothebys:L2603-77');
  });

  it('est déterministe et sensible au contenu sinon', () => {
    const a = dedupKey('import-manuel', base);
    expect(a).toBe(dedupKey('import-manuel', { ...base, wineName: 'CHÂTEAU MARGAUX', observedAt: '2026-09-01T18:00:00Z' }));
    expect(a).not.toBe(dedupKey('import-manuel', { ...base, price: 901 }));
    expect(a).not.toBe(dedupKey('christies', base));
    expect(a).toMatch(/^import-manuel:h:[0-9a-f]{40}$/);
  });
});

describe('appariement au référentiel', () => {
  const entry = (name: string, producerName: string, extra: Partial<WineIndexEntry> = {}): WineIndexEntry => ({
    wineId: `id-${producerName}-${name}`,
    name,
    slug: slugify(name),
    producerId: `p-${producerName}`,
    producerName,
    lwin7: null,
    classification: null,
    aliases: [],
    vintages: [],
    ...extra,
  });
  const index = [
    entry('Château Margaux', 'Château Margaux', { lwin7: '1012316' }),
    entry('Domaine de la Romanée-Conti La Tâche', 'Domaine de la Romanée-Conti', { aliases: ['La Tâche'] }),
    entry('Clos des Mouches', 'Joseph Drouhin'),
    entry('Clos des Mouches', 'Domaine Chanson'),
  ];

  it('apparie par LWIN, nom exact, alias et producteur', async () => {
    const matcher = new WineMatcher(index, async () => []);
    const margaux = 'id-Château Margaux-Château Margaux';
    expect(await matcher.match({ wineName: 'X', lwin: '10123162015' })).toMatchObject({ wineId: margaux, method: 'lwin' });
    expect(await matcher.match({ wineName: 'CH. MARGAUX' })).toMatchObject({ wineId: margaux, confidence: 1 });
    expect(await matcher.match({ wineName: 'La Tache' })).toMatchObject({ method: 'exact' });
    // Deux « Clos des Mouches » : sans producteur, ambigu ; avec, départagé.
    expect(await matcher.match({ wineName: 'Clos des Mouches' })).toBeNull();
    expect(await matcher.match({ wineName: 'Clos des Mouches', producer: 'Drouhin' })).toMatchObject({ wineId: 'id-Joseph Drouhin-Clos des Mouches' });
    expect(await matcher.match({ wineName: 'Clos des Mouches', producer: 'Chanson' })).toMatchObject({ wineId: 'id-Domaine Chanson-Clos des Mouches' });
  });

  it('refuse un appariement approché sous le seuil ou ambigu', async () => {
    const weak = new WineMatcher(index, async () => [{ wineId: 'w1', wineName: 'Château Palmer', producerName: 'Château Palmer', similarity: 0.45 }]);
    expect(await weak.match({ wineName: 'Chateau Palmerr' })).toBeNull();
    const ambiguous = new WineMatcher(index, async () => [
      { wineId: 'w1', wineName: 'Château Pichon Baron', producerName: 'Château Pichon Baron', similarity: 0.71 },
      { wineId: 'w2', wineName: 'Château Pichon Comtesse', producerName: 'Château Pichon Comtesse', similarity: 0.69 },
    ]);
    expect(await ambiguous.match({ wineName: 'Pichon' })).toBeNull();
    const strong = new WineMatcher(index, async () => [{ wineId: 'w1', wineName: 'Château Palmer', producerName: 'Château Palmer', similarity: 0.82 }]);
    expect(await strong.match({ wineName: 'Chateau Palmerr' })).toMatchObject({ wineId: 'w1', method: 'trigram', confidence: 0.82 });
  });
});
