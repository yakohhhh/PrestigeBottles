import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Accès réservé aux personnes majeures",
  robots: { index: false, follow: false },
};

export default function AgeRefusedPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-surface-bg px-6 py-16">
      <section className="w-full max-w-lg rounded-2xl border border-surface-border bg-white p-8 text-center shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-wine">
          Accès refusé
        </p>
        <h1 className="mt-3 text-3xl font-bold text-charcoal">
          Ce site est réservé aux personnes majeures
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-slate">
          L’accès à ce site est réservé aux personnes âgées de 18 ans ou plus. Merci de votre compréhension.
        </p>
        <p className="mt-5 text-sm font-medium text-charcoal">
          L&apos;abus d&apos;alcool est dangereux pour la santé. À consommer avec modération.
        </p>
        <Link
          href="https://www.alcool-info-service.fr/"
          className="mt-7 inline-flex h-11 items-center justify-center rounded-full border border-surface-border px-5 text-sm font-semibold text-charcoal hover:bg-surface-bg"
        >
          Informations et aide
        </Link>
      </section>
    </main>
  );
}
