import { databaseConfigured } from '../../database/supabase-admin';
import type { MarketSource } from '../market-source.interface';
import { LocalSnapshotSource } from './local-snapshot.source';
import { MemoryObservationsSource } from './memory-observations.source';
import { SupabaseObservationsSource } from './supabase-observations.source';

export { LocalSnapshotSource } from './local-snapshot.source';
export { MemoryObservationsSource } from './memory-observations.source';
export { SupabaseObservationsSource } from './supabase-observations.source';

/**
 * Sources actives du moteur de valorisation : le jeu local (vide hors tests)
 * et les ventes conclues ingérées par les connecteurs, lues en base quand
 * Supabase est configuré, sinon dans le stockage mémoire du processus (celui
 * des pages Marché). Même liste pour NestJS (`MarketModule`) et le backend
 * embarqué.
 */
export function createMarketSources(
  local: LocalSnapshotSource = new LocalSnapshotSource(),
  isConfigured: () => boolean = databaseConfigured,
): MarketSource[] {
  return isConfigured() ? [local, new SupabaseObservationsSource()] : [local, new MemoryObservationsSource()];
}
