"use client";

import React, { useState, useCallback, useRef, useEffect } from "react";
import {
  X,
  Upload,
  Camera,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  ScanLine,
  MapPin,
  Calendar,
  Star,
  LineChart,
  PenLine,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { BOTTLE_FORMAT_CODES, mentionRequiresVintage, type BottleFormatCode } from "@/backend/src/shared/types";
import {
  FieldHint,
  FORMAT_LABELS,
  HINT_SOURCE_LABELS,
  MAX_BOTTLE_QUANTITY,
  parseQuantity,
  RegionSelect,
  selectClassName,
  useRegionHint,
} from "@/components/dashboard/bottle-fields";
import { isHeicFile, prepareScanImage } from "@/lib/scan/prepare-image";
import {
  scanLabel,
  createBottle,
  fetchScanQuote,
  ScanResult,
  ScanCandidate,
  ScanOutcome,
  ScanValuation,
  Bottle,
  Region,
} from "@/lib/api";

/** `manual` : saisie sans photo (#256), même formulaire que la correction d'un scan. */
type Step = "upload" | "camera" | "processing" | "result" | "manual" | "error";

interface Props {
  onClose: () => void;
  onBottleAdded: (bottle: Bottle) => void;
}

/** Valeur déclarée saisie : vide → 0 (non renseignée), sinon montant positif. */
export function parseDeclaredValue(raw: string): number | null {
  const trimmed = raw.trim().replace(/\s/g, "").replace(",", ".");
  if (trimmed === "") return 0;
  const value = Number(trimmed);
  return Number.isFinite(value) && value >= 0 && value <= 10_000_000 ? Math.round(value * 100) / 100 : null;
}

const eur = (value: number) => `${value.toLocaleString("fr-FR")} €`;

/** Libellé et couleurs de la décision du scan (#209). */
export const DECISION_DISPLAY: Record<ScanOutcome, { label: string; className: string }> = {
  confirmer: { label: "Vin identifié", className: "bg-green-100 text-green-700" },
  corriger: { label: "À vérifier", className: "bg-amber-100 text-amber-700" },
  "s'abstenir": { label: "Non identifié", className: "bg-red-100 text-red-700" },
};

interface Draft {
  nom: string;
  appellation: string;
  millesime: string;
}

/** La fiche ajoutée diffère de la proposition du scan (nom, appellation ou millésime). */
export function draftCorrected(initial: Draft, final: Draft): boolean {
  const clean = (value: string) => value.trim().toUpperCase();
  return (
    clean(initial.nom) !== clean(final.nom) ||
    clean(initial.appellation) !== clean(final.appellation) ||
    clean(initial.millesime) !== clean(final.millesime)
  );
}

/** Contenance lue : « 75 cl », « Magnum 1,5 L »… */
export function formatLabel(volumeMl: number): string {
  if (volumeMl === 1500) return "Magnum 1,5 L";
  if (volumeMl >= 1000) return `${(volumeMl / 1000).toLocaleString("fr-FR")} L`;
  return `${(volumeMl / 10).toLocaleString("fr-FR")} cl`;
}

export function ScanBottleDialog({ onClose, onBottleAdded }: Props) {
  const [step, setStep] = useState<Step>("upload");
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Quantité saisie telle quelle : bornée à 999 comme l'API, jamais corrigée en silence (#256).
  const [quantiteRaw, setQuantiteRaw] = useState("1");
  // Région choisie par le membre ; null = pas encore choisie (déduite du scan ou du référentiel).
  const [regionChoice, setRegionChoice] = useState<Region | "" | null>(null);
  // Format choisi en saisie sans photo (absent = 75 cl).
  const [manualFormat, setManualFormat] = useState<BottleFormatCode | "">("");
  // Résultat corrigeable avant l'ajout : l'OCR peut se tromper et une
  // contre-étiquette n'indique souvent pas le millésime.
  const [draft, setDraft] = useState<Draft>({ nom: "", appellation: "", millesime: "" });
  // Proposition initiale du scan : sert à savoir si l'utilisateur l'a corrigée.
  const [initialDraft, setInitialDraft] = useState<Draft>({ nom: "", appellation: "", millesime: "" });
  // Vin du référentiel retenu : confirmé par le scan ou choisi parmi les candidats.
  const [selectedWineId, setSelectedWineId] = useState<string | null>(null);
  // Cote demandée par l'identifiant du vin après un choix ou un millésime saisi.
  const [quote, setQuote] = useState<{ key: string; valuation: ScanValuation | null; loading: boolean; error?: string } | null>(null);
  // Valeur déclarée par le propriétaire (prix d'achat) : jamais déduite du scan.
  const [valeurDeclaree, setValeurDeclaree] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [adding, setAdding] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [videoReady, setVideoReady] = useState(false);

  // Stop camera stream when dialog closes or step changes away from camera.
  // `videoReady` n'est lu qu'à l'étape caméra et startCamera le remet à false.
  useEffect(() => {
    if (step !== "camera") {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
    }
  }, [step]);

  const processFile = useCallback(async (original: File) => {
    setStep("processing");
    setError(null);
    setPreview(null);

    try {
      // Photo réduite (2 000 px, ≈ 1,5 Mo) et HEIC converti quand le navigateur le lit (#255).
      const file = await prepareScanImage(original);

      // HEIC resté tel quel (Chrome, Firefox) : le navigateur ne sait pas l'afficher, pas d'aperçu.
      if (!isHeicFile(file)) {
        const reader = new FileReader();
        reader.onload = (e) => setPreview(e.target?.result as string);
        reader.readAsDataURL(file);
      }

      const result = await scanLabel(file);
      setScanResult(result);
      // S'abstenir : rien n'est pré-rempli, la fiche est à saisir.
      const abstain = result.scanData.decision?.outcome === "s'abstenir";
      const proposal: Draft = {
        nom: abstain || result.scanData.detectedDomain === "Domaine Inconnu" ? "" : result.scanData.detectedDomain,
        appellation: abstain || result.scanData.detectedAppellation === "Inconnu" ? "" : result.scanData.detectedAppellation,
        millesime: result.scanData.detectedVintage ? String(result.scanData.detectedVintage) : "",
      };
      setDraft(proposal);
      setInitialDraft(proposal);
      setSelectedWineId(result.scanData.wineId ?? null);
      setQuote(null);
      setStep("result");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erreur inconnue";
      if (msg.includes("fetch")) {
        setError(
          "Impossible de contacter le serveur. Reconnectez-vous, puis réessayez ; en développement local, vérifiez que le backend est démarré (npm run dev)."
        );
      } else {
        setError(msg);
      }
      setStep("error");
    }
  }, []);

  const startCamera = async () => {
    setError(null);
    setVideoReady(false);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Votre navigateur ne supporte pas l'acces a la camera");
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } },
      }).catch(() =>
        // Fallback: try without facingMode constraint (desktop webcam)
        navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1920 }, height: { ideal: 1080 } },
        })
      );
      streamRef.current = stream;
      setStep("camera");
      // Attach stream after React renders the video element
      setTimeout(() => {
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        video.onloadedmetadata = () => {
          video.play()
            .then(() => setVideoReady(true))
            .catch(() => setVideoReady(true)); // still allow capture even if autoplay blocked
        };
      }, 80);
    } catch (err: unknown) {
      const e = err as { name?: string; message?: string };
      if (e.name === "NotAllowedError" || e.name === "PermissionDeniedError") {
        setError("Acces camera refuse. Autorisez la camera dans les parametres du navigateur.");
      } else if (e.name === "NotFoundError") {
        setError("Aucune camera detectee sur cet appareil.");
      } else {
        setError(e.message ?? "Impossible d'acceder a la camera");
      }
      setStep("error");
    }
  };

  const capturePhoto = () => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const w = video.videoWidth;
    const h = video.videoHeight;
    if (!w || !h) {
      setError("La camera n'est pas encore prete. Attendez quelques secondes.");
      return;
    }
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);
    canvas.toBlob(
      (blob) => {
        if (!blob) { setError("Echec de la capture. Reessayez."); return; }
        processFile(new File([blob], "capture.jpg", { type: "image/jpeg" }));
      },
      "image/jpeg",
      0.95
    );
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  // Crianza, Reserva, Gran Reserva : vin millésimé, « NV » refusé (Joven et Roble : NV permis).
  const vintageMandatory = mentionRequiresVintage(scanResult?.scanData.agingMention);
  const millesimePattern = vintageMandatory ? /^\d{4}$/ : /^(\d{4}|NV)$/i;
  const draftMillesimeInvalid = draft.millesime.trim() !== "" && !millesimePattern.test(draft.millesime.trim());
  const declaredValue = parseDeclaredValue(valeurDeclaree);
  const quantity = parseQuantity(quantiteRaw);
  const draftComplete =
    draft.nom.trim().length > 0 &&
    millesimePattern.test(draft.millesime.trim()) &&
    declaredValue !== null &&
    "value" in quantity &&
    !scanResult?.scanData.outOfScope;

  const quoteKey = (wineId: string | null, millesime: string) =>
    wineId && millesimePattern.test(millesime.trim()) ? `${wineId}|${millesime.trim().toUpperCase()}` : null;

  /** Cote par l'identifiant du vin, jamais avant le choix de la cuvée. */
  const requestQuote = (wineId: string | null, millesime: string) => {
    const key = quoteKey(wineId, millesime);
    const scanKey = scanResult?.scanData.wineId && scanResult.scanData.detectedVintage
      ? `${scanResult.scanData.wineId}|${scanResult.scanData.detectedVintage}`
      : null;
    if (!key || !wineId || key === scanKey) {
      setQuote(null);
      return;
    }
    setQuote({ key, valuation: null, loading: true });
    fetchScanQuote(wineId, millesime.trim().toUpperCase(), scanResult?.scanData.format?.format ?? null)
      .then((valuation) => setQuote((current) => (current?.key === key ? { key, valuation, loading: false } : current)))
      .catch((err) =>
        setQuote((current) =>
          current?.key === key
            ? { key, valuation: null, loading: false, error: err instanceof Error ? err.message : "Cote indisponible" }
            : current
        )
      );
  };

  const candidates: ScanCandidate[] = scanResult?.scanData.candidates ?? [];
  const selectedCandidate = candidates.find((c) => c.wineId === selectedWineId) ?? null;

  // Région (#256) : choix du membre, sinon cuvée retenue ou région lue au scan,
  // sinon déduite du référentiel (vin, domaine, appellation) ; jamais « Autre » par défaut.
  const scanRegion: Region | null =
    selectedCandidate?.region ??
    (scanResult && scanResult.scanData.detectedRegion !== "Autre" ? scanResult.scanData.detectedRegion : null);
  const regionHint = useRegionHint(
    draft.nom,
    draft.appellation,
    (step === "result" || step === "manual") && regionChoice === null && !scanRegion,
  );
  const region: Region | "" = regionChoice ?? scanRegion ?? regionHint?.region ?? "";
  const regionHintText =
    regionChoice === null && !scanRegion && regionHint?.region && regionHint.source
      ? `Région proposée d'après le référentiel (${HINT_SOURCE_LABELS[regionHint.source]}) : modifiable.`
      : region === ""
        ? "Choisissez le pays puis la région : elle sert au contrôle de cohérence de la bouteille."
        : null;

  const selectCandidate = (candidate: ScanCandidate) => {
    setSelectedWineId(candidate.wineId);
    const next = { ...draft, nom: candidate.name, appellation: candidate.appellation ?? draft.appellation };
    setDraft(next);
    requestQuote(candidate.wineId, next.millesime);
  };

  const changeNom = (value: string) => {
    setDraft((d) => ({ ...d, nom: value }));
    // Nom modifié : le vin retenu ne correspond plus, sa cote non plus.
    if (selectedWineId && value.trim() !== (selectedCandidate?.name ?? initialDraft.nom).trim()) {
      setSelectedWineId(null);
      setQuote(null);
    }
  };

  const changeMillesime = (value: string) => {
    setDraft((d) => ({ ...d, millesime: value }));
    requestQuote(selectedWineId, value);
  };

  // Cote affichée : celle du scan (cuvée confirmée, millésime lu), sinon celle
  // demandée après le choix ; sinon la raison de son absence.
  const currentKey = quoteKey(selectedWineId, draft.millesime);
  const scanValuationApplies =
    !!scanResult &&
    !scanResult.valuation.pending &&
    (!scanResult.scanData.wineId ||
      currentKey === `${scanResult.scanData.wineId}|${scanResult.scanData.detectedVintage ?? ""}`);
  const displayedValuation: ScanValuation | null = scanValuationApplies
    ? scanResult!.valuation
    : quote && quote.key === currentKey
    ? quote.valuation
    : null;
  const pendingReason = !displayedValuation
    ? quote?.key === currentKey && quote?.error
      ? quote.error
      : quote?.key === currentKey && quote?.loading
      ? "Calcul de la cote…"
      : !selectedWineId
      ? scanResult?.valuation.insufficientReason ?? "Choisissez la cuvée pour obtenir la cote."
      : "Saisissez le millésime pour obtenir la cote."
    : null;

  const scanFormat = scanResult?.scanData.format?.format;
  const knownScanFormat = (BOTTLE_FORMAT_CODES as readonly string[]).includes(scanFormat ?? "")
    ? (scanFormat as BottleFormatCode)
    : null;

  const handleConfirm = async () => {
    if (!scanResult || !draftComplete || region === "" || !("value" in quantity)) return;
    setAdding(true);
    setError(null);
    try {
      const { scanData } = scanResult;
      const bottle = await createBottle({
        nom: draft.nom.trim(),
        appellation: draft.appellation.trim() || draft.nom.trim(),
        region,
        millesime: draft.millesime.trim().toUpperCase(),
        // Contenance lue sur l'étiquette : la cote est multipliée par le facteur du format.
        ...(knownScanFormat && knownScanFormat !== "bouteille" ? { format: knownScanFormat } : {}),
        // Code-barres lu : la fiche de la bouteille s'en sert pour retrouver ses prix.
        ...(scanData.barcode ? { barcode: scanData.barcode } : {}),
        quantite: quantity.value,
        // Valeur en cave = valeur déclarée par le propriétaire (0 si non
        // renseignée) ; la cote de marché est recalculée à part, à partir des
        // ventes comparables, et n'est jamais recopiée ici.
        valeurUnitaire: declaredValue ?? 0,
        // Inconnues au scan : 0 plutôt qu'un score inventé.
        confiance: 0,
        liquidite: 0,
        tendance12m: 0,
        // Trace du scan (#209) : décision affichée, sa raison, le vin retenu.
        ...(scanData.decision
          ? { scanDecision: scanData.decision.outcome, scanDecisionReason: scanData.decision.reason.slice(0, 500) }
          : {}),
        ...(selectedWineId ? { scanWineId: selectedWineId } : {}),
        ...(scanData.engine ? { scanEngine: scanData.engine } : {}),
        scanCorrected: draftCorrected(initialDraft, draft),
      });
      onBottleAdded(bottle);
      onClose();
    } catch (err) {
      // Affichée dans la fenêtre, au-dessus du bouton d'ajout (#256).
      setError(
        err instanceof Error ? err.message : "Erreur lors de l'ajout de la bouteille"
      );
    } finally {
      setAdding(false);
    }
  };

  /** Saisie sans photo (#256) : mêmes champs, sans trace de scan. */
  const manualComplete =
    draft.nom.trim().length > 0 &&
    /^(\d{4}|NV)$/i.test(draft.millesime.trim()) &&
    declaredValue !== null &&
    "value" in quantity &&
    region !== "";

  const handleManualConfirm = async () => {
    if (!manualComplete || !("value" in quantity)) return;
    setAdding(true);
    setError(null);
    try {
      const bottle = await createBottle({
        nom: draft.nom.trim(),
        appellation: draft.appellation.trim() || draft.nom.trim(),
        region,
        millesime: draft.millesime.trim().toUpperCase(),
        quantite: quantity.value,
        valeurUnitaire: declaredValue ?? 0,
        confiance: 0,
        liquidite: 0,
        tendance12m: 0,
        ...(manualFormat ? { format: manualFormat } : {}),
      });
      onBottleAdded(bottle);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de l'ajout de la bouteille");
    } finally {
      setAdding(false);
    }
  };

  const startManual = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    const empty = { nom: "", appellation: "", millesime: "" };
    setScanResult(null);
    setPreview(null);
    setSelectedWineId(null);
    setQuote(null);
    setDraft(empty);
    setInitialDraft(empty);
    setRegionChoice(null);
    setError(null);
    setStep("manual");
  };

  const handleRetry = () => {
    setStep("upload");
    setPreview(null);
    setScanResult(null);
    setSelectedWineId(null);
    setQuote(null);
    setValeurDeclaree("");
    setQuantiteRaw("1");
    setRegionChoice(null);
    setManualFormat("");
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  return (
    /* Overlay */
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      {/* Bornée à l'écran : en-tête et pied restent visibles, le contenu défile. */}
      <div className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between px-6 py-5 border-b border-surface-border">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-wine/10 rounded-lg flex items-center justify-center">
              <ScanLine className="w-5 h-5 text-wine" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-charcoal">
                Scanner une etiquette
              </h2>
              <p className="text-[11px] text-slate">
                Lecture de l&apos;étiquette + cote issue des ventes conclues
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate hover:bg-surface-bg hover:text-charcoal transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-6">
          {/* ── STEP: UPLOAD ─────────────────────────────── */}
          {step === "upload" && (
            <div className="space-y-3">
              <div
                onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={cn(
                  "border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all",
                  isDragging
                    ? "border-wine bg-wine/5"
                    : "border-surface-border bg-surface-bg/40 hover:border-wine/40 hover:bg-surface-bg"
                )}
                onClick={() => fileInputRef.current?.click()}
              >
                <div className="w-14 h-14 bg-wine/10 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Upload className="w-6 h-6 text-wine" />
                </div>
                <p className="text-sm font-medium text-charcoal mb-1">
                  Deposez ou cliquez pour selectionner
                </p>
                <p className="text-xs text-slate">
                  JPG, PNG, WebP, HEIC (iPhone) — photo de l&apos;etiquette de votre bouteille
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,.heic,.heif"
                  className="hidden"
                  onChange={handleFileInput}
                />
              </div>
              <Button
                variant="outline"
                className="w-full border-surface-border text-slate hover:text-charcoal gap-2"
                onClick={startCamera}
              >
                <Camera className="w-4 h-4" />
                Utiliser la camera
              </Button>
              <Button
                variant="outline"
                className="w-full border-surface-border text-slate hover:text-charcoal gap-2"
                onClick={startManual}
              >
                <PenLine className="w-4 h-4" />
                Ajouter sans photo
              </Button>
            </div>
          )}

          {/* ── STEP: CAMERA ─────────────────────────────── */}
          {step === "camera" && (
            <div className="space-y-3">
              <div className="relative rounded-xl overflow-hidden bg-black aspect-video">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                {/* Loading overlay while video is not ready */}
                {!videoReady && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/60">
                    <div className="flex flex-col items-center gap-2">
                      <Loader2 className="w-7 h-7 text-white animate-spin" />
                      <p className="text-xs text-white/80">Initialisation camera...</p>
                    </div>
                  </div>
                )}
                {/* Focus guide overlay */}
                {videoReady && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="border-2 border-white/60 rounded-lg w-3/4 h-3/4 opacity-60" />
                  </div>
                )}
              </div>
              <canvas ref={canvasRef} className="hidden" />
              <p className="text-xs text-center text-slate">
                {videoReady ? "Centrez l'etiquette dans le cadre puis capturez" : "Demarrage de la camera..."}
              </p>
            </div>
          )}

          {/* ── STEP: PROCESSING ─────────────────────────── */}
          {step === "processing" && (
            <div className="flex flex-col items-center py-8 gap-5">
              {preview && (
                <img
                  src={preview}
                  alt="Etiquette en cours d'analyse"
                  className="w-28 h-28 object-cover rounded-xl border border-surface-border shadow-sm"
                />
              )}
              <div className="flex items-center gap-3">
                <Loader2 className="w-5 h-5 text-wine animate-spin" />
                <div>
                  <p className="text-sm font-semibold text-charcoal">
                    Analyse OCR en cours...
                  </p>
                  <p className="text-xs text-slate mt-0.5">
                    Lecture de l&apos;étiquette et recherche de ventes comparables
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ── STEP: RESULT ─────────────────────────────── */}
          {step === "result" && scanResult && (
            <div className="space-y-5">
              {/* Image + confidence badge */}
              <div className="flex gap-4">
                {preview && (
                  <img
                    src={preview}
                    alt="Etiquette scannee"
                    className="w-20 h-20 object-cover rounded-xl border border-surface-border shadow-sm shrink-0"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-bold text-charcoal leading-tight">
                      {draft.nom || "Bouteille non identifiée"}
                    </h3>
                    {scanResult.scanData.decision && (
                      <span
                        data-testid="scan-decision"
                        className={cn(
                          "text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0",
                          DECISION_DISPLAY[scanResult.scanData.decision.outcome].className
                        )}
                      >
                        {DECISION_DISPLAY[scanResult.scanData.decision.outcome].label}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1.5">
                    {scanResult.scanData.detectedVintage && (
                      <span className="flex items-center gap-1 text-xs text-slate">
                        <Calendar className="w-3 h-3" />
                        {scanResult.scanData.detectedVintage}
                      </span>
                    )}
                    {scanResult.scanData.detectedAppellation !== "Inconnu" && (
                      <span className="flex items-center gap-1 text-xs text-slate">
                        <MapPin className="w-3 h-3" />
                        {scanResult.scanData.detectedAppellation}
                      </span>
                    )}
                    {scanResult.scanData.detectedQuality !== "Inconnu" && (
                      <span className="flex items-center gap-1 text-xs text-slate">
                        <Star className="w-3 h-3" />
                        {scanResult.scanData.detectedQuality}
                      </span>
                    )}
                    {scanResult.scanData.originLevel && (
                      <span className="text-xs text-slate">{scanResult.scanData.originLevel}</span>
                    )}
                    {scanResult.scanData.agingMention && (
                      <span className="flex items-center gap-1 text-xs text-slate">
                        <Star className="w-3 h-3" />
                        {scanResult.scanData.agingMention}
                      </span>
                    )}
                    {scanResult.scanData.format && (
                      <span className="text-xs text-slate">{formatLabel(scanResult.scanData.format.volumeMl)}</span>
                    )}
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate">
                    {scanResult.scanData.identifiedBy === "code-barres"
                      ? `Identifiée par code-barres ${scanResult.scanData.barcode} (Open Food Facts${scanResult.scanData.productName ? ` : ${scanResult.scanData.productName}` : ""})`
                      : scanResult.scanData.barcode
                      ? `Code-barres ${scanResult.scanData.barcode} inconnu : identification par lecture de l'étiquette`
                      : "Identification par lecture de l'étiquette"}
                  </p>
                </div>
              </div>

              {scanResult.scanData.decision && (
                <p role="status" className="rounded-lg bg-surface-bg px-3 py-2 text-xs text-charcoal">
                  {scanResult.scanData.decision.reason}
                </p>
              )}

              {/* Cuvées candidates : choix explicite, aucune cote avant ce choix */}
              {scanResult.scanData.decision?.outcome !== "confirmer" && candidates.length > 0 && (
                <fieldset className="space-y-1.5">
                  <legend className="text-xs font-medium text-charcoal">
                    {candidates.length > 1 ? "Choisissez la cuvée" : "Proposition à valider"}
                  </legend>
                  {candidates.map((candidate) => (
                    <label
                      key={candidate.wineId}
                      className={cn(
                        "flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-xs",
                        selectedWineId === candidate.wineId ? "border-wine bg-wine/5" : "border-surface-border"
                      )}
                    >
                      <input
                        type="radio"
                        name="cuvee"
                        value={candidate.wineId}
                        checked={selectedWineId === candidate.wineId}
                        onChange={() => selectCandidate(candidate)}
                        className="mt-0.5"
                      />
                      <span>
                        <span className="font-semibold text-charcoal">{candidate.name}</span>
                        <span className="block text-[11px] text-slate">
                          {candidate.producer}
                          {candidate.appellation ? ` · ${candidate.appellation}` : ""}
                        </span>
                      </span>
                    </label>
                  ))}
                </fieldset>
              )}

              {scanResult.scanData.outOfScope && (
                <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                  {scanResult.scanData.identifiedBy === "code-barres"
                    ? "Ce code-barres correspond à un spiritueux"
                    : "Cette étiquette est celle d'un spiritueux"}
                  {" "}: Prestige Bottles ne suit que les vins et champagnes, la bouteille ne peut pas être ajoutée.
                </p>
              )}

              {/* Vérification avant ajout */}
              <fieldset className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_7rem]">
                <legend className="sr-only">Vérifier les informations lues</legend>
                <label className="space-y-1 text-xs font-medium text-charcoal">
                  Nom du vin
                  <Input
                    value={draft.nom}
                    onChange={(e) => changeNom(e.target.value)}
                    placeholder="Château, domaine ou cuvée"
                    className="border-surface-border text-sm font-normal"
                  />
                </label>
                <label className="space-y-1 text-xs font-medium text-charcoal">
                  Appellation
                  <Input
                    value={draft.appellation}
                    onChange={(e) => setDraft((d) => ({ ...d, appellation: e.target.value }))}
                    placeholder="ex. Saint-Joseph"
                    className="border-surface-border text-sm font-normal"
                  />
                </label>
                <label className="space-y-1 text-xs font-medium text-charcoal">
                  Millésime
                  <Input
                    value={draft.millesime}
                    onChange={(e) => changeMillesime(e.target.value)}
                    placeholder="2018 ou NV"
                    inputMode="numeric"
                    aria-invalid={draftMillesimeInvalid}
                    className="border-surface-border text-sm font-normal"
                  />
                </label>
              </fieldset>
              {!scanResult.scanData.detectedVintage && (
                <p className="-mt-2 text-[11px] text-amber-700">
                  {vintageMandatory
                    ? `Mention « ${scanResult.scanData.agingMention} » : ce vin est millésimé. Saisissez le millésime de l'étiquette (« NV » impossible).`
                    : "Millésime non lu sur l'étiquette : saisissez-le (ou « NV » pour un non millésimé)."}
                </p>
              )}

              {/* Cote de marché : uniquement issue des ventes comparables */}
              {displayedValuation &&
              displayedValuation.basis === "ventes-comparables" &&
              displayedValuation.estimatedMid !== null ? (
                <section aria-label="Cote de marché" className="space-y-1.5">
                  <div className="bg-surface-bg rounded-xl p-4 grid grid-cols-3 gap-3">
                    <div className="text-center">
                      <p className="text-[10px] text-slate uppercase tracking-wide mb-0.5">Bas</p>
                      <p className="text-sm font-bold text-charcoal font-mono">
                        {displayedValuation.estimatedLow !== null ? eur(displayedValuation.estimatedLow) : "—"}
                      </p>
                    </div>
                    <div className="text-center border-x border-surface-border">
                      <p className="text-[10px] text-slate uppercase tracking-wide mb-0.5">Cote de marché</p>
                      <p className="text-lg font-bold text-wine font-mono">{eur(displayedValuation.estimatedMid)}</p>
                    </div>
                    <div className="text-center">
                      <p className="text-[10px] text-slate uppercase tracking-wide mb-0.5">Haut</p>
                      <p className="text-sm font-bold text-charcoal font-mono">
                        {displayedValuation.estimatedHigh !== null ? eur(displayedValuation.estimatedHigh) : "—"}
                      </p>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate">
                    Médiane de {displayedValuation.comparablesCount} ventes comparables conclues
                    {displayedValuation.sources.length > 0 && ` (${displayedValuation.sources.join(", ")})`}.
                    {displayedValuation.formatFactor && displayedValuation.formatFactor !== 1
                      ? ` Cote du format ${displayedValuation.format} (${displayedValuation.formatFactor.toLocaleString("fr-FR")} × l'équivalent 75 cl).`
                      : displayedValuation.formatAssumed
                      ? " Cote d'une bouteille de 75 cl (contenance non lue sur l'étiquette)."
                      : ""}
                  </p>
                  {displayedValuation.decision === "indicatif" && (
                    <p className="text-[11px] font-medium text-charcoal">
                      Cote indicative : à confirmer par une expertise (confiance inférieure à 70/100).
                    </p>
                  )}
                </section>
              ) : displayedValuation ? (
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-xl border border-surface-border bg-surface-bg p-3"
                >
                  <LineChart className="mt-0.5 h-4 w-4 shrink-0 text-slate" aria-hidden="true" />
                  <div>
                    <p className="text-xs font-semibold text-charcoal">
                      Cote de marché : données insuffisantes
                      {displayedValuation.comparablesCount === 0
                        ? " (aucune vente comparable)"
                        : ` (${displayedValuation.comparablesCount} vente${displayedValuation.comparablesCount > 1 ? "s" : ""} comparable${displayedValuation.comparablesCount > 1 ? "s" : ""}, 3 minimum)`}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate">
                      {displayedValuation.insufficientReason ??
                        "Aucune estimation n'est affichée sans ventes conclues réelles. La cote apparaîtra dès que des ventes comparables seront connues."}
                    </p>
                  </div>
                </div>
              ) : (
                <div
                  role="status"
                  data-testid="cote-en-attente"
                  className="flex items-start gap-2.5 rounded-xl border border-dashed border-surface-border p-3"
                >
                  <LineChart className="mt-0.5 h-4 w-4 shrink-0 text-slate" aria-hidden="true" />
                  <p className="text-xs text-slate">Cote de marché : {pendingReason}</p>
                </div>
              )}

              {/* Valeur déclarée */}
              <label className="block space-y-1 text-xs font-medium text-charcoal">
                Prix d&apos;achat / valeur déclarée (€)
                <Input
                  type="text"
                  inputMode="decimal"
                  value={valeurDeclaree}
                  onChange={(e) => setValeurDeclaree(e.target.value)}
                  placeholder="Optionnel — ex. 25"
                  aria-invalid={declaredValue === null}
                  aria-describedby="valeur-declaree-aide"
                  className="border-surface-border text-sm font-normal"
                />
                <span id="valeur-declaree-aide" className="block text-[11px] font-normal text-slate">
                  {declaredValue === null
                    ? "Saisissez un montant positif (ex. 25 ou 25,50)."
                    : "Votre prix d'achat ou votre propre estimation. Laissez vide si inconnu : ce n'est pas une cote de marché."}
                </span>
              </label>

              {/* Région (#256) */}
              <div>
                <RegionSelect idPrefix="scan" value={region} onChange={(next) => setRegionChoice(next)} />
                {regionHintText && <FieldHint>{regionHintText}</FieldHint>}
              </div>

              {/* Quantity */}
              <QuantityField value={quantiteRaw} onChange={setQuantiteRaw} error={"error" in quantity ? quantity.error : null} />

              {error && <AddError message={error} />}
            </div>
          )}

          {/* ── STEP: MANUAL (sans photo, #256) ───────────── */}
          {step === "manual" && (
            <div className="space-y-4">
              <p className="text-xs text-slate">
                Saisissez la bouteille : la région est proposée d&apos;après le référentiel quand le vin, le domaine ou
                l&apos;appellation sont reconnus.
              </p>
              <label className="block space-y-1 text-xs font-medium text-charcoal">
                Nom du vin
                <Input
                  value={draft.nom}
                  maxLength={200}
                  placeholder="ex. Vega Sicilia Único"
                  onChange={(e) => setDraft((d) => ({ ...d, nom: e.target.value }))}
                  className="border-surface-border text-sm font-normal"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1 text-xs font-medium text-charcoal">
                  Appellation
                  <Input
                    value={draft.appellation}
                    maxLength={200}
                    placeholder="ex. Pauillac"
                    onChange={(e) => setDraft((d) => ({ ...d, appellation: e.target.value }))}
                    className="border-surface-border text-sm font-normal"
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-charcoal">
                  Millésime
                  <Input
                    value={draft.millesime}
                    maxLength={4}
                    placeholder="2015 ou NV"
                    onChange={(e) => setDraft((d) => ({ ...d, millesime: e.target.value }))}
                    className="border-surface-border text-sm font-normal"
                  />
                </label>
              </div>
              <div>
                <RegionSelect idPrefix="manuel" value={region} onChange={(next) => setRegionChoice(next)} />
                {regionHintText && <FieldHint>{regionHintText}</FieldHint>}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1 text-xs font-medium text-charcoal">
                  Format
                  <select
                    className={selectClassName}
                    value={manualFormat}
                    onChange={(e) => setManualFormat(e.target.value as BottleFormatCode | "")}
                  >
                    <option value="">Bouteille (75 cl)</option>
                    {BOTTLE_FORMAT_CODES.filter((code) => code !== "bouteille").map((code) => (
                      <option key={code} value={code}>
                        {FORMAT_LABELS[code]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1 text-xs font-medium text-charcoal">
                  Valeur déclarée (€ / bouteille)
                  <Input
                    inputMode="decimal"
                    value={valeurDeclaree}
                    placeholder="Facultatif"
                    onChange={(e) => setValeurDeclaree(e.target.value)}
                    className="border-surface-border text-sm font-normal"
                  />
                  {declaredValue === null && <FieldHint tone="error">Saisissez un montant positif (ex. 25 ou 25,50).</FieldHint>}
                </label>
              </div>
              <QuantityField value={quantiteRaw} onChange={setQuantiteRaw} error={"error" in quantity ? quantity.error : null} />
              {error && <AddError message={error} />}
            </div>
          )}

          {/* ── STEP: ERROR ───────────────────────────────── */}
          {step === "error" && (
            <div className="flex flex-col items-center py-6 gap-4 text-center">
              <div className="w-14 h-14 bg-red-50 rounded-full flex items-center justify-center">
                <AlertTriangle className="w-7 h-7 text-red-500" />
              </div>
              <div>
                <p className="text-sm font-semibold text-charcoal mb-1">
                  Echec du scan
                </p>
                <p className="text-xs text-slate max-w-xs mx-auto">{error}</p>
              </div>
              <Button variant="outline" size="sm" onClick={startManual} className="border-surface-border text-slate text-xs gap-2">
                <PenLine className="w-3.5 h-3.5" />
                Saisir la bouteille à la main
              </Button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between gap-3 px-6 py-4 border-t border-surface-border bg-surface-bg/40">
          {step === "camera" ? (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={handleRetry}
                className="border-surface-border text-slate text-xs"
              >
                Annuler
              </Button>
              <Button
                size="sm"
                onClick={capturePhoto}
                disabled={!videoReady}
                className="bg-wine hover:bg-wine-hover text-white text-xs px-5 shadow-sm gap-2 disabled:opacity-50"
              >
                <Camera className="w-3.5 h-3.5" />
                Capturer la photo
              </Button>
            </>
          ) : step === "result" ? (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={handleRetry}
                className="border-surface-border text-slate text-xs"
              >
                Rescanner
              </Button>
              <Button
                size="sm"
                onClick={handleConfirm}
                disabled={adding || !draftComplete || region === ""}
                className="bg-wine hover:bg-wine-hover text-white text-xs px-5 shadow-sm"
              >
                {adding ? (
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                )}
                Ajouter a ma cave
              </Button>
            </>
          ) : step === "manual" ? (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={handleRetry}
                className="border-surface-border text-slate text-xs"
              >
                Scanner plutôt
              </Button>
              <Button
                size="sm"
                onClick={handleManualConfirm}
                disabled={adding || !manualComplete}
                className="bg-wine hover:bg-wine-hover text-white text-xs px-5 shadow-sm"
              >
                {adding ? (
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                )}
                Ajouter a ma cave
              </Button>
            </>
          ) : step === "error" ? (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={onClose}
                className="border-surface-border text-slate text-xs"
              >
                Annuler
              </Button>
              <Button
                size="sm"
                onClick={handleRetry}
                className="bg-wine hover:bg-wine-hover text-white text-xs px-5"
              >
                Reessayer
              </Button>
            </>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={step === "processing"}
              className="border-surface-border text-slate text-xs ml-auto"
            >
              Annuler
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Nombre de bouteilles : 1 à 999, message sous le champ au-delà (#256). */
function QuantityField({ value, onChange, error }: { value: string; onChange: (value: string) => void; error: string | null }) {
  return (
    <div>
      <div className="flex items-center gap-3">
        <label htmlFor="scan-quantite" className="text-xs font-medium text-charcoal whitespace-nowrap">
          Nombre de bouteilles :
        </label>
        <Input
          id="scan-quantite"
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_BOTTLE_QUANTITY}
          value={value}
          aria-invalid={error ? true : undefined}
          onChange={(e) => onChange(e.target.value)}
          className="w-24 border-surface-border text-sm"
        />
      </div>
      {error && <FieldHint tone="error">{error}</FieldHint>}
    </div>
  );
}

/** Erreur du serveur à l'ajout : affichée dans la fenêtre, jamais avalée (#256). */
function AddError({ message }: { message: string }) {
  return (
    <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}
