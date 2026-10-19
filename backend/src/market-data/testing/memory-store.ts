/**
 * Les tests utilisent le stockage en mémoire réel (`../memory-store`), le
 * même que celui du mode « Supabase non configuré » : aucun accès réseau.
 */
export { MemoryMarketStore } from '../memory-store';
export type { MemoryObservation, MemoryRun, MemoryWine } from '../memory-store';
