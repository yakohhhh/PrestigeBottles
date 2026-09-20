import { jwtVerify } from 'jose';

/** Cookie HttpOnly portant le JWT émis par le backend. */
export const SESSION_COOKIE = 'pb_session';
export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60; // aligné sur le TTL du JWT (7j)

export type UserRole = 'user' | 'admin';

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

function getSecretKey(): Uint8Array {
  // Doit correspondre au secret utilisé par le backend NestJS (backend/src/auth/constants.ts).
  const secret = process.env.AUTH_SECRET ?? 'prestige-bottles-dev-secret-change-me';
  return new TextEncoder().encode(secret);
}

/**
 * Vérifie un token de session (signature HS256 + expiration) et retourne
 * l'utilisateur, ou null si le token est absent/invalide/expiré.
 */
export async function verifySessionToken(token: string | undefined | null): Promise<SessionUser | null> {
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getSecretKey(), { algorithms: ['HS256'] });
    if (typeof payload.sub !== 'string' || typeof payload.email !== 'string') {
      return null;
    }
    return {
      id: payload.sub,
      email: payload.email,
      name: typeof payload.name === 'string' ? payload.name : '',
      role: payload.role === 'admin' ? 'admin' : 'user',
    };
  } catch {
    return null;
  }
}
