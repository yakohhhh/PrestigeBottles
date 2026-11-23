import { describe, expect, it } from 'vitest';
import { normalizeWineName, wineNameTokens } from '../market/wine-name';
import { chooseEngineWine, ENGINE_SEARCH_LIMIT, type EngineWineCandidate } from './matcher';
import { MemoryMarketStore } from './memory-store';
import { REFERENTIEL_WINES } from './referentiel.data';

/** Résultats de `search_wines` (équivalent mémoire) enrichis des alias, comme les sources du moteur. */
async function hitsFor(store: MemoryMarketStore, name: string): Promise<EngineWineCandidate[]> {
  const hits = await store.searchWines(normalizeWineName(name), ENGINE_SEARCH_LIMIT);
  return hits.map((hit) => ({ ...hit, aliases: store.wines.find((wine) => wine.wineId === hit.wineId)?.aliases ?? [] }));
}

async function choose(store: MemoryMarketStore, name: string) {
  return chooseEngineWine(name, await hitsFor(store, name));
}

/**
 * Couples réels du référentiel où le nom d'un vin contient tous les mots d'un
 * autre (Flor de Pingus ⊃ Pingus, Único Reserva Especial ⊃ Único, Cristal
 * Rosé ⊃ Cristal, Dom Pérignon P2 ⊃ Dom Pérignon…) : les vins voisins.
 */
const NEIGHBOURS = REFERENTIEL_WINES.flatMap((longer) =>
  REFERENTIEL_WINES.filter((shorter) => {
    if (shorter === longer) return false;
    const big = new Set(wineNameTokens(longer.name));
    const small = wineNameTokens(shorter.name);
    return small.length < big.size && small.every((token) => big.has(token));
  }).map((shorter) => [longer.name, shorter.name] as const),
);

describe('chooseEngineWine (appariement unique bouteille → référentiel)', () => {
  const store = MemoryMarketStore.withReferentiel();

  it('le référentiel contient bien les vins voisins du ticket #220', () => {
    const pairs = NEIGHBOURS.map(([longer, shorter]) => `${longer} ⊃ ${shorter}`);
    expect(pairs).toEqual(
      expect.arrayContaining([
        'Flor de Pingus ⊃ Pingus',
        'Vega Sicilia Único Reserva Especial ⊃ Vega Sicilia Único',
        'Louis Roederer Cristal Rosé ⊃ Louis Roederer Cristal',
        'Dom Pérignon P2 ⊃ Dom Pérignon',
        'Dom Pérignon Rosé ⊃ Dom Pérignon',
      ]),
    );
  });

  it.each(REFERENTIEL_WINES.map((wine) => [wine.name]))('« %s » : son propre nom le désigne exactement', async (name) => {
    const choice = await choose(store, name);
    expect(choice).toMatchObject({ method: 'exact', confidence: 1 });
    expect(choice?.hit.wineName).toBe(name);
  });

  it.each(REFERENTIEL_WINES.flatMap((wine) => wine.aliases.map((alias) => [alias, wine.name])))(
    'alias « %s » : « %s » ou rien (jamais un autre vin)',
    async (alias, owner) => {
      const choice = await choose(store, alias);
      if (choice) expect(choice.hit.wineName).toBe(owner);
    },
  );

  it.each(NEIGHBOURS)('« %s » absent du référentiel : jamais rapproché de « %s »', async (longer, shorter) => {
    const partial = MemoryMarketStore.withReferentiel();
    partial.wines = partial.wines.filter((wine) => wine.name !== longer);
    const choice = await choose(partial, longer);
    expect(choice?.hit.wineName).not.toBe(shorter);
  });

  it.each(NEIGHBOURS)('« %s » et « %s » restent distincts quand les deux sont connus', async (longer, shorter) => {
    expect((await choose(store, longer))?.hit.wineName).toBe(longer);
    expect((await choose(store, shorter))?.hit.wineName).toBe(shorter);
  });

  it.each([
    ['Flor de Pingus', 'Flor de Pingus', 'exact'],
    ['Pingus', 'Pingus', 'exact'],
    ['Dominio de Pingus Flor de Pingus', 'Flor de Pingus', 'alias'],
    ['Vega Sicilia Unico Reserva Especial', 'Vega Sicilia Único Reserva Especial', 'exact'],
    ['Unico Reserva Especial', 'Vega Sicilia Único Reserva Especial', 'alias'],
    ['Vega Sicilia Unico', 'Vega Sicilia Único', 'exact'],
    ['Louis Roederer Cristal Rose', 'Louis Roederer Cristal Rosé', 'exact'],
    ['Cristal Rosé', 'Louis Roederer Cristal Rosé', 'alias'],
    ['La Rioja Alta 904', 'La Rioja Alta Gran Reserva 904', 'alias'],
    ['La Rioja Alta 890', 'La Rioja Alta Gran Reserva 890', 'alias'],
    ['Dom Perignon P2', 'Dom Pérignon P2', 'exact'],
    ['Valbuena 5', 'Vega Sicilia Valbuena 5º', 'alias'],
  ] as const)('« %s » → « %s » (%s, sûr)', async (typed, expected, method) => {
    expect(await choose(store, typed)).toMatchObject({ hit: { wineName: expected }, method, confidence: 1 });
  });

  it.each([
    // Alias partagés par deux vins (Cristal / Cristal Rosé, Único / Único Reserva Especial) : ambigus.
    ['Cristal'],
    ['Roederer Cristal'],
    ['Unico'],
    ['Dominio de Pingus'],
    ['Vega Sicilia'],
    ['La Rioja Alta'],
  ])('« %s » : ambigu, aucun vin (aucune cote, aucun marché)', async (typed) => {
    expect(await choose(store, typed)).toBeNull();
  });

  it('similarité approchée : retenue « à confirmer » (trigram), jamais présentée comme sûre', async () => {
    const choice = await choose(store, 'Roederer Cristal Rose');
    expect(choice).toMatchObject({ hit: { wineName: 'Louis Roederer Cristal Rosé' }, method: 'trigram' });
    expect(choice!.confidence).toBeLessThan(1);
  });

  it('faute de frappe : rapprochement approché à confirmer ; mot inexpliqué : refusé', async () => {
    expect(await choose(store, 'Chateau Margau')).toMatchObject({ hit: { wineName: 'Château Margaux' }, method: 'trigram' });
    const withoutMission = MemoryMarketStore.withReferentiel();
    withoutMission.wines = withoutMission.wines.filter((wine) => wine.name !== 'Château La Mission Haut-Brion');
    expect(await choose(withoutMission, 'Château La Mission Haut-Brion')).toBeNull();
  });

  it('refuse une similarité approchée séparée par un mot de variante ou masquant un nom plus long', () => {
    const hits: EngineWineCandidate[] = [
      { wineId: 'pingus', wineName: 'Pingus', producerName: 'Dominio de Pingus', similarity: 0.7 },
    ];
    // « Flor » en plus : jamais Pingus, même très similaire.
    expect(chooseEngineWine('Pingus Flor', hits)).toBeNull();
    const withLonger: EngineWineCandidate[] = [
      { wineId: 'unico', wineName: 'Vega Sicilia Único', producerName: 'Vega Sicilia', similarity: 0.9 },
      { wineId: 're', wineName: 'Vega Sicilia Único Reserva', producerName: 'Vega Sicilia', similarity: 0.6 },
    ];
    expect(chooseEngineWine('Vega Sicilia Unico Reserva 2009 caisse bois', withLonger)).toBeNull();
    // Marge insuffisante avec le second vin : ambigu.
    expect(
      chooseEngineWine('Chateau Pichon', [
        { wineId: 'a', wineName: 'Château Pichon Baron', producerName: 'Pichon Baron', similarity: 0.7 },
        { wineId: 'b', wineName: 'Château Pichon Comtesse', producerName: 'Pichon Comtesse', similarity: 0.68 },
      ]),
    ).toBeNull();
    expect(chooseEngineWine('  ', hits)).toBeNull();
  });
});
