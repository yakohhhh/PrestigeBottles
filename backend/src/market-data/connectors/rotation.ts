import type { TrackedWine } from '../types';

/**
 * Sous-ensemble des vins suivis interrogé à cette synchronisation : fenêtre
 * glissante déterministe (décalée à chaque exécution) pour couvrir tout le
 * référentiel au fil des jours sans dépasser les quotas d'API.
 */
export function rotateTracked(wines: TrackedWine[], max: number, now: Date, intervalMinutes = 1440): TrackedWine[] {
  if (wines.length <= max) return wines;
  const slot = Math.floor(now.getTime() / (intervalMinutes * 60_000));
  const start = (slot * max) % wines.length;
  const out: TrackedWine[] = [];
  for (let i = 0; i < max; i += 1) out.push(wines[(start + i) % wines.length]);
  return out;
}
