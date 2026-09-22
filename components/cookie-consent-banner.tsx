"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { CookieConsent, getStoredConsent, storeConsent } from "@/lib/cookie-consent";

/**
 * Bannière de consentement cookies (RGPD, #66). S'affiche tant qu'aucun choix
 * n'est enregistré ; le refus est aussi simple que l'acceptation (exigence
 * CNIL) et le choix est conservé 6 mois.
 */
export function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // Le cookie n'est lisible que côté client : rester masqué au premier rendu
    // évite tout mismatch d'hydratation, puis on révèle après montage.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lecture one-shot du cookie au montage
    setVisible(getStoredConsent() === null);
  }, []);

  if (!visible) return (
    <button type="button" onClick={() => setVisible(true)} className="fixed bottom-2 left-2 z-40 rounded bg-white px-3 py-2 text-xs text-charcoal shadow focus-visible:outline-2" aria-label="Modifier les préférences cookies">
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
      className="fixed inset-x-0 bottom-0 z-[9998] border-t border-surface-border bg-white/95 p-4 shadow-[0_-4px_16px_rgba(0,0,0,0.08)] backdrop-blur"
    >
      <div className="mx-auto flex max-w-4xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-charcoal">
          <strong>Cookies :</strong> nous utilisons des cookies essentiels au
          fonctionnement du site (session, préférences d&apos;accessibilité).
          Avec votre accord, nous pourrons aussi mesurer l&apos;audience. Aucun
          traceur publicitaire n&apos;est utilisé.
        </p>
        <div className="flex shrink-0 gap-2">
          <Button variant="outline" size="sm" onClick={() => choose("essential")}>
            Essentiels uniquement
          </Button>
          <Button variant="wine" size="sm" onClick={() => choose("all")}>
            Tout accepter
          </Button>
        </div>
      </div>
    </section>
  );
}
