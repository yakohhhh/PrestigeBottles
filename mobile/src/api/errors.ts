/** Erreurs de l'API, avec les mêmes messages en français que le site (`lib/api.ts`). */

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** Corps JSON de l'erreur quand il existe (ex. erreurs de validation). */
    readonly body?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Serveur injoignable (réseau coupé, backend arrêté, mauvaise adresse). */
export class NetworkError extends Error {
  constructor(readonly baseUrl: string, cause?: unknown) {
    super(
      `Impossible de contacter le serveur (${baseUrl}). Vérifiez votre connexion ; en développement, lancez le site avec « npm run dev » à la racine du dépôt.`,
    );
    this.name = 'NetworkError';
    if (cause !== undefined) (this as { cause?: unknown }).cause = cause;
  }
}

/** Premier message lisible d'un corps d'erreur Nest (`message` texte ou liste). */
export function errorMessage(body: unknown, fallback: string): string {
  if (body && typeof body === 'object' && 'message' in body) {
    const message = (body as { message: unknown }).message;
    if (Array.isArray(message) && typeof message[0] === 'string') return message[0];
    if (typeof message === 'string' && message.trim()) return message;
  }
  return fallback;
}

/**
 * Message en français d'un scan refusé (#255). 413 : photo trop lourde, parfois
 * refusée par la plateforme avant le serveur, en anglais. Les messages du
 * serveur en français sont gardés, pas ceux des validateurs Nest en anglais.
 */
export function scanErrorMessage(status: number, body: unknown): string {
  if (status === 413) {
    return "Photo trop lourde pour l'envoi : reprenez-la en plus basse résolution ou recadrez l'étiquette.";
  }
  const message = errorMessage(body, '');
  if (status === 400 && message && !/^validation failed/i.test(message)) return message;
  if (status === 400) return 'Photo refusée : envoyez une image JPG, PNG, WebP ou HEIC de moins de 4 Mo.';
  if (status === 401 || status === 403) return 'Session expirée : reconnectez-vous, puis relancez le scan.';
  if (status === 429) return 'Trop de scans en peu de temps : patientez une minute, puis réessayez.';
  return `Le scan a échoué (erreur ${status}) : réessayez dans un instant.`;
}

/** Message affichable pour n'importe quelle erreur levée par le client. */
export function displayMessage(error: unknown, fallback = 'Une erreur est survenue.'): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
