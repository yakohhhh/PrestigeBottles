import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CartProvider } from "@/context/cart-context";
import { notifyAuthChange } from "@/lib/auth/auth-events";
import { CART_STORAGE_KEY, useCartStore, type CartItem } from "@/lib/cart/store";
import { pushCart, syncCart } from "@/lib/cart/sync";
import { getProductBySlug } from "@/lib/catalog/products";
import { resetCart } from "./helpers/cart";

vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));

const petrus = getProductBySlug("chateau-petrus-2018")!; // stock 2
const chevalBlanc = getProductBySlug("chateau-cheval-blanc-2016")!; // stock 4

function line(product: typeof petrus, quantite: number): CartItem {
  return {
    slug: product.slug,
    nom: product.nom,
    millesime: product.millesime,
    prix: product.prix,
    quantite,
    stockMax: product.quantite,
    image: product.images[0].src,
  };
}

interface Call {
  method: string;
  url: string;
  body?: { items: CartItem[] };
}

/** Faux backend : une session (ou non) et le panier enregistré du compte,
 *  daté comme le vrai (`updatedAt` nul tant qu'il n'en connaît aucun). */
function fakeBackend({
  userId = "user-1" as string | null,
  serverItems = [] as CartItem[],
  updatedAt = (serverItems.length > 0 ? "2026-10-17T10:00:00.000Z" : null) as string | null,
  offline = false,
} = {}) {
  const calls: Call[] = [];
  const state = { userId, serverItems, updatedAt };
  let clock = Date.parse("2026-10-17T12:00:00.000Z");
  const save = (items: CartItem[]) => {
    state.serverItems = items;
    clock += 1_000;
    state.updatedAt = new Date(clock).toISOString();
  };
  const cartBody = () => ({ ownerId: state.userId, items: state.serverItems, updatedAt: state.updatedAt });
  const json = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const method = init.method ?? "GET";
      const body = init.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ method, url, body });
      if (offline) throw new TypeError("Failed to fetch");

      if (url === "/api/auth/session") return json({ user: state.userId ? { id: state.userId } : null });
      if (!state.userId) return json({ message: "Token manquant" }, 401);

      if (url === "/backend-api/cart" && method === "GET") {
        return json(cartBody());
      }
      if (url === "/backend-api/cart" && method === "PUT") {
        save(body.items);
        return json(cartBody());
      }
      if (url === "/backend-api/cart/merge" && method === "POST") {
        const merged = new Map(state.serverItems.map((item) => [item.slug, item]));
        for (const item of body.items as CartItem[]) {
          const existing = merged.get(item.slug);
          merged.set(item.slug, {
            ...item,
            quantite: Math.min((existing?.quantite ?? 0) + item.quantite, item.stockMax),
          });
        }
        save([...merged.values()]);
        return json(cartBody());
      }
      return json({ message: "Not found" }, 404);
    }),
  );

  return { calls, state, cartCalls: () => calls.filter((call) => call.url.startsWith("/backend-api")) };
}

const cart = () => useCartStore.getState();

describe("syncCart", () => {
  beforeEach(() => resetCart());
  afterEach(() => vi.unstubAllGlobals());

  it("ne sollicite pas l'API panier pour un visiteur sans session", async () => {
    const backend = fakeBackend({ userId: null });
    cart().addItem(petrus, 1);

    expect(await syncCart()).toBe("unchanged");
    expect(backend.cartCalls()).toEqual([]);
    expect(cart().items).toHaveLength(1);
    expect(cart().ownerId).toBeNull();
  });

  it("fusionne le panier visiteur dans celui du compte à la connexion", async () => {
    const backend = fakeBackend({ serverItems: [line(chevalBlanc, 1), line(petrus, 1)] });
    cart().addItem(petrus, 1);
    cart().addItem(chevalBlanc, 2);

    expect(await syncCart()).toBe("merged");

    const merge = backend.calls.find((call) => call.url === "/backend-api/cart/merge");
    expect(merge?.body?.items.map((item) => [item.slug, item.quantite])).toEqual([
      [petrus.slug, 1],
      [chevalBlanc.slug, 2],
    ]);
    expect(cart().ownerId).toBe("user-1");
    expect(cart().dirty).toBe(false);
    expect(cart().items.map((item) => [item.slug, item.quantite])).toEqual([
      [chevalBlanc.slug, 3],
      [petrus.slug, 2],
    ]);
  });

  it("ne fusionne qu'une fois : le panier est ensuite rattaché au compte", async () => {
    const backend = fakeBackend();
    cart().addItem(petrus, 1);
    await syncCart();
    await syncCart();

    expect(backend.calls.filter((call) => call.url.endsWith("/merge"))).toHaveLength(1);
    expect(cart().items[0].quantite).toBe(1);
  });

  it("charge le panier du compte quand le visiteur n'avait rien", async () => {
    const backend = fakeBackend({ serverItems: [line(petrus, 2)] });

    expect(await syncCart()).toBe("loaded");
    expect(backend.calls.some((call) => call.url.endsWith("/merge"))).toBe(false);
    expect(cart().items).toEqual([line(petrus, 2)]);
    expect(cart().ownerId).toBe("user-1");
  });

  it("renvoie au serveur une modification jamais confirmée", async () => {
    const backend = fakeBackend({ serverItems: [line(petrus, 1)] });
    cart().adopt([line(petrus, 1)], "user-1", false);
    cart().setQuantite(petrus.slug, 2);

    expect(await syncCart()).toBe("pushed");
    expect(backend.state.serverItems).toEqual([line(petrus, 2)]);
    expect(cart().dirty).toBe(false);
  });

  it("reprend le panier du serveur, modifié depuis un autre appareil", async () => {
    fakeBackend({ serverItems: [line(chevalBlanc, 4)] });
    cart().adopt([line(petrus, 1)], "user-1", false);

    expect(await syncCart()).toBe("loaded");
    expect(cart().items).toEqual([line(chevalBlanc, 4)]);
  });

  it("renvoie la copie locale à un serveur qui ne connaît pas le panier (redémarrage, redéploiement)", async () => {
    const backend = fakeBackend(); // rien en mémoire côté serveur : updatedAt nul
    cart().adopt([line(petrus, 1)], "user-1", false, "2026-10-17T09:00:00.000Z");

    expect(await syncCart()).toBe("pushed");
    expect(backend.state.serverItems).toEqual([line(petrus, 1)]);
    expect(cart().items).toEqual([line(petrus, 1)]);
    expect(cart().dirty).toBe(false);
    expect(cart().syncedAt).toBe(backend.state.updatedAt);
  });

  it("renvoie la copie locale quand le serveur n'en a qu'une version plus ancienne", async () => {
    const backend = fakeBackend({ serverItems: [line(chevalBlanc, 1)], updatedAt: "2026-10-17T08:00:00.000Z" });
    cart().adopt([line(petrus, 2)], "user-1", false, "2026-10-17T09:00:00.000Z");

    expect(await syncCart()).toBe("pushed");
    expect(backend.state.serverItems).toEqual([line(petrus, 2)]);
    expect(cart().items).toEqual([line(petrus, 2)]);
  });

  it("reprend une version du serveur plus récente que la dernière synchronisation", async () => {
    fakeBackend({ serverItems: [line(chevalBlanc, 4)], updatedAt: "2026-10-17T10:00:00.000Z" });
    cart().adopt([line(petrus, 1)], "user-1", false, "2026-10-17T09:00:00.000Z");

    expect(await syncCart()).toBe("loaded");
    expect(cart().items).toEqual([line(chevalBlanc, 4)]);
    expect(cart().syncedAt).toBe("2026-10-17T10:00:00.000Z");
  });

  it("vide le panier local à la déconnexion", async () => {
    fakeBackend({ userId: null });
    cart().adopt([line(petrus, 1)], "user-1", false);

    expect(await syncCart()).toBe("signed-out");
    expect(cart().items).toEqual([]);
    expect(cart().ownerId).toBeNull();
  });

  it("ne mélange pas les paniers de deux comptes sur un même navigateur", async () => {
    const backend = fakeBackend({ userId: "user-2", serverItems: [line(chevalBlanc, 1)] });
    cart().adopt([line(petrus, 2)], "user-1", false);

    expect(await syncCart()).toBe("loaded");
    expect(backend.calls.some((call) => call.url.endsWith("/merge"))).toBe(false);
    expect(cart().items).toEqual([line(chevalBlanc, 1)]);
    expect(cart().ownerId).toBe("user-2");
  });

  it("garde le panier local quand le serveur est injoignable", async () => {
    fakeBackend({ offline: true });
    cart().adopt([line(petrus, 1)], "user-1", true);

    expect(await syncCart()).toBe("unchanged");
    expect(cart().items).toEqual([line(petrus, 1)]);
    expect(cart().dirty).toBe(true);
  });

  it("garde à synchroniser une modification faite pendant l'envoi", async () => {
    let respond!: (response: Response) => void;
    const fetchMock = vi.fn(
      () => new Promise<Response>((resolve) => {
        respond = resolve;
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    cart().adopt([line(chevalBlanc, 1)], "user-1", false);
    cart().setQuantite(chevalBlanc.slug, 2);

    const sending = pushCart();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    cart().setQuantite(chevalBlanc.slug, 3);
    respond(new Response(JSON.stringify({ ownerId: "user-1", items: [line(chevalBlanc, 2)] })));
    await sending;

    expect(cart().dirty).toBe(true);
    expect(cart().items[0].quantite).toBe(3);
  });
});

describe("stockage du panier", () => {
  beforeEach(() => resetCart());

  it("reprend un panier enregistré au format de la fiche produit (#28)", async () => {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify([line(petrus, 1)]));
    await useCartStore.persist.rehydrate();

    expect(cart().items).toEqual([line(petrus, 1)]);
    expect(cart().ownerId).toBeNull();
    expect(cart().hydrated).toBe(true);
  });

  it("ne marque pas synchronisé un panier relu depuis un autre onglet pendant un envoi", async () => {
    cart().adopt([line(petrus, 1)], "user-1", true);
    const sentRevision = cart().revision;
    // Un autre onglet enregistre sa propre modification, pas encore envoyée.
    localStorage.setItem(
      CART_STORAGE_KEY,
      JSON.stringify({ state: { items: [line(petrus, 2)], ownerId: "user-1", dirty: true, syncedAt: null }, version: 1 }),
    );
    await useCartStore.persist.rehydrate();
    cart().markSynced(sentRevision, "2026-10-17T10:00:00.000Z");

    expect(cart().items).toEqual([line(petrus, 2)]);
    expect(cart().dirty).toBe(true);
  });
});

describe("CartProvider et synchronisation", () => {
  beforeEach(() => resetCart());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("envoie les modifications d'un compte connecté, regroupées", async () => {
    vi.useFakeTimers();
    const backend = fakeBackend();
    render(<CartProvider>{null}</CartProvider>);
    await act(async () => {
      await vi.runAllTimersAsync();
    });

    act(() => {
      cart().addItem(chevalBlanc, 1);
      cart().setQuantite(chevalBlanc.slug, 2);
      cart().setQuantite(chevalBlanc.slug, 3);
    });
    await act(async () => {
      await vi.runAllTimersAsync();
    });

    const puts = backend.calls.filter((call) => call.method === "PUT");
    expect(puts).toHaveLength(1);
    expect(puts[0].body?.items[0].quantite).toBe(3);
    expect(cart().dirty).toBe(false);
  });

  it("fusionne le panier quand la connexion se fait sans rechargement", async () => {
    const backend = fakeBackend({ userId: null });
    render(<CartProvider>{null}</CartProvider>);
    act(() => cart().addItem(petrus, 1));
    await act(async () => {
      await syncCart(); // attend la synchronisation du montage
    });
    expect(cart().ownerId).toBeNull();

    backend.state.userId = "user-1";
    await act(async () => {
      notifyAuthChange();
      await syncCart();
    });

    expect(cart().ownerId).toBe("user-1");
    expect(backend.state.serverItems).toEqual([line(petrus, 1)]);
  });
});
