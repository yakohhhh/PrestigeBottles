import Link from "next/link";
import { AlcoholLegalNotice } from "@/components/alcohol-legal-notice";
import type { Locale } from "@/i18n/locale";
import { contactEmail, LEGAL_VERSION } from "@/lib/legal";

// shortcut: contenus juridiques provisoires (#37), non relus par un juriste (#207) : retirer l'avertissement
// et le noindex de app/(marketing)/(legal)/layout.tsx quand la relecture est consignée.
const LABELS = {
  es: {
    back: "← Volver al inicio",
    eyebrow: "Información legal",
    provisional:
      "Contenido provisional: este texto aún no ha sido revisado por un profesional del derecho y puede cambiar. El titular del servicio está pendiente de designación.",
    version: "Versión del",
  },
  fr: {
    back: "← Retour à l'accueil",
    eyebrow: "Informations légales",
    provisional:
      "Contenu provisoire : ce texte n'a pas encore été relu par un juriste et peut changer. Le titulaire du service n'est pas encore désigné.",
    version: "Version du",
  },
} as const satisfies Record<Locale, Record<string, string>>;

/** Colonne de lecture : pas de carte, des filets, les sections numérotées en mono. */
export function LegalPage({ locale, title, children }: { locale: Locale; title: string; children: React.ReactNode }) {
  const labels = LABELS[locale];
  // Dernier mot en italique, sur le modèle des titres d'affichage du site.
  const cut = title.lastIndexOf(" ");
  const head = cut > 0 ? title.slice(0, cut) : title;
  const tail = cut > 0 ? title.slice(cut + 1) : "";
  const version = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(new Date(LEGAL_VERSION));

  return (
    <main lang={locale} className="min-h-screen bg-paper px-4 pb-24 pt-28 sm:px-6 sm:pt-36">
      <article className="mx-auto max-w-[42rem] text-ink">
        <Link
          href="/"
          className="label font-mono inline-flex min-h-8 items-center text-slate transition-colors duration-300 hover:text-wine"
        >
          {labels.back}
        </Link>
        <p className="label font-mono mt-10 text-gold-ink">{labels.eyebrow}</p>
        <h1 className="display font-display mt-4 text-[clamp(2.5rem,7vw,4.25rem)]">
          {head}
          {tail && (
            <>
              {" "}
              <em className="text-slate">{tail}</em>
            </>
          )}
        </h1>
        <p className="mt-6 text-sm text-slate">
          {labels.version} <time dateTime={LEGAL_VERSION}>{version}</time>
        </p>
        <p role="note" className="mt-4 border-l-2 border-gold pl-4 text-sm leading-6 text-ink/80">
          {labels.provisional}
        </p>
        <div className="mt-10 border-t border-line text-base leading-7 [counter-reset:section] [&_a]:text-wine [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mb-3 [&_h2]:mt-12 [&_h2]:font-display [&_h2]:text-2xl [&_h2]:leading-tight [&_h2]:tracking-[-0.02em] [&_h2]:[counter-increment:section] [&_h2]:before:mb-2 [&_h2]:before:block [&_h2]:before:font-mono [&_h2]:before:text-[0.6875rem] [&_h2]:before:tracking-[0.12em] [&_h2]:before:text-slate [&_h2]:before:content-[counter(section,decimal-leading-zero)] [&_li]:mt-2 [&_p+p]:mt-4 [&_p]:text-ink/80 [&_table]:mt-4 [&_table]:w-full [&_table]:text-sm [&_td]:border-t [&_td]:border-line [&_td]:py-2 [&_td]:pr-3 [&_td]:align-top [&_th]:pb-2 [&_th]:pr-3 [&_th]:text-left [&_th]:font-medium [&_ul]:list-disc [&_ul]:pl-5">
          {children}
        </div>
        <AlcoholLegalNotice className="mt-16" />
      </article>
    </main>
  );
}

const PENDING_EMAIL = {
  es: "dirección de correo pendiente de publicación",
  fr: "adresse e-mail en attente de publication",
} as const satisfies Record<Locale, string>;

/** Adresse de contact, ou mention « en attente » tant qu'aucune boîte n'est configurée. */
export function ContactEmail({ locale }: { locale: Locale }) {
  const email = contactEmail();
  return email ? <a href={`mailto:${email}`}>{email}</a> : <strong>{PENDING_EMAIL[locale]}</strong>;
}
