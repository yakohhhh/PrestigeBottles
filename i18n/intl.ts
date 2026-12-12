/**
 * Locales Intl et fuseau de l'interface (#202) : seul fichier à nommer une
 * locale Intl (`git grep -E 'fr-FR|fr_FR'`, admin mis à part). Il n'importe
 * aucun catalogue de messages : le panier (monté sur toutes les pages), le
 * catalogue et la configuration serveur s'en servent sans alourdir le bundle.
 * Les formats complets d'une langue : `components/dashboard/format.ts`.
 */

import type { Locale } from "./locale";

const INTL_LOCALES: Record<Locale, string> = { fr: "fr-FR", es: "es-ES" };

/** Fuseau explicite, partagé par `i18n/request.ts` et les formats : le serveur et le navigateur écrivent la même date (pas d'écart d'hydratation). */
export const TIME_ZONE = "Europe/Madrid";

/** Locale Intl d'une langue de l'interface : `fr` → « fr-FR ». */
export function intlLocale(locale: Locale): string {
  return INTL_LOCALES[locale];
}

/** Locale Open Graph d'une langue : `fr` → « fr_FR ». */
export function openGraphLocale(locale: Locale): string {
  return INTL_LOCALES[locale].replace("-", "_");
}

/** Montants en euros d'une langue : à l'euro près (« 48.750 € »), ou au centime (`precise`). */
export function euroFormatter(locale: Locale, { precise = false } = {}): Intl.NumberFormat {
  return new Intl.NumberFormat(INTL_LOCALES[locale], {
    style: "currency",
    currency: "EUR",
    ...(precise ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 0 }),
  });
}
