// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';

const startMarketAutoSync = vi.hoisted(() => vi.fn(() => true));
vi.mock('@/backend/src/market-data/auto-sync', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/backend/src/market-data/auto-sync')>()),
  startMarketAutoSync,
}));

afterEach(() => {
  delete (globalThis as { __pbEmbeddedBackend?: unknown }).__pbEmbeddedBackend;
});

/** Démarrage à froid en mode mémoire (#193) : la synchronisation n'attend plus un appel /market. */
describe('backend embarqué : première synchronisation de marché', () => {
  it('est programmée dès la construction du backend, une seule fois par instance', async () => {
    const { getEmbeddedBackend } = await import('@/lib/server/embedded-backend');
    const { getMarketDataServices } = await import('@/backend/src/market-data/create-services');
    const backend = getEmbeddedBackend();
    expect(startMarketAutoSync).toHaveBeenCalledTimes(1);
    expect(startMarketAutoSync).toHaveBeenCalledWith(getMarketDataServices(), { origin: 'next' });
    expect(getEmbeddedBackend()).toBe(backend);
    expect(startMarketAutoSync).toHaveBeenCalledTimes(1);
  });
});
