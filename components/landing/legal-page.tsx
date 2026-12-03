import Link from "next/link";
import { AlcoholLegalNotice } from "@/components/alcohol-legal-notice";

// shortcut: contenus juridiques provisoires, à remplacer par les textes validés avant la mise en production.

/** Colonne de lecture : pas de carte, des filets, les sections numérotées en mono. */
export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  // Dernier mot en italique, sur le modèle des titres d'affichage du site.
  const cut = title.lastIndexOf(" ");
  const head = cut > 0 ? title.slice(0, cut) : title;
  const tail = cut > 0 ? title.slice(cut + 1) : "";

  return (
    <main className="min-h-screen bg-paper px-4 pb-24 pt-28 sm:px-6 sm:pt-36">
      <article className="mx-auto max-w-[42rem] text-ink">
        <Link
          href="/"
          className="label font-mono inline-flex min-h-8 items-center text-slate transition-colors duration-300 hover:text-wine"
        >
          ← Retour à l&apos;accueil
        </Link>
        <p className="label font-mono mt-10 text-gold-ink">Informations légales</p>
        <h1 className="display font-display mt-4 text-[clamp(2.5rem,7vw,4.25rem)]">
          {head}
          {tail && (
            <>
              {" "}
              <em className="text-slate">{tail}</em>
            </>
          )}
        </h1>
        <div className="mt-10 border-t border-line text-base leading-7 [counter-reset:section] [&_a]:text-wine [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mb-3 [&_h2]:mt-12 [&_h2]:font-display [&_h2]:text-2xl [&_h2]:leading-tight [&_h2]:tracking-[-0.02em] [&_h2]:[counter-increment:section] [&_h2]:before:mb-2 [&_h2]:before:block [&_h2]:before:font-mono [&_h2]:before:text-[0.6875rem] [&_h2]:before:tracking-[0.12em] [&_h2]:before:text-slate [&_h2]:before:content-[counter(section,decimal-leading-zero)] [&_p+p]:mt-4 [&_p]:text-ink/80">
          {children}
        </div>
        <AlcoholLegalNotice className="mt-16" />
      </article>
    </main>
  );
}
