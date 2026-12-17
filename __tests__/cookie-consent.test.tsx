import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CookieConsentBanner } from "@/components/cookie-consent-banner";
import { getStoredConsent, isAnalyticsAllowed } from "@/lib/cookie-consent";
import { AGE_VERIFICATION_COOKIE } from "@/lib/age-verification";
import es from "@/messages/es.json";
import fr from "@/messages/fr.json";

function clearConsentCookie() {
  document.cookie = "pb_cookie_consent=; path=/; max-age=0";
}

describe("CookieConsentBanner (#66, #321)", () => {
  beforeEach(() => {
    clearConsentCookie();
    // Âge déjà confirmé : la bannière attend la réponse à la question d'âge (#251).
    document.cookie = `${AGE_VERIFICATION_COOKIE}=true; Path=/`;
  });

  afterEach(() => {
    document.cookie = `${AGE_VERIFICATION_COOKIE}=; Max-Age=0; Path=/`;
  });

  it("reste masquée tant que la question d'âge attend sa réponse (#251)", () => {
    document.cookie = `${AGE_VERIFICATION_COOKIE}=; Max-Age=0; Path=/`;
    render(<CookieConsentBanner />);
    expect(screen.queryByRole("region", { name: "Information sur les cookies" })).toBeNull();
    expect(screen.queryByText("Préférences cookies")).toBeNull();
  });

  it("s'affiche tant que l'information n'a pas été vue, sans « Tout accepter » ni mesure d'audience annoncée", () => {
    render(<CookieConsentBanner />);
    const region = screen.getByRole("region", { name: "Information sur les cookies" });
    expect(region).toHaveTextContent(/cookies essentiels/);
    expect(region).toHaveTextContent(/Aucun cookie de mesure d'audience ni de publicité/);
    expect(screen.queryByText("Tout accepter")).toBeNull();
    expect(screen.queryByText(/pourrons aussi mesurer/)).toBeNull();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Politique de cookies" })).toHaveAttribute("href", "/cookies");
  });

  it("« J'ai compris » retient l'information vue sans autoriser de traceur", () => {
    render(<CookieConsentBanner />);
    fireEvent.click(screen.getByRole("button", { name: "J'ai compris" }));

    expect(screen.queryByRole("region", { name: "Information sur les cookies" })).toBeNull();
    expect(getStoredConsent()).toBe("essential");
    expect(isAnalyticsAllowed()).toBe(false);
    // WCAG 2.5.3 : le nom accessible commence par le libellé visible (commande vocale).
    expect(screen.getByRole("button", { name: /^Préférences cookies/ })).toHaveTextContent("Préférences cookies");
  });

  it("le nom accessible du bouton de réaffichage contient son libellé visible, dans les deux langues", () => {
    for (const messages of [fr, es]) {
      expect(messages.cookieConsent.reopenLabel.startsWith(messages.cookieConsent.reopen)).toBe(true);
    }
  });

  it("ne réapparaît pas quand l'information a déjà été vue", () => {
    document.cookie = "pb_cookie_consent=essential; path=/";
    render(<CookieConsentBanner />);
    expect(screen.queryByRole("region", { name: "Information sur les cookies" })).toBeNull();
  });

  it("ignore l'ancien « Tout accepter » : le bandeau corrigé est réaffiché et aucun traceur n'est autorisé", () => {
    document.cookie = "pb_cookie_consent=all; path=/";
    render(<CookieConsentBanner />);
    expect(screen.getByRole("region", { name: "Information sur les cookies" })).toBeInTheDocument();
    expect(getStoredConsent()).toBeNull();
    expect(isAnalyticsAllowed()).toBe(false);
  });

  it("est traduit en espagnol, sans « aceptar todo » ni medición de audiencia anunciada", () => {
    const text = Object.values(es.cookieConsent).join(" ");
    expect(es.cookieConsent.acknowledge).toBe("Entendido");
    expect(es.cookieConsent.body).toMatch(/solo usamos cookies esenciales/);
    expect(text).not.toMatch(/aceptar todo|todas/i);
    expect(Object.keys(es.cookieConsent).sort()).toEqual(Object.keys(fr.cookieConsent).sort());
  });
});
