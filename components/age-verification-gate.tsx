"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { ShieldCheck, Wine } from "lucide-react";
import {
  isAgeVerified,
  setAgeVerified,
} from "@/lib/age-verification";
import { AlcoholLegalNotice } from "@/components/alcohol-legal-notice";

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
          lang="es"
          onEscapeKeyDown={(event) => event.preventDefault()}
          onPointerDownOutside={(event) => event.preventDefault()}
          onInteractOutside={(event) => event.preventDefault()}
          className="fixed left-1/2 top-1/2 z-[101] max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-surface-border bg-white p-8 text-center shadow-2xl"
        >
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-wine/10 text-wine">
          <Wine className="h-7 w-7" aria-hidden="true" />
        </div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-wine">
          Acceso reservado a mayores de edad
        </p>
        <Dialog.Title className="text-2xl font-bold text-charcoal">
          ¿Tienes 18 años o más?
        </Dialog.Title>
        <Dialog.Description className="mt-4 text-sm leading-relaxed text-slate">
          Este sitio está reservado a personas de 18 años o más. Tu confirmación se guardará durante 30 días.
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
            Sí, tengo 18 años o más
          </button>
          <button
            type="button"
            onClick={() => router.replace(REFUSED_PATH)}
            className="inline-flex h-11 items-center justify-center rounded-full border border-surface-border px-5 text-sm font-semibold text-charcoal transition-colors hover:bg-surface-bg focus:outline-none focus:ring-2 focus:ring-wine focus:ring-offset-2"
          >
            No, salir del sitio
          </button>
        </div>
        <AlcoholLegalNotice className="mt-6 border-0 pt-0" />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
