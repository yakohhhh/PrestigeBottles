export const DEFAULT_REDIRECT = "/dashboard";

// `callbackUrl` arrive de l'URL, donc de l'utilisateur : le rediriger tel quel
// après connexion ouvrirait une faille d'open redirect
// (/login?callbackUrl=https://evil.example → phishing avec un domaine légitime
// en amont). On n'accepte donc que des chemins internes.
export function safeCallbackUrl(value: string | string[] | undefined): string {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (!candidate) return DEFAULT_REDIRECT;

  // Doit commencer par "/" mais pas par "//" (URL protocol-relative, qui
  // pointe vers un autre domaine) ni "/\" (variante acceptée par certains
  // navigateurs).
  if (!candidate.startsWith("/")) return DEFAULT_REDIRECT;
  if (candidate.startsWith("//") || candidate.startsWith("/\\")) {
    return DEFAULT_REDIRECT;
  }

  // Renvoyer l'utilisateur sur une page d'auth après login serait une boucle.
  if (/^\/(login|register|forgot-password)(\/|\?|$)/.test(candidate)) {
    return DEFAULT_REDIRECT;
  }

  return candidate;
}
