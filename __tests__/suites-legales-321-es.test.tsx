import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ProductsLayout from "@/app/(marketing)/products/layout";
import { CookieConsentBanner } from "@/components/cookie-consent-banner";
import { AGE_VERIFICATION_COOKIE } from "@/lib/age-verification";
import { LEGAL_PAGES } from "@/lib/legal";
import es from "@/messages/es.json";

// Visiteur en espagnol (langue par défaut du pilote) : le setup global rend tout en français.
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

describe("#321 en español", () => {
  beforeEach(() => {
    document.cookie = "pb_cookie_consent=; path=/; max-age=0";
    // Âge déjà confirmé : sinon le bandeau attend la réponse à la question d'âge (#251).
    document.cookie = `${AGE_VERIFICATION_COOKIE}=true; Path=/`;
  });

  afterEach(() => {
    document.cookie = `${AGE_VERIFICATION_COOKIE}=; Max-Age=0; Path=/`;
  });

  it("el aviso de cookies se muestra traducido, con un único botón y el enlace a la política", () => {
    render(<CookieConsentBanner />);
    const region = screen.getByRole("region", { name: es.cookieConsent.region });
    expect(region).toHaveTextContent(es.cookieConsent.body);
    expect(within(region).getAllByRole("button")).toHaveLength(1);
    expect(within(region).getByRole("link", { name: "Política de cookies" })).toHaveAttribute("href", "/cookies");
    expect(region).not.toHaveTextContent(/cookies essentiels|Tout accepter|J'ai compris/);

    fireEvent.click(screen.getByRole("button", { name: "Entendido" }));
    // WCAG 2.5.3 : le nom accessible contient le libellé visible (commande vocale).
    const reopen = screen.getByRole("button", { name: new RegExp(es.cookieConsent.reopen) });
    expect(reopen).toHaveTextContent(es.cookieConsent.reopen);
  });

  it("los enlaces legales del catálogo están en español", () => {
    render(<ProductsLayout>catálogo</ProductsLayout>);
    const nav = screen.getByRole("navigation", { name: "Información legal" });
    for (const { href, title } of LEGAL_PAGES) {
      expect(within(nav).getByRole("link", { name: title.es })).toHaveAttribute("href", href);
    }
  });
});
