import type { Metadata } from "next";
import { Breadcrumb } from "@/components/catalog/breadcrumb";
import { AlcoholLegalNotice } from "@/components/alcohol-legal-notice";
import { CartPageContent } from "@/components/cart/cart-page-content";
import { LegalFooter } from "@/components/legal/legal-footer";

/** Page panier (#29). Le contenu vit chez le client (localStorage, puis
 *  compte une fois connecté) : la page n'a rien à indexer. */
export const metadata: Metadata = {
  title: "Votre panier",
  robots: { index: false, follow: true },
};

export default function CartPage() {
  return (
    <main className="min-h-screen bg-paper pb-24 pt-28 sm:pt-32">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
        <Breadcrumb items={[{ label: "Accueil", href: "/" }, { label: "Panier" }]} />
        <h1 className="display font-display mt-8 text-[clamp(2.75rem,7vw,4.5rem)] text-ink">
          Votre <em className="text-slate">panier</em>
        </h1>

        <CartPageContent />

        <div className="mt-20">
          <AlcoholLegalNotice />
        </div>
      </div>
      <LegalFooter className="mt-16 border-t border-line" />
    </main>
  );
}
