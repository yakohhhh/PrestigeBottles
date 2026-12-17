import type { Locale } from "@/i18n/locale";

/** Pages légales du pilote (#37) : pied de page, espace client, barrière d'âge et tests en dépendent. */
export const LEGAL_PAGES = [
  { href: "/aviso-legal", title: { es: "Aviso legal", fr: "Mentions légales" } },
  { href: "/privacidad", title: { es: "Política de privacidad", fr: "Politique de confidentialité" } },
  { href: "/cookies", title: { es: "Política de cookies", fr: "Politique de cookies" } },
  { href: "/terminos-de-uso", title: { es: "Términos de uso", fr: "Conditions d'utilisation" } },
  { href: "/contact", title: { es: "Contacto", fr: "Contact" } },
] as const satisfies readonly { href: string; title: Record<Locale, string> }[];

export type LegalHref = (typeof LEGAL_PAGES)[number]["href"];

export function legalTitle(href: LegalHref, locale: Locale): string {
  return LEGAL_PAGES.find((page) => page.href === href)!.title[locale];
}

/** Date de la version publiée des textes : à changer à chaque modification de fond. */
export const LEGAL_VERSION = "2026-12-12";

/**
 * Adresse de contact publiée (LSSI art. 10.1 a), RGPD art. 13). Aucune boîte n'existe
 * encore : sans variable, les pages l'annoncent « en attente » au lieu d'en inventer une.
 */
export function contactEmail(): string | null {
  return process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || null;
}
