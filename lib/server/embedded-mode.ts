import { apiErrorBody } from '@/backend/src/common/api-error-catalog';

/**
 * Détection du mode backend embarqué — volontairement sans import du
 * backend (le catalogue d'erreurs n'en charge rien) : ce module est chargé au build (routes auth), alors que le backend
 * (qui valide AUTH_SECRET à l'import) ne doit être chargé qu'au runtime.
 */
export function isEmbeddedBackend(): boolean {
  if ((process.env.BACKEND_INTERNAL_URL?.trim() || process.env.BACKEND_ORIGIN?.trim())) return false;
  return !!process.env.VERCEL || process.env.EMBEDDED_BACKEND === '1';
}

/** Réponse publique commune ; la cause précise reste dans les logs serveur. Langue : celle de la requête. */
export function embeddedConfigError() {
  return apiErrorBody('service-indisponible');
}
