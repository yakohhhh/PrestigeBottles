import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ScanResult, ScanValuation } from "@/lib/api";

const scanLabel = vi.fn<(file: File) => Promise<ScanResult>>();
const fetchScanQuote = vi.fn<(wineId: string, millesime: string, format?: string | null) => Promise<ScanValuation>>();
const createBottle = vi.fn(async (data: object) => ({ id: "b1", addedAt: "2026-11-12T00:00:00Z", ...data }));
const fetchRegionHint = vi.fn(async (nom: string, appellation?: string) => {
  void nom;
  return /pauillac/i.test(appellation ?? "") ? { region: "Bordeaux", source: "appellation" } : { region: null, source: null };
});
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  scanLabel: (file: File) => scanLabel(file),
  fetchScanQuote: (wineId: string, millesime: string, format?: string | null) => fetchScanQuote(wineId, millesime, format),
  createBottle: (data: object) => createBottle(data),
  fetchRegionHint: (nom: string, appellation?: string) => fetchRegionHint(nom, appellation),
}));

const { ScanBottleDialog, cameraErrorKey, draftCorrected, formatLabel } = await import("@/components/dashboard/ScanBottleDialog");

const pending = (reason: string): ScanValuation => ({
  basis: "donnees-insuffisantes",
  currency: "EUR",
  estimatedLow: null,
  estimatedMid: null,
  estimatedHigh: null,
  comparablesCount: 0,
  sources: [],
  asOf: "2026-11-12T00:00:00Z",
  insufficientReason: reason,
  pending: true,
});

const quoted = (mid: number, wineId: string): ScanValuation => ({
  basis: "ventes-comparables",
  currency: "EUR",
  estimatedLow: mid - 10,
  estimatedMid: mid,
  estimatedHigh: mid + 10,
  comparablesCount: 4,
  sources: ["Source-A"],
  asOf: "2026-11-12T00:00:00Z",
  format: "bouteille",
  formatFactor: 1,
  formatAssumed: true,
  wineId,
});

const VEGA_SICILIA: ScanResult = {
  scanData: {
    rawText: "VEGA SICILIA\nRIBERA DEL DUERO\nCOSECHA 2010",
    confidence: 65,
    detectedDomain: "Vega Sicilia",
    detectedVintage: 2010,
    detectedAppellation: "Ribera del Duero",
    detectedRegion: "RiberaDelDuero",
    detectedQuality: "Inconnu",
    scannedAt: "2026-11-12T00:00:00Z",
    engine: "tesseract",
    wineId: null,
    producer: "Vega Sicilia",
    decision: {
      outcome: "corriger",
      code: "producteur-multi-cuvees",
      reason: "Producteur Vega Sicilia : 3 cuvées au référentiel, choisissez la vôtre (aucune cote avant ce choix).",
      thresholdsVersion: "synthetique-2026-11-12",
    },
    candidates: [
      { wineId: "vega-sicilia-unico", name: "Vega Sicilia Único", producer: "Vega Sicilia", appellation: "Ribera del Duero", region: "RiberaDelDuero", country: "ES", match: "producteur" },
      { wineId: "vega-sicilia-valbuena-5", name: "Vega Sicilia Valbuena 5º", producer: "Vega Sicilia", appellation: "Ribera del Duero", region: "RiberaDelDuero", country: "ES", match: "producteur" },
      { wineId: "vega-sicilia-unico-reserva-especial", name: "Vega Sicilia Único Reserva Especial", producer: "Vega Sicilia", appellation: "Ribera del Duero", region: "RiberaDelDuero", country: "ES", match: "producteur" },
    ],
  },
  valuation: pending("Choisissez la cuvée : aucune cote n'est calculée avant votre choix."),
};

const SULFITOS: ScanResult = {
  scanData: {
    ...VEGA_SICILIA.scanData,
    rawText: "CONTIENE SULFITOS",
    detectedDomain: "Domaine Inconnu",
    detectedVintage: null,
    detectedAppellation: "Inconnu",
    producer: null,
    candidates: [],
    decision: { outcome: "s'abstenir", code: "rien-de-fiable", reason: "Aucun vin ni producteur identifiable (mentions légales seulement) : saisissez la bouteille.", thresholdsVersion: "synthetique-2026-11-12" },
  },
  valuation: pending("Aucune cote : la bouteille n'est pas identifiée."),
};

async function scan(result: ScanResult) {
  scanLabel.mockResolvedValueOnce(result);
  const onBottleAdded = vi.fn();
  const { container } = render(<ScanBottleDialog onClose={vi.fn()} onBottleAdded={onBottleAdded} />);
  const input = container.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [new File(["x"], "etiquette.png", { type: "image/png" })] } });
  await screen.findByTestId("scan-decision");
  return { onBottleAdded };
}

afterEach(() => {
  scanLabel.mockReset();
  fetchScanQuote.mockReset();
  createBottle.mockClear();
  fetchRegionHint.mockClear();
});

describe("ScanBottleDialog — décision du scan (#209)", () => {
  it("« Vega Sicilia » : affiche la raison et 3 cuvées, aucune cote avant le choix", async () => {
    await scan(VEGA_SICILIA);
    expect(screen.getByTestId("scan-decision")).toHaveTextContent("À vérifier");
    expect(screen.getByText(/3 cuvées au référentiel/)).toBeInTheDocument();
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    expect(screen.getByTestId("cote-en-attente")).toHaveTextContent("Choisissez la cuvée");
    expect(screen.queryByLabelText("Cote de marché")).not.toBeInTheDocument();
    expect(fetchScanQuote).not.toHaveBeenCalled();
  });

  it("le choix d'une cuvée demande sa cote par l'identifiant du vin", async () => {
    fetchScanQuote.mockResolvedValueOnce(quoted(420, "vega-sicilia-valbuena-5"));
    await scan(VEGA_SICILIA);
    fireEvent.click(screen.getByRole("radio", { name: /Valbuena/ }));
    expect(fetchScanQuote).toHaveBeenCalledWith("vega-sicilia-valbuena-5", "2010", null);
    expect(await screen.findByLabelText("Cote de marché")).toHaveTextContent("420");
    expect(screen.getByDisplayValue("Vega Sicilia Valbuena 5º")).toBeInTheDocument();
  });

  it("cote indicative (#70) : signalée « à confirmer par une expertise », jamais pour une cote confirmée", async () => {
    fetchScanQuote.mockResolvedValueOnce({ ...quoted(420, "vega-sicilia-valbuena-5"), decision: "indicatif" });
    await scan(VEGA_SICILIA);
    fireEvent.click(screen.getByRole("radio", { name: /Valbuena/ }));
    expect(await screen.findByLabelText("Cote de marché")).toHaveTextContent("Cote indicative : à confirmer par une expertise");

    fetchScanQuote.mockResolvedValueOnce({ ...quoted(430, "vega-sicilia-unico"), decision: "confirmee" });
    fireEvent.click(screen.getAllByRole("radio")[0]);
    await waitFor(() => expect(screen.getByLabelText("Cote de marché")).toHaveTextContent("430"));
    expect(screen.getByLabelText("Cote de marché")).not.toHaveTextContent("Cote indicative");
  });

  it("enregistre la décision, sa raison et la cuvée choisie avec la bouteille", async () => {
    fetchScanQuote.mockResolvedValueOnce(quoted(420, "vega-sicilia-valbuena-5"));
    const { onBottleAdded } = await scan(VEGA_SICILIA);
    fireEvent.click(screen.getByRole("radio", { name: /Valbuena/ }));
    fireEvent.click(screen.getByRole("button", { name: /Ajouter à ma cave/ }));
    await waitFor(() => expect(onBottleAdded).toHaveBeenCalled());
    expect(createBottle).toHaveBeenCalledWith(
      expect.objectContaining({
        nom: "Vega Sicilia Valbuena 5º",
        millesime: "2010",
        scanDecision: "corriger",
        scanDecisionReason: VEGA_SICILIA.scanData.decision!.reason,
        scanWineId: "vega-sicilia-valbuena-5",
        scanEngine: "tesseract",
        scanCorrected: true,
      })
    );
  });

  it("s'abstenir : rien de pré-rempli, raison affichée, ajout seulement après saisie", async () => {
    await scan(SULFITOS);
    expect(screen.getByTestId("scan-decision")).toHaveTextContent("Non identifié");
    expect(screen.getByText(/mentions légales seulement/)).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Château, domaine ou cuvée")).toHaveValue("");
    expect(screen.getByRole("button", { name: /Ajouter à ma cave/ })).toBeDisabled();
    expect(screen.queryByDisplayValue(/sulfitos/i)).not.toBeInTheDocument();
  });

  it("spiritueux lu sur l'étiquette : motif affiché, aucun ajout possible même après saisie (#255)", async () => {
    await scan({
      ...SULFITOS,
      scanData: {
        ...SULFITOS.scanData,
        rawText: "COGNAC HENNESSY XO 40% VOL",
        identifiedBy: "etiquette",
        outOfScope: true,
        decision: { outcome: "s'abstenir", code: "hors-perimetre", reason: "Spiritueux : hors périmètre (40 % vol lu sur l'étiquette). Prestige Bottles ne suit que les vins et champagnes.", thresholdsVersion: "synthetique-2026-11-12" },
      },
    });
    expect(screen.getByTestId("scan-decision")).toHaveTextContent("Non identifié");
    expect(screen.getByText(/Spiritueux : hors périmètre/)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Cette étiquette est celle d'un spiritueux");
    fireEvent.change(screen.getByPlaceholderText("Château, domaine ou cuvée"), { target: { value: "Hennessy XO" } });
    fireEvent.change(screen.getByPlaceholderText("2018 ou NV"), { target: { value: "NV" } });
    fireEvent.change(screen.getByPlaceholderText("Optionnel — ex. 25"), { target: { value: "200" } });
    expect(screen.getByRole("button", { name: /Ajouter à ma cave/ })).toBeDisabled();
    expect(createBottle).not.toHaveBeenCalled();
  });

  it("HEIC que le navigateur ne sait pas afficher : envoyé en image/heic, sans aperçu cassé (#255)", async () => {
    scanLabel.mockResolvedValueOnce(SULFITOS);
    const { container } = render(<ScanBottleDialog onClose={vi.fn()} onBottleAdded={vi.fn()} />);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(["heic"], "IMG_0005.heic", { type: "" })] } });
    await screen.findByTestId("scan-decision");
    expect(scanLabel.mock.calls[0][0]).toMatchObject({ name: "IMG_0005.heic", type: "image/heic" });
    expect(screen.queryByAltText("Etiquette scannee")).not.toBeInTheDocument();
  });

  it("mention de vieillissement : « NV » refusé", async () => {
    await scan({
      ...VEGA_SICILIA,
      scanData: { ...VEGA_SICILIA.scanData, detectedVintage: null, agingMention: "Gran Reserva", vintageRequired: true },
    });
    expect(screen.getByText(/« NV » impossible/)).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("Château, domaine ou cuvée"), { target: { value: "Vin saisi" } });
    fireEvent.change(screen.getByPlaceholderText("2018 ou NV"), { target: { value: "NV" } });
    expect(screen.getByPlaceholderText("2018 ou NV")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: /Ajouter à ma cave/ })).toBeDisabled();
  });

  it.each(["Joven", "Roble"])("mention « %s » : pas de millésime imposé, « NV » accepté", async (mention) => {
    await scan({
      ...VEGA_SICILIA,
      scanData: { ...VEGA_SICILIA.scanData, detectedVintage: null, agingMention: mention, vintageRequired: false },
    });
    expect(screen.queryByText(/« NV » impossible/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("2018 ou NV"), { target: { value: "NV" } });
    expect(screen.getByPlaceholderText("2018 ou NV")).toHaveAttribute("aria-invalid", "false");
  });
});

describe("ScanBottleDialog — saisie à la main (#256)", () => {
  const ABSTAIN_AUTRE: ScanResult = { ...SULFITOS, scanData: { ...SULFITOS.scanData, detectedRegion: "Autre" } };

  it("après un scan raté : région déduite du référentiel, jamais « Autre » imposée", async () => {
    await scan(ABSTAIN_AUTRE);
    // Aucune région tant que rien n'est reconnu : le membre doit choisir.
    expect(screen.getByLabelText("Région")).toHaveValue("");
    fireEvent.change(screen.getByPlaceholderText("Château, domaine ou cuvée"), { target: { value: "Mon Pauillac" } });
    fireEvent.change(screen.getByPlaceholderText("2018 ou NV"), { target: { value: "2015" } });
    expect(screen.getByRole("button", { name: /Ajouter à ma cave/ })).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Pays"), { target: { value: "FR" } });
    fireEvent.change(screen.getByLabelText("Région"), { target: { value: "Bordeaux" } });
    fireEvent.click(screen.getByRole("button", { name: /Ajouter à ma cave/ }));
    await waitFor(() => expect(createBottle).toHaveBeenCalledWith(expect.objectContaining({ nom: "Mon Pauillac", region: "Bordeaux" })));
  });

  it("erreur du serveur affichée dans la fenêtre, quantité bornée à 999", async () => {
    createBottle.mockRejectedValueOnce(new Error("quantite ne peut pas dépasser 999 bouteilles"));
    fetchScanQuote.mockResolvedValueOnce(quoted(420, "vega-sicilia-valbuena-5"));
    await scan(VEGA_SICILIA);
    fireEvent.click(screen.getByRole("radio", { name: /Valbuena/ }));
    fireEvent.change(screen.getByLabelText(/Nombre de bouteilles/), { target: { value: "20000" } });
    expect(screen.getByText("999 bouteilles au plus par ligne de cave.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Ajouter à ma cave/ })).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/Nombre de bouteilles/), { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: /Ajouter à ma cave/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("quantite ne peut pas dépasser 999 bouteilles");
    expect(createBottle).toHaveBeenCalledWith(expect.objectContaining({ quantite: 12, region: "RiberaDelDuero" }));
  });

  it("« Ajouter sans photo » : même formulaire, région proposée d'après l'appellation", async () => {
    const onBottleAdded = vi.fn();
    render(<ScanBottleDialog onClose={vi.fn()} onBottleAdded={onBottleAdded} />);
    fireEvent.click(screen.getByRole("button", { name: "Ajouter sans photo" }));
    fireEvent.change(screen.getByPlaceholderText("ex. Vega Sicilia Único"), { target: { value: "Cuvée du château" } });
    fireEvent.change(screen.getByPlaceholderText("ex. Pauillac"), { target: { value: "Pauillac" } });
    fireEvent.change(screen.getByPlaceholderText("2015 ou NV"), { target: { value: "2016" } });
    await waitFor(() => expect(screen.getByLabelText("Région")).toHaveValue("Bordeaux"));
    expect(screen.getByText(/appellation reconnue/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Format"), { target: { value: "magnum" } });
    fireEvent.click(screen.getByRole("button", { name: /Ajouter à ma cave/ }));
    await waitFor(() => expect(onBottleAdded).toHaveBeenCalled());
    expect(createBottle).toHaveBeenCalledWith(
      expect.objectContaining({ nom: "Cuvée du château", appellation: "Pauillac", region: "Bordeaux", millesime: "2016", format: "magnum", quantite: 1 }),
    );
    expect(createBottle.mock.calls[0][0]).not.toHaveProperty("scanDecision");
  });
});

describe("utilitaires du dialogue de scan", () => {
  it("détecte une fiche corrigée", () => {
    const initial = { nom: "Pingus", appellation: "Ribera del Duero", millesime: "2015" };
    expect(draftCorrected(initial, { ...initial })).toBe(false);
    expect(draftCorrected(initial, { ...initial, millesime: "2016" })).toBe(true);
    expect(draftCorrected(initial, { ...initial, nom: " pingus " })).toBe(false);
  });

  it.each([
    [750, "75 cl"],
    [375, "37,5 cl"],
    [1500, "Magnum 1,5 L"],
    [3000, "3 L"],
  ])("affiche la contenance %i ml → %s", (volume, label) => {
    expect(formatLabel(volume)).toBe(label);
  });
});

/** Flux caméra simulé : une piste vidéo et une piste audio, chacune espionnée. */
function fakeStream() {
  const tracks = [
    { kind: "video", stop: vi.fn() },
    { kind: "audio", stop: vi.fn() },
  ];
  return { stream: { getTracks: () => tracks } as unknown as MediaStream, tracks };
}

function mockCamera(getUserMedia: () => Promise<MediaStream>) {
  const spy = vi.fn(getUserMedia);
  Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: spy }, configurable: true });
  return spy;
}

/** Comme la cave (cave/page.tsx) : la fenêtre n'est montée que tant qu'elle est ouverte. */
function CavePage() {
  const [open, setOpen] = useState(true);
  return open ? <ScanBottleDialog onClose={() => setOpen(false)} onBottleAdded={vi.fn()} /> : <p>Fenêtre fermée</p>;
}

const closeWith = {
  "le bouton Fermer": () => fireEvent.click(screen.getByRole("button", { name: "Fermer" })),
  "Échap": () => fireEvent.keyDown(document.body, { key: "Escape" }),
};

describe("ScanBottleDialog — caméra coupée à la fermeture (#170)", () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, "mediaDevices");
  });

  it.each(Object.keys(closeWith) as (keyof typeof closeWith)[])(
    "fermer par %s pendant l'étape caméra arrête chaque piste et vide la vidéo",
    async (how) => {
      const { stream, tracks } = fakeStream();
      mockCamera(async () => stream);
      const { container } = render(<CavePage />);
      fireEvent.click(screen.getByRole("button", { name: "Utiliser la caméra" }));
      await screen.findByRole("button", { name: "Capturer la photo" });
      const video = container.querySelector("video") as HTMLVideoElement & { srcObject: unknown };
      await waitFor(() => expect(video.srcObject).toBe(stream));
      for (const track of tracks) expect(track.stop).not.toHaveBeenCalled();

      closeWith[how]();

      expect(screen.getByText("Fenêtre fermée")).toBeInTheDocument();
      for (const track of tracks) expect(track.stop).toHaveBeenCalledTimes(1);
      expect(video.srcObject).toBeNull();
    },
  );

  it("fermer pendant la demande d'accès : le flux est coupé dès que le navigateur répond", async () => {
    const { stream, tracks } = fakeStream();
    let grant: (stream: MediaStream) => void = () => {};
    const getUserMedia = mockCamera(() => new Promise((resolve) => { grant = resolve; }));
    render(<CavePage />);
    fireEvent.click(screen.getByRole("button", { name: "Utiliser la caméra" }));
    expect(getUserMedia).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(screen.getByText("Fenêtre fermée")).toBeInTheDocument();
    await act(async () => grant(stream));

    for (const track of tracks) expect(track.stop).toHaveBeenCalledTimes(1);
  });

  it("autre étape choisie pendant la demande d'accès : flux coupé, saisie à la main conservée", async () => {
    const { stream, tracks } = fakeStream();
    let grant: (stream: MediaStream) => void = () => {};
    mockCamera(() => new Promise((resolve) => { grant = resolve; }));
    render(<CavePage />);
    fireEvent.click(screen.getByRole("button", { name: "Utiliser la caméra" }));
    fireEvent.click(screen.getByRole("button", { name: "Ajouter sans photo" }));
    await act(async () => grant(stream));

    for (const track of tracks) expect(track.stop).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Capturer la photo" })).toBeNull();
    expect(screen.getByPlaceholderText("ex. Vega Sicilia Único")).toBeInTheDocument();
  });

  it("« Annuler » à l'étape caméra : retour à l'envoi de photo, chaque piste arrêtée", async () => {
    const { stream, tracks } = fakeStream();
    mockCamera(async () => stream);
    render(<CavePage />);
    fireEvent.click(screen.getByRole("button", { name: "Utiliser la caméra" }));
    await screen.findByRole("button", { name: "Capturer la photo" });

    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));

    expect(screen.getByRole("button", { name: "Utiliser la caméra" })).toBeInTheDocument();
    for (const track of tracks) expect(track.stop).toHaveBeenCalledTimes(1);
  });

  it("refus tardif après un changement d'étape : ni écran d'erreur, ni nouvel essai sans facingMode", async () => {
    let deny: (err: unknown) => void = () => {};
    const getUserMedia = mockCamera(() => new Promise((_, reject) => { deny = reject; }));
    render(<CavePage />);
    fireEvent.click(screen.getByRole("button", { name: "Utiliser la caméra" }));
    fireEvent.click(screen.getByRole("button", { name: "Ajouter sans photo" }));
    await act(async () => deny(new DOMException("Permission denied", "NotAllowedError")));

    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Accès à la caméra refusé/)).toBeNull();
    expect(screen.getByPlaceholderText("ex. Vega Sicilia Único")).toBeInTheDocument();
  });

  it("double clic sur « Utiliser la caméra » : le premier flux est coupé, seul le second reste branché", async () => {
    const first = fakeStream();
    const second = fakeStream();
    const grants: ((stream: MediaStream) => void)[] = [];
    mockCamera(() => new Promise((resolve) => { grants.push(resolve); }));
    const { container } = render(<CavePage />);
    const useCamera = screen.getByRole("button", { name: "Utiliser la caméra" });
    fireEvent.click(useCamera);
    fireEvent.click(useCamera);
    expect(grants).toHaveLength(2);

    await act(async () => grants[0](first.stream));
    await act(async () => grants[1](second.stream));

    await screen.findByRole("button", { name: "Capturer la photo" });
    for (const track of first.tracks) expect(track.stop).toHaveBeenCalledTimes(1);
    for (const track of second.tracks) expect(track.stop).not.toHaveBeenCalled();
    const video = container.querySelector("video") as HTMLVideoElement & { srcObject: unknown };
    expect(video.srcObject).toBe(second.stream);
  });

  it("caméra indisponible : message traduit, jamais le texte brut « Not supported » (#266)", async () => {
    mockCamera(() => Promise.reject(new DOMException("Not supported", "NotSupportedError")));
    render(<CavePage />);
    fireEvent.click(screen.getByRole("button", { name: "Utiliser la caméra" }));
    expect(await screen.findByText("Votre navigateur ne permet pas l'accès à la caméra.")).toBeInTheDocument();
    expect(screen.queryByText(/Not supported/)).toBeNull();
  });
});

describe("ScanBottleDialog — accessibilité de la fenêtre (#266)", () => {
  it("fenêtre modale nommée par son titre, bouton de fermeture nommé, Échap ferme", () => {
    render(<CavePage />);
    const dialog = screen.getByRole("dialog", { name: "Scanner une étiquette" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(screen.getByRole("button", { name: "Fermer" })).toBeInTheDocument();

    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("Échap ne ferme pas pendant l'analyse de la photo", async () => {
    scanLabel.mockReturnValueOnce(new Promise(() => {}));
    const { container } = render(<CavePage />);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(["x"], "etiquette.png", { type: "image/png" })] } });
    await waitFor(() => expect(scanLabel).toHaveBeenCalled());

    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("Échap ne ferme pas pendant l'ajout de la bouteille", async () => {
    createBottle.mockReturnValueOnce(new Promise(() => {}));
    render(<CavePage />);
    fireEvent.click(screen.getByRole("button", { name: "Ajouter sans photo" }));
    fireEvent.change(screen.getByPlaceholderText("ex. Vega Sicilia Único"), { target: { value: "Cuvée du château" } });
    fireEvent.change(screen.getByPlaceholderText("2015 ou NV"), { target: { value: "2016" } });
    fireEvent.change(screen.getByLabelText("Pays"), { target: { value: "FR" } });
    fireEvent.change(screen.getByLabelText("Région"), { target: { value: "Bordeaux" } });
    fireEvent.click(screen.getByRole("button", { name: /Ajouter à ma cave/ }));
    await waitFor(() => expect(createBottle).toHaveBeenCalled());

    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("Échap déjà traité par un élément de la page (défaut empêché) : la fenêtre reste ouverte", () => {
    render(<CavePage />);
    const handled = (event: KeyboardEvent) => event.preventDefault();
    document.body.addEventListener("keydown", handled);
    try {
      fireEvent.keyDown(document.body, { key: "Escape" });
    } finally {
      document.body.removeEventListener("keydown", handled);
    }
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("focus porté dans la fenêtre à l'ouverture, rendu au bouton d'origine à la fermeture", () => {
    function Cave() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>Scanner</button>
          {open && <ScanBottleDialog onClose={() => setOpen(false)} onBottleAdded={vi.fn()} />}
        </>
      );
    }
    render(<Cave />);
    const opener = screen.getByRole("button", { name: "Scanner" });
    opener.focus();
    fireEvent.click(opener);
    expect(screen.getByRole("dialog")).toHaveFocus();

    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(opener).toHaveFocus();
  });

  it.each([
    ["NotAllowedError", "cameraDenied"],
    ["PermissionDeniedError", "cameraDenied"],
    ["NotFoundError", "noCamera"],
    ["OverconstrainedError", "noCamera"],
    ["NotSupportedError", "cameraUnsupported"],
    ["SecurityError", "cameraUnsupported"],
    ["NotReadableError", "cameraFailed"],
  ])("échec %s → message %s", (name, key) => {
    expect(cameraErrorKey(new DOMException("message brut", name))).toBe(key);
  });

  it("erreur inconnue → message générique", () => {
    expect(cameraErrorKey(new Error("Not supported"))).toBe("cameraFailed");
    expect(cameraErrorKey(undefined)).toBe("cameraFailed");
  });
});
