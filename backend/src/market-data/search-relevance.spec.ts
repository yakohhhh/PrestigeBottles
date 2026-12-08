import { describe, expect, it } from 'vitest';
import { orderByRelevance, rankSearchHits, relevanceTier } from './search-relevance';

const hit = (wineId: string, wineName: string, similarity: number, aliases: string[] = []) => ({ wineId, wineName, similarity, aliases });

describe('pertinence de la recherche du Marché (#260)', () => {
  it('« chateau margaux » : Margaux d’abord, puis son second vin, puis les simples ressemblances', () => {
    // Ordre de search_wines tel que constaté : Latour, Yquem et Haut-Brion avant Margaux.
    const hits = [
      hit('latour', 'Château Latour', 0.52),
      hit('yquem', "Château d'Yquem", 0.41),
      hit('haut-brion', 'Château Haut-Brion', 0.4),
      hit('pavillon', 'Pavillon Rouge du Château Margaux', 0.45),
      hit('margaux', 'Château Margaux', 0.5),
    ];
    expect(rankSearchHits('Château  MARGAUX', hits)).toEqual(['margaux', 'pavillon', 'latour', 'yquem', 'haut-brion']);
  });

  it('un alias identique vaut le nom ; le nom qui commence par la recherche passe avant celui qui la contient', () => {
    expect(relevanceTier('drc', hit('a', 'Romanée-Conti', 0.1, ['DRC']))).toBe(0);
    expect(relevanceTier('vega sicilia', hit('b', 'Vega Sicilia Único', 0.6))).toBe(1);
    expect(relevanceTier('vega sicilia', hit('c', 'Alión de Vega Sicilia', 0.6))).toBe(2);
    expect(relevanceTier('margaux', hit('d', 'Château Malescot', 0.35))).toBe(3);
    // « margaux » dans « margauxx » n'est pas un mot entier.
    expect(relevanceTier('margaux', hit('e', 'Margauxx', 0.6))).toBe(3);
  });

  it('à rang et similarité égaux : le nom le plus court, puis l’ordre alphabétique', () => {
    const hits = [hit('long', 'Rioja Gran Reserva Especial', 0.5), hit('b', 'Rioja Reserva', 0.5), hit('a', 'Rioja Alta', 0.5)];
    expect(rankSearchHits('rioja', hits)).toEqual(['a', 'b', 'long']);
  });

  it('les millésimes d’un même vin gardent leur ordre (cote décroissante), les vins inconnus vont à la fin', () => {
    const rows = [
      { wine_id: 'latour', vintage: '2010' },
      { wine_id: 'margaux', vintage: '2015' },
      { wine_id: 'autre', vintage: '2000' },
      { wine_id: 'margaux', vintage: '2005' },
    ];
    expect(orderByRelevance(rows, ['margaux', 'latour'], (row) => row.wine_id).map((r) => `${r.wine_id} ${r.vintage}`)).toEqual([
      'margaux 2015',
      'margaux 2005',
      'latour 2010',
      'autre 2000',
    ]);
  });
});
