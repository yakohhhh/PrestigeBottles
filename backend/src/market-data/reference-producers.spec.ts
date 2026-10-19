import { describe, expect, it } from 'vitest';
import { MemoryMarketStore } from './memory-store';
import { WineMatcher } from './matcher';
import { ReferenceWriter } from './reference';

describe('ReferenceWriter.upsertProducers', () => {
  it('rattache « Veuve Clicquot » (Wikidata) au producteur « Veuve Clicquot Ponsardin » du référentiel', async () => {
    const store = new MemoryMarketStore();
    await store.insertProducers([{ name: 'Veuve Clicquot Ponsardin', slug: 'veuve-clicquot-ponsardin', kind: 'maison_champagne', region: 'Champagne', country: 'FR' }]);
    const writer = new ReferenceWriter(store, new WineMatcher([], async () => []));

    await writer.upsertProducers([{ name: 'Veuve Clicquot', wikidataId: 'Q1131532', country: 'FR', region: 'Champagne' }], true);

    const producers = await store.loadProducers();
    expect(producers).toHaveLength(1);
    expect(producers[0]).toMatchObject({ name: 'Veuve Clicquot Ponsardin', wikidataId: 'Q1131532' });
  });
});
