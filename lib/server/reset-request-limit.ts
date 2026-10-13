import { HttpException } from '@nestjs/common';

/** Demandes de lien de réinitialisation acceptées par adresse et par heure (#24, #63). */
export const RESET_REQUESTS_PER_HOUR = 3;
const WINDOW_MS = 60 * 60 * 1000;
const MAX_TRACKED = 10_000;

const holder = globalThis as typeof globalThis & { __pbResetRequests?: Map<string, number[]> };
const requests = holder.__pbResetRequests ??= new Map();

/**
 * Limite par adresse email, en plus de la limite par IP : sans elle, une boîte
 * pourrait être inondée de liens depuis de nombreuses IP. La réponse est la
 * même que le compte existe ou non. État en mémoire, propre au processus.
 */
export function limitResetRequest(email: string, now = Date.now()): void {
  const key = email.trim().toLowerCase();
  const recent = (requests.get(key) ?? []).filter((time) => now - time < WINDOW_MS);
  if (recent.length >= RESET_REQUESTS_PER_HOUR) {
    throw new HttpException({
      statusCode: 429,
      message: 'Trop de demandes pour cette adresse. Réessayez plus tard.',
      retryAfter: Math.ceil((recent[0] + WINDOW_MS - now) / 1000),
    }, 429);
  }
  recent.push(now);
  requests.set(key, recent);
  if (requests.size > MAX_TRACKED) {
    for (const [entry, times] of requests) if (times.every((time) => now - time >= WINDOW_MS)) requests.delete(entry);
  }
}
