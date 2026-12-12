"use client";

import React, { useEffect, useRef, useState } from "react";
import { Eye, Layers, X } from "lucide-react";
import { useAccessibility } from "@/context/accessibility-context";
import { useAgeVerified } from "@/components/age-verification-gate";

const POPUP_SHOWN_KEY = "prestige-bottles-accessibility-popup-shown";

export function AccessibilityPopup() {
  const [visible, setVisible] = useState(false);
  const { setMode } = useAccessibility();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  // La question d'âge passe avant tout : le popup ne la recouvre jamais (#251).
  const ageVerified = useAgeVerified();

  useEffect(() => {
    if (ageVerified !== true) return;
    // N'afficher le popup que si l'utilisateur n'a pas déjà fait un choix
    const alreadyChosen = localStorage.getItem("prestige-bottles-accessibility-mode");
    const popupShown = sessionStorage.getItem(POPUP_SHOWN_KEY);

    if (!alreadyChosen && !popupShown) {
      const timer = setTimeout(() => setVisible(true), 5000);
      return () => clearTimeout(timer);
    }
  }, [ageVerified]);

  // Focus initial dans la boîte de dialogue + restauration à la fermeture (#67).
  useEffect(() => {
    if (!visible) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocusRef.current?.focus?.();
    };
  }, [visible]);

  const handleChoice = (mode: "normal" | "accessible") => {
    setMode(mode);
    sessionStorage.setItem(POPUP_SHOWN_KEY, "true");
    setVisible(false);
  };

  const handleDismiss = () => {
    sessionStorage.setItem(POPUP_SHOWN_KEY, "true");
    setVisible(false);
  };

  // Piège à focus : Tab et Maj+Tab restent dans le dialogue, Échap ferme (#67).
  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      handleDismiss();
      return;
    }
    if (event.key !== "Tab") return;

    const panel = panelRef.current;
    if (!panel) return;
    const focusables = Array.from(
      panel.querySelectorAll<HTMLElement>('button, [href], [tabindex]:not([tabindex="-1"])'),
    );
    if (focusables.length === 0) return;

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement as HTMLElement | null;

    if (event.shiftKey) {
      if (active === first || active === panel) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last) {
      event.preventDefault();
      first.focus();
    } else if (active === panel) {
      event.preventDefault();
      first.focus();
    }
  };

  if (!visible || ageVerified !== true) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="accessibility-popup-title"
      aria-describedby="accessibility-popup-desc"
      onKeyDown={handleKeyDown}
      className="fixed inset-0 z-9999 flex items-end justify-center bg-night/70 p-4 animate-in fade-in duration-300 sm:items-center"
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className="relative w-full max-w-lg rounded-md border border-line bg-paper-hi p-6 text-ink shadow-[0_24px_60px_-20px_rgb(0_0_0/0.6)] focus:outline-none sm:p-8"
      >
        {/* Bouton fermer */}
        <button
          onClick={handleDismiss}
          aria-label="Fermer ce message"
          className="absolute right-3 top-3 flex size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-paper-deep hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wine"
        >
          <X className="size-4" aria-hidden="true" />
        </button>

        {/* Entête */}
        <p className="label font-mono mb-4 text-wine">Accessibilité</p>
        <h2 id="accessibility-popup-title" className="display font-display pr-8 text-3xl text-ink sm:text-4xl">
          Choisissez votre <span className="italic">expérience</span>
        </h2>
        <p id="accessibility-popup-desc" className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Nous proposons une version simplifiée du site, conçue pour être
          plus facile à lire et à utiliser. Quelle version préférez-vous ?
        </p>

        {/* Choix */}
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {/* Version normale */}
          <button
            onClick={() => handleChoice("normal")}
            className="group flex flex-col gap-3 rounded-md border border-line p-4 text-left transition-colors hover:border-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-wine focus-visible:ring-offset-2 focus-visible:ring-offset-paper-hi"
          >
            <span className="flex items-center justify-between">
              <Layers className="size-5 text-muted-foreground transition-colors group-hover:text-ink" aria-hidden="true" />
            </span>
            <span>
              <span className="block text-[15px] font-semibold text-ink">Version classique</span>
              <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                Interface complète avec toutes les fonctionnalités.
              </span>
            </span>
          </button>

          {/* Version accessible */}
          <button
            onClick={() => handleChoice("accessible")}
            className="group flex flex-col gap-3 rounded-md border border-wine bg-wine/5 p-4 text-left transition-colors hover:bg-wine/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-wine focus-visible:ring-offset-2 focus-visible:ring-offset-paper-hi"
          >
            <span className="flex items-center justify-between">
              <Eye className="size-5 text-wine" aria-hidden="true" />
              <span className="label font-mono rounded-full bg-wine/10 px-2 py-0.5 text-wine">Recommandé</span>
            </span>
            <span>
              <span className="block text-[15px] font-semibold text-wine">Version accessible</span>
              <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                Textes plus grands, contraste élevé, navigation simplifiée.
              </span>
            </span>
          </button>
        </div>

        <p className="label font-mono mt-6 border-t border-line pt-4 text-muted-foreground">
          Modifiable à tout moment dans <strong className="font-medium text-ink">Paramètres</strong>
        </p>
      </div>
    </div>
  );
}
