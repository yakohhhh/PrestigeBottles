import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ShieldCheck, ShoppingBag } from "lucide-react";
import { AlcoholLegalNotice } from "@/components/alcohol-legal-notice";
import { AGE_VERIFICATION_COOKIE } from "@/lib/age-verification";

export default async function CheckoutPage() {
  const cookieStore = await cookies();
  if (cookieStore.get(AGE_VERIFICATION_COOKIE)?.value !== "true") {
    redirect("/age-refused");
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center p-2 sm:p-6">
      <p className="label font-mono text-wine">Checkout</p>
      <h1 className="display mt-3 font-display text-4xl text-ink sm:text-5xl">Finaliser votre commande</h1>

      <div className="mt-8 rounded-md border border-line bg-card">
        <div className="flex items-start gap-3 border-b border-line bg-status-good/10 p-4 text-sm text-ink">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-status-good" aria-hidden="true" />
          <p>Vous avez confirmé avoir 18 ans ou plus. Cette déclaration est requise avant toute commande d&apos;alcool.</p>
        </div>
        <div className="flex items-start gap-3 p-5 text-sm text-muted-foreground">
          <ShoppingBag className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>Votre panier est prêt. Les informations de livraison et de paiement seront ajoutées ici.</p>
        </div>
      </div>

      <AlcoholLegalNotice className="mt-8" />
    </main>
  );
}
