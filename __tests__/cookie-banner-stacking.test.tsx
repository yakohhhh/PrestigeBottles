import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AGE_VERIFICATION_COOKIE } from "@/lib/age-verification";

const { CookieConsentBanner } = await import("@/components/cookie-consent-banner");
const { ScanBottleDialog } = await import("@/components/dashboard/ScanBottleDialog");

/** Niveau d'empilement Tailwind (`z-40`, `z-[9998]`) de l'élément ou de son premier ancêtre positionné qui en porte un. */
function zIndex(element: HTMLElement | null): number {
  for (let node = element; node; node = node.parentElement) {
    const match = node.className.match(/(?:^|\s)z-\[?(\d+)\]?(?:\s|$)/);
    if (match) return Number(match[1]);
  }
  return 0;
}

describe("bandeau cookies et fenêtres modales (#266)", () => {
  beforeEach(() => {
    document.cookie = "pb_cookie_consent=; path=/; max-age=0";
    document.cookie = `${AGE_VERIFICATION_COOKIE}=true; Path=/`;
  });

  afterEach(() => {
    document.cookie = `${AGE_VERIFICATION_COOKIE}=; Max-Age=0; Path=/`;
  });

  it("la fenêtre de scan passe au-dessus du bandeau : « Ajouter à ma cave » n'est plus recouvert", () => {
    render(
      <>
        <CookieConsentBanner />
        <ScanBottleDialog onClose={vi.fn()} onBottleAdded={vi.fn()} />
      </>,
    );
    const banner = screen.getByRole("region", { name: "Information sur les cookies" });
    const dialog = screen.getByRole("dialog");
    expect(zIndex(dialog)).toBeGreaterThan(zIndex(banner));
  });
});
