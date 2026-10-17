import type { Metadata } from "next";
import { Breadcrumb } from "@/components/catalog/breadcrumb";
import { AlcoholLegalNotice } from "@/components/alcohol-legal-notice";
import { CartPageContent } from "@/components/cart/cart-page-content";

/** Page panier (#29). Le contenu vit chez le client (localStorage, puis
 *  compte une fois connecté) : la page n'a rien à indexer. */
export const metadata: Metadata = {
  title: "Votre panier",
  robots: { index: false, follow: true },
};

export default function CartPage() {
  return (
    <main className="min-h-screen bg-surface-bg pb-20 pt-28">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <Breadcrumb items={[{ label: "Accueil", href: "/" }, { label: "Panier" }]} />
        <h1 className="mt-6 text-3xl font-bold text-charcoal">Votre panier</h1>

        <CartPageContent />

        <div className="mt-16">
          <AlcoholLegalNotice />
        </div>
      </div>
    </main>
  );
}
