export const DEFAULT_REDIRECT = "/dashboard";
/**
 * Page du nouveau mot de passe (#24). Seul le callback d'un lien de
 * réinitialisation y mène ; une connexion ordinaire n'y aboutit jamais.
 */
export const RESET_PASSWORD_PATH = "/reset-password";

/** Conserve uniquement une destination interne, normalisée comme dans le navigateur. */
export function safeCallbackUrl(value: string | string[] | undefined): string {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (!candidate?.startsWith("/") || candidate.startsWith("//")) return DEFAULT_REDIRECT;
  // Les navigateurs suppriment certains caractères de contrôle et normalisent les antislashs.
  if (/[\u0000-\u0020\\]/.test(candidate)) return DEFAULT_REDIRECT;
  try {
    const url = new URL(candidate, "https://prestigebottles.invalid");
    if (url.origin !== "https://prestigebottles.invalid") return DEFAULT_REDIRECT;
    // La normalisation peut produire « //hôte » (« /.//evil.example », « /a/..//evil.example ») :
    // une redirection vers ce chemin quitterait le site.
    if (url.pathname.startsWith("//")) return DEFAULT_REDIRECT;
    // Pages d'authentification (boucle) et page du nouveau mot de passe, qui
    // n'aboutirait qu'à un refus avec une session ordinaire.
    if (/^\/(login|register|forgot-password|reset-password)(\/|$)/.test(url.pathname)) return DEFAULT_REDIRECT;
    if (/^\/(api|backend-api)(\/|$)/.test(url.pathname)) return DEFAULT_REDIRECT;
    return url.pathname + url.search + url.hash;
  } catch {
    return DEFAULT_REDIRECT;
  }
}
