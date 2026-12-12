import type { Metadata } from "next";
import Link from "next/link";
import { ALCOHOL_HELP_URL, AlcoholLegalNotice } from "@/components/alcohol-legal-notice";
import { LegalFooter } from "@/components/legal/legal-footer";

export const metadata: Metadata = {
  title: "Acceso reservado a mayores de edad",
  robots: { index: false, follow: false },
};

export default function AgeRefusedPage() {
  return (
    <main
      lang="es"
      className="relative flex min-h-svh flex-col justify-between overflow-hidden bg-night px-6 py-8 text-paper sm:px-12 sm:py-10"
    >
      <p className="font-display text-lg tracking-tight">
        Prestige <span className="italic">Bottles</span>
      </p>

      <section className="max-w-3xl py-16">
        <p className="label font-mono mb-6 text-gold">Acceso denegado</p>
        <h1 className="display font-display text-[clamp(2.5rem,7vw,5.5rem)]">
          Este sitio está reservado a mayores de edad
        </h1>
        <p className="mt-6 max-w-md text-sm leading-relaxed text-paper/60">
          El acceso a este sitio está reservado a personas de 18 años o más. Gracias por tu comprensión.
        </p>
        <Link
          href={ALCOHOL_HELP_URL}
          className="mt-10 inline-flex h-10 items-center justify-center rounded-md bg-paper px-5 text-sm font-medium text-ink transition-colors hover:bg-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-night"
        >
          Información y ayuda
        </Link>
      </section>

      <div>
        <AlcoholLegalNotice className="border-gold/25 text-paper/60" />
        <LegalFooter tone="dark" className="px-0 pb-0 sm:px-0" />
      </div>
    </main>
  );
}
