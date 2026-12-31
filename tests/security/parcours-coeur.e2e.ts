import { expect, test, type Locator, type Page } from "@playwright/test";
import { renderEan13 } from "../../backend/src/ocr/testing/ean13";
import es from "../../messages/es.json";
import fr from "../../messages/fr.json";
import { registerInBrowser } from "./fixtures";

// Cœur du produit (#212), dans un vrai navigateur et dans les deux langues : inscription, vin coté
// (fourchette), scan d'une photo à code-barres jusqu'à la cave, vin sans vente (abstention sans chiffre).

const BASE_URL = "http://localhost:3000";
const MESSAGES = { fr, es };
/** Code « magasin » (préfixe 2) : jamais attribué à un produit, donc inconnu de toute base. */
const BARCODE = "2000000000015";
const UNSOLD = { name: "Cuvée Sans Vente", vintage: "2018" };

interface QuotedWine { wineName: string; vintage: string; basis: string; comparablesCount: number }

/**
 * Un vin coté sur exactement 3 ventes, le minimum. Choisi au moment du test : une vente sort du calcul
 * après 36 mois, un vin écrit en dur finirait par perdre sa cote.
 */
async function quotedWine(page: Page): Promise<QuotedWine> {
  // Première lecture des ventes au démarrage du serveur : elle peut encore tourner.
  let found: QuotedWine | undefined;
  await expect.poll(async () => {
    const response = await page.request.get("/backend-api/market/wines?pageSize=100");
    const { items = [] } = (await response.json()) as { items?: QuotedWine[] };
    found = items.find((wine) => wine.basis === "ventes-comparables" && wine.comparablesCount === 3 && /^\d{4}$/.test(wine.vintage));
    return Boolean(found);
  }, { message: "aucun vin coté sur 3 ventes dans les données versionnées (faits-publics.data.ts)", timeout: 45_000, intervals: [2_000] }).toBe(true);
  return found!;
}

const digits = (text: string) => text.replace(/\D/g, "");

/** Valeur affichée juste sous un libellé de la fiche. */
function valueUnder(scope: Locator, label: string): Locator {
  return scope.getByText(label, { exact: true }).locator("xpath=following-sibling::p[1]");
}

async function openSheet(page: Page, name: string, linkText: string): Promise<{ sheet: Locator; insight: { valuation: Record<string, unknown> } }> {
  await page.goto("/dashboard/cave");
  const loaded = page.waitForResponse((response) => /\/insights\/bottles\/[\w-]+$/.test(new URL(response.url()).pathname) && response.ok());
  await page.getByRole("link", { name: linkText.replace("{name}", name), exact: true }).click();
  const insight = (await (await loaded).json()) as { valuation: Record<string, unknown> };
  const sheet = page.locator("main");
  await expect(sheet.getByRole("heading", { level: 1 })).toContainText(name);
  return { sheet, insight };
}

test("lien d'évitement : premier arrêt du clavier, il mène au contenu", async ({ page, context }) => {
  await context.addCookies([
    { name: "age_verified", value: "true", url: BASE_URL },
    { name: "pb_cookie_consent", value: "essential", url: BASE_URL },
  ]);
  await context.addInitScript(() => localStorage.setItem("prestige-bottles-accessibility-mode", "normal"));
  await page.goto("/products");
  await page.waitForLoadState("networkidle");
  await page.keyboard.press("Tab");
  const link = page.getByRole("link", { name: "Aller au contenu" });
  await expect(link).toBeFocused();
  await expect(link).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(page.locator("#contenu")).toBeFocused();
  // Le focus a sauté l'en-tête : l'arrêt suivant est dans le contenu.
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => Boolean(document.activeElement?.closest("#contenu")))).toBe(true);
});

for (const locale of ["fr", "es"] as const) {
  test(`parcours cœur (${locale}) : inscription, cote, scan et abstention`, async ({ page, context }) => {
    test.setTimeout(240_000); // jusqu'à une minute d'attente si la suite a épuisé la limite d'inscriptions
    const t = MESSAGES[locale];
    await context.addCookies([
      { name: "pb_locale", value: locale, url: BASE_URL },
      { name: "age_verified", value: "true", url: BASE_URL },
      { name: "pb_cookie_consent", value: "essential", url: BASE_URL },
    ]);
    await context.addInitScript(() => localStorage.setItem("prestige-bottles-accessibility-mode", "normal"));

    await registerInBrowser(page, t.auth);
    // Lien d'évitement de l'espace client, dans la langue du compte.
    await page.waitForLoadState("networkidle");
    await page.getByRole("link", { name: t.nav.skipToContent }).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#contenu")).toBeFocused();
    const wine = await quotedWine(page);
    const dialog = page.getByRole("dialog", { name: t.scan.title });
    const add = dialog.getByRole("button", { name: t.scan.add });

    await test.step("vin avec 3 ventes distinctes : une fourchette", async () => {
      await page.getByRole("button", { name: t.cellar.scan }).first().click();
      await dialog.getByRole("button", { name: t.scan.addWithoutPhoto }).click();
      await dialog.getByLabel(t.scan.wineName, { exact: true }).fill(wine.wineName);
      await dialog.getByLabel(t.scan.vintage, { exact: true }).fill(wine.vintage);
      // Région proposée d'après le référentiel : le bouton s'active sans la choisir.
      await expect(add).toBeEnabled();
      await add.click();
      await expect(dialog).toBeHidden();

      const { sheet, insight } = await openSheet(page, wine.wineName, t.cellar.viewSheet);
      const { estimatedLow, estimatedMid, estimatedHigh, comparablesUsed } = insight.valuation as {
        estimatedLow: number; estimatedMid: number; estimatedHigh: number; comparablesUsed: { saleDate: string }[];
      };
      expect(new Set(comparablesUsed.map((sale) => sale.saleDate)).size).toBeGreaterThanOrEqual(3);
      expect(estimatedLow).toBeGreaterThan(0);
      expect(estimatedLow).toBeLessThanOrEqual(estimatedMid);
      expect(estimatedMid).toBeLessThanOrEqual(estimatedHigh);
      // L'écran montre ces chiffres, sans décimale ajoutée ni autre valeur.
      await expect.poll(async () => digits(await valueUnder(sheet, t.bottle.marketQuote).innerText())).toBe(String(estimatedMid));
      const range = await valueUnder(sheet, t.bottle.range).locator("span:not(.sr-only):not([aria-hidden])").allInnerTexts();
      expect(range.map(digits)).toEqual([String(estimatedLow), String(estimatedHigh)]);
      await expect(sheet.getByText(t.notice.insufficientTitle)).toHaveCount(0);
    });

    await test.step("photo à code-barres : lue, complétée, ajoutée à la cave", async () => {
      await page.goto("/dashboard/cave");
      await page.getByRole("button", { name: t.cellar.scan }).first().click();
      await dialog.locator('input[type="file"]').setInputFiles({ name: "contre-etiquette.png", mimeType: "image/png", buffer: await renderEan13(BARCODE) });
      await expect(dialog.getByText(BARCODE)).toBeVisible({ timeout: 60_000 });
      // Code inconnu : rien n'est inventé, l'ajout attend le nom, le millésime et la région.
      await expect(add).toBeDisabled();
      await dialog.getByLabel(t.scan.wineName, { exact: true }).fill(UNSOLD.name);
      await dialog.getByLabel(t.scan.vintage, { exact: true }).fill(UNSOLD.vintage);
      await dialog.getByLabel(t.bottleFields.country, { exact: true }).selectOption("FR");
      await dialog.getByLabel(t.bottleFields.region, { exact: true }).selectOption("Loire");
      await add.click();
      await expect(dialog).toBeHidden();
      await expect(page.getByText(UNSOLD.name).first()).toBeVisible();

      const cellar = (await (await page.request.get("/backend-api/bottles?pageSize=100")).json()) as { items: { nom: string; barcode?: string }[] };
      expect(cellar.items.find((bottle) => bottle.nom === UNSOLD.name)?.barcode).toBe(BARCODE);
    });

    await test.step("vin sans vente : « données insuffisantes », aucun chiffre", async () => {
      const { sheet, insight } = await openSheet(page, UNSOLD.name, t.cellar.viewSheet);
      expect(insight.valuation).toMatchObject({ status: "donnees-insuffisantes", estimatedLow: null, estimatedMid: null, estimatedHigh: null });
      await expect(sheet.getByText(t.notice.insufficientTitle).first()).toBeVisible();
      await expect(valueUnder(sheet, t.bottle.marketQuote)).toHaveText("—");
      await expect(valueUnder(sheet, t.bottle.range)).toHaveText("—");
    });
  });
}
