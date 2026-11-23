import { expect, test, type BrowserContext } from "@playwright/test";

// /dashboard/* est protégé par session (issue #23) : les parcours checkout
// se font connecté, la vérification d'âge restant contrôlée indépendamment.
let sessionCookies: Awaited<ReturnType<BrowserContext["cookies"]>> = [];

test.beforeAll(async ({ request }) => {
  const response = await request.post("/api/auth/register", {
    data: { email: `age-${crypto.randomUUID()}@example.test`, password: "BrowserTest123!", name: "Age test", adultDeclaration: true },
  });
  expect(response.status()).toBe(201);
  sessionCookies = (await request.storageState()).cookies;
});

test.beforeEach(async ({ page, context }) => {
  await context.addCookies(sessionCookies);
  await page.addInitScript(() => {
    localStorage.setItem("prestige-bottles-accessibility-popup-shown", "true");
    localStorage.setItem("prestige-bottles-accessibility-mode", "normal");
  });
});

test("age dialog traps keyboard focus and requires an explicit choice", async ({ page }) => {
  await page.goto("/");
  const dialog = page.getByRole("dialog", { name: "¿Tienes 18 años o más?" });
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Tab");
    await expect.poll(() => dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await page.mouse.click(2, 2);
  await expect(dialog).toBeVisible();
});

test("confirmation persists for 30 days and permits checkout after reload", async ({ page, context }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Sí, tengo 18 años o más" }).click();
  await expect(page.getByRole("dialog", { name: "¿Tienes 18 años o más?" })).toHaveCount(0);
  const cookie = (await context.cookies()).find((item) => item.name === "age_verified")!;
  expect(cookie.value).toBe("true");
  expect(cookie.sameSite).toBe("Lax");
  expect(cookie.expires - Date.now() / 1000).toBeGreaterThan(30 * 86400 - 60);
  expect(cookie.expires - Date.now() / 1000).toBeLessThanOrEqual(30 * 86400);
  await page.reload();
  await expect(page.getByRole("dialog", { name: "¿Tienes 18 años o más?" })).toHaveCount(0);
  await page.goto("/dashboard/checkout");
  await expect(page.getByRole("heading", { name: "Finaliser votre commande" })).toBeVisible();
  await expect(page.getByText(/Vous avez confirmé avoir 18 ans/)).toBeVisible();
});

test("refusal redirects without recording a confirmation", async ({ page, context }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "No, salir del sitio" }).click();
  await expect(page).toHaveURL(/\/age-refused$/);
  await expect(page.getByRole("heading", { name: "Este sitio está reservado a mayores de edad" })).toBeVisible();
  expect((await context.cookies()).some((item) => item.name === "age_verified")).toBe(false);
  await page.reload();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("direct checkout navigation is refused without confirmation", async ({ page }) => {
  await page.goto("/dashboard/checkout");
  await expect(page).toHaveURL(/\/age-refused$/);
  await expect(page.getByRole("heading", { name: "Finaliser votre commande" })).toHaveCount(0);
});
