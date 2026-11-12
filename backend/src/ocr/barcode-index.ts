import type { MarketStore, WineIndexEntry } from '../market-data/store';
import type { BarcodeWine } from './scan-decision';

/**
 * Index local des codes-barres (#209), consulté AVANT Open Food Facts : les
 * codes déjà rattachés à un vin du référentiel (`wines.metadata.barcodes`,
 * renseignés par les sources à code-barres comme Open Prices) identifient la
 * bouteille sans appel réseau ni dépendance à une base communautaire.
 */
export interface LocalBarcodeIndex {
  lookup(code: string): Promise<BarcodeWine | null>;
  /** Vin connu par son identifiant (slug), pour la cote d'une cuvée choisie. */
  findWine(wineId: string): Promise<BarcodeWine | null>;
}

/** Aucun index (tests, stockage de marché désactivé). */
export const EMPTY_BARCODE_INDEX: LocalBarcodeIndex = {
  lookup: async () => null,
  findWine: async () => null,
};

const CACHE_TTL_MS = 10 * 60_000;

function toBarcodeWine(entry: WineIndexEntry): BarcodeWine {
  return { wineId: entry.slug, name: entry.name, producer: entry.producerName };
}

/**
 * Index tiré du stockage des données de marché (Supabase ou mémoire), mis en
 * cache 10 minutes. Une panne de lecture n'empêche pas le scan : l'index est
 * alors vide et Open Food Facts prend le relais.
 */
export class StoreBarcodeIndex implements LocalBarcodeIndex {
  private cache: { at: number; byCode: Map<string, BarcodeWine>; bySlug: Map<string, BarcodeWine> } | null = null;

  constructor(
    private readonly store: () => MarketStore | null,
    private readonly now: () => number = Date.now,
  ) {}

  async lookup(code: string): Promise<BarcodeWine | null> {
    return (await this.load()).byCode.get(code) ?? null;
  }

  async findWine(wineId: string): Promise<BarcodeWine | null> {
    return (await this.load()).bySlug.get(wineId) ?? null;
  }

  private async load() {
    if (this.cache && this.now() - this.cache.at < CACHE_TTL_MS) return this.cache;
    const byCode = new Map<string, BarcodeWine>();
    const bySlug = new Map<string, BarcodeWine>();
    const store = this.store();
    if (store) {
      try {
        for (const entry of await store.loadWineIndex()) {
          const wine = toBarcodeWine(entry);
          bySlug.set(wine.wineId, wine);
          for (const code of entry.barcodes ?? []) if (!byCode.has(code)) byCode.set(code, wine);
        }
      } catch (error) {
        // Pas de mise en cache d'une panne : nouvel essai au scan suivant.
        console.warn('⚠️ Index local des codes-barres indisponible :', error instanceof Error ? error.message : String(error));
        return { at: this.now(), byCode, bySlug };
      }
    }
    this.cache = { at: this.now(), byCode, bySlug };
    return this.cache;
  }
}
