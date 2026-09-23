/**
 * Secret partagé avec le middleware Next (vérification jose côté frontend).
 * À surcharger impérativement en production via la variable AUTH_SECRET.
 */
const DEVELOPMENT_SECRET = 'prestige-bottles-dev-secret-change-me';

export function getAuthSecret(): string {
  const configured = process.env.AUTH_SECRET?.trim();
  if (process.env.NODE_ENV === 'production') {
    if (!configured || Buffer.byteLength(configured, 'utf8') < 32 || configured === DEVELOPMENT_SECRET) {
      throw new Error('Production requires a unique AUTH_SECRET of at least 32 bytes.');
    }
    return configured;
  }
  return configured || DEVELOPMENT_SECRET;
}

export const AUTH_SECRET = getAuthSecret();
export const TOKEN_TTL = '7d';

/**
 * Identifiant stable du compte démo (hors production uniquement) : la cave
 * de démonstration seedée lui appartient.
 */
export const DEV_DEMO_USER_ID = 'dev-demo-user';

export type UserRole = 'user' | 'admin';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}
