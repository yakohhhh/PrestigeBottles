/**
 * Secret partagé avec le middleware Next (vérification jose côté frontend).
 * À surcharger impérativement en production via la variable AUTH_SECRET.
 */
export const AUTH_SECRET = process.env.AUTH_SECRET ?? 'prestige-bottles-dev-secret-change-me';
export const TOKEN_TTL = '7d';

export type UserRole = 'user' | 'admin';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}
