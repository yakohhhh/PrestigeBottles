import { DbProvider, defaultDb, unwrap } from './postgrest';

/**
 * Nombre de comptes : une ligne `public.profiles` par utilisateur
 * `auth.users` (créée par le déclencheur `on_auth_user_created`). Évite
 * l'API d'administration Auth, paginée et plus coûteuse.
 */
export async function countProfiles(db: DbProvider = defaultDb): Promise<number> {
  const result = await db().from('profiles').select('id', { count: 'exact', head: true });
  unwrap(result, 'comptage des comptes');
  return result.count ?? 0;
}
