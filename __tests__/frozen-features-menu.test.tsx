import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { SidebarLayout } from "@/components/ui/sidebar-layout";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
afterEach(() => vi.unstubAllEnvs());

/** #210 : l'entrée « Marketplace » n'apparaît plus quand le module est désactivé. */
describe("menu du tableau de bord", () => {
  it("affiche Marketplace quand le module est actif", () => {
    render(<SidebarLayout>contenu</SidebarLayout>);
    expect(screen.getAllByRole("link", { name: /Marketplace/ }).length).toBeGreaterThan(0);
  });

  it("masque Marketplace en production", () => {
    vi.stubEnv("NODE_ENV", "production");
    render(<SidebarLayout>contenu</SidebarLayout>);
    expect(screen.queryByRole("link", { name: /Marketplace/ })).not.toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Profil/ }).length).toBeGreaterThan(0);
  });
});
