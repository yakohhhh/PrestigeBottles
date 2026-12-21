import { DEFAULT_LOCALE, LOCALE_COOKIE, resolveLocale, type Locale } from "@/i18n/locale";

/**
 * Langue de l'interface hors de React (client d'API, préparation des photos) :
 * même règle que le serveur, cookie du choix explicite puis langues du
 * navigateur (celles de l'en-tête Accept-Language). Dans un composant :
 * `useLocale()`.
 */
export function clientLocale(): Locale {
  if (typeof document === "undefined") return DEFAULT_LOCALE;
  const cookie = document.cookie.split("; ").find((entry) => entry.startsWith(`${LOCALE_COOKIE}=`));
  return resolveLocale(cookie?.slice(LOCALE_COOKIE.length + 1), navigator.languages?.join(",") || navigator.language);
}
