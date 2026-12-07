"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { ShieldCheck } from "lucide-react";
import {
  isAgeVerified,
  setAgeVerified,
} from "@/lib/age-verification";
import { AlcoholLegalNotice } from "@/components/alcohol-legal-notice";
import { LEGAL_PAGES } from "@/lib/legal";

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

  // Les pages légales restent lisibles sans déclaration d'âge (LSSI art. 10 : accès permanent et direct, #37).
  const isLegalPage = LEGAL_PAGES.some(({ href }) => href === pathname);
  if (!hasMounted || pathname === REFUSED_PATH || isLegalPage || isVerified) return null;

  return (
    <Dialog.Root open>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[100] bg-night/85" />
        <Dialog.Content
          lang="es"
          onEscapeKeyDown={(event) => event.preventDefault()}
          onPointerDownOutside={(event) => event.preventDefault()}
          onInteractOutside={(event) => event.preventDefault()}
          className="fixed left-1/2 top-1/2 z-[101] max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-md border border-line bg-paper-hi p-7 text-ink shadow-[0_24px_60px_-20px_rgb(0_0_0/0.6)] sm:p-9"
        >
          <p className="label font-mono mb-5 flex items-center gap-2 text-wine">
            <span className="tabular-nums">18+</span>
            <span className="h-px w-6 bg-wine/40" aria-hidden="true" />
            Acceso reservado a mayores de edad
          </p>
          <Dialog.Title className="display font-display text-4xl text-ink sm:text-[2.75rem]">
            ¿Tienes 18 años o más?
          </Dialog.Title>
          <Dialog.Description className="mt-4 text-sm leading-relaxed text-muted-foreground">
            Este sitio está reservado a personas de 18 años o más. Tu confirmación se guardará durante 30 días.
          </Dialog.Description>
          <div className="mt-7 grid gap-2.5">
            <button
              type="button"
              onClick={() => {
                setAgeVerified();
                setIsVerified(true);
              }}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-wine px-5 text-sm font-medium text-paper-hi transition-colors hover:bg-wine-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-wine focus-visible:ring-offset-2 focus-visible:ring-offset-paper-hi"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Sí, tengo 18 años o más
            </button>
            <button
              type="button"
              onClick={() => router.replace(REFUSED_PATH)}
              className="inline-flex h-11 items-center justify-center rounded-md border border-line px-5 text-sm font-medium text-ink transition-colors hover:bg-paper-deep focus:outline-none focus-visible:ring-2 focus-visible:ring-wine focus-visible:ring-offset-2 focus-visible:ring-offset-paper-hi"
            >
              No, salir del sitio
            </button>
          </div>
          <AlcoholLegalNotice className="mt-7" />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
