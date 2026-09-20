import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccessibilityPopup } from "@/components/ui/accessibility-popup";
import { AccessibilityProvider } from "@/context/accessibility-context";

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
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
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
});
