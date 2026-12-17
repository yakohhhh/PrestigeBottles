import { expect, test, type APIRequestContext } from "@playwright/test";

// Production-mode tests create their own users; no demo account is seeded.
async function registerTestUser(request: APIRequestContext) {
  const response = await request.post("/api/auth/register", {
    data: { email: `security-${crypto.randomUUID()}@example.test`, password: "BrowserTest123!", name: "Security test", adultDeclaration: true },
  });
  expect(response.status()).toBe(201);
}

test.beforeEach(async ({ context }) => {
  // These checks exercise the app after the separate age-verification flow.
  await context.addCookies([{ name: "age_verified", value: "true", url: "http://localhost:3000" }]);
});

test("HTML uses fresh nonces and all routes retain their security headers", async ({ request }) => {
  await registerTestUser(request);
  let lastNonce = "";
  for (const path of ["/", "/", "/dashboard", "/dashboard/cave", "/missing-security-test"]) {
    const response = await request.get(path, { headers: { "x-nonce": "untrusted-caller", "Content-Security-Policy": "script-src *" } });
    expect(response.status()).toBe(path === "/missing-security-test" ? 404 : 200);
    const headers = response.headers();
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["strict-transport-security"]).toContain("includeSubDomains; preload");
    expect(headers["permissions-policy"]).toContain("camera=(self)");
    expect(headers["x-powered-by"]).toBeUndefined();
    expect(headers["cache-control"]).not.toContain("s-maxage");
    const nonce = headers["content-security-policy"].match(/'nonce-([^']+)'/)?.[1];
    expect(nonce).toBeTruthy();
    expect(nonce).not.toBe("untrusted-caller");
    expect(nonce).not.toBe(lastNonce);
    lastNonce = nonce!;
    const html = await response.text();
    const scripts = [...html.matchAll(/<script\b([^>]*)>/g)];
    expect(scripts.length).toBeGreaterThan(0);
    for (const [, attributes] of scripts) expect(attributes).toContain(`nonce="${nonce}"`);
  }
  for (const path of ["http://localhost:3001/api/health", "/backend-api/health", "/image2.png"]) {
    const response = await request.get(path);
    expect(response.status()).toBe(200);
    expect(response.headers()["x-content-type-options"]).toBe("nosniff");
    expect(response.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  }
});

test("hydration, client navigation, camera and API work without CSP violations", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && /content security policy|violates|refused to/i.test(message.text())) errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  // Parcours en français (#203 : sans cookie ni Accept-Language reconnu, l'espagnol est la langue par défaut).
  await page.context().addCookies([{ name: "pb_locale", value: "fr", url: "http://localhost:3000" }]);
  await page.addInitScript(() => {
    localStorage.setItem("prestige-bottles-accessibility-popup-shown", "true");
    localStorage.setItem("prestige-bottles-accessibility-mode", "normal");
  });
  // Parcours navigateur réel : le formulaire ouvre la session de l'API existante.
  const email = `browser-${crypto.randomUUID()}@example.test`;
  await page.goto("/register?callbackUrl=%2Fdashboard%2Fcave");
  await page.getByLabel("Nom", { exact: true }).fill("Browser test");
  await page.getByLabel("Adresse email", { exact: true }).fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill("BrowserTest123!");
  await page.getByLabel("Confirmer le mot de passe", { exact: true }).fill("BrowserTest123!");
  await page.getByRole("checkbox", { name: /conditions d'utilisation/ }).check();
  await page.getByRole("checkbox", { name: "Je déclare avoir 18 ans ou plus." }).check();
  await page.getByRole("button", { name: "Créer mon compte", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard\/cave$/);
  expect((await page.context().cookies()).find(cookie => cookie.name === "pb_session")?.httpOnly).toBe(true);
  expect((await page.request.post("/api/auth/logout")).ok()).toBe(true);
  await page.goto("/login?redirect=%2Fdashboard%2Fcave");
  await page.getByLabel("Adresse email", { exact: true }).fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill("BrowserTest123!");
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard\/cave$/);
  await page.goto("/dashboard");
  await page.getByRole("link", { name: /ma cave/i }).first().click();
  await expect(page).toHaveURL(/\/dashboard\/cave/);
  await page.getByRole("button", { name: /scanner (une )?[ée]tiquette/i }).first().click();
  await page.getByRole("button", { name: /utiliser la cam[ée]ra/i }).click();
  await expect(page.locator("video")).toBeVisible();
  await expect.poll(() => page.locator("video").evaluate((video: HTMLVideoElement) => video.readyState)).toBeGreaterThanOrEqual(2);
  expect(await page.evaluate(async () => {
    const response = await fetch("/backend-api/health");
    return (await response.json()).status;
  })).toBe("ok");
  expect(errors).toEqual([]);
});

test("parser-inserted scripts require the response nonce", async ({ page }) => {
  // Simulate an HTML injection before parsing; scripts created by already trusted
  // JavaScript inherit trust under strict-dynamic and are not an XSS fixture.
  await page.route("http://localhost:3000/", async (route) => {
    const response = await route.fetch();
    const nonce = response.headers()["content-security-policy"].match(/'nonce-([^']+)'/)![1];
    const body = (await response.text()).replace("<head>", `<head>
      <script>document.documentElement.dataset.injected = 'yes'</script>
      <script nonce="${nonce}">document.documentElement.dataset.nonceScript = 'yes'</script>`);
    await route.fulfill({ response, body });
  });
  await page.goto("/");
  const result = await page.evaluate(() => ({
    injected: document.documentElement.dataset.injected,
    nonceScript: document.documentElement.dataset.nonceScript,
  }));
  expect(result).toEqual({ injected: undefined, nonceScript: "yes" });
});

test("approved images load while Stripe origins stay blocked by the enforced CSP (#210)", async ({ page }) => {
  // Deterministic responses: a request that reaches them was allowed by the CSP.
  await page.route("https://images.unsplash.com/security-test.png", (route) => route.fulfill({
    contentType: "image/png",
    body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jr1kAAAAASUVORK5CYII=", "base64"),
  }));
  await page.route("https://api.stripe.com/security-test", (route) => route.fulfill({
    contentType: "application/json",
    headers: { "Access-Control-Allow-Origin": "*" },
    body: '{"ok":true}',
  }));
  await page.route("https://hooks.stripe.com/security-test", (route) => route.fulfill({
    contentType: "text/html",
    body: "<!doctype html><title>Payment challenge fixture</title><p>Challenge ready</p>",
  }));
  await page.goto("/");
  const result = await page.evaluate(async () => {
    const image = new Image();
    const imageLoaded = new Promise<boolean>((resolve) => {
      image.onload = () => resolve(true);
      image.onerror = () => resolve(false);
    });
    image.src = "https://images.unsplash.com/security-test.png";
    document.body.append(image);
    const frameBlocked = new Promise<boolean>((resolve) => {
      document.addEventListener("securitypolicyviolation", (event) => {
        if (event.blockedURI.includes("hooks.stripe.com")) resolve(true);
      });
      setTimeout(() => resolve(false), 5000);
    });
    const frame = document.createElement("iframe");
    frame.title = "Payment challenge";
    frame.src = "https://hooks.stripe.com/security-test";
    document.body.append(frame);
    let api = "blocked";
    try {
      await fetch("https://api.stripe.com/security-test");
      api = "allowed";
    } catch {
      // connect-src refuse l'origine : fetch échoue.
    }
    return { image: await imageLoaded, api, frameBlocked: await frameBlocked };
  });
  expect(result).toEqual({ image: true, api: "blocked", frameBlocked: true });
  await expect(page.frameLocator('iframe[title="Payment challenge"]').getByText("Challenge ready")).toHaveCount(0);
});
