import { databaseConfigured } from '../../database/supabase-admin';
import type { MarketSource } from '../market-source.interface';
import { LocalSnapshotSource } from './local-snapshot.source';
import { SupabaseObservationsSource } from './supabase-observations.source';

export { LocalSnapshotSource } from './local-snapshot.source';
export { SupabaseObservationsSource } from './supabase-observations.source';

/**
 * Sources actives du moteur de valorisation : le jeu local (vide hors tests)
 * et, quand Supabase est configuré, les ventes conclues ingérées. Même liste
 * pour NestJS (`MarketModule`) et le backend embarqué.
 */
export function createMarketSources(
  local: LocalSnapshotSource = new LocalSnapshotSource(),
  isConfigured: () => boolean = databaseConfigured,
): MarketSource[] {
  return isConfigured() ? [local, new SupabaseObservationsSource()] : [local];
}
