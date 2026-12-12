"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useAgeQuestionPending } from "@/components/age-verification-gate";
import { CookieConsent, getStoredConsent, storeConsent } from "@/lib/cookie-consent";

/**
 * Bannière de consentement cookies (RGPD, #66). S'affiche tant qu'aucun choix
 * n'est enregistré ; le refus est aussi simple que l'acceptation (exigence
 * CNIL) et le choix est conservé 6 mois.
 */
export function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);
  const ageQuestionPending = useAgeQuestionPending();

  useEffect(() => {
    // Le cookie n'est lisible que côté client : rester masqué au premier rendu
    // évite tout mismatch d'hydratation, puis on révèle après montage.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lecture one-shot du cookie au montage
    setVisible(getStoredConsent() === null);
  }, []);

  // Rien par-dessus la question d'âge tant qu'elle attend sa réponse (#251).
  if (ageQuestionPending) return null;

  if (!visible) return (
    <button type="button" onClick={() => setVisible(true)} className="label font-mono fixed bottom-2 right-2 z-40 rounded-md border border-line bg-paper-hi px-2.5 py-1.5 text-muted-foreground transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-wine" aria-label="Modifier les préférences cookies">
      Préférences cookies
    </button>
  );

  const choose = (consent: CookieConsent) => {
    storeConsent(consent);
    setVisible(false);
  };

  return (
    <section
      role="region"
      aria-label="Consentement aux cookies"
      className="fixed inset-x-0 bottom-0 z-[9998] border-t border-line bg-paper-hi px-5 py-4 text-ink sm:inset-x-auto sm:bottom-4 sm:left-4 sm:max-w-md sm:rounded-md sm:border sm:p-5 sm:shadow-[0_16px_40px_-16px_rgb(0_0_0/0.35)]"
    >
      <p className="text-sm leading-relaxed text-ink">
        <strong className="font-semibold">Cookies :</strong> nous utilisons des cookies essentiels au
        fonctionnement du site (session, préférences d&apos;accessibilité).
        Avec votre accord, nous pourrons aussi mesurer l&apos;audience. Aucun
        traceur publicitaire n&apos;est utilisé.
      </p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button variant="outline" size="sm" onClick={() => choose("essential")}>
          Essentiels uniquement
        </Button>
        <Button variant="wine" size="sm" onClick={() => choose("all")}>
          Tout accepter
        </Button>
      </div>
    </section>
  );
}
