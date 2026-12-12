export const AGE_VERIFICATION_COOKIE = "age_verified";
export const AGE_VERIFICATION_MAX_AGE = 60 * 60 * 24 * 30;
/** Émis sur `window` quand le visiteur confirme son âge (#251). */
export const AGE_VERIFIED_EVENT = "prestige-bottles:age-verified";

export function isAgeVerified() {
  if (typeof document === "undefined") return false;

  return document.cookie
    .split(";")
    .some((cookie) => cookie.trim() === `${AGE_VERIFICATION_COOKIE}=true`);
}

export function setAgeVerified() {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${AGE_VERIFICATION_COOKIE}=true; Max-Age=${AGE_VERIFICATION_MAX_AGE}; Path=/; SameSite=Lax${secure}`;
  window.dispatchEvent(new Event(AGE_VERIFIED_EVENT));
}

/** Abonnement à la confirmation d'âge, pour `useSyncExternalStore`. */
export function subscribeAgeVerification(onChange: () => void) {
  window.addEventListener(AGE_VERIFIED_EVENT, onChange);
  return () => window.removeEventListener(AGE_VERIFIED_EVENT, onChange);
}
