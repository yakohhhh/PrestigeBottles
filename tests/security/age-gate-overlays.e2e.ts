import { expect, test } from "@playwright/test";

// #251 : à la première visite, la fenêtre d'accessibilité recouvrait la question
// d'âge après 5 s et ses boutons laissaient passer le clic jusqu'à « Sí ».
// Ici, aucun choix préalable : ni âge, ni cookies, ni accessibilité.

const AGE_QUESTION = "¿Tienes 18 años o más?";

test.use({ viewport: { width: 1280, height: 720 } });

test("after 6 s without an answer, only the age question is visible and focusable", async ({ page, context }) => {
  await page.goto("/");
  const ageDialog = page.getByRole("dialog", { name: AGE_QUESTION });
  await expect(ageDialog).toBeVisible();

  await page.waitForTimeout(6_000);

  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(ageDialog).toBeVisible();
  await expect(page.getByText("Version classique")).toHaveCount(0);
  await expect(page.getByText("Version accessible")).toHaveCount(0);
  // Radix masque le reste de la page (aria-hidden) : une fenêtre affichée par-dessus y serait
  // invisible pour getByRole, d'où `includeHidden` et les recherches par texte.
  await expect(page.getByRole("region", { name: "Información sobre cookies", includeHidden: true })).toHaveCount(0);
  await expect(page.getByText("Preferencias de cookies")).toHaveCount(0);

  // Piège de focus : Tab et Maj+Tab restent dans la question d'âge.
  for (const key of ["Tab", "Tab", "Tab", "Tab", "Shift+Tab", "Shift+Tab", "Shift+Tab"]) {
    await page.keyboard.press(key);
    await expect.poll(() => ageDialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
  }

  // Un clic hors de la question ne valide rien.
  await page.mouse.click(1270, 710);
  await page.mouse.click(10, 10);
  await expect(ageDialog).toBeVisible();
  expect((await context.cookies()).some((cookie) => cookie.name === "age_verified")).toBe(false);
});

test("the accessibility choice appears only once the age question is answered", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Sí, tengo 18 años o más" }).click();
  await expect(page.getByRole("dialog", { name: AGE_QUESTION })).toHaveCount(0);

  await expect(page.getByRole("dialog", { name: /Choisissez votre/ })).toBeVisible({ timeout: 8_000 });
  await expect(page.getByRole("dialog")).toHaveCount(1);
});
