/**
 * Détection du mode backend embarqué — volontairement sans aucun import du
 * backend : ce module est chargé au build (routes auth), alors que le backend
 * (qui valide AUTH_SECRET à l'import) ne doit être chargé qu'au runtime.
 */
export function isEmbeddedBackend(): boolean {
  if ((process.env.BACKEND_INTERNAL_URL?.trim() || process.env.BACKEND_ORIGIN?.trim())) return false;
  return !!process.env.VERCEL || process.env.EMBEDDED_BACKEND === '1';
}

/** Réponse quand le backend embarqué ne peut pas se charger (configuration du déploiement). */
export const EMBEDDED_CONFIG_ERROR = {
  statusCode: 503,
  message:
    "Backend embarqué non configuré : définissez AUTH_SECRET (32+ caractères) dans les variables d'environnement du déploiement.",
} as const;
