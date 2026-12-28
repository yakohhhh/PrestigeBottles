import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, fetchBottleById, fetchMarketOverview, scanLabel } from "@/lib/api";
import { prepareScanImage } from "@/lib/scan/prepare-image";

// Vraie détection de la langue : `vitest.setup.ts` la fixe au français ailleurs.
vi.unmock("@/lib/client-locale");

const fetchMock = vi.fn();
beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  document.cookie = "pb_locale=es; path=/";
});
afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.cookie = "pb_locale=; path=/; max-age=0";
});

const json = (body: unknown, status: number) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const image = new File([new Uint8Array([0xff, 0xd8, 0xff])], "etiqueta.jpg", { type: "image/jpeg" });
const failure = async (promise: Promise<unknown>) => (await promise.then(() => null, (error: unknown) => error)) as ApiError;

describe("erreurs affichées dans la langue de l'interface (#204)", () => {
  it("garde le texte du serveur et expose son code stable", async () => {
    fetchMock.mockResolvedValueOnce(json({ statusCode: 404, code: "bouteille-introuvable", message: "Botella no encontrada" }, 404));
    const error = await failure(fetchBottleById("x"));
    expect(error).toMatchObject({ status: 404, code: "bouteille-introuvable", message: "Botella no encontrada", generic: false });
  });

  it("réponse illisible (panne, refus de la plateforme) : texte espagnol, jamais « Failed to fetch »", async () => {
    for (const [status, text] of [[502, "El servicio no responde. Inténtalo de nuevo en un momento."], [429, "Demasiadas solicitudes: espera un momento."], [403, "Solicitud rechazada (error 403)."]] as const) {
      fetchMock.mockResolvedValueOnce(new Response("<html>Bad Gateway</html>", { status }));
      expect(await failure(fetchMarketOverview())).toMatchObject({ status, message: text, generic: true, code: undefined });
    }
  });

  it("scan : photo trop lourde, session, limite de débit et photo refusée en espagnol", async () => {
    fetchMock.mockResolvedValueOnce(new Response("Request Entity Too Large", { status: 413 }));
    expect((await failure(scanLabel(image))).message).toMatch(/^Foto demasiado pesada/);
    fetchMock.mockResolvedValueOnce(json({ code: "token-manquant", message: "Falta el token de sesión" }, 401));
    expect((await failure(scanLabel(image))).message).toMatch(/^Sesión caducada/);
    fetchMock.mockResolvedValueOnce(json({ code: "trop-de-requetes", message: "Demasiadas solicitudes: espera un momento" }, 429));
    expect((await failure(scanLabel(image))).message).toBe("Demasiadas solicitudes: espera un momento");
    expect((await failure(prepareScanImage(new File(["%PDF"], "etiqueta.pdf", { type: "application/pdf" })))).message).toMatch(/^Elige una foto/);
  });

  it("sans cookie : langues du navigateur, puis l'espagnol", async () => {
    document.cookie = "pb_locale=; path=/; max-age=0";
    const languages = vi.spyOn(navigator, "languages", "get");
    for (const [list, text] of [[["fr-FR", "es"], /^Le service/], [["de-DE"], /^El servicio/]] as const) {
      languages.mockReturnValue(list);
      fetchMock.mockResolvedValueOnce(new Response("", { status: 503 }));
      expect((await failure(fetchMarketOverview())).message).toMatch(text);
    }
  });
});
