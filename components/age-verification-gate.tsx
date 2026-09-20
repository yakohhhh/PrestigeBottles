"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ShieldCheck, Wine } from "lucide-react";
import {
  isAgeVerified,
  setAgeVerified,
} from "@/lib/age-verification";

const REFUSED_PATH = "/age-refused";

export function AgeVerificationGate() {
  const pathname = usePathname();
  const router = useRouter();
  const [hasMounted, setHasMounted] = useState(false);
  const [isVerified, setIsVerified] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setIsVerified(isAgeVerified());
      setHasMounted(true);
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  if (!hasMounted || pathname === REFUSED_PATH || isVerified) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="age-verification-title"
      aria-describedby="age-verification-description"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-charcoal/80 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md rounded-2xl border border-surface-border bg-white p-8 text-center shadow-2xl">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-wine/10 text-wine">
          <Wine className="h-7 w-7" aria-hidden="true" />
        </div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-wine">
          Accès réservé aux adultes
        </p>
        <h1 id="age-verification-title" className="text-2xl font-bold text-charcoal">
          Avez-vous 18 ans ou plus ?
        </h1>
        <p id="age-verification-description" className="mt-4 text-sm leading-relaxed text-slate">
          La vente et la consultation de boissons alcoolisées sont réservées aux personnes majeures en France. Votre choix sera conservé pendant 30 jours.
        </p>
        <div className="mt-7 grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => {
              setAgeVerified();
              setIsVerified(true);
            }}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-wine px-5 text-sm font-semibold text-white transition-colors hover:bg-wine-hover focus:outline-none focus:ring-2 focus:ring-wine focus:ring-offset-2"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Oui, j&apos;ai 18 ans ou plus
          </button>
          <button
            type="button"
            onClick={() => router.replace(REFUSED_PATH)}
            className="inline-flex h-11 items-center justify-center rounded-full border border-surface-border px-5 text-sm font-semibold text-charcoal transition-colors hover:bg-surface-bg focus:outline-none focus:ring-2 focus:ring-wine focus:ring-offset-2"
          >
            Non, je quitte le site
          </button>
        </div>
        <p className="mt-6 text-xs text-slate">
          L&apos;abus d&apos;alcool est dangereux pour la santé. À consommer avec modération.
        </p>
      </div>
    </div>
  );
}
