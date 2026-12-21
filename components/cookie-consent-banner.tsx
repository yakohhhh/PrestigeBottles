"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useAgeQuestionPending } from "@/components/age-verification-gate";
import { getStoredConsent, storeConsent } from "@/lib/cookie-consent";

/**
 * Bandeau cookies (#66, #321). Le site ne pose que des cookies essentiels,
 * exemptés de consentement (politique cookies) : le bandeau informe, sans
 * « Tout accepter » ni mesure d'audience, et retient qu'il a été vu 6 mois.
 */
export function CookieConsentBanner() {
  const t = useTranslations("cookieConsent");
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
    <button type="button" onClick={() => setVisible(true)} className="label font-mono fixed bottom-2 right-2 z-40 rounded-md border border-line bg-paper-hi px-2.5 py-1.5 text-muted-foreground transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-wine" aria-label={t("reopenLabel")}>
      {t("reopen")}
    </button>
  );

  const acknowledge = () => {
    storeConsent("essential");
    setVisible(false);
  };

  return (
    // Sous les fenêtres modales (z-50 : scan, modification, panier…) : une fenêtre ouverte recouvre le
    // bandeau au lieu d'être masquée par lui, bouton « Ajouter à ma cave » compris (#266).
    <section
      role="region"
      aria-label={t("region")}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper-hi px-5 py-4 text-ink sm:inset-x-auto sm:bottom-4 sm:left-4 sm:max-w-md sm:rounded-md sm:border sm:p-5 sm:shadow-[0_16px_40px_-16px_rgb(0_0_0/0.35)]"
    >
      <p className="text-sm leading-relaxed text-ink">
        <strong className="font-semibold">{t("title")}</strong> {t("body")}
      </p>
      <div className="mt-4 flex items-center justify-between gap-3">
        <Link href="/cookies" className="text-sm text-wine underline underline-offset-4 hover:text-ink">
          {t("policy")}
        </Link>
        <Button variant="wine" size="sm" onClick={acknowledge}>
          {t("acknowledge")}
        </Button>
      </div>
    </section>
  );
}
