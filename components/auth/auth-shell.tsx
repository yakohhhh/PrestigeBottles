import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { LegalFooter } from "@/components/legal/legal-footer";
import { LocaleSwitcher } from "@/components/locale-switcher";

// Coque partagée des écrans de compte (connexion, inscription, mot de passe).
// À gauche la cave (`night`) : la marque, une phrase, trois faits du produit.
// À droite la feuille (`paper`) : le formulaire, seul.

const FACTS = ["factRange", "factConfidence", "factLiquidity"] as const;

// Silhouette de bouteille au trait : un filet d'or, rien d'autre.
function BottleOutline({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 400" fill="none" className={className} aria-hidden="true" focusable="false">
      <path
        d="M48 6h24v14h-3v78c0 22 27 30 27 66v214c0 9-6 16-16 16H40c-10 0-16-7-16-16V164c0-36 27-44 27-66V20h-3V6Z"
        stroke="currentColor"
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
      />
      <path d="M51 34h18" stroke="currentColor" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <rect x="24" y="214" width="72" height="96" stroke="currentColor" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <path d="M36 238h48M36 252h30M36 288h48" stroke="currentColor" strokeWidth="1" opacity=".55" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Wordmark({ className }: { className?: string }) {
  return (
    <span className={className}>
      Prestige <span className="italic">Bottles</span>
    </span>
  );
}

export function AuthShell({ children }: { children: React.ReactNode }) {
  const t = useTranslations("auth.shell");
  const locale = useLocale();
  return (
    <div lang={locale} className="grid min-h-svh bg-paper lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* Décoratif : tout ce qu'il dit est redit par le formulaire. */}
      <aside className="relative hidden overflow-hidden bg-night text-paper lg:block" aria-hidden="true">
        <BottleOutline className="absolute -bottom-16 right-[5%] h-[86%] w-auto text-gold/40" />
        <div className="absolute inset-y-0 right-0 w-px bg-gold/20" />

        <div className="relative flex h-full flex-col justify-between p-12 xl:p-16">
          <Wordmark className="font-display text-xl tracking-tight text-paper" />

          <div>
            <p className="label font-mono mb-6 text-gold">{t("tagline")}</p>
            <p className="display font-display text-[clamp(3.5rem,6vw,5.75rem)] text-paper">
              {t("headline")}
              <br />
              <span className="italic">{t("headlineEmphasis")}</span>
            </p>
          </div>

          <ul className="grid max-w-[21rem] grid-cols-3 gap-5 border-t border-paper/15 pt-5">
            {FACTS.map((fact, index) => (
              <li key={fact} className="label font-mono text-paper/70">
                <span className="mb-2 block text-gold">{String(index + 1).padStart(2, "0")}</span>
                {t(fact)}
              </li>
            ))}
          </ul>
        </div>
      </aside>

      <main className="flex min-w-0 flex-col">
        {/* Sous lg, la cave se réduit à un bandeau. */}
        <div className="flex items-center justify-between bg-night px-5 py-4 text-paper lg:hidden">
          <Wordmark className="font-display text-lg tracking-tight" />
          <div className="flex items-center gap-3">
            <LocaleSwitcher tone="dark" />
            <Link
              href="/"
              className="label font-mono inline-flex items-center gap-1.5 rounded-sm text-paper/70 transition-colors hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              {t("home")}
            </Link>
          </div>
        </div>

        <div className="hidden items-center justify-between px-10 pt-8 lg:flex xl:px-16">
          <Link
            href="/"
            className="label font-mono inline-flex items-center gap-1.5 rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            {t("backHome")}
          </Link>
          <LocaleSwitcher />
        </div>

        <div className="flex flex-1 items-center justify-center px-5 pb-8 pt-10 sm:px-10 lg:py-12">
          {children}
        </div>
        {/* Sous lg, la marge basse laisse le bouton d'envoi et les liens passer au-dessus du bandeau cookies. */}
        <LegalFooter className="pb-56 pt-0 lg:pb-8" />
      </main>
    </div>
  );
}
