import { HttpException } from '@nestjs/common';
import { rateLimitKey } from '@/backend/src/common/client-key';

/** Demandes de lien acceptées par heure pour une adresse depuis un même client (#24, #63). */
export const RESET_REQUESTS_PER_CLIENT = 3;
/** Plafond par adresse pour les clients inconnus, tous confondus : borne l'envoi de liens vers une même boîte. */
export const RESET_REQUESTS_PER_ADDRESS = 10;
/** Entrées suivies au plus ; au-delà, les moins récentes sont oubliées pour borner la mémoire. */
export const RESET_TRACKED_LIMIT = 10_000;
const WINDOW_MS = 60 * 60 * 1000;

const holder = globalThis as typeof globalThis & { __pbResetRequests?: Map<string, number[]> };
const requests: Map<string, number[]> = holder.__pbResetRequests ??= new Map<string, number[]>();

function recent(key: string, now: number): number[] {
  return (requests.get(key) ?? []).filter((time) => now - time < WINDOW_MS);
}

function tooMany(times: number[], now: number): never {
  throw new HttpException({
    statusCode: 429,
    message: 'Trop de demandes de réinitialisation. Réessayez plus tard.',
    retryAfter: Math.ceil((times[0] + WINDOW_MS - now) / 1000),
  }, 429);
}

/** Réinsère l'entrée : l'ordre d'insertion de la Map suit la dernière demande. */
function record(key: string, times: number[]): void {
  requests.delete(key);
  requests.set(key, times);
}

function prune(now: number): void {
  if (requests.size <= RESET_TRACKED_LIMIT) return;
  for (const [entry, times] of requests) if (times.every((time) => now - time >= WINDOW_MS)) requests.delete(entry);
  // Sous une attaque très distribuée, les entrées les moins récentes cèdent la
  // place ; on descend sous la limite pour ne pas reparcourir la Map à chaque demande.
  const target = Math.floor(RESET_TRACKED_LIMIT * 0.9);
  for (const entry of requests.keys()) {
    if (requests.size <= target) break;
    requests.delete(entry);
  }
}

export interface ResetRequestOptions {
  /** Le client s'est déjà connecté à ce compte (voir LoginLockout.isKnownClient). */
  knownClient?: boolean;
  now?: number;
}

/**
 * Limite les demandes de lien de réinitialisation, en plus de la limite par IP :
 *
 * - par couple adresse + client : RESET_REQUESTS_PER_CLIENT par heure ;
 * - par adresse, pour les clients inconnus : RESET_REQUESTS_PER_ADDRESS par
 *   heure, tous confondus, pour qu'on ne puisse pas inonder une boîte.
 *
 * Contrepartie du plafond par adresse : un tiers qui dispose de plusieurs IP peut
 * l'épuiser pendant une heure. Un client qui s'est déjà connecté à ce compte n'y
 * est pas soumis : le titulaire garde l'accès depuis ses appareils habituels.
 * La réponse est la même que le compte existe ou non. État en mémoire, propre
 * au processus.
 */
export function limitResetRequest(email: string, ip: string, { knownClient = false, now = Date.now() }: ResetRequestOptions = {}): void {
  const address = email.trim().toLowerCase();
  const addressKey = `address:${address}`;
  const clientKey = `client:${address}|${rateLimitKey(ip)}`;
  const forClient = recent(clientKey, now);
  if (forClient.length >= RESET_REQUESTS_PER_CLIENT) tooMany(forClient, now);
  const forAddress = recent(addressKey, now);
  if (!knownClient && forAddress.length >= RESET_REQUESTS_PER_ADDRESS) tooMany(forAddress, now);
  record(clientKey, [...forClient, now]);
  record(addressKey, [...forAddress, now]);
  prune(now);
}
