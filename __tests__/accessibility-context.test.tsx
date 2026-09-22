import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { AccessibilityProvider, useAccessibility } from "@/context/accessibility-context";

const MODE_KEY = "prestige-bottles-accessibility-mode";
const FONT_KEY = "prestige-bottles-accessibility-fontsize";

function Probe() {
  const { mode, setMode, isAccessible, fontSize, setFontSize } = useAccessibility();
  return (
    <div>
      <span data-testid="mode">{mode}</span>
      <span data-testid="accessible">{String(isAccessible)}</span>
      <span data-testid="font">{fontSize}</span>
      <button onClick={() => setMode("accessible")}>go-accessible</button>
      <button onClick={() => setMode("normal")}>go-normal</button>
      <button onClick={() => setFontSize("xlarge")}>font-xlarge</button>
    </div>
  );
}

describe("AccessibilityProvider", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("démarre en mode normal par défaut", () => {
    render(
      <AccessibilityProvider>
        <Probe />
      </AccessibilityProvider>,
    );
    expect(screen.getByTestId("mode").textContent).toBe("normal");
    expect(screen.getByTestId("accessible").textContent).toBe("false");
    expect(screen.getByTestId("font").textContent).toBe("normal");
  });

  it("hydrate le mode et la taille de police depuis localStorage", async () => {
    localStorage.setItem(MODE_KEY, "accessible");
    localStorage.setItem(FONT_KEY, "large");

    render(
      <AccessibilityProvider>
        <Probe />
      </AccessibilityProvider>,
    );

    expect(await screen.findByText("accessible", { selector: '[data-testid="mode"]' })).toBeInTheDocument();
    expect(screen.getByTestId("font").textContent).toBe("large");
    expect(screen.getByTestId("accessible").textContent).toBe("true");
  });

  it("ignore les valeurs corrompues dans localStorage", () => {
    localStorage.setItem(MODE_KEY, "banana");
    localStorage.setItem(FONT_KEY, "giant");

    render(
      <AccessibilityProvider>
        <Probe />
      </AccessibilityProvider>,
    );

    expect(screen.getByTestId("mode").textContent).toBe("normal");
    expect(screen.getByTestId("font").textContent).toBe("normal");
  });

  it("persiste la bascule de mode et expose les data-attributes", async () => {
    const { container } = render(
      <AccessibilityProvider>
        <Probe />
      </AccessibilityProvider>,
    );

    await act(async () => {
      screen.getByText("go-accessible").click();
    });

    expect(localStorage.getItem(MODE_KEY)).toBe("accessible");
    expect(container.querySelector('[data-accessibility="accessible"]')).not.toBeNull();
  });

  it("réinitialise la taille de police au retour en mode normal", async () => {
    render(
      <AccessibilityProvider>
        <Probe />
      </AccessibilityProvider>,
    );

    await act(async () => {
      screen.getByText("go-accessible").click();
    });
    await act(async () => {
      screen.getByText("font-xlarge").click();
    });
    expect(screen.getByTestId("font").textContent).toBe("xlarge");
    expect(localStorage.getItem(FONT_KEY)).toBe("xlarge");

    await act(async () => {
      screen.getByText("go-normal").click();
    });
    expect(screen.getByTestId("font").textContent).toBe("normal");
    expect(localStorage.getItem(FONT_KEY)).toBe("normal");
    expect(localStorage.getItem(MODE_KEY)).toBe("normal");
  });
});
