import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { expect, test, type Page } from "@playwright/test";
import type { AxeResults, RunOptions } from "axe-core";
import { register } from "./fixtures";

// #212 : aucune violation WCAG 2.1 A ou AA « serious » ou « critical » relevée par axe.
// axe ne voit qu'une partie des défauts : ce test ne remplace pas une relecture au clavier et au lecteur d'écran.
// Nom de fichier en fin d'alphabet : plus tôt, son inscription épuiserait la limite (3 par minute) de headers.e2e.ts.

const PUBLIC_PAGES = ["/", "/products", "/login", "/register", "/contact", "/cart", "/aviso-legal", "/privacidad"];
const MEMBER_PAGES = ["/dashboard", "/dashboard/cave", "/dashboard/marche", "/dashboard/valorisation", "/dashboard/recommandations", "/dashboard/liquidite", "/dashboard/settings", "/dashboard/profil"];

const axeSource = readFileSync(createRequire(`${process.cwd()}/package.json`).resolve("axe-core/axe.min.js"), "utf8");
const OPTIONS: RunOptions = { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] };

// La CSP interdit le script injecté par le test ; elle est contrôlée par headers.e2e.ts. Sans animation : contrastes mesurés à l'état final.
test.use({ bypassCSP: true, contextOptions: { reducedMotion: "reduce" } });

test.beforeEach(async ({ page, context }) => {
  const url = "http://localhost:3000";
  await context.addCookies([{ name: "age_verified", value: "true", url }, { name: "pb_locale", value: "es", url }]);
  await page.addInitScript(() => {
    localStorage.setItem("prestige-bottles-accessibility-popup-shown", "true");
    localStorage.setItem("prestige-bottles-accessibility-mode", "normal");
  });
});

async function violations(page: Page, path: string): Promise<string[]> {
  await page.goto(path);
  await expect(page.locator("h1, h2").first()).toBeVisible();
  // Fin des chargements et des transitions.
  await page.waitForTimeout(800);
  await page.evaluate(axeSource);
  const results = await page.evaluate(
    (options) => (window as unknown as { axe: { run(root: Document, options: unknown): Promise<AxeResults> } }).axe.run(document, options),
    OPTIONS,
  );
  return results.violations
    .filter(({ impact }) => impact === "serious" || impact === "critical")
    .flatMap(({ id, nodes }) => nodes.map((node) => `${path} ${id} : ${node.target.join(" ")}`));
}

test("public pages have no serious accessibility violation", async ({ page }) => {
  test.setTimeout(90_000);
  const found: string[] = [];
  for (const path of PUBLIC_PAGES) found.push(...(await violations(page, path)));
  expect(found).toEqual([]);
});

test("member pages have no serious accessibility violation", async ({ page }) => {
  test.setTimeout(180_000);
  await register(page.request, { email: `axe-${crypto.randomUUID()}@example.test`, password: "BrowserTest123!" });
  const found: string[] = [];
  for (const path of MEMBER_PAGES) {
    found.push(...(await violations(page, path)));
    // Une session refusée renverrait vers la connexion, déjà contrôlée : le test passerait pour rien.
    expect(new URL(page.url()).pathname).toBe(path);
  }
  expect(found).toEqual([]);
});
