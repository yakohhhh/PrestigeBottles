export const COOKIE_CONSENT_NAME = "pb_cookie_consent";
export const COOKIE_CONSENT_MAX_AGE_DAYS = 182; // ré-interrogation semestrielle (CNIL)

export type CookieConsent = "all" | "essential";

/** Lit le consentement stocké, null si l'utilisateur n'a pas encore choisi. */
export function getStoredConsent(): CookieConsent | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${COOKIE_CONSENT_NAME}=([^;]*)`));
  const value = match?.[1];
  return value === "all" || value === "essential" ? value : null;
}

/** Enregistre le choix pour 6 mois (SameSite=Lax, non HttpOnly : lu côté client). */
export function storeConsent(consent: CookieConsent): void {
  if (typeof document === "undefined") return;
  const maxAge = COOKIE_CONSENT_MAX_AGE_DAYS * 24 * 60 * 60;
  document.cookie = `${COOKIE_CONSENT_NAME}=${consent}; path=/; max-age=${maxAge}; SameSite=Lax`;
}

/**
 * À utiliser avant tout chargement de traceur non essentiel (analytics...).
 * Aujourd'hui aucun traceur tiers n'est embarqué : cette garde conditionne
 * les intégrations futures (#39).
 */
export function isAnalyticsAllowed(): boolean {
  return getStoredConsent() === "all";
}
