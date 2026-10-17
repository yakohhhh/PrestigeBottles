import Link from "next/link";
import { AlcoholLegalNotice } from "@/components/alcohol-legal-notice";

// shortcut: contenus juridiques provisoires, à remplacer par les textes validés avant la mise en production.
export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-surface-bg px-4 sm:px-6 pt-28 pb-20">
      <article className="max-w-3xl mx-auto bg-white border border-surface-border rounded-2xl p-6 sm:p-10 text-sm sm:text-base leading-relaxed text-charcoal [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:mt-8 [&_h2]:mb-2 [&_p]:text-slate">
        <Link href="/" className="text-xs uppercase tracking-[0.2em] text-wine font-medium hover:underline">
          ← Retour à l&apos;accueil
        </Link>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight mt-4 mb-6">{title}</h1>
        {children}
        <AlcoholLegalNotice className="mt-10" />
      </article>
    </main>
  );
}
