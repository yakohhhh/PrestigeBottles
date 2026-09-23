import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { CookieConsentBanner } from "@/components/cookie-consent-banner";
import { getStoredConsent, isAnalyticsAllowed } from "@/lib/cookie-consent";

function clearConsentCookie() {
  document.cookie = "pb_cookie_consent=; path=/; max-age=0";
}

describe("CookieConsentBanner (#66)", () => {
  beforeEach(() => {
    clearConsentCookie();
  });

  it("s'affiche tant qu'aucun choix n'est enregistré", () => {
    render(<CookieConsentBanner />);
    expect(screen.getByRole("region", { name: "Consentement aux cookies" })).toBeInTheDocument();
    expect(screen.getByText("Tout accepter")).toBeInTheDocument();
    expect(screen.getByText("Essentiels uniquement")).toBeInTheDocument();
  });

  it("accepter tout enregistre le consentement et masque la bannière", () => {
    render(<CookieConsentBanner />);
    fireEvent.click(screen.getByText("Tout accepter"));

    expect(screen.queryByRole("region", { name: "Consentement aux cookies" })).toBeNull();
    expect(getStoredConsent()).toBe("all");
    expect(isAnalyticsAllowed()).toBe(true);
  });

  it("refuser est aussi simple qu'accepter (CNIL) et bloque les traceurs", () => {
    render(<CookieConsentBanner />);
    fireEvent.click(screen.getByText("Essentiels uniquement"));

    expect(getStoredConsent()).toBe("essential");
    expect(isAnalyticsAllowed()).toBe(false);
  });

  it("ne réapparaît pas quand un choix existe déjà", () => {
    document.cookie = "pb_cookie_consent=essential; path=/";
    render(<CookieConsentBanner />);
    expect(screen.queryByRole("region", { name: "Consentement aux cookies" })).toBeNull();
  });
});
