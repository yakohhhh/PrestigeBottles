import { Injectable } from '@nestjs/common';
import { ComparableQuery, ComparableSale, MarketSource } from '../market-source.interface';
import { loadSnapshotComparables } from './local-snapshot.data';

/** Normalisation tolérante : minuscules, sans accents ni ponctuation. */
export function normalizeWineName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Source "snapshot local" (#69) : cache d'ingestion embarqué, interrogé via la
 * même interface `MarketSource` que les futurs connecteurs temps réel.
 */
@Injectable()
export class LocalSnapshotSource implements MarketSource {
  readonly name = 'snapshot-local';

  private readonly sales: ComparableSale[] = process.env.NODE_ENV === 'test' ? loadSnapshotComparables() : [];

  async findComparables(query: ComparableQuery): Promise<ComparableSale[]> {
    const wanted = normalizeWineName(query.nom);
    if (!wanted) return [];

    return this.sales.filter((sale) => {
      const wine = normalizeWineName(sale.wine);
      const nameMatches = wine === wanted || wanted.includes(wine) || wine.includes(wanted);
      return nameMatches && sale.millesime === query.millesime;
    });
  }
}
