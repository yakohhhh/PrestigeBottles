export const COOKIE_CONSENT_NAME = "pb_cookie_consent";
export const COOKIE_CONSENT_MAX_AGE_DAYS = 182; // 6 mois (CNIL) ; l'AEPD admet 24 mois au plus

/**
 * Seuls des cookies essentiels existent (politique cookies, #321) : le bandeau
 * informe et retient que l'information a été vue, il ne recueille aucun
 * consentement. L'ancienne valeur « all » (bandeau « Tout accepter ») est
 * ignorée : le bandeau corrigé est réaffiché une fois.
 */
export type CookieConsent = "essential";

/** Lit le choix stocké, null si le bandeau n'a pas encore été vu. */
export function getStoredConsent(): CookieConsent | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${COOKIE_CONSENT_NAME}=([^;]*)`));
  return match?.[1] === "essential" ? "essential" : null;
}

/** Enregistre le choix pour 6 mois (SameSite=Lax, non HttpOnly : lu côté client). */
export function storeConsent(consent: CookieConsent): void {
  if (typeof document === "undefined") return;
  const maxAge = COOKIE_CONSENT_MAX_AGE_DAYS * 24 * 60 * 60;
  document.cookie = `${COOKIE_CONSENT_NAME}=${consent}; path=/; max-age=${maxAge}; SameSite=Lax`;
}

/**
 * À utiliser avant tout chargement de traceur non essentiel (analytics...).
 * Aucun n'est embarqué et le bandeau n'en propose aucun : toujours faux. Une
 * intégration future (#39) devra d'abord ajouter ce choix au bandeau et le
 * décrire dans la politique cookies.
 */
export function isAnalyticsAllowed(): boolean {
  return false;
}
