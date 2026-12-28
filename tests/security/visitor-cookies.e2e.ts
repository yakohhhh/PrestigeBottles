import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { register } from "./fixtures";

// #66 (LSSI art. 22.2) : tout ce que le site dépose dans le navigateur doit être décrit
// dans la politique de cookies, avant comme après la fermeture du bandeau.
// Nom de fichier en fin d'alphabet : plus tôt, son inscription épuiserait la limite (3 par minute) de headers.e2e.ts.

const PUBLIC_PAGES = ["/", "/cookies", "/privacidad", "/login", "/register"];
const MEMBER_PAGES = ["/dashboard", "/dashboard/cave"];

/** Stockage local décrit en toutes lettres dans la politique (« Almacenamiento en el navegador »). */
const DESCRIBED_STORAGE = [
  { key: /^prestige-bottles-accessibility-(mode|fontsize)$/, text: "Preferencias de accesibilidad" },
  { key: /^prestige-bottles-accessibility-popup-shown$/, text: "Aviso de accesibilidad" },
  { key: /^prestige-bottles-cart$/, text: "Carrito" },
];

/** Noms de la première colonne du tableau ; « … » final : préfixe. */
async function readPolicy(page: Page) {
  await page.goto("/cookies");
  const cells = await page.locator("main table tbody tr td:first-child").allInnerTexts();
  const names = cells.flatMap((cell) => cell.split(",").map((name) => name.trim()));
  expect(names).toContain("pb_cookie_consent");
  return { names, text: await page.locator("main").innerText() };
}

async function undeclared(context: BrowserContext, page: Page, paths: string[], policy: Awaited<ReturnType<typeof readPolicy>>) {
  const found = new Set<string>();
  for (const path of paths) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    for (const { name, domain } of await context.cookies()) {
      const declared = policy.names.some((item) => (item.endsWith("…") ? name.startsWith(item.slice(0, -1)) : name === item));
      if (!declared || domain !== "localhost") found.add(`${path} : cookie ${name} (${domain})`);
    }
    const keys = await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)]);
    for (const key of keys) {
      if (!DESCRIBED_STORAGE.some((item) => item.key.test(key) && policy.text.includes(item.text))) found.add(`${path} : stockage ${key}`);
    }
  }
  return [...found];
}

test.use({ locale: "es-ES" });

test("every cookie and storage key is described in the policy, before and after the banner is closed", async ({ page, context }) => {
  test.setTimeout(240_000); // jusqu'à deux minutes d'attente si la suite a épuisé la limite d'inscriptions
  const policy = await readPolicy(page);

  // Première visite : rien n'est déposé tant que le visiteur n'a rien choisi.
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(await context.cookies()).toEqual([]);

  await page.getByRole("button", { name: "Sí, tengo 18 años o más" }).click();
  const banner = page.getByRole("region", { name: "Información sobre cookies" });
  await expect(banner).toBeVisible();
  expect(await undeclared(context, page, PUBLIC_PAGES, policy)).toEqual([]);
  // Le bandeau est resté ouvert : seule la réponse sur l'âge est retenue.
  expect((await context.cookies()).map((cookie) => cookie.name)).toEqual(["age_verified"]);

  await page.goto("/");
  await banner.getByRole("button", { name: "Entendido" }).click();
  await expect(banner).toHaveCount(0);
  await register(page.request, { email: `cookies-${crypto.randomUUID()}@example.test`, password: "BrowserTest123!", name: "Cookies" });
  expect(await undeclared(context, page, [...PUBLIC_PAGES, ...MEMBER_PAGES], policy)).toEqual([]);
  expect((await context.cookies()).map((cookie) => cookie.name)).toEqual(expect.arrayContaining(["pb_cookie_consent", "pb_session"]));
});
