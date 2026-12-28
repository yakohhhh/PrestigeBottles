import { readFileSync } from "node:fs";
import { render, screen, within } from "@testing-library/react";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { afterEach, describe, expect, it, vi } from "vitest";
import LegalLayout from "@/app/(marketing)/(legal)/layout";
import CartPage from "@/app/(marketing)/cart/page";
import ProductsLayout from "@/app/(marketing)/products/layout";
import AgeRefusedPage from "@/app/age-refused/page";
import { AuthShell } from "@/components/auth/auth-shell";
import { ValuationMethodSteps } from "@/components/dashboard/valuation-method-steps";
import { PricingSection } from "@/components/landing/LandingComponents";
import { CookiesPolicy } from "@/components/legal/cookies";
import { Privacidad } from "@/components/legal/privacidad";
import { RegisterDto } from "@/backend/src/auth/dto/register.dto";
import { LOCKOUT_DURATION_MS, MAX_TRACKED, TRUSTED_CLIENT_TTL_MS } from "@/backend/src/auth/login-lockout";
import { LEGAL_PAGES } from "@/lib/legal";
import es from "@/messages/es.json";
import fr from "@/messages/fr.json";

vi.mock("next/navigation", () => ({
  usePathname: () => "/products",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
// Contenu du panier (contexte, stockage local) sans objet ici : seul le pied de page est vérifié.
vi.mock("@/components/cart/cart-page-content", () => ({ CartPageContent: () => null }));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

/** Élément de liste « Tentatives de connexion » de la section des durées de conservation. */
function loginRetentionItem(locale: "es" | "fr") {
  render(<Privacidad locale={locale} />);
  const heading = locale === "es" ? "Cuánto tiempo los conservamos" : "Durées de conservation";
  const list = screen.getByRole("heading", { name: heading }).nextElementSibling as HTMLElement;
  return within(list).getByText(locale === "es" ? /^Intentos de conexión/ : /^Tentatives de connexion/);
}

describe("#321 politique de confidentialité", () => {
  it("conservation des tentatives de connexion : en mémoire, purge à 10 000 entrées, pas « 15 minutes »", () => {
    const fr = loginRetentionItem("fr");
    // Séparateur de milliers insécable en français : comparé après normalisation des espaces.
    expect(fr).toHaveTextContent(`${new Intl.NumberFormat("fr").format(MAX_TRACKED).replace(/\s/g, " ")} enregistrements`);
    expect(fr).toHaveTextContent(`bloquée ${LOCKOUT_DURATION_MS / 60_000} minutes`);
    expect(fr).toHaveTextContent(`${TRUSTED_CLIENT_TTL_MS / 86_400_000} jours`);
    expect(fr).toHaveTextContent(/redémarrage/);
    expect(fr).not.toHaveTextContent(/en mémoire, 15 minutes/);
    // Les verrous et la reconnaissance portent sur l'adresse IP (ou /64) et le compte, pas sur un appareil.
    expect(fr).toHaveTextContent(/reconnaissons cette adresse IP pour ce compte/);
    expect(fr).not.toHaveTextContent(/appareil/);
    // Unités accordées par Intl : « 1 minute », jamais « 1 minutes ».
    expect(fr).toHaveTextContent(/au bout de 1 minute \(/);
    // Compteurs partagés en base (#211) : empreinte HMAC, effacée une heure après expiration.
    expect(fr).toHaveTextContent(/base de données \(Supabase\) sous forme d'empreinte HMAC/);
    expect(fr).toHaveTextContent(/plus d'une heure après son expiration/);
  });

  it("conservación de los intentos de conexión, en español", () => {
    const es = loginRetentionItem("es");
    expect(es).toHaveTextContent("10.000 registros");
    expect(es).toHaveTextContent(/se reinician/);
    expect(es).not.toHaveTextContent(/en memoria, 15 minutos/);
    expect(es).toHaveTextContent(/reconocemos esa dirección IP para esa cuenta durante 30 días/);
    expect(es).not.toHaveTextContent(/dispositivo/);
    expect(es).toHaveTextContent(/se bloquea durante 15 minutos/);
    expect(es).toHaveTextContent(/al cabo de 1 minuto \(/);
    expect(es).toHaveTextContent(/\(Supabase\) en forma de huella HMAC/);
  });

  it("les durées restent accordées si une constante change (fenêtre de comptage de 2 minutes)", async () => {
    vi.resetModules();
    vi.doMock("@/backend/src/common/shared-rate-limit", async (importOriginal) => ({
      ...(await importOriginal<typeof import("@/backend/src/common/shared-rate-limit")>()),
      WINDOW_SECONDS: 120,
    }));
    try {
      const { Privacidad: Mocked } = await import("@/components/legal/privacidad");
      const { unmount } = render(<Mocked locale="fr" />);
      expect(screen.getByText(/^Tentatives de connexion/)).toHaveTextContent(/au bout de 2 minutes \(/);
      unmount();
      render(<Mocked locale="es" />);
      expect(screen.getByText(/^Intentos de conexión/)).toHaveTextContent(/al cabo de 2 minutos \(/);
    } finally {
      vi.doUnmock("@/backend/src/common/shared-rate-limit");
      vi.resetModules();
    }
  });

  it("données obligatoires à l'inscription : celles qu'exige le DTO, nom et déclaration de majorité compris", async () => {
    const errors = await validate(plainToInstance(RegisterDto, { email: "a@example.test", password: "motdepasse" }));
    expect(errors.map((error) => error.property).sort()).toEqual(["adultDeclaration", "name"]);

    const { unmount } = render(<Privacidad locale="fr" />);
    expect(screen.getByText(/obligatoires pour créer le compte/)).toHaveTextContent(
      /e-mail, le mot de passe, le nom et la déclaration de majorité/,
    );
    expect(screen.queryByText(/Les autres données sont facultatives/)).toBeNull();
    unmount();

    render(<Privacidad locale="es" />);
    expect(screen.getByText(/son obligatorios/)).toHaveTextContent(
      /el correo, la contraseña, el nombre y la declaración de que eres mayor de edad/,
    );
    expect(screen.queryByText(/Los demás datos son opcionales/)).toBeNull();
  });
});

describe("#321 liens légaux sur les pages publiques", () => {
  function expectLegalLinks() {
    const nav = screen.getByRole("navigation", { name: "Informations légales" });
    for (const { href, title } of LEGAL_PAGES) {
      expect(within(nav).getByRole("link", { name: title.fr })).toHaveAttribute("href", href);
    }
  }

  it("catalogue et fiche produit (layout de /products)", () => {
    render(<ProductsLayout>catalogue</ProductsLayout>);
    expectLegalLinks();
  });

  it("pages légales", () => {
    render(<LegalLayout>texte</LegalLayout>);
    expectLegalLinks();
  });

  it("écrans de compte", () => {
    render(<AuthShell>formulaire</AuthShell>);
    expectLegalLinks();
  });

  it("panier", () => {
    render(<CartPage />);
    expectLegalLinks();
  });

  it("page de refus de la barrière d'âge", () => {
    render(<AgeRefusedPage />);
    expectLegalLinks();
  });
});

describe("#321 bandeau et politique cookies", () => {
  it("la politique cookies nomme le bouton du bandeau dans chaque langue", () => {
    const { unmount } = render(<CookiesPolicy locale="es" />);
    expect(screen.getByText(new RegExp(`«${es.cookieConsent.reopen}»`))).toBeInTheDocument();
    unmount();
    render(<CookiesPolicy locale="fr" />);
    expect(screen.getByText(new RegExp(`« ${fr.cookieConsent.reopen} »`))).toBeInTheDocument();
  });
});

describe("#321 suites de #315", () => {
  it("Valorisation : l'étape du rapport signé par un expert disparaît quand les rapports sont gelés", () => {
    vi.stubEnv("NODE_ENV", "production");
    render(<ValuationMethodSteps />);
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
    expect(screen.queryByRole("heading", { name: "Rapport" })).toBeNull();
    expect(screen.queryByText(/signature d'un expert/)).toBeNull();
    expect(screen.getByRole("list").className).toContain("md:grid-cols-4");
  });

  it("Valorisation : l'étape reste quand les rapports sont réactivés", () => {
    render(<ValuationMethodSteps />);
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
    expect(screen.getByRole("heading", { name: "Rapport" })).toBeInTheDocument();
    expect(fr.valuation.methodNote).not.toMatch(/rapport/i);
    expect(es.valuation.methodNote).not.toMatch(/informe/i);
  });

  it("les offres des paramètres sont celles de docs/offres.md, sans la Marketplace gelée", () => {
    const reference = readFileSync("docs/offres.md", "utf8");
    const plans = fr.account.settings.plans;
    for (const plan of [plans.decouverte, plans.patrimoine, plans.expert]) {
      expect(reference).toContain(`| **${plan.name}** | ${plan.price} |`);
    }
    const prix = (catalogue: typeof fr | typeof es) =>
      Object.values(catalogue.account.settings.plans).map((plan) => plan.price.replace(/\/.*/, ""));
    expect(prix(es)).toEqual(prix(fr));
    expect(JSON.stringify([plans, es.account.settings.plans])).not.toMatch(/marketplace/i);
  });

  it("la grille des offres de la landing passe directement à 3 colonnes", () => {
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    render(<PricingSection />);
    const grid = screen.getByRole("heading", { name: "Découverte" }).closest("ul") as HTMLElement;
    expect(within(grid).getAllByRole("listitem", { hidden: true }).filter((item) => item.parentElement === grid)).toHaveLength(3);
    expect(grid.className).toMatch(/\bmd:grid-cols-3\b/);
    expect(grid.className).not.toMatch(/grid-cols-2/);
  });
});
