import { expect, type APIRequestContext, type Page } from "@playwright/test";

// Références de test : le catalogue ne contient plus aucune donnée de
// démonstration, chaque parcours crée donc ce qu'il lit. Prix ≥ 50 €, vins et
// champagnes uniquement (règles d'éligibilité du catalogue).
const COLORS = [
  { category: "vins", subcategory: "vins-rouges", region: "Bordeaux", alcoholPercentage: 13.5 },
  { category: "vins", subcategory: "vins-blancs", region: "Bourgogne", alcoholPercentage: 13 },
  { category: "champagnes", subcategory: "champagnes-millesimes", region: "Champagne", alcoholPercentage: 12 },
] as const;

export const FIXTURE_COUNT = 15;

/**
 * Le mot de passe administrateur est transmis par l'environnement du runner
 * (playwright.config.ts) : la config est rechargée dans chaque worker, avec un
 * autre mot de passe aléatoire, d'où ces variables partagées.
 */
function adminCredentials() {
  const email = process.env.PB_E2E_ADMIN_EMAIL;
  const password = process.env.PB_E2E_ADMIN_PASSWORD;
  if (!email || !password) throw new Error("PB_E2E_ADMIN_EMAIL / PB_E2E_ADMIN_PASSWORD manquants (playwright.config.ts)");
  return { email, password };
}

/** Crée le catalogue de test (idempotent : un slug déjà pris renvoie 409). */
export async function seedCatalog(request: APIRequestContext) {
  const login = await request.post("/api/auth/login", { data: adminCredentials() });
  expect(login.status()).toBe(200);
  for (let index = 0; index < FIXTURE_COUNT; index += 1) {
    const color = COLORS[index % COLORS.length];
    const response = await request.post("/backend-api/products", {
      data: {
        name: index === 0 ? "Château Test Margaux" : `Cuvée de test ${index + 1}`,
        description: "Référence créée par les tests navigateur.",
        price: 60 + index * 25,
        category: color.category,
        subcategory: color.subcategory,
        brand: `Domaine de test ${index + 1}`,
        volume: 750,
        alcoholPercentage: color.alcoholPercentage,
        vintage: String(2010 + index),
        region: color.region,
        stock: 3,
      },
    });
    expect([201, 409]).toContain(response.status());
  }
  await request.post("/api/auth/logout");
}

/** Inscription par l'API : le cookie de session est posé dans le contexte du navigateur. */
export async function register(request: APIRequestContext, credentials: { email: string; password: string; name?: string }) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await request.post("/api/auth/register", { data: { name: "Cart test", ...credentials, adultDeclaration: true } });
    if (response.status() !== 429) {
      expect(response.status()).toBe(201);
      return;
    }
    // Les autres fichiers ont pu épuiser la limite (3 inscriptions par minute et par client).
    const body = (await response.json().catch(() => ({}))) as { retryAfter?: number };
    const seconds = Number(response.headers()["retry-after"] ?? body.retryAfter ?? 60);
    await new Promise((resolve) => setTimeout(resolve, (Math.min(seconds, 65) + 1) * 1_000));
  }
  throw new Error("Inscription refusée : limite de débit toujours atteinte");
}

interface AuthTexts {
  emailLabel: string;
  passwordLabel: string;
  confirmPasswordLabel: string;
  register: { nameLabel: string; adultDeclaration: string; submit: string };
}

/** Inscription par le formulaire, jusqu'à la cave ; attend si la limite d'inscriptions est atteinte. */
export async function registerInBrowser(page: Page, texts: AuthTexts) {
  await page.goto("/register?callbackUrl=%2Fdashboard%2Fcave");
  // Laisse la page s'hydrater avant d'agir (piste évoquée dans #374).
  await page.waitForLoadState("networkidle");
  await page.getByLabel(texts.register.nameLabel, { exact: true }).fill("Parcours test");
  await page.getByLabel(texts.emailLabel, { exact: true }).fill(`parcours-${crypto.randomUUID()}@example.test`);
  await page.getByLabel(texts.passwordLabel, { exact: true }).fill("BrowserTest123!");
  await page.getByLabel(texts.confirmPasswordLabel, { exact: true }).fill("BrowserTest123!");
  // Conditions d'utilisation : première case, son libellé contient des liens.
  await page.getByRole("checkbox").first().check();
  await page.getByRole("checkbox", { name: texts.register.adultDeclaration }).check();
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const answer = page.waitForResponse("**/api/auth/register");
    await page.getByRole("button", { name: texts.register.submit, exact: true }).click();
    const response = await answer;
    if (response.status() !== 429) {
      expect(response.status()).toBe(201);
      await expect(page).toHaveURL(/\/dashboard\/cave$/, { timeout: 15_000 });
      return;
    }
    const seconds = Number(response.headers()["retry-after"] ?? 60);
    await page.waitForTimeout((Math.min(seconds, 65) + 1) * 1_000);
  }
  throw new Error("Inscription refusée : limite de débit toujours atteinte");
}
