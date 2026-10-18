import { afterEach, describe, expect, it, vi } from "vitest";

const createClient = vi.fn((url: string, key: string, options: unknown) => ({ url, key, options }));
vi.mock("@supabase/supabase-js", () => ({ createClient }));

const { getBrowserSupabase, resetBrowserSupabase } = await import("@/lib/supabase/browser");

afterEach(() => {
  vi.unstubAllEnvs();
  resetBrowserSupabase();
  createClient.mockClear();
});

describe("client Supabase du navigateur (#142)", () => {
  it("vaut null sans configuration : le temps réel se dégrade en actualisation", () => {
    expect(getBrowserSupabase()).toBeNull();
    expect(createClient).not.toHaveBeenCalled();
  });

  it("utilise la clé publishable, sans session ni jeton persisté", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abcd.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");

    const client = getBrowserSupabase();
    expect(client).not.toBeNull();
    expect(createClient).toHaveBeenCalledWith(
      "https://abcd.supabase.co",
      "sb_publishable_test",
      expect.objectContaining({
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      }),
    );
  });

  it("crée un seul client (singleton paresseux)", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abcd.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
    expect(getBrowserSupabase()).toBe(getBrowserSupabase());
    expect(createClient).toHaveBeenCalledTimes(1);
  });

  it("n'écrit rien dans localStorage", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abcd.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
    localStorage.clear();
    getBrowserSupabase();
    expect(localStorage.length).toBe(0);
  });
});
