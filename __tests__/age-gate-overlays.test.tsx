import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AgeVerificationGate } from "@/components/age-verification-gate";
import { CookieConsentBanner } from "@/components/cookie-consent-banner";
import { AccessibilityPopup } from "@/components/ui/accessibility-popup";
import { AccessibilityProvider } from "@/context/accessibility-context";
import { AGE_VERIFICATION_COOKIE, isAgeVerified } from "@/lib/age-verification";

// #251 : la fenêtre d'accessibilité recouvrait la question d'âge après 5 s, et
// « Version classique » validait l'âge sans que la question ait été vue.

let pathname = "/";
const replace = vi.fn();
vi.mock("next/navigation", () => ({ usePathname: () => pathname, useRouter: () => ({ replace }) }));

const AGE_QUESTION = "¿Tienes 18 años o más?";
const TABBABLE = "button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])";

function renderFirstVisit() {
  return render(
    <AccessibilityProvider>
      <main>
        <a href="/catalogue">Catalogue</a>
      </main>
      <AccessibilityPopup />
      <AgeVerificationGate />
      <CookieConsentBanner />
    </AccessibilityProvider>,
  );
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

/** Éléments atteignables au clavier, hors sentinelles de piège de Radix. */
function tabbables() {
  return Array.from(document.querySelectorAll<HTMLElement>(TABBABLE)).filter(
    (element) => !element.hasAttribute("data-radix-focus-guard") && !element.closest("[aria-hidden='true']"),
  );
}

describe("porte d'âge et autres fenêtres (#251)", () => {
  beforeEach(() => {
    pathname = "/";
    replace.mockReset();
    document.cookie = `${AGE_VERIFICATION_COOKIE}=; Max-Age=0; Path=/`;
    document.cookie = "pb_cookie_consent=; path=/; max-age=0";
    localStorage.clear();
    sessionStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    document.cookie = `${AGE_VERIFICATION_COOKIE}=; Max-Age=0; Path=/`;
  });

  it("après 6 s sans réponse, seule la question d'âge est affichée et focalisable", () => {
    renderFirstVisit();
    advance(6000);

    // `hidden: true` : une fenêtre rendue sous le masque aria-hidden de Radix reste visible à l'écran.
    const dialogs = screen.getAllByRole("dialog", { hidden: true });
    expect(dialogs).toHaveLength(1);
    const ageDialog = screen.getByRole("dialog", { name: AGE_QUESTION });
    // Dialogue modal de Radix : le reste de la page est masqué aux technologies d'assistance.
    expect(screen.getByText("Catalogue").closest("[aria-hidden='true']")).not.toBeNull();

    expect(screen.queryByText("Version classique")).toBeNull();
    expect(screen.queryByText("Version accessible")).toBeNull();
    expect(screen.queryByRole("region", { name: "Information sur les cookies", hidden: true })).toBeNull();
    expect(screen.queryByText("Préférences cookies")).toBeNull();

    // Piège de focus : le focus est dans la question et rien d'autre n'est atteignable.
    expect(ageDialog.contains(document.activeElement)).toBe(true);
    act(() => screen.getByText("Catalogue").focus());
    expect(ageDialog.contains(document.activeElement)).toBe(true);
    const reachable = tabbables();
    expect(reachable.length).toBeGreaterThan(0);
    expect(reachable.every((element) => ageDialog.contains(element))).toBe(true);
    expect(isAgeVerified()).toBe(false);
  });

  it("aucun bouton d'une autre fenêtre ne peut valider l'âge", () => {
    renderFirstVisit();
    advance(6000);

    const ageDialog = screen.getByRole("dialog", { name: AGE_QUESTION });
    // jsdom ne simule pas le clic qui traverse une fenêtre (`pointer-events: none`) :
    // la garantie testable est qu'aucun bouton d'une autre fenêtre n'existe, même masqué.
    const otherButtons = screen.getAllByRole("button", { hidden: true }).filter((button) => !ageDialog.contains(button));
    expect(otherButtons.map((button) => button.textContent)).toEqual([]);
    expect(isAgeVerified()).toBe(false);
    expect(screen.getByRole("dialog", { name: AGE_QUESTION })).toBeInTheDocument();
  });

  it("une fois l'âge confirmé, la fenêtre d'accessibilité et la bannière cookies peuvent paraître", () => {
    renderFirstVisit();
    advance(6000);

    fireEvent.click(screen.getByRole("button", { name: "Sí, tengo 18 años o más" }));
    expect(isAgeVerified()).toBe(true);
    expect(screen.queryByRole("dialog", { name: AGE_QUESTION })).toBeNull();
    expect(screen.getByRole("region", { name: "Information sur les cookies" })).toBeInTheDocument();

    advance(4000);
    expect(screen.queryByText("Version classique")).toBeNull();
    advance(1000);
    expect(screen.getByRole("dialog", { name: /Choisissez votre/ })).toBeInTheDocument();
  });

  it("un visiteur déjà confirmé voit la fenêtre d'accessibilité après 5 s, sans question d'âge", () => {
    document.cookie = `${AGE_VERIFICATION_COOKIE}=true; Path=/`;
    renderFirstVisit();
    advance(5000);

    expect(screen.queryByRole("dialog", { name: AGE_QUESTION })).toBeNull();
    expect(screen.getByRole("dialog", { name: /Choisissez votre/ })).toBeInTheDocument();
  });

  it("sur /age-refused, la bannière cookies reste accessible sans question d'âge", () => {
    pathname = "/age-refused";
    renderFirstVisit();
    advance(6000);

    expect(screen.queryByRole("dialog", { name: AGE_QUESTION })).toBeNull();
    expect(screen.getByRole("region", { name: "Information sur les cookies" })).toBeInTheDocument();
    expect(screen.queryByText("Version classique")).toBeNull();
  });

  it("refuser mène à /age-refused sans confirmer l'âge ni ouvrir d'autre fenêtre", () => {
    renderFirstVisit();
    fireEvent.click(screen.getByRole("button", { name: "No, salir del sitio" }));
    expect(replace).toHaveBeenCalledWith("/age-refused");
    advance(6000);
    expect(isAgeVerified()).toBe(false);
    expect(screen.queryByText("Version classique")).toBeNull();
  });
});
