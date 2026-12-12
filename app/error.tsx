"use client";

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";

/** Error boundary globale (#68) : erreurs de rendu des pages. */
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("errorPage");
  // `lang` posé par les sous-arbres traduits (#203) : la page remplace aussi la mise en page du tableau de bord.
  const locale = useLocale();
  const em = (chunks: ReactNode) => <span className="italic">{chunks}</span>;
  useEffect(() => {
    // Trace serveur/console uniquement : rien de sensible n'est affiché.
    console.error(error);
  }, [error]);

  return (
    <main lang={locale} className="relative flex min-h-svh flex-col justify-between overflow-hidden bg-night px-6 py-8 text-paper sm:px-12 sm:py-10">
      <p className="font-display text-lg tracking-tight">
        {t.rich("brand", { em })}
      </p>

      <div className="max-w-3xl py-16">
        <p className="label font-mono mb-6 text-gold">{t("eyebrow")}</p>
        <h1 className="display font-display text-[clamp(2.5rem,7vw,5.5rem)]">
          {t.rich("title", { em })}
        </h1>
        <p className="mt-6 max-w-sm text-sm leading-relaxed text-paper/60">
          {t("hint")}
        </p>
        <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-4">
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-10 items-center justify-center rounded-md bg-paper px-5 text-sm font-medium text-ink transition-colors hover:bg-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-night"
          >
            {t("retry")}
          </button>
          <Link
            href="/"
            className="rounded-sm text-sm text-paper/70 underline decoration-paper/30 underline-offset-4 transition-colors hover:text-paper hover:decoration-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
          >
            {t("home")}
          </Link>
        </div>
      </div>

      <div className="flex items-end justify-between gap-6 border-t border-gold/25 pt-4">
        {error.digest ? (
          <p className="label font-mono text-paper/50">{t("reference", { digest: error.digest })}</p>
        ) : (
          <span />
        )}
      </div>
    </main>
  );
}
