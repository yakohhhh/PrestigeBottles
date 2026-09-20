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
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center p-6">
      <div className="rounded-2xl border border-surface-border bg-white p-8 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-wine/10 text-wine">
            <ShoppingBag className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-wine">Checkout</p>
            <h1 className="text-2xl font-bold text-charcoal">Finaliser votre commande</h1>
          </div>
        </div>
        <div className="mt-7 flex items-start gap-3 rounded-xl bg-green-50 p-4 text-sm text-green-800">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>Vous avez confirmé avoir 18 ans ou plus. Cette déclaration est requise avant toute commande d&apos;alcool.</p>
        </div>
        <div className="mt-7 rounded-xl border border-dashed border-surface-border p-5 text-sm text-slate">
          Votre panier est prêt. Les informations de livraison et de paiement seront ajoutées ici.
        </div>
        <div className="mt-7">
          <AlcoholLegalNotice />
        </div>
      </div>
    </main>
  );
}
