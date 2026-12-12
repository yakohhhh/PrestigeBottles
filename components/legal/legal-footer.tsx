import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { isLocale } from "@/i18n/locale";
import { LEGAL_PAGES } from "@/lib/legal";
import { cn } from "@/lib/utils";

/**
 * Liens vers les pages légales (LSSI art. 10, #321) pour les pages publiques
 * sans le pied de page de la landing : catalogue, fiche produit, pages légales,
 * écrans de compte.
 */
export function LegalFooter({ tone = "light", className }: { tone?: "light" | "dark"; className?: string }) {
  const t = useTranslations("nav");
  const current = useLocale();
  const locale = isLocale(current) ? current : "es";
  return (
    <footer className={cn("px-4 py-6 sm:px-6", tone === "dark" ? "text-paper/55" : "text-slate", className)}>
      <nav aria-label={t("legal")} className="mx-auto flex max-w-7xl flex-wrap justify-center gap-x-5 gap-y-2 text-xs">
        {LEGAL_PAGES.map(({ href, title }) => (
          <Link
            key={href}
            href={href}
            className={cn(
              "rounded-sm transition-colors focus-visible:outline-none focus-visible:ring-2",
              tone === "dark" ? "hover:text-paper focus-visible:ring-gold" : "hover:text-wine focus-visible:ring-wine",
            )}
          >
            {title[locale]}
          </Link>
        ))}
      </nav>
    </footer>
  );
}
