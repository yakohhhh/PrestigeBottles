import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import { notifyDataChanged, resetInvalidationBus } from "@/lib/realtime/invalidation";
import { useLiveQuery } from "@/lib/realtime/use-live-query";
import { useRealtimeTable } from "@/lib/realtime/use-realtime-table";
import { useListings, useMyListings, useProducts } from "@/lib/realtime/hooks";

// ─── Client Supabase simulé ───────────────────────────────────────────────────

type Handler = (payload: { eventType: string; new: Record<string, unknown>; old: Record<string, unknown> }) => void;

interface FakeChannel {
  name: string;
  bindings: { filter: Record<string, unknown>; handler: Handler }[];
  statusCallback?: (status: string) => void;
  on: (type: string, filter: Record<string, unknown>, handler: Handler) => FakeChannel;
  subscribe: (callback: (status: string) => void) => FakeChannel;
}

const channels: FakeChannel[] = [];
const removeChannel = vi.fn(async () => "ok");
let supabaseAvailable = true;

function makeChannel(name: string): FakeChannel {
  const channel: FakeChannel = {
    name,
    bindings: [],
    on(_type, filter, handler) {
      channel.bindings.push({ filter, handler });
      return channel;
    },
    subscribe(callback) {
      channel.statusCallback = callback;
      return channel;
    },
  };
  channels.push(channel);
  return channel;
}

vi.mock("@/lib/supabase/browser", () => ({
  getBrowserSupabase: () =>
    supabaseAvailable ? { channel: (name: string) => makeChannel(name), removeChannel } : null,
}));

function emit(table: string, eventType = "UPDATE", row: Record<string, unknown> = {}) {
  for (const channel of channels) {
    for (const binding of channel.bindings) {
      if (binding.filter.table === table) binding.handler({ eventType, new: row, old: {} });
    }
  }
}

function setSubscribed(status = "SUBSCRIBED") {
  act(() => channels.forEach((channel) => channel.statusCallback?.(status)));
}

beforeEach(() => {
  channels.length = 0;
  removeChannel.mockClear();
  supabaseAvailable = true;
  resetInvalidationBus();
});

afterEach(() => {
  vi.useRealTimers();
  resetInvalidationBus();
});

// ─── useRealtimeTable ─────────────────────────────────────────────────────────

describe("useRealtimeTable", () => {
  it("s'abonne aux postgres_changes, passe en direct puis se désabonne au démontage", () => {
    const onChange = vi.fn();
    const { result, unmount } = renderHook(() =>
      useRealtimeTable({ table: "wine_market_summary", filter: "wine_vintage_id=eq.42", onChange }),
    );

    expect(result.current).toBe("polling");
    expect(channels).toHaveLength(1);
    expect(channels[0].bindings[0].filter).toEqual({
      event: "*",
      schema: "public",
      table: "wine_market_summary",
      filter: "wine_vintage_id=eq.42",
    });

    setSubscribed();
    expect(result.current).toBe("live");

    act(() => emit("wine_market_summary", "UPDATE", { wine_vintage_id: "42", estimate_mid: 900 }));
    expect(onChange).toHaveBeenCalledWith({
      table: "wine_market_summary",
      eventType: "UPDATE",
      new: { wine_vintage_id: "42", estimate_mid: 900 },
      old: {},
    });

    unmount();
    expect(removeChannel).toHaveBeenCalledWith(channels[0]);
  });

  it("repasse en actualisation périodique si le canal tombe", () => {
    const { result } = renderHook(() => useRealtimeTable({ table: "products", onChange: vi.fn() }));
    setSubscribed();
    expect(result.current).toBe("live");
    setSubscribed("CHANNEL_ERROR");
    expect(result.current).toBe("polling");
  });

  it("ne crée aucun canal sans Supabase configuré", () => {
    supabaseAvailable = false;
    const { result } = renderHook(() => useRealtimeTable({ table: "products", onChange: vi.fn() }));
    expect(result.current).toBe("polling");
    expect(channels).toHaveLength(0);
  });

  it("ne se réabonne pas quand seul le rappel change", () => {
    const { rerender } = renderHook(({ cb }) => useRealtimeTable({ table: "products", onChange: cb }), {
      initialProps: { cb: vi.fn() },
    });
    rerender({ cb: vi.fn() });
    expect(channels).toHaveLength(1);
    expect(removeChannel).not.toHaveBeenCalled();
  });
});

// ─── useLiveQuery ─────────────────────────────────────────────────────────────

describe("useLiveQuery", () => {
  it("charge les données puis recharge (débouncé) sur changement Realtime", async () => {
    vi.useFakeTimers();
    let version = 0;
    const fetcher = vi.fn(async () => ++version);
    const { result } = renderHook(() =>
      useLiveQuery({ key: "overview", fetcher, tables: [{ table: "market_index_points" }], debounceMs: 500 }),
    );

    expect(result.current.loading).toBe(true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current.data).toBe(1);
    expect(result.current.loading).toBe(false);

    setSubscribed();
    expect(result.current.status).toBe("live");

    // Une rafale de trois changements → un seul rechargement.
    act(() => {
      emit("market_index_points", "INSERT");
      emit("market_index_points", "INSERT");
      emit("market_index_points", "INSERT");
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(result.current.data).toBe(2);
  });

  it("actualise périodiquement quand le temps réel n'est pas disponible", async () => {
    vi.useFakeTimers();
    supabaseAvailable = false;
    const fetcher = vi.fn(async () => "ok");
    const { result } = renderHook(() =>
      useLiveQuery({ key: "auctions", fetcher, tables: [{ table: "market_observations" }], pollMs: 10_000 }),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current.status).toBe("polling");
    expect(fetcher).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("n'actualise pas périodiquement une vue en direct", async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn(async () => "ok");
    renderHook(() => useLiveQuery({ key: "sources", fetcher, tables: [{ table: "market_sources" }], pollMs: 10_000 }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    setSubscribed();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("données privées : actualisation continue et statut plafonné à « polling »", async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn(async () => "ok");
    const { result } = renderHook(() =>
      useLiveQuery({ key: "portfolio", fetcher, tables: [{ table: "wine_market_summary" }], pollMs: 30_000, privateData: true }),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    setSubscribed();
    expect(result.current.status).toBe("polling");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("recharge la cave après une mutation dans cet onglet", async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn(async () => ["bouteille"]);
    renderHook(() => useLiveQuery({ key: "cellar", fetcher, topics: ["cellar"], debounceMs: 100, pollMs: 0 }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    act(() => notifyDataChanged("cellar"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(fetcher).toHaveBeenCalledTimes(2);

    // Un autre sujet ne concerne pas la cave.
    act(() => notifyDataChanged("reports"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("recharge la cave quand un autre onglet la modifie (BroadcastChannel)", async () => {
    const fetcher = vi.fn(async () => ["bouteille"]);
    renderHook(() => useLiveQuery({ key: "cellar", fetcher, topics: ["cellar"], debounceMs: 10, pollMs: 0 }));
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));

    const otherTab = new BroadcastChannel("prestige-bottles:sync");
    otherTab.postMessage({ type: "invalidate", topic: "cellar" });
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    otherTab.close();
  });

  it("recharge au retour sur l'onglet", async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn(async () => "ok");
    renderHook(() => useLiveQuery({ key: "focus", fetcher, pollMs: 0 }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6_000);
    });
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("ignore une réponse arrivée après une requête plus récente", async () => {
    const resolvers: ((value: string) => void)[] = [];
    const fetcher = vi.fn(() => new Promise<string>((resolve) => resolvers.push(resolve)));
    const { result, rerender } = renderHook(({ id }) => useLiveQuery({ key: id, fetcher, pollMs: 0 }), {
      initialProps: { id: "a" },
    });
    rerender({ id: "b" });
    await act(async () => {
      resolvers[1]("réponse b");
      await Promise.resolve();
    });
    await act(async () => {
      resolvers[0]("réponse a (périmée)");
      await Promise.resolve();
    });
    expect(result.current.data).toBe("réponse b");
    expect(result.current.loading).toBe(false);
  });

  it("garde les dernières données et passe hors ligne si le backend est injoignable", async () => {
    let fail = false;
    const fetcher = vi.fn(async () => {
      if (fail) throw new TypeError("Failed to fetch");
      return "données";
    });
    const { result } = renderHook(() => useLiveQuery({ key: "k", fetcher, pollMs: 0 }));
    await waitFor(() => expect(result.current.data).toBe("données"));

    fail = true;
    await act(async () => {
      await result.current.refresh();
    });
    expect(result.current.data).toBe("données");
    expect(result.current.error).toBeInstanceOf(TypeError);
    expect(result.current.status).toBe("offline");
  });

  it("une erreur HTTP n'est pas une coupure réseau", async () => {
    const fetcher = vi.fn(async () => {
      throw new ApiError(500, "Erreur serveur");
    });
    const { result } = renderHook(() => useLiveQuery({ key: "k", fetcher, pollMs: 0 }));
    await waitFor(() => expect(result.current.error).toBeInstanceOf(ApiError));
    expect(result.current.status).toBe("polling");
    expect(result.current.data).toBeNull();
  });

  it("ne charge rien tant que la requête est désactivée", async () => {
    const fetcher = vi.fn(async () => "ok");
    const { result } = renderHook(() => useLiveQuery({ key: "k", fetcher, enabled: false }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(fetcher).not.toHaveBeenCalled();
    expect(result.current.loading).toBe(false);
  });
});

// ─── Revue PR #179 : aucune ligne privée diffusée ─────────────────────────────

describe("abonnements des annonces et du catalogue", () => {
  const tablesOf = () => channels.flatMap((channel) => channel.bindings.map((binding) => binding.filter));

  it("les annonces écoutent le signal public, jamais la table marketplace_listings", () => {
    renderHook(() => useListings());
    renderHook(() => useMyListings());
    const filters = tablesOf();
    expect(filters.some((filter) => filter.table === "marketplace_listings")).toBe(false);
    expect(filters).toContainEqual(expect.objectContaining({ table: "realtime_signals", filter: "topic=eq.annonces" }));
  });

  it("le catalogue écoute aussi le signal qui couvre les désactivations", () => {
    renderHook(() => useProducts());
    expect(tablesOf()).toContainEqual(expect.objectContaining({ table: "realtime_signals", filter: "topic=eq.catalogue" }));
  });
});
