import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { auth } from "@/auth";

export const metadata: Metadata = {
  // noindex : les pages d'auth n'ont aucune raison d'être référencées.
  robots: { index: false, follow: false },
};

export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Un utilisateur déjà connecté n'a rien à faire sur /login ou /register.
  // Le proxy ne couvre que /dashboard : cette garde-là est donc bien nécessaire.
  const session = await auth();
  if (session?.user) redirect("/dashboard");

  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      {/* Panneau visuel — masqué sous lg pour laisser toute la place au
          formulaire sur mobile. aria-hidden car purement décoratif. */}
      <aside
        className="relative hidden overflow-hidden bg-wine lg:block"
        aria-hidden="true"
      >
        <div className="absolute -right-24 top-1/3 size-[28rem] rounded-full bg-gold/15 blur-3xl" />
        <div className="absolute -left-20 bottom-0 size-[24rem] rounded-full bg-black/25 blur-3xl" />

        <div className="relative flex h-full flex-col justify-between p-12">
          <div className="flex items-center gap-2.5">
            <Image
              src="/assets/logo.jpg"
              alt=""
              width={32}
              height={32}
              className="rounded-md"
            />
            <span className="text-sm font-semibold tracking-tight text-white">
              PrestigeBottles
            </span>
          </div>

          <div className="max-w-md">
            <p className="mb-4 text-xs font-medium uppercase tracking-[0.25em] text-gold">
              Valorisation certifiée
            </p>
            <p className="text-2xl font-semibold leading-snug tracking-tight text-white">
              Transformez votre cave en un actif financier défendable.
            </p>
            <p className="mt-4 text-sm leading-relaxed text-white/60">
              Estimations fondées sur les résultats d&apos;enchères, les ventes
              négociants et les transactions des plateformes spécialisées.
            </p>
          </div>

          <div className="flex items-center gap-8">
            <div>
              <div className="text-2xl font-bold text-gold">12 400+</div>
              <div className="text-[10px] uppercase tracking-wider text-white/40">
                Références suivies
              </div>
            </div>
            <div>
              <div className="text-2xl font-bold text-gold">78</div>
              <div className="text-[10px] uppercase tracking-wider text-white/40">
                Score liquidité moyen
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Panneau formulaire */}
      <main className="flex flex-col px-6 py-8 sm:px-10">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-md text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Retour à l&apos;accueil
          </Link>

          {/* Logo visible uniquement quand le panneau de gauche est masqué. */}
          <span className="flex items-center gap-2 lg:hidden">
            <Image
              src="/assets/logo.jpg"
              alt=""
              width={24}
              height={24}
              className="rounded"
            />
            <span className="text-sm font-semibold tracking-tight">
              PrestigeBottles
            </span>
          </span>
        </div>

        <div className="flex flex-1 items-center justify-center py-10">
          {children}
        </div>
      </main>
    </div>
  );
}
