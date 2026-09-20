"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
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
    <Dialog.Root open>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[100] bg-charcoal/80 backdrop-blur-sm" />
        <Dialog.Content
          onEscapeKeyDown={(event) => event.preventDefault()}
          onPointerDownOutside={(event) => event.preventDefault()}
          onInteractOutside={(event) => event.preventDefault()}
          className="fixed left-1/2 top-1/2 z-[101] max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-surface-border bg-white p-8 text-center shadow-2xl"
        >
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-wine/10 text-wine">
          <Wine className="h-7 w-7" aria-hidden="true" />
        </div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-wine">
          Accès réservé aux adultes
        </p>
        <Dialog.Title className="text-2xl font-bold text-charcoal">
          Avez-vous 18 ans ou plus ?
        </Dialog.Title>
        <Dialog.Description className="mt-4 text-sm leading-relaxed text-slate">
          Ce site est réservé aux personnes âgées de 18 ans ou plus. Votre confirmation sera conservée pendant 30 jours.
        </Dialog.Description>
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
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
