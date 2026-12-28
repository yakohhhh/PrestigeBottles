import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { register } from "./fixtures";

// Parcours pilote en espagnol (#203) : chaque écran du parcours, compte « es »
// compris, ne doit afficher aucun mot témoin du français.

const BASE_URL = "http://localhost:3000";
// Mots du parcours français absents de l'espagnol. Bornes Unicode : `\b` ignore les lettres accentuées.
const FRENCH = /(?<!\p{L})(votre|vos|vous|aucune?|bouteilles?|millésimes?|valorisation|connexion|mot de passe|déconnexion|liquidité|paramètres|tableau de bord|données|réessayez)(?!\p{L})/iu;

async function prepare(context: BrowserContext) {
  await context.addCookies([
    { name: "pb_locale", value: "es", url: BASE_URL },
    { name: "age_verified", value: "true", url: BASE_URL },
    { name: "pb_cookie_consent", value: "essential", url: BASE_URL },
  ]);
  await context.addInitScript(() => {
    localStorage.setItem("prestige-bottles-accessibility-mode", "normal");
  });
}

/** Ouvre la page, attend la fin des chargements et vérifie la langue du texte affiché. */
async function expectSpanish(page: Page, path: string, spanish: string | RegExp) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  // `html` reste en français (site vitrine) : les écrans traduits portent leur propre `lang`.
  await expect(page.locator('[lang="es"]').first()).toBeAttached();
  await expect(page.getByText(spanish).first()).toBeVisible();
  const text = await page.locator("body").innerText();
  const found = text.match(FRENCH);
  const context = found ? text.slice(Math.max(0, found.index! - 60), found.index! + 60) : undefined;
  expect(context, `${path} : mot français « ${found?.[0]} » affiché`).toBeUndefined();
}

test.beforeEach(async ({ context }) => {
  await prepare(context);
});

test("pages d'authentification et erreur de connexion en espagnol", async ({ page }) => {
  await expectSpanish(page, "/register", "Crear una cuenta");
  await expectSpanish(page, "/forgot-password", "Contraseña olvidada");
  await expectSpanish(page, "/login", "¿Has olvidado la contraseña?");

  await page.locator('input[name="email"]').fill(`pilote-${crypto.randomUUID()}@example.test`);
  await page.locator('input[name="password"]').fill("MauvaisMotDePasse123!");
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(page.getByText("Correo electrónico o contraseña incorrectos.")).toBeVisible();

  // Erreur d'API par le relais : code stable, texte en espagnol (#204).
  const refused = await page.request.get("/backend-api/bottles");
  expect(refused.status()).toBe(401);
  expect(await refused.json()).toMatchObject({ code: "token-manquant", message: "Falta el token de sesión" });
});

test("parcours connecté en espagnol : cave, fiche, valorisation, marché", async ({ page }) => {
  test.setTimeout(240_000); // jusqu'à deux minutes d'attente si la suite a épuisé la limite d'inscriptions
  await register(page.request, { email: `pilote-${crypto.randomUUID()}@example.test`, password: "BrowserTest123!", name: "Piloto" });
  const created = await page.request.post("/backend-api/bottles", {
    data: {
      nom: "Vega Sicilia Único", appellation: "Ribera del Duero", region: "RiberaDelDuero", millesime: "2012",
      quantite: 2, valeurUnitaire: 450, confiance: 60, liquidite: 70, tendance12m: 4,
    },
  });
  expect(created.status()).toBe(201);
  const { id } = (await created.json()) as { id: string };

  await expectSpanish(page, "/dashboard", "Panel de control");
  await expectSpanish(page, "/dashboard/cave", "Vega Sicilia Único");
  await expectSpanish(page, `/dashboard/bottle/${id}`, "Vega Sicilia Único");
  await expectSpanish(page, "/dashboard/valorisation", "Valoración");
  await expectSpanish(page, "/dashboard/marche", "Datos de mercado");
  await expectSpanish(page, "/dashboard/liquidite", "Índice de liquidez");
  await expectSpanish(page, "/dashboard/recommandations", "Acciones recomendadas");
  await expectSpanish(page, "/dashboard/profil", "Mis datos");
});
