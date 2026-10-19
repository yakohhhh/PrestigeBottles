import { createHash } from 'node:crypto';
import { isoDay, matchKey } from './normalize';
import type { RawObservation } from './types';

/**
 * Clé de déduplication déterministe (`market_observations.dedup_key`) :
 * - `source:référence` quand la source fournit une référence stable (lot,
 *   identifiant d'annonce, transaction) ;
 * - sinon `source:sha256(tuple normalisé)` : vin, millésime, nature, prix,
 *   devise, jour, lieu, lot, format. Réimporter le même fichier ne crée donc
 *   jamais de doublon.
 */
export function dedupKey(sourceId: string, observation: RawObservation): string {
  const ref = observation.externalRef?.trim();
  if (ref) return `${sourceId}:${ref.slice(0, 200)}`;
  const tuple = [
    matchKey(observation.producer ? `${observation.producer} ${observation.wineName}` : observation.wineName),
    observation.vintage ?? '',
    observation.kind,
    Number.isFinite(observation.price) ? observation.price.toFixed(2) : '',
    (observation.currency ?? '').toUpperCase(),
    isoDay(observation.observedAt) ?? '',
    matchKey(observation.venue ?? ''),
    (observation.lotNumber ?? '').trim().toLowerCase(),
    observation.format ?? '',
    String(observation.volumeMl ?? ''),
  ];
  const digest = createHash('sha256').update(JSON.stringify(tuple)).digest('hex').slice(0, 40);
  return `${sourceId}:h:${digest}`;
}

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}
