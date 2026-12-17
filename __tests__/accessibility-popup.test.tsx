import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccessibilityPopup } from "@/components/ui/accessibility-popup";
import { AccessibilityProvider } from "@/context/accessibility-context";
import { AGE_VERIFICATION_COOKIE } from "@/lib/age-verification";

const MODE_KEY = "prestige-bottles-accessibility-mode";
const POPUP_SHOWN_KEY = "prestige-bottles-accessibility-popup-shown";

function renderPopup() {
  return render(
    <AccessibilityProvider>
      <AccessibilityPopup />
    </AccessibilityProvider>,
  );
}

describe("AccessibilityPopup", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    // Âge déjà confirmé : sans cela le popup attend la réponse à la question d'âge (#251).
    document.cookie = `${AGE_VERIFICATION_COOKIE}=true; Path=/`;
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    document.cookie = `${AGE_VERIFICATION_COOKIE}=; Max-Age=0; Path=/`;
  });

  it("n'apparaît jamais tant que l'âge n'est pas confirmé (#251)", () => {
    document.cookie = `${AGE_VERIFICATION_COOKIE}=; Max-Age=0; Path=/`;
    renderPopup();

    act(() => {
      vi.advanceTimersByTime(60_000);
    });

    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("apparaît après 5 secondes quand aucun choix n'a été fait", () => {
    renderPopup();
    expect(screen.queryByRole("dialog")).toBeNull();

    act(() => {
      vi.advanceTimersByTime(5000);
    });

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Version classique")).toBeInTheDocument();
    expect(screen.getByText("Version accessible")).toBeInTheDocument();
  });

  it("ne s'affiche pas si un mode est déjà choisi", () => {
    localStorage.setItem(MODE_KEY, "accessible");
    renderPopup();

    act(() => {
      vi.advanceTimersByTime(6000);
    });

    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("ne s'affiche pas s'il a déjà été vu dans la session", () => {
    sessionStorage.setItem(POPUP_SHOWN_KEY, "true");
    renderPopup();

    act(() => {
      vi.advanceTimersByTime(6000);
    });

    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("choisir la version accessible persiste le mode et ferme le popup", () => {
    renderPopup();
    act(() => {
      vi.advanceTimersByTime(5000);
    });

    fireEvent.click(screen.getByText("Version accessible"));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(localStorage.getItem(MODE_KEY)).toBe("accessible");
    expect(sessionStorage.getItem(POPUP_SHOWN_KEY)).toBe("true");
  });

  it("fermer sans choisir marque la session sans changer le mode", () => {
    renderPopup();
    act(() => {
      vi.advanceTimersByTime(5000);
    });

    fireEvent.click(screen.getByLabelText("Fermer ce message"));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(localStorage.getItem(MODE_KEY)).toBeNull();
    expect(sessionStorage.getItem(POPUP_SHOWN_KEY)).toBe("true");
  });

  // ── Focus-trap & clavier (#67) ──────────────────────────────────────────────

  it("place le focus initial dans la boîte de dialogue", () => {
    renderPopup();
    act(() => {
      vi.advanceTimersByTime(5000);
    });

    const dialog = screen.getByRole("dialog");
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it("Échap ferme le popup et restaure le focus", () => {
    const outside = document.createElement("button");
    outside.textContent = "outside";
    document.body.appendChild(outside);
    outside.focus();

    renderPopup();
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(document.activeElement).not.toBe(outside);

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(sessionStorage.getItem(POPUP_SHOWN_KEY)).toBe("true");
    expect(document.activeElement).toBe(outside);
    outside.remove();
  });

  it("Tab boucle du dernier au premier élément (piège à focus)", () => {
    renderPopup();
    act(() => {
      vi.advanceTimersByTime(5000);
    });

    const dialog = screen.getByRole("dialog");
    const buttons = dialog.querySelectorAll("button");
    const first = buttons[0];
    const last = buttons[buttons.length - 1];

    last.focus();
    fireEvent.keyDown(dialog, { key: "Tab" });
    expect(document.activeElement).toBe(first);
  });

  it("Maj+Tab boucle du premier au dernier élément", () => {
    renderPopup();
    act(() => {
      vi.advanceTimersByTime(5000);
    });

    const dialog = screen.getByRole("dialog");
    const buttons = dialog.querySelectorAll("button");
    const first = buttons[0];
    const last = buttons[buttons.length - 1];

    first.focus();
    fireEvent.keyDown(dialog, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);
  });
});
