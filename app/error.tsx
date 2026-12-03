"use client";

import { useEffect } from "react";
import Link from "next/link";

/** Error boundary globale (#68) : erreurs de rendu des pages. */
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Trace serveur/console uniquement : rien de sensible n'est affiché.
    console.error(error);
  }, [error]);

  return (
    <main className="relative flex min-h-svh flex-col justify-between overflow-hidden bg-night px-6 py-8 text-paper sm:px-12 sm:py-10">
      <p className="font-display text-lg tracking-tight">
        Prestige <span className="italic">Bottles</span>
      </p>

      <div className="max-w-3xl py-16">
        <p className="label font-mono mb-6 text-gold">Erreur</p>
        <h1 className="display font-display text-[clamp(2.5rem,7vw,5.5rem)]">
          Une erreur inattendue <span className="italic">s&apos;est produite</span>
        </h1>
        <p className="mt-6 max-w-sm text-sm leading-relaxed text-paper/60">
          Nos équipes ont été notifiées.
        </p>
        <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-4">
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-10 items-center justify-center rounded-md bg-paper px-5 text-sm font-medium text-ink transition-colors hover:bg-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-night"
          >
            Réessayer
          </button>
          <Link
            href="/"
            className="rounded-sm text-sm text-paper/70 underline decoration-paper/30 underline-offset-4 transition-colors hover:text-paper hover:decoration-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
          >
            Retour à l&apos;accueil
          </Link>
        </div>
      </div>

      <div className="flex items-end justify-between gap-6 border-t border-gold/25 pt-4">
        {error.digest ? (
          <p className="label font-mono text-paper/50">Référence : {error.digest}</p>
        ) : (
          <span />
        )}
      </div>
    </main>
  );
}
