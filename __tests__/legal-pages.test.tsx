import { act, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AvisoLegal } from "@/components/legal/aviso-legal";
import { Contacto } from "@/components/legal/contacto";
import { CookiesPolicy } from "@/components/legal/cookies";
import { Privacidad } from "@/components/legal/privacidad";
import { Terminos } from "@/components/legal/terminos";
import { metadata as legalLayoutMetadata } from "@/app/(marketing)/(legal)/layout";
import { AgeVerificationGate } from "@/components/age-verification-gate";
import { LOCALE_COOKIE, LOCALES, type Locale } from "@/i18n/locale";
import { AGE_VERIFICATION_COOKIE } from "@/lib/age-verification";
import { SESSION_COOKIE } from "@/lib/auth/session";
import { COOKIE_CONSENT_NAME } from "@/lib/cookie-consent";
import { LEGAL_PAGES, type LegalHref } from "@/lib/legal";
import { SUPABASE_COOKIE } from "@/lib/supabase/server";

let pathname = "/";
vi.mock("next/navigation", () => ({ usePathname: () => pathname, useRouter: () => ({ push: vi.fn() }) }));

const PAGES: Record<LegalHref, (props: { locale: Locale }) => React.JSX.Element> = {
  "/aviso-legal": AvisoLegal,
  "/privacidad": Privacidad,
  "/cookies": CookiesPolicy,
  "/terminos-de-uso": Terminos,
  "/contact": Contacto,
};

function headings(Page: (props: { locale: Locale }) => React.JSX.Element, locale: Locale) {
  const { unmount } = render(<Page locale={locale} />);
  const names = screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);
  unmount();
  return names;
}

afterEach(() => vi.unstubAllEnvs());

describe("pages légales du pilote (#37)", () => {
  for (const { href, title } of LEGAL_PAGES) {
    for (const locale of LOCALES) {
      it(`${href} (${locale}) : titre, langue, contenu provisoire`, () => {
        const Page = PAGES[href];
        render(<Page locale={locale} />);
        expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(title[locale]);
        expect(screen.getByRole("main")).toHaveAttribute("lang", locale);
        expect(screen.getByRole("note")).toHaveTextContent(locale === "es" ? /Contenido provisional/ : /Contenu provisoire/);
      });
    }

    it(`${href} : mêmes sections en espagnol et en français`, () => {
      expect(headings(PAGES[href], "es").length).toBe(headings(PAGES[href], "fr").length);
    });
  }

  it("sont hors index tant que les textes sont provisoires", () => {
    expect(legalLayoutMetadata.robots).toEqual({ index: false, follow: true });
  });

  it("aviso legal : une section par point de la LSSI art. 10.1 a) à g)", () => {
    const names = headings(AvisoLegal, "es");
    for (const point of [
      "Titular del sitio",
      "Inscripción registral",
      "Autorización administrativa",
      "Profesión regulada",
      "Número de identificación fiscal",
      "Precios",
      "Códigos de conducta",
    ]) {
      expect(names).toContain(point);
    }
  });

  it("privacidad : chaque prestataire avec son pays", () => {
    render(<Privacidad locale="es" />);
    const providers = screen.getByRole("heading", { name: "Proveedores y países" }).nextElementSibling as HTMLElement;
    expect(within(providers).getByText(/Supabase Inc\./).closest("li")).toHaveTextContent(/Estados Unidos.*Irlanda/);
    expect(within(providers).getByText(/Vercel Inc\./).closest("li")).toHaveTextContent(/Estados Unidos.*Irlanda/);
    expect(within(providers).getByText(/OCR/).closest("li")).toHaveTextContent(/sin ningún tercero/);
  });

  it("cookies : liste chaque cookie posé par le code", () => {
    render(<CookiesPolicy locale="es" />);
    const table = screen.getByRole("table");
    for (const name of [SUPABASE_COOKIE, SESSION_COOKIE, LOCALE_COOKIE, AGE_VERIFICATION_COOKIE, COOKIE_CONSENT_NAME]) {
      expect(within(table).getAllByText(new RegExp(`(^|, )${name}\\b`)).length).toBeGreaterThan(0);
    }
    expect(within(table).getByText(LOCALE_COOKIE).closest("tr")).toHaveTextContent("365 días");
  });

  it("contact : publie l'adresse configurée, sinon l'annonce en attente sans en inventer", () => {
    vi.stubEnv("NEXT_PUBLIC_CONTACT_EMAIL", "");
    const { unmount } = render(<Contacto locale="es" />);
    expect(screen.getByText("dirección de correo pendiente de publicación")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /@/ })).not.toBeInTheDocument();
    unmount();

    vi.stubEnv("NEXT_PUBLIC_CONTACT_EMAIL", " hola@example.test ");
    render(<Contacto locale="fr" />);
    expect(screen.getByRole("link", { name: "hola@example.test" })).toHaveAttribute("href", "mailto:hola@example.test");
  });

  it("restent lisibles sans déclaration d'âge, contrairement au reste du site", async () => {
    vi.useFakeTimers();
    try {
      pathname = "/privacidad";
      const { unmount } = render(<AgeVerificationGate />);
      await act(async () => vi.runAllTimers());
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      unmount();

      pathname = "/";
      render(<AgeVerificationGate />);
      await act(async () => vi.runAllTimers());
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
      pathname = "/";
    }
  });
});
