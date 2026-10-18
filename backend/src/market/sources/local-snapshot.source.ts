import { Injectable } from '@nestjs/common';
import { ComparableQuery, ComparableSale, MarketSource } from '../market-source.interface';
import { normalizeWineName } from '../wine-name';
import { loadSnapshotComparables } from './local-snapshot.data';

/** Réexport historique : la normalisation vit désormais dans `market/wine-name.ts`. */
export { normalizeWineName };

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
