import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AdminSourcesPage from "@/app/admin/sources/page";
import { MAX_JSON_BODY_BYTES } from "@/backend/src/common/upload.constants";
import { isImportableSource } from "@/backend/src/market-data/contract";
import { SOURCE_REGISTRY, staticSourceStatus } from "@/backend/src/market-data/registry";

/** #259 : sources proposées = sources acceptées par le serveur, limite unique, numéros de ligne. */
const importMarketData = vi.fn();
vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  importMarketData: (...args: unknown[]) => importMarketData(...args),
}));

const live = (data: unknown) => ({
  data,
  error: null,
  loading: false,
  status: "live",
  updatedAt: null,
  refresh: vi.fn(async () => {}),
  mutate: vi.fn(),
});
vi.mock("@/lib/realtime", () => ({
  useMarketOverview: () => live({ storage: "supabase", databaseConfigured: true, sources: [] }),
  useMarketSourceDetails: () => live(SOURCE_REGISTRY.map(staticSourceStatus)),
  useSyncRuns: () => live([]),
}));

const fileInput = () => screen.getByLabelText(/Fichier \(\.csv ou \.json\)/) as HTMLInputElement;
const choose = (content: string, name = "observations.csv") =>
  fireEvent.change(fileInput(), { target: { files: [new File([content], name, { type: "text/csv" })] } });

beforeEach(() => importMarketData.mockReset());

describe("écran d'import des sources", () => {
  it("propose l'import manuel par défaut et les sources sous licence, jamais LWIN", () => {
    render(<AdminSourcesPage />);
    const select = screen.getByLabelText("Source") as HTMLSelectElement;
    const options = within(select).getAllByRole("option").map((option) => (option as HTMLOptionElement).value);

    expect(select.value).toBe("import-manuel");
    expect(options).toEqual(expect.arrayContaining(["sothebys", "christies"]));
    expect(options).not.toContain("lwin");
    expect(options).toHaveLength(SOURCE_REGISTRY.filter(isImportableSource).length);
    expect(screen.getByText(/1 Mo maximum/)).toBeInTheDocument();
  });

  it("refuse dès le choix un fichier au-delà de la limite du serveur", () => {
    render(<AdminSourcesPage />);
    choose("a".repeat(MAX_JSON_BODY_BYTES + 1));
    expect(screen.getByRole("alert")).toHaveTextContent("1 Mo maximum");
  });

  it("refuse sans l'envoyer un fichier que l'échappement JSON fait dépasser", async () => {
    render(<AdminSourcesPage />);
    // Chaque guillemet devient \" dans le corps JSON : le fichier passe, le corps non.
    choose('"'.repeat(Math.floor(MAX_JSON_BODY_BYTES * 0.6)));
    fireEvent.click(screen.getByRole("button", { name: "Importer" }));

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/une fois envoyé .* 1 Mo maximum/));
    expect(importMarketData).not.toHaveBeenCalled();
  });

  it("affiche le numéro de ligne du fichier, et un tiret pour une erreur sans ligne", async () => {
    importMarketData.mockResolvedValue({
      sourceId: "import-manuel",
      status: "partiel",
      startedAt: "2026-12-07T10:00:00.000Z",
      finishedAt: "2026-12-07T10:00:01.000Z",
      itemsFetched: 2,
      itemsInserted: 1,
      itemsUpdated: 0,
      itemsRejected: 1,
      rejectionReasons: { ligne_invalide: 1 },
      error: null,
      steps: [],
      errors: [
        { line: 0, reason: "colonnes manquantes : license" },
        { line: 3, reason: "kind inconnu" },
      ],
    });
    render(<AdminSourcesPage />);
    choose("wine_name,vintage\nA,2015\nB,2016\n");
    fireEvent.click(screen.getByRole("button", { name: "Importer" }));

    const table = await screen.findByRole("table", { name: /Lignes refusées/ });
    const lines = within(table).getAllByRole("rowheader").map((cell) => cell.textContent);
    expect(lines).toEqual(["—", "3"]);
    expect(importMarketData).toHaveBeenCalledWith({
      sourceId: "import-manuel",
      format: "csv",
      content: "wine_name,vintage\nA,2015\nB,2016\n",
    });
  });
});
