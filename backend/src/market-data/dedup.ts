import { createHash } from 'node:crypto';
import { isoDay, matchKey } from './normalize';
import type { ObservationInsert } from './store';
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

/** Valeur JSON aux clés triées (empreinte indépendante de l'ordre de construction des objets). */
function sortedKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortedKeys);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .filter((key) => (value as Record<string, unknown>)[key] !== undefined)
      .map((key) => [key, sortedKeys((value as Record<string, unknown>)[key])]),
  );
}

/**
 * Empreinte du contenu d'une observation prête à écrire, stockée dans
 * `raw.empreinte` : hors passage qui l'écrit (`sync_run_id`) et hors empreinte
 * elle-même. Deux observations de même clé et de même empreinte sont
 * identiques : la seconde n'est pas réécrite (resynchronisation sans écriture,
 * reprise d'un passage interrompu là où il s'est arrêté).
 */
export function observationFingerprint(row: ObservationInsert): string {
  const content: Record<string, unknown> = { ...row, raw: { ...row.raw } };
  delete content.sync_run_id;
  delete (content.raw as Record<string, unknown>).empreinte;
  return sha256Hex(JSON.stringify(sortedKeys(content))).slice(0, 32);
}
