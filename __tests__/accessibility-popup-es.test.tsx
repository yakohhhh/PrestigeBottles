import { act, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccessibilityPopup } from "@/components/ui/accessibility-popup";
import { AccessibilityProvider } from "@/context/accessibility-context";
import { AGE_VERIFICATION_COOKIE } from "@/lib/age-verification";

// La fenêtre d'accessibilité était écrite en dur en français : un visiteur en
// espagnol (langue par défaut du pilote) la voyait en français, sous un bandeau
// de cookies en espagnol. Le setup global rend tout en français.
vi.mock("next-intl", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next-intl")>();
  const { default: messages } = await import("@/messages/es.json");
  const translators = new Map<string, unknown>();
  return {
    ...actual,
    useLocale: () => "es",
    useMessages: () => messages,
    useTranslations: (namespace?: string) => {
      const key = namespace ?? "";
      if (!translators.has(key)) {
        translators.set(key, actual.createTranslator({ locale: "es", messages, namespace: namespace as never }));
      }
      return translators.get(key);
    },
  };
});

describe("fenêtre d'accessibilité en espagnol", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    document.cookie = `${AGE_VERIFICATION_COOKIE}=true; Path=/`;
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    document.cookie = `${AGE_VERIFICATION_COOKIE}=; Max-Age=0; Path=/`;
  });

  it("tous les textes et le libellé du bouton de fermeture sont en espagnol", () => {
    render(
      <AccessibilityProvider>
        <AccessibilityPopup />
      </AccessibilityProvider>,
    );
    act(() => {
      vi.advanceTimersByTime(5_000);
    });

    const dialog = screen.getByRole("dialog", { name: "Elige tu experiencia" });
    expect(dialog).toHaveAccessibleDescription(/^Ofrecemos una versión simplificada del sitio/);
    expect(within(dialog).getByRole("button", { name: "Cerrar este mensaje" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: /^Versión clásica/ })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: /Recomendada.*Versión accesible/ })).toBeInTheDocument();
    expect(dialog).toHaveTextContent("Puedes cambiarlo en cualquier momento en Ajustes");
    expect(dialog).not.toHaveTextContent(/Choisissez|Version classique|Recommandé|Paramètres|Accessibilité/);
  });
});
