import { HttpException } from '@nestjs/common';
import { rateLimitKey } from '@/backend/src/common/client-key';

/** Demandes de lien acceptées par heure pour une adresse depuis un même client (#24, #63). */
export const RESET_REQUESTS_PER_CLIENT = 3;
/** Plafond par adresse, tous clients confondus : borne l'envoi de liens vers une même boîte. */
export const RESET_REQUESTS_PER_ADDRESS = 10;
const WINDOW_MS = 60 * 60 * 1000;
const MAX_TRACKED = 10_000;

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

/**
 * Limite les demandes de lien de réinitialisation, en plus de la limite par IP.
 * Le quota principal porte sur le couple adresse + client : un tiers ne peut
 * pas épuiser celui du titulaire depuis ses propres IP. Un plafond plus haut par
 * adresse évite d'inonder une boîte. La réponse est la même que le compte
 * existe ou non. État en mémoire, propre au processus.
 */
export function limitResetRequest(email: string, ip: string, now = Date.now()): void {
  const address = email.trim().toLowerCase();
  const clientKey = `${address}|${rateLimitKey(ip)}`;
  const forClient = recent(clientKey, now);
  if (forClient.length >= RESET_REQUESTS_PER_CLIENT) tooMany(forClient, now);
  const forAddress = recent(address, now);
  if (forAddress.length >= RESET_REQUESTS_PER_ADDRESS) tooMany(forAddress, now);
  requests.set(clientKey, [...forClient, now]);
  requests.set(address, [...forAddress, now]);
  if (requests.size > MAX_TRACKED) {
    for (const [entry, times] of requests) if (times.every((time) => now - time >= WINDOW_MS)) requests.delete(entry);
  }
}
