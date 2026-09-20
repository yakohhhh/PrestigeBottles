export const AGE_VERIFICATION_COOKIE = "age_verified";
export const AGE_VERIFICATION_MAX_AGE = 60 * 60 * 24 * 30;

export function isAgeVerified() {
  if (typeof document === "undefined") return false;

  return document.cookie
    .split(";")
    .some((cookie) => cookie.trim() === `${AGE_VERIFICATION_COOKIE}=true`);
}

export function setAgeVerified() {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${AGE_VERIFICATION_COOKIE}=true; Max-Age=${AGE_VERIFICATION_MAX_AGE}; Path=/; SameSite=Lax${secure}`;
}
