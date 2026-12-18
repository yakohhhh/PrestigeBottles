// @vitest-environment node
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import type { ArgumentsHost } from "@nestjs/common";
import { BadRequestException, HttpException, NotFoundException } from "@nestjs/common";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { API_ERROR_CATALOG, apiErrorBody, normalizeApiError, type ApiErrorCode } from "@/backend/src/common/api-error-catalog";
import { apiError, httpErrorBody } from "@/backend/src/common/api-errors";
import { AllExceptionsFilter } from "@/backend/src/common/http-exception.filter";
import { LANG_HEADER, withLang } from "@/backend/src/common/lang";
import { POST as login } from "@/app/api/auth/login/route";
import { GET as relay } from "@/app/backend-api/[...path]/route";

const ROOT = path.resolve(__dirname, "..");
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();

describe("catalogue des erreurs d'API (#204)", () => {
  it("chaque code a un statut d'erreur et un texte français et espagnol, avec les mêmes paramètres", () => {
    for (const [code, { status, fr, es }] of Object.entries(API_ERROR_CATALOG)) {
      expect(status, code).toBeGreaterThanOrEqual(400);
      expect(placeholders(es), code).toEqual(placeholders(fr));
      // « Cannot GET /api/x » : réponse technique, la même qu'une route inexistante de Nest.
      if (code !== "route-introuvable") expect(es, code).not.toBe(fr);
    }
  });

  it("apiError : exception Nest du bon type, corps codé dans la langue de la requête", () => {
    const error = withLang("es", () => apiError("trop-de-bouteilles", { max: 100 }));
    expect(error).toBeInstanceOf(BadRequestException);
    expect(error.getResponse()).toEqual({ statusCode: 400, code: "trop-de-bouteilles", params: { max: 100 }, message: "Como máximo 100 botellas por solicitud" });
    expect(apiError("bouteille-introuvable")).toBeInstanceOf(NotFoundException);
    expect(apiError("bouteille-introuvable").message).toBe("Bouteille introuvable");
  });

  it.each([
    [404, { message: "Cannot GET /api/x", error: "Not Found" }, "route-introuvable"],
    [400, { message: "Validation failed (uuid is expected)" }, "identifiant-invalide"],
    [400, { message: "Validation failed (current file type is application/pdf, expected type is /image/)" }, "image-refusee"],
    [400, { message: ["nom must be a string"] }, "requete-invalide"],
    [429, "ThrottlerException: Too Many Requests", "trop-de-requetes"],
    [401, { message: "Unauthorized", statusCode: 401 }, "non-authentifie"],
    [413, { message: "File too large" }, "trop-volumineux"],
    [418, "théière", "requete-invalide"],
  ])("erreur %s du framework, sans code : reçoit %s → %s et un texte traduit", (status, body, code) => {
    const result = withLang("es", () => normalizeApiError(status, body));
    expect(result).toMatchObject({ statusCode: status, code });
    expect(result.message).toBe(withLang("es", () => apiErrorBody(code as "conflit", result.params as never).message));
  });

  it("garde le code d'une erreur déjà codée", () => {
    expect(httpErrorBody(new HttpException({ code: "weak_password", message: "x" }, 400))).toEqual({ statusCode: 400, code: "weak_password", message: "x" });
    expect(httpErrorBody(new Error("bug"))).toBeNull();
  });
});

describe("aucune erreur d'API sans code (#204)", () => {
  function sources(dir: string): string[] {
    return readdirSync(path.join(ROOT, dir)).flatMap((name) => {
      const file = path.join(dir, name);
      if (statSync(path.join(ROOT, file)).isDirectory()) return name === "testing" || name === "node_modules" ? [] : sources(file);
      return /\.ts$/.test(name) && !/\.(spec|test|d)\.ts$/.test(name) ? [file] : [];
    });
  }
  const files = [...["backend/src", "lib/server", "lib/auth", "lib/supabase", "app/api", "app/backend-api"].flatMap(sources), "proxy.ts"];

  it("les services lèvent apiError(code), jamais une exception Nest avec un texte", () => {
    const offenders = files.flatMap((file) =>
      [...readFileSync(path.join(ROOT, file), "utf8").matchAll(/new (?:[A-Z]\w*Exception|HttpException)\(\s*(?:['"`{]|say\()/g)].map((match) => `${file} : ${match[0]}`),
    );
    expect(offenders).toEqual([]);
  });

  it("les routes répondent avec un code du catalogue, jamais un message écrit sur place", () => {
    const offenders = files.flatMap((file) =>
      [...readFileSync(path.join(ROOT, file), "utf8").matchAll(/(?:NextResponse\.json|apiJson|[^.\w]json)\(\s*\{[^}]*\b(?:message|error):[^}]*\}\s*,\s*(?:\{ status: )?[45]\d\d/g)].map((match) => `${file} : ${match[0]}`),
    );
    expect(offenders).toEqual([]);
  });

  it("chaque code du catalogue sert quelque part", () => {
    const all = files.filter((file) => !file.endsWith("api-error-catalog.ts")).map((file) => readFileSync(path.join(ROOT, file), "utf8")).join("\n");
    const generic = readFileSync(path.join(ROOT, "backend/src/common/api-error-catalog.ts"), "utf8").split("GENERIC_BY_STATUS")[1];
    const unused = (Object.keys(API_ERROR_CATALOG) as ApiErrorCode[]).filter((code) => !all.includes(`'${code}'`) && !generic.includes(`'${code}'`));
    expect(unused).toEqual([]);
  });
});

describe("langue des erreurs par HTTP (#204)", () => {
  beforeEach(() => {
    for (const name of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "BACKEND_ORIGIN", "BACKEND_INTERNAL_URL", "VERCEL"]) vi.stubEnv(name, "");
    vi.stubEnv("EMBEDDED_BACKEND", "1");
    (globalThis as { __pbRateLimits?: Map<string, unknown> }).__pbRateLimits?.clear();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const attempt = (headers: Record<string, string>, i = 0) =>
    login(new NextRequest("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": "203.0.113.90", ...headers },
      body: JSON.stringify({ email: `x${i}@example.test`, password: "mauvais-mot-de-passe" }),
    }));

  it("429 en espagnol sur la connexion, avec son code et son délai", async () => {
    let response = await attempt({ "accept-language": "es-ES,es;q=0.9" });
    expect(await response.json()).toMatchObject({ statusCode: 401, code: "identifiants-incorrects", message: "Correo electrónico o contraseña incorrectos" });
    for (let i = 1; i < 6; i += 1) response = await attempt({ "accept-language": "es" }, i);
    expect(response.status).toBe(429);
    expect(Number(response.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(await response.json()).toMatchObject({ code: "trop-de-requetes", message: "Demasiadas solicitudes: espera un momento", retryAfter: expect.any(Number) });
  });

  it("le choix explicite (cookie) l'emporte sur la langue du navigateur", async () => {
    const response = await attempt({ "accept-language": "es", cookie: "pb_locale=fr" });
    expect((await response.json()).message).toBe("Email ou mot de passe incorrect");
  });

  it("une API en espagnol par le relais, une API en français selon la langue demandée", async () => {
    const call = (language: string) =>
      relay(new NextRequest("http://localhost/backend-api/bottles", { headers: { "accept-language": language, "x-real-ip": "203.0.113.91" } }), { params: Promise.resolve({ path: ["bottles"] }) });
    expect(await (await call("es")).json()).toEqual({ statusCode: 401, code: "token-manquant", message: "Falta el token de sesión" });
    expect(await (await call("fr")).json()).toEqual({ statusCode: 401, code: "token-manquant", message: "Token manquant" });
  });

  it("les routes d'authentification transmettent la langue au serveur NestJS", async () => {
    vi.stubEnv("EMBEDDED_BACKEND", "");
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ statusCode: 401, code: "identifiants-incorrects", message: "…" }, { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);
    await attempt({ "accept-language": "es" });
    expect(fetchMock.mock.calls[0][1].headers[LANG_HEADER]).toBe("es");
  });

  it("filtre Nest : 429 du limiteur global et panne interne codés, en espagnol, sans détail", () => {
    const sent: unknown[] = [];
    const response = { setHeader: vi.fn(), getHeader: () => undefined, status: () => ({ json: (body: unknown) => sent.push(body) }) };
    const host = { switchToHttp: () => ({ getResponse: () => response, getRequest: () => ({ method: "GET", url: "/api/x" }) }) } as unknown as ArgumentsHost;
    const filter = new AllExceptionsFilter();
    vi.spyOn((filter as unknown as { logger: { error(): void } }).logger, "error").mockImplementation(() => undefined);
    withLang("es", () => {
      filter.catch(new HttpException("ThrottlerException: Too Many Requests", 429), host);
      filter.catch(new Error("mot de passe de la base : secret"), host);
    });
    expect(sent).toEqual([
      { statusCode: 429, code: "trop-de-requetes", message: "Demasiadas solicitudes: espera un momento" },
      { statusCode: 500, code: "erreur-interne", message: "Error interno del servidor" },
    ]);
    expect(response.setHeader).toHaveBeenCalledWith("Retry-After", "60");
  });
});
