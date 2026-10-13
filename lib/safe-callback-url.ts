export const DEFAULT_REDIRECT = "/dashboard";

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
    if (/^\/(login|register|forgot-password)(\/|$)/.test(url.pathname)) return DEFAULT_REDIRECT;
    if (/^\/(api|backend-api)(\/|$)/.test(url.pathname)) return DEFAULT_REDIRECT;
    return url.pathname + url.search + url.hash;
  } catch {
    return DEFAULT_REDIRECT;
  }
}
