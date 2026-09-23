"use client";

import React, { useEffect, useRef, useState } from "react";
import { Eye, Layers, X } from "lucide-react";
import { useAccessibility } from "@/context/accessibility-context";

const POPUP_SHOWN_KEY = "prestige-bottles-accessibility-popup-shown";

export function AccessibilityPopup() {
  const [visible, setVisible] = useState(false);
  const { setMode } = useAccessibility();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    // N'afficher le popup que si l'utilisateur n'a pas déjà fait un choix
    const alreadyChosen = localStorage.getItem("prestige-bottles-accessibility-mode");
    const popupShown = sessionStorage.getItem(POPUP_SHOWN_KEY);

    if (!alreadyChosen && !popupShown) {
      const timer = setTimeout(() => setVisible(true), 5000);
      return () => clearTimeout(timer);
    }
  }, []);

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

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="accessibility-popup-title"
      aria-describedby="accessibility-popup-desc"
      onKeyDown={handleKeyDown}
      className="fixed inset-0 z-9999 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-300"
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className="relative bg-white rounded-2xl shadow-2xl max-w-lg w-full p-8 border border-surface-border focus:outline-none"
      >
        {/* Bouton fermer */}
        <button
          onClick={handleDismiss}
          aria-label="Fermer ce message"
          className="absolute top-4 right-4 text-slate hover:text-charcoal transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Entête */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-wine/10 mb-4">
            <Eye className="w-7 h-7 text-wine" aria-hidden="true" />
          </div>
          <h2
            id="accessibility-popup-title"
            className="text-xl font-bold text-charcoal mb-2"
          >
            Choisissez votre expérience
          </h2>
          <p
            id="accessibility-popup-desc"
            className="text-sm text-slate leading-relaxed"
          >
            Nous proposons une version simplifiée du site, conçue pour être
            plus facile à lire et à utiliser. Quelle version préférez-vous ?
          </p>
        </div>

        {/* Choix */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Version normale */}
          <button
            onClick={() => handleChoice("normal")}
            className="group flex flex-col items-center gap-3 p-5 rounded-xl border-2 border-surface-border hover:border-wine hover:bg-wine/5 transition-all text-left focus:outline-none focus:ring-2 focus:ring-wine focus:ring-offset-2"
          >
            <div className="w-10 h-10 rounded-lg bg-surface-bg flex items-center justify-center group-hover:bg-wine/10 transition-colors">
              <Layers className="w-5 h-5 text-slate group-hover:text-wine transition-colors" aria-hidden="true" />
            </div>
            <div>
              <p className="font-semibold text-charcoal text-sm">
                Version classique
              </p>
              <p className="text-xs text-slate mt-1 leading-relaxed">
                Interface complète avec toutes les fonctionnalités.
              </p>
            </div>
          </button>

          {/* Version accessible */}
          <button
            onClick={() => handleChoice("accessible")}
            className="group flex flex-col items-center gap-3 p-5 rounded-xl border-2 border-wine bg-wine/5 hover:bg-wine/10 transition-all text-left focus:outline-none focus:ring-2 focus:ring-wine focus:ring-offset-2"
          >
            <div className="w-10 h-10 rounded-lg bg-wine/10 flex items-center justify-center">
              <Eye className="w-5 h-5 text-wine" aria-hidden="true" />
            </div>
            <div>
              <p className="font-semibold text-wine text-sm">
                Version accessible
              </p>
              <p className="text-xs text-slate mt-1 leading-relaxed">
                Textes plus grands, contraste élevé, navigation simplifiée.
              </p>
            </div>
            <span className="text-[10px] font-medium uppercase tracking-wider bg-wine text-white px-2 py-0.5 rounded-full">
              Recommandé
            </span>
          </button>
        </div>

        <p className="text-center text-xs text-slate mt-6">
          Vous pourrez changer ce paramètre à tout moment dans{" "}
          <strong className="text-charcoal">Paramètres</strong>.
        </p>
      </div>
    </div>
  );
}
