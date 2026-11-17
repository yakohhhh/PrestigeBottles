import type { Metadata } from "next";
import Link from "next/link";
import { ALCOHOL_HELP_URL, AlcoholLegalNotice } from "@/components/alcohol-legal-notice";

export const metadata: Metadata = {
  title: "Acceso reservado a mayores de edad",
  robots: { index: false, follow: false },
};

export default function AgeRefusedPage() {
  return (
    <main lang="es" className="flex min-h-screen items-center justify-center bg-surface-bg px-6 py-16">
      <section className="w-full max-w-lg rounded-2xl border border-surface-border bg-white p-8 text-center shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-wine">
          Acceso denegado
        </p>
        <h1 className="mt-3 text-3xl font-bold text-charcoal">
          Este sitio está reservado a mayores de edad
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-slate">
          El acceso a este sitio está reservado a personas de 18 años o más. Gracias por tu comprensión.
        </p>
        <AlcoholLegalNotice className="mt-5 border-0 pt-0 text-sm font-medium text-charcoal" />
        <Link
          href={ALCOHOL_HELP_URL}
          className="mt-7 inline-flex h-11 items-center justify-center rounded-full border border-surface-border px-5 text-sm font-semibold text-charcoal hover:bg-surface-bg"
        >
          Información y ayuda
        </Link>
      </section>
    </main>
  );
}
