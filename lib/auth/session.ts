import { jwtVerify } from 'jose';
import { usesSupabaseAuth, verifySupabaseToken } from '@/backend/src/auth/supabase-auth';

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
  const developmentSecret = 'prestige-bottles-dev-secret-change-me';
  const configured = process.env.AUTH_SECRET?.trim();
  if (process.env.NODE_ENV === 'production' &&
      (!configured || new TextEncoder().encode(configured).length < 32 || configured === developmentSecret)) {
    throw new Error('Production requires a unique AUTH_SECRET of at least 32 bytes.');
  }
  const secret = configured || developmentSecret;
  return new TextEncoder().encode(secret);
}

/**
 * Vérifie un token de session (signature HS256 + expiration) et retourne
 * l'utilisateur, ou null si le token est absent/invalide/expiré.
 */
export async function verifySessionToken(token: string | undefined | null): Promise<SessionUser | null> {
  if (!token) return null;
  if (usesSupabaseAuth()) return verifySupabaseToken(token);

  try {
    const { payload } = await jwtVerify(token, getSecretKey(), { algorithms: ['HS256'], requiredClaims: ['sub', 'email', 'iat', 'exp'] });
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
