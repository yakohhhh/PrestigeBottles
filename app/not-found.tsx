import Link from "next/link";

/** Page 404 globale (#68) : plein écran « cave », une phrase, une action. */
export default function NotFound() {
  return (
    <main className="relative flex min-h-svh flex-col justify-between overflow-hidden bg-night px-6 py-8 text-paper sm:px-12 sm:py-10">
      <p className="font-display text-lg tracking-tight">
        Prestige <span className="italic">Bottles</span>
      </p>

      <div className="max-w-3xl py-16">
        <p className="label font-mono mb-6 flex items-baseline gap-3 text-gold">
          <span>Erreur</span>
          <span className="tabular-nums">404</span>
        </p>
        <h1 className="display font-display text-[clamp(3rem,9vw,7rem)]">
          Page <span className="italic">introuvable</span>
        </h1>
        <p className="mt-6 max-w-sm text-sm leading-relaxed text-paper/60">
          Cette adresse n&apos;existe pas, ou plus.
        </p>
        <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-4">
          <Link
            href="/"
            className="inline-flex h-10 items-center justify-center rounded-md bg-paper px-5 text-sm font-medium text-ink transition-colors hover:bg-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-night"
          >
            Retour à l&apos;accueil
          </Link>
          <Link
            href="/dashboard"
            className="rounded-sm text-sm text-paper/70 underline decoration-paper/30 underline-offset-4 transition-colors hover:text-paper hover:decoration-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
          >
            Mon tableau de bord
          </Link>
        </div>
      </div>

      <div className="h-px w-full bg-gold/25" aria-hidden="true" />
    </main>
  );
}
