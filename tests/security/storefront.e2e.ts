import { expect, test, type APIRequestContext, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { seedCatalog } from "./fixtures";

// Parcours boutique dans un vrai navigateur, sous la CSP appliquée : landing
// (#36), catalogue (#27), fiche produit (#28) et panier (#29), y compris son
// rattachement au compte à la connexion.

const BASE_URL = "http://localhost:3000";
const PAGE_SIZE = 12;

// Violations CSP, erreurs d'hydratation et exceptions non rattrapées : tout ce
// qui casse une page sans forcément la rendre vide.
const CLIENT_ERROR = /content security policy|violates the following|refused to (load|execute|apply|connect|frame)|hydrat|minified react error/i;

function watchClientErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && CLIENT_ERROR.test(message.text())) errors.push(message.text());
  });
  page.on("pageerror", (error) => {
    if (!/ResizeObserver loop/.test(error.message)) errors.push(`Exception : ${error.message}`);
  });
  return errors;
}

/** Âge confirmé, choix cookies et accessibilité déjà faits : aucun dialogue ne masque la page. */
async function prepare(context: BrowserContext) {
  await context.addCookies([
    { name: "age_verified", value: "true", url: BASE_URL },
    { name: "pb_cookie_consent", value: "essential", url: BASE_URL },
  ]);
  await context.addInitScript(() => {
    localStorage.setItem("prestige-bottles-accessibility-mode", "normal");
  });
}

test.beforeAll(async ({ browser }) => {
  const context = await browser.newContext({ baseURL: BASE_URL });
  try { await seedCatalog(context.request); } finally { await context.close(); }
});

test.beforeEach(async ({ context }) => {
  await prepare(context);
});

/** Nombre affiché au-dessus de la grille (« 18 bouteilles en vente »), NaN pendant le chargement. */
async function displayedCount(page: Page): Promise<number> {
  const text = await page
    .getByText(/^\d+ bouteilles? en vente$/)
    .innerText({ timeout: 2_000 })
    .catch(() => "");
  return Number(text.match(/^\d+/)?.[0] ?? Number.NaN);
}

interface OpenedProduct {
  slug: string;
  /** Nom et millésime, tels que le panier les affiche. */
  label: string;
  nom: string;
  stock: number;
}

/** Ouvre depuis le catalogue la fiche de la bouteille la moins chère. */
async function openCheapestProduct(page: Page): Promise<OpenedProduct> {
  await page.goto("/products?sort=prix-asc");
  const card = page.locator('main a[href^="/products/"]').first();
  const href = await card.getAttribute("href");
  expect(href).toMatch(/^\/products\/[a-z0-9-]+$/);
  await card.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));

  const label = (await page.getByRole("heading", { level: 1 }).innerText()).replace(/\s+/g, " ").trim();
  const availability = await page.getByText(/^\d+ bouteilles disponibles$|^Dernière bouteille disponible$/).first().innerText();
  return {
    slug: href!.slice("/products/".length),
    label,
    nom: label.slice(0, label.lastIndexOf(" ")),
    stock: Number(availability.match(/^\d+/)?.[0] ?? 1),
  };
}

/** Lignes de la page /cart : le tiroir, encore monté pendant sa fermeture, a les mêmes contrôles. */
function cartLines(page: Page): Locator {
  return page.getByRole("region", { name: "Bouteilles du panier" });
}

function quantityOf(page: Page, label: string): Locator {
  return cartLines(page).getByRole("status", { name: `Quantité de ${label}` });
}

async function serverCartSlugs(request: APIRequestContext): Promise<string[]> {
  const response = await request.get("/backend-api/cart");
  if (!response.ok()) return [];
  const data = (await response.json()) as { items?: { slug: string }[] };
  return (data.items ?? []).map((item) => item.slug);
}

/** Inscription par l'API : le cookie de session est posé dans le contexte du navigateur. */
async function register(request: APIRequestContext, credentials: { email: string; password: string }) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await request.post("/api/auth/register", { data: { ...credentials, name: "Cart test", adultDeclaration: true } });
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

test("storefront pages render under the enforced CSP without client errors", async ({ page }) => {
  const errors = watchClientErrors(page);

  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Combien vaut votre cave ?");
  await expect(page.getByRole("button", { name: "Ouvrir le panier, vide" })).toBeVisible();
  // La vidéo du hero n'est branchée qu'après le chargement de la page.
  await expect(page.locator("video")).toHaveAttribute("src", "/bg-vineyard.mp4", { timeout: 15_000 });
  const video = await page.request.get("/bg-vineyard.mp4", { headers: { range: "bytes=0-1023" } });
  expect([200, 206]).toContain(video.status());

  await page.getByRole("navigation", { name: "Navigation principale" }).getByRole("link", { name: "Catalogue" }).click();
  await expect(page).toHaveURL(/\/products$/);
  await expect(page.getByRole("heading", { level: 1, name: "Catalogue" })).toBeVisible();
  await expect.poll(() => displayedCount(page)).toBeGreaterThan(0);

  await page.locator('main a[href^="/products/"]').first().click();
  await expect(page).toHaveURL(/\/products\/[a-z0-9-]+$/);
  await expect(page.getByRole("button", { name: "Ajouter au panier" })).toBeEnabled();

  expect((await page.goto("/products/bouteille-inconnue"))?.status()).toBe(404);

  await page.goto("/cart");
  await expect(page.getByRole("heading", { level: 1, name: "Votre panier" })).toBeVisible();
  await expect(page.getByText("Votre panier est vide")).toBeVisible();

  expect(errors).toEqual([]);
});

test("catalogue filters, sort, search and pagination drive the URL", async ({ page }) => {
  const errors = watchClientErrors(page);

  await page.goto("/products");
  await expect.poll(() => displayedCount(page)).toBeGreaterThan(0);
  const total = await displayedCount(page);

  if (total > PAGE_SIZE) {
    const pagination = page.getByRole("navigation", { name: "Pagination" });
    await pagination.getByRole("link", { name: "Suivant" }).click();
    await expect(page).toHaveURL(/[?&]page=2(&|$)/);
    await expect(pagination.getByRole("link", { name: "2", exact: true })).toHaveAttribute("aria-current", "page");
  }

  await page.goto("/products");
  const filters = page.getByRole("complementary", { name: "Filtres" });
  // Filtres à valeur unique : la première option est « Tous ».
  const firstFacet = filters.getByRole("radio").nth(1);
  await firstFacet.click();
  await expect(firstFacet).toBeChecked();
  await expect(page).toHaveURL(/[?&]type=/);
  await expect.poll(() => displayedCount(page)).toBeLessThan(total);
  await filters.getByRole("button", { name: "Réinitialiser" }).click();
  await expect(page).not.toHaveURL(/[?&]type=/);
  await expect.poll(() => displayedCount(page)).toBe(total);

  await page.getByRole("combobox", { name: "Trier par" }).selectOption("prix-asc");
  await expect(page).toHaveURL(/[?&]sort=prix-asc/);

  await page.getByRole("combobox", { name: "Rechercher une bouteille" }).fill("Margaux");
  await expect(page).toHaveURL(/[?&]q=Margaux/);
  await expect.poll(() => displayedCount(page)).toBeLessThan(total);

  expect(errors).toEqual([]);
});

test("a visitor fills the cart from a product page and keeps it across reloads", async ({ page }) => {
  const errors = watchClientErrors(page);
  const product = await openCheapestProduct(page);

  await page.getByRole("button", { name: "Ajouter au panier" }).click();
  await expect(page.getByText(`${product.label} ajouté au panier`)).toBeVisible();
  await expect(page.getByText("1 bouteille déjà dans votre panier")).toBeVisible();

  // Tiroir ouvert depuis le badge du header (qui se retire quand on descend).
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole("button", { name: "Ouvrir le panier, 1 bouteille" }).click();
  const drawer = page.getByRole("dialog", { name: /Votre panier/ });
  await expect(drawer.getByRole("link", { name: product.nom })).toBeVisible();
  await expect(drawer.getByRole("link", { name: "Passer commande" })).toHaveAttribute("href", "/dashboard/checkout");
  await drawer.getByRole("link", { name: "Voir le panier" }).click();

  await expect(page).toHaveURL(/\/cart$/);
  await expect(quantityOf(page, product.label)).toHaveText("1");
  let expected = 1;
  if (product.stock > 1) {
    await cartLines(page).getByRole("button", { name: `Augmenter la quantité de ${product.label}` }).click();
    expected = 2;
    await expect(quantityOf(page, product.label)).toHaveText("2");
  }

  // Le panier d'un visiteur survit au rechargement (localStorage).
  await page.reload();
  await expect(quantityOf(page, product.label)).toHaveText(String(expected));
  await expect(
    page.getByRole("button", { name: `Ouvrir le panier, ${expected} bouteille${expected > 1 ? "s" : ""}` }),
  ).toBeVisible();

  await cartLines(page).getByRole("button", { name: `Retirer ${product.label} du panier` }).click();
  await expect(page.getByText("Votre panier est vide")).toBeVisible();
  await expect(page.getByRole("button", { name: "Ouvrir le panier, vide" })).toBeVisible();

  expect(errors).toEqual([]);
});

test("the visitor cart is attached to the account at sign-in and follows the user", async ({ page, browser }) => {
  // Une attente de la limite d'inscription peut s'ajouter au parcours.
  test.setTimeout(150_000);
  const errors = watchClientErrors(page);
  const product = await openCheapestProduct(page);
  await page.getByRole("button", { name: "Ajouter au panier" }).click();
  await expect(page.getByText("1 bouteille déjà dans votre panier")).toBeVisible();

  const credentials = { email: `cart-${crypto.randomUUID()}@example.test`, password: "BrowserTest123!" };
  await register(page.request, credentials);

  // Au chargement suivant, le panier visiteur est fusionné dans celui du compte.
  await page.goto("/cart");
  await expect.poll(() => serverCartSlugs(page.request), { timeout: 10_000 }).toEqual([product.slug]);
  await expect(quantityOf(page, product.label)).toHaveText("1");

  // Même compte dans un autre navigateur : le panier suit l'utilisateur.
  const other = await browser.newContext({ baseURL: BASE_URL });
  try {
    await prepare(other);
    const login = await other.request.post("/api/auth/login", { data: credentials });
    expect(login.status()).toBe(200);
    const otherPage = await other.newPage();
    const otherErrors = watchClientErrors(otherPage);
    await otherPage.goto("/cart");
    await expect(quantityOf(otherPage, product.label)).toHaveText("1");

    // Déconnexion : le panier du compte quitte ce navigateur mais reste enregistré.
    expect((await other.request.post("/api/auth/logout")).ok()).toBe(true);
    await otherPage.reload();
    await expect(otherPage.getByText("Votre panier est vide")).toBeVisible();
    expect(otherErrors).toEqual([]);
  } finally {
    await other.close();
  }
  expect(await serverCartSlugs(page.request)).toEqual([product.slug]);

  expect(errors).toEqual([]);
});

test("on a phone, the menu and the collapsible filters work", async ({ page }) => {
  const errors = watchClientErrors(page);
  await page.setViewportSize({ width: 390, height: 844 });

  await page.goto("/");
  await page.getByRole("button", { name: "Ouvrir le menu" }).click();
  const menu = page.getByRole("dialog", { name: "Menu" });
  await menu.getByRole("link", { name: /Catalogue/ }).click();
  await expect(page).toHaveURL(/\/products$/);
  await expect(menu).toBeHidden();
  await expect(page.getByRole("heading", { level: 1, name: "Catalogue" })).toBeVisible();

  await page.locator("details > summary").filter({ hasText: "Filtres" }).click();
  await page.locator("details").getByRole("radio").nth(1).click();
  await expect(page).toHaveURL(/[?&]type=/);
  await expect(page.getByRole("button", { name: "Ouvrir le panier, vide" })).toBeVisible();

  expect(errors).toEqual([]);
});
