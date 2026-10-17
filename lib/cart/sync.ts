import { getApiBase } from "@/lib/api-base";
import { sanitizeItems, useCartStore, type CartItem } from "./store";

/**
 * Synchronisation du panier avec le compte (#29).
 *
 * - Visiteur : le panier ne vit que dans localStorage.
 * - Connexion : le panier visiteur est fusionné côté serveur avec celui du
 *   compte (`POST /cart/merge`), puis rattaché au compte (`ownerId`).
 * - Connecté : chaque modification part au serveur (`PUT /cart`) après coup ;
 *   au chargement, une modification jamais confirmée (`dirty`) est renvoyée,
 *   sinon le panier du serveur fait foi (il a pu changer sur un autre appareil),
 *   sauf s'il ne connaît pas ce panier ou n'en a qu'une version antérieure à la
 *   dernière que ce navigateur a fait enregistrer : les paniers sont en mémoire
 *   côté serveur, et un redémarrage, un redéploiement ou une autre instance les
 *   perd. La copie locale lui est alors renvoyée plutôt qu'écrasée.
 * - Déconnexion, ou changement de compte : le panier local du compte
 *   précédent est abandonné ; il reste enregistré sur le serveur.
 *
 * Toutes les requêtes passent par une file : deux synchronisations ne se
 * chevauchent jamais.
 */

interface ServerCart {
  ownerId: string;
  items: CartItem[];
  /** Dernière écriture côté serveur ; `null` s'il ne connaît pas ce panier. */
  updatedAt: string | null;
}

type CartResponse =
  | { kind: "ok"; cart: ServerCart }
  | { kind: "guest" }
  | { kind: "error" };

/** Issue d'une synchronisation, pour prévenir l'utilisateur si besoin. */
export type SyncOutcome = "merged" | "loaded" | "pushed" | "signed-out" | "unchanged";

async function requestCart(
  method: "GET" | "PUT" | "POST",
  path: "" | "/merge" = "",
  items?: CartItem[],
  keepalive = false,
): Promise<CartResponse> {
  try {
    const response = await fetch(`${getApiBase()}/cart${path}`, {
      method,
      cache: "no-store",
      keepalive,
      headers: items ? { "Content-Type": "application/json" } : undefined,
      body: items ? JSON.stringify({ items }) : undefined,
    });
    if (response.status === 401) return { kind: "guest" };
    if (!response.ok) return { kind: "error" };
    const data: unknown = await response.json();
    const ownerId = (data as { ownerId?: unknown } | null)?.ownerId;
    if (typeof ownerId !== "string") return { kind: "error" };
    const updatedAt = (data as { updatedAt?: unknown }).updatedAt;
    return {
      kind: "ok",
      cart: {
        ownerId,
        items: sanitizeItems((data as { items?: unknown }).items),
        updatedAt: typeof updatedAt === "string" ? updatedAt : null,
      },
    };
  } catch {
    // Hors ligne ou backend indisponible : on réessaiera plus tard.
    return { kind: "error" };
  }
}

/**
 * Un visiteur a-t-il une session ? `/api/auth/session` répond 200 dans tous
 * les cas et ne coûte rien sans cookie, là où `/cart` répondrait 401 à chaque
 * page vue par un visiteur.
 */
async function hasSession(): Promise<boolean> {
  try {
    const response = await fetch("/api/auth/session", { cache: "no-store" });
    if (!response.ok) return false;
    const data: unknown = await response.json();
    return Boolean((data as { user?: unknown } | null)?.user);
  } catch {
    return false;
  }
}

let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
}

/** `force` : envoie le panier même sans modification en attente. */
async function push(keepalive = false, force = false): Promise<SyncOutcome> {
  const state = useCartStore.getState();
  if (!state.ownerId || (!state.dirty && !force)) return "unchanged";
  const revision = state.revision;
  const result = await requestCart("PUT", "", state.items, keepalive);
  if (result.kind !== "ok") return "unchanged";
  useCartStore.getState().markSynced(revision, result.cart.updatedAt);
  return "pushed";
}

/** La copie du serveur est perdue (`updatedAt` nul) ou plus ancienne que la
 *  dernière version qu'il a confirmée à ce navigateur. */
function isStale(server: ServerCart, syncedAt: string | null): boolean {
  return server.updatedAt === null || (syncedAt !== null && server.updatedAt < syncedAt);
}

async function reconcile(): Promise<SyncOutcome> {
  if (useCartStore.getState().ownerId === null && !(await hasSession())) return "unchanged";

  const remote = await requestCart("GET");
  if (remote.kind === "error") return "unchanged";

  // État relu après la requête : l'utilisateur a pu modifier le panier entre-temps.
  const state = useCartStore.getState();

  if (remote.kind === "guest") {
    if (state.ownerId === null) return "unchanged";
    state.adopt([], null, false);
    return "signed-out";
  }

  const { cart } = remote;

  if (state.ownerId === null) {
    if (state.items.length === 0) {
      state.adopt(cart.items, cart.ownerId, false, cart.updatedAt);
      return "loaded";
    }
    const merged = await requestCart("POST", "/merge", state.items);
    if (merged.kind !== "ok") return "unchanged";
    useCartStore.getState().adopt(merged.cart.items, merged.cart.ownerId, false, merged.cart.updatedAt);
    return "merged";
  }

  if (state.ownerId === cart.ownerId) {
    if (state.dirty) return push();
    // Serveur redémarré, redéployé ou autre instance : la copie locale, plus
    // récente, lui est renvoyée au lieu d'être remplacée par un panier vide.
    if (state.items.length > 0 && isStale(cart, state.syncedAt)) return push(false, true);
  }

  state.adopt(cart.items, cart.ownerId, false, cart.updatedAt);
  return "loaded";
}

/** Rapproche le panier local et celui du compte. */
export function syncCart(): Promise<SyncOutcome> {
  return enqueue(reconcile);
}

/** Envoie les modifications locales du compte connecté. */
export function pushCart(): Promise<SyncOutcome> {
  return enqueue(() => push());
}

/** Envoi de dernière chance quand la page se ferme : `keepalive` laisse la
 *  requête aboutir après le déchargement. Hors file, faute de temps. */
export function flushCart(): void {
  void push(true);
}
