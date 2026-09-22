/**
 * Détection du mode backend embarqué — volontairement sans aucun import du
 * backend : ce module est chargé au build (routes auth), alors que le backend
 * (qui valide AUTH_SECRET à l'import) ne doit être chargé qu'au runtime.
 */
export function isEmbeddedBackend(): boolean {
  if ((process.env.BACKEND_INTERNAL_URL?.trim() || process.env.BACKEND_ORIGIN?.trim())) return false;
  return !!process.env.VERCEL || process.env.EMBEDDED_BACKEND === '1';
}

/** Réponse publique commune ; la cause précise reste dans les logs serveur. */
export const EMBEDDED_CONFIG_ERROR = {
  statusCode: 503,
  message:
    "Le service est temporairement indisponible. Veuillez réessayer plus tard.",
} as const;
