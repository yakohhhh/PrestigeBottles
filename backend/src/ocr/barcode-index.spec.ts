import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryMarketStore } from '../market-data/memory-store';
import type { MarketStore } from '../market-data/store';
import { EMPTY_BARCODE_INDEX, StoreBarcodeIndex } from './barcode-index';

afterEach(() => vi.restoreAllMocks());

async function storeWithBarcode(code: string): Promise<MemoryMarketStore> {
  const store = MemoryMarketStore.withReferentiel();
  const pingus = (await store.loadWineIndex()).find((wine) => wine.slug === 'pingus')!;
  await store.updateWine(pingus.wineId, { barcodes: [code] });
  return store;
}

describe('index local des codes-barres (#209)', () => {
  it('retrouve un vin du référentiel par son code-barres (wines.metadata.barcodes)', async () => {
    const index = new StoreBarcodeIndex(() => null);
    expect(await index.lookup('3760093623957')).toBeNull();
    const store = await storeWithBarcode('3760093623957');
    const withStore = new StoreBarcodeIndex(() => store);
    expect(await withStore.lookup('3760093623957')).toEqual({ wineId: 'pingus', name: 'Pingus', producer: 'Dominio de Pingus' });
    expect(await withStore.lookup('0000000000000')).toBeNull();
  });

  it('retrouve un vin par son identifiant (slug)', async () => {
    const index = new StoreBarcodeIndex(() => MemoryMarketStore.withReferentiel());
    expect(await index.findWine('flor-de-pingus')).toMatchObject({ name: 'Flor de Pingus', producer: 'Dominio de Pingus' });
    expect(await index.findWine('inconnu')).toBeNull();
  });

  it('met l’index en cache dix minutes', async () => {
    const store = await storeWithBarcode('3760093623957');
    const load = vi.spyOn(store, 'loadWineIndex');
    let now = 0;
    const index = new StoreBarcodeIndex(() => store, () => now);
    await index.lookup('3760093623957');
    await index.lookup('3760093623957');
    expect(load).toHaveBeenCalledTimes(1);
    now = 10 * 60_000 + 1;
    await index.lookup('3760093623957');
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('ne met pas une panne en cache et n’empêche pas le scan', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const loadWineIndex = vi.fn().mockRejectedValueOnce(new Error('base indisponible')).mockResolvedValue([]);
    const index = new StoreBarcodeIndex(() => ({ loadWineIndex }) as unknown as MarketStore);
    expect(await index.lookup('3760093623957')).toBeNull();
    expect(await index.lookup('3760093623957')).toBeNull();
    expect(loadWineIndex).toHaveBeenCalledTimes(2);
  });

  it('index vide par défaut dans les tests', async () => {
    expect(await EMPTY_BARCODE_INDEX.lookup('3760093623957')).toBeNull();
    expect(await EMPTY_BARCODE_INDEX.findWine('pingus')).toBeNull();
  });
});
