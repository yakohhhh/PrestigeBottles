"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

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
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-surface-bg px-4 text-center">
      <p className="text-sm font-medium uppercase tracking-widest text-wine">Erreur</p>
      <h1 className="text-3xl font-semibold text-charcoal">
        Une erreur inattendue s&apos;est produite
      </h1>
      <p className="max-w-md text-sm text-neutral-500">
        Nos équipes ont été notifiées. Vous pouvez réessayer ou revenir à
        l&apos;accueil.
        {error.digest && (
          <span className="mt-2 block text-xs text-neutral-400">Référence : {error.digest}</span>
        )}
      </p>
      <div className="flex gap-3">
        <Button variant="wine" onClick={reset}>
          Réessayer
        </Button>
        <Button variant="outline" asChild>
          <Link href="/">Retour à l&apos;accueil</Link>
        </Button>
      </div>
    </main>
  );
}
