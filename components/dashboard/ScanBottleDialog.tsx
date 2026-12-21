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
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { BOTTLE_FORMAT_CODES, mentionRequiresVintage, type BottleFormatCode } from "@/backend/src/shared/types";
import {
  FieldHint,
  MAX_BOTTLE_QUANTITY,
  parseQuantity,
  RegionSelect,
  selectClassName,
  useAmountFeedback,
  useQuantityError,
  useRegionHint,
} from "@/components/dashboard/bottle-fields";
import { intlLocale, useFormat } from "@/components/dashboard/format";
import { QuoteMeaning } from "@/components/dashboard/quote-meaning";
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

/** Couleurs de la décision du scan (#209) ; libellés : `scan.decision`. */
const DECISION_CLASS: Record<ScanOutcome, string> = {
  confirmer: "bg-status-good/10 text-status-good",
  corriger: "bg-status-amber/10 text-status-amber",
  "s'abstenir": "bg-status-sell/10 text-status-sell",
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

/** Coupe la caméra : chaque piste arrêtée éteint le voyant. */
function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}

type CameraErrorKey = "cameraDenied" | "noCamera" | "cameraUnsupported" | "cameraFailed";

/** Échec de `getUserMedia` → message traduit, jamais le texte brut du navigateur (« Not supported », #266). */
export function cameraErrorKey(err: unknown): CameraErrorKey {
  const name = typeof err === "object" && err !== null ? (err as { name?: unknown }).name : undefined;
  switch (name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
      return "cameraDenied";
    case "NotFoundError":
    case "DevicesNotFoundError":
    case "OverconstrainedError":
      return "noCamera";
    case "NotSupportedError":
    case "SecurityError":
      return "cameraUnsupported";
    default:
      return "cameraFailed";
  }
}

/** Contenance lue : « 75 cl », « Magnum 1,5 L »… */
export function formatLabel(volumeMl: number, intl = intlLocale("fr"), magnum = "Magnum 1,5 L"): string {
  if (volumeMl === 1500) return magnum;
  if (volumeMl >= 1000) return `${(volumeMl / 1000).toLocaleString(intl)} L`;
  return `${(volumeMl / 10).toLocaleString(intl)} cl`;
}

export function ScanBottleDialog({ onClose, onBottleAdded }: Props) {
  const t = useTranslations("scan");
  const tFields = useTranslations("bottleFields");
  const quantityError = useQuantityError();
  const { intl, parseAmount } = useFormat();
  const amountFeedback = useAmountFeedback();
  const eur = (value: number) => `${value.toLocaleString(intl)} €`;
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
  // Numéro de la demande de caméra en cours : toute fermeture ou changement
  // d'étape l'incrémente, un `getUserMedia` qui répond ensuite est périmé (#170).
  const cameraRequestRef = useRef(0);
  const [videoReady, setVideoReady] = useState(false);

  /** Éteint la caméra et annule une demande d'accès encore en attente (#170). */
  const releaseCamera = useCallback(() => {
    cameraRequestRef.current += 1;
    stopStream(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  // Hors de l'étape caméra, aucun flux ne reste ouvert.
  // `videoReady` n'est lu qu'à l'étape caméra et startCamera le remet à false.
  useEffect(() => {
    if (step !== "camera") releaseCamera();
  }, [step, releaseCamera]);

  // Fenêtre fermée (démontée) : caméra coupée, même pendant la demande d'accès (#170).
  useEffect(() => releaseCamera, [releaseCamera]);

  // Focus porté dans la fenêtre à l'ouverture (le lecteur d'écran l'annonce), puis
  // rendu au bouton qui l'a ouverte à la fermeture (#266).
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus();
    return () => {
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  // Échap ferme la fenêtre (#266), sauf pendant l'analyse ou l'ajout, comme le bouton Annuler.
  const busy = step === "processing" || adding;
  useEffect(() => {
    if (busy) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [busy, onClose]);

  /**
   * Flux branché sur la vidéo dès son rendu ; retiré quand elle quitte l'écran
   * (changement d'étape ou fermeture), pour ne laisser aucun `srcObject` attaché.
   */
  const attachVideo = useCallback((video: HTMLVideoElement | null) => {
    videoRef.current = video;
    if (!video) return;
    video.srcObject = streamRef.current;
    video.onloadedmetadata = () => {
      video.play()
        .then(() => setVideoReady(true))
        .catch(() => setVideoReady(true)); // still allow capture even if autoplay blocked
    };
    return () => {
      video.onloadedmetadata = null;
      video.srcObject = null;
      if (videoRef.current === video) videoRef.current = null;
    };
  }, []);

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
      const msg = err instanceof Error ? err.message : t("errors.unknown");
      setError(msg.includes("fetch") ? t("errors.network") : msg);
      setStep("error");
    }
  }, [t]);

  const startCamera = async () => {
    setError(null);
    setVideoReady(false);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError(t("errors.cameraUnsupported"));
      setStep("error");
      return;
    }
    // Un double clic annule la demande précédente : un seul flux peut rester ouvert.
    releaseCamera();
    const request = cameraRequestRef.current;
    const cancelled = () => request !== cameraRequestRef.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } },
      }).catch((err: unknown) => {
        if (cancelled()) throw err;
        // Fallback: try without facingMode constraint (desktop webcam)
        return navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1920 }, height: { ideal: 1080 } },
        });
      });
      if (cancelled()) {
        // Autorisation donnée après la fermeture ou un changement d'étape : flux coupé aussitôt.
        stopStream(stream);
        return;
      }
      streamRef.current = stream;
      setStep("camera");
    } catch (err: unknown) {
      if (cancelled()) return;
      setError(t(`errors.${cameraErrorKey(err)}`));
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
      setError(t("errors.cameraNotReady"));
      return;
    }
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);
    canvas.toBlob(
      (blob) => {
        if (!blob) { setError(t("errors.captureFailed")); return; }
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
  // Valeur déclarée lue selon la langue (#202) : vide → 0 (non renseignée), illisible ou ambiguë → null.
  const declaredParsed = parseAmount(valeurDeclaree);
  const declaredValue = declaredParsed.ok ? declaredParsed.value : null;
  const declaredFeedback = amountFeedback(declaredParsed);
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
            ? { key, valuation: null, loading: false, error: err instanceof Error ? err.message : t("quoteUnavailable") }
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
      ? t("regionSuggested", { source: tFields(`hintSource.${regionHint.source}`) })
      : region === ""
        ? t("regionRequired")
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
      ? t("computingQuote")
      : !selectedWineId
      ? scanResult?.valuation.insufficientReason ?? t("chooseCuveeForQuote")
      : t("enterVintageForQuote")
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
        err instanceof Error ? err.message : t("errors.addFailed")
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
      setError(err instanceof Error ? err.message : t("errors.addFailed"));
    } finally {
      setAdding(false);
    }
  };

  const startManual = () => {
    releaseCamera();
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-night/70 p-4 backdrop-blur-sm">
      {/* Bornée à l'écran : en-tête et pied restent visibles, le contenu défile. */}
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="scan-bottle-title"
        aria-describedby="scan-bottle-subtitle"
        tabIndex={-1}
        className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col overflow-hidden rounded-md border border-line bg-card shadow-[0_24px_60px_-20px_rgba(16,12,11,0.55)] focus:outline-none"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-line px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <ScanLine className="h-5 w-5 shrink-0 text-wine" aria-hidden="true" />
            <div>
              <h2 id="scan-bottle-title" className="display text-2xl text-ink">
                {t("title")}
              </h2>
              <p id="scan-bottle-subtitle" className="label mt-1.5 text-slate">
                {t("subtitle")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="rounded-md p-2 text-slate transition-colors hover:bg-paper-deep hover:text-ink"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
          {/* ── STEP: UPLOAD ─────────────────────────────── */}
          {step === "upload" && (
            <div className="space-y-3">
              <div
                onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={cn(
                  "cursor-pointer rounded-md border border-dashed px-6 py-10 text-center transition-colors",
                  isDragging
                    ? "border-wine bg-wine/5"
                    : "border-input bg-paper hover:border-wine"
                )}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="mx-auto mb-4 h-6 w-6 text-wine" />
                <p className="mb-2 text-[15px] font-semibold text-ink">
                  {t("dropPhoto")}
                </p>
                <p className="label text-slate">
                  JPG · PNG · WebP · HEIC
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
                className="w-full gap-2"
                onClick={startCamera}
              >
                <Camera className="w-4 h-4" />
                {t("useCamera")}
              </Button>
              <Button
                variant="outline"
                className="w-full gap-2"
                onClick={startManual}
              >
                <PenLine className="w-4 h-4" />
                {t("addWithoutPhoto")}
              </Button>
            </div>
          )}

          {/* ── STEP: CAMERA ─────────────────────────────── */}
          {step === "camera" && (
            <div className="space-y-3">
              <div className="relative aspect-video overflow-hidden rounded-md bg-night">
                <video
                  ref={attachVideo}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                {/* Loading overlay while video is not ready */}
                {!videoReady && (
                  <div className="absolute inset-0 flex items-center justify-center bg-night/70">
                    <div className="flex flex-col items-center gap-2">
                      <Loader2 className="h-7 w-7 animate-spin text-gold" />
                      <p className="label text-paper/80">{t("cameraInit")}</p>
                    </div>
                  </div>
                )}
                {/* Focus guide overlay */}
                {videoReady && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="h-3/4 w-3/4 rounded-md border border-gold/70" />
                  </div>
                )}
              </div>
              <canvas ref={canvasRef} className="hidden" />
              <p className="label text-center text-slate">
                {videoReady ? t("centerLabel") : t("cameraStarting")}
              </p>
            </div>
          )}

          {/* ── STEP: PROCESSING ─────────────────────────── */}
          {step === "processing" && (
            <div className="flex flex-col items-center py-8 gap-5">
              {preview && (
                <img
                  src={preview}
                  alt={t("analysingAlt")}
                  className="h-28 w-28 rounded-md border border-line object-cover"
                />
              )}
              <div className="flex items-center gap-3">
                <Loader2 className="w-5 h-5 text-wine animate-spin" />
                <div>
                  <p className="text-[15px] font-semibold text-ink">
                    {t("reading")}
                  </p>
                  <p className="label mt-1 text-slate">
                    {t("searchingComparables")}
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
                    alt={t("scannedAlt")}
                    className="h-20 w-20 shrink-0 rounded-md border border-line object-cover"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="display text-xl text-ink">
                      {draft.nom || t("unidentified")}
                    </h3>
                    {scanResult.scanData.decision && (
                      <span
                        data-testid="scan-decision"
                        className={cn(
                          "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium",
                          DECISION_CLASS[scanResult.scanData.decision.outcome]
                        )}
                      >
                        {t(`decision.${scanResult.scanData.decision.outcome}`)}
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
                      <span className="text-xs text-slate">{formatLabel(scanResult.scanData.format.volumeMl, intl, t("magnum"))}</span>
                    )}
                  </div>
                  <p className="mt-2 text-xs text-slate">
                    {scanResult.scanData.identifiedBy === "code-barres"
                      ? scanResult.scanData.productName
                        ? t("identifiedByBarcodeProduct", { barcode: scanResult.scanData.barcode ?? "", product: scanResult.scanData.productName })
                        : t("identifiedByBarcode", { barcode: scanResult.scanData.barcode ?? "" })
                      : scanResult.scanData.barcode
                      ? t("unknownBarcode", { barcode: scanResult.scanData.barcode })
                      : t("identifiedByLabel")}
                  </p>
                </div>
              </div>

              {scanResult.scanData.decision && (
                <p role="status" className="border-l-2 border-gold bg-paper px-3 py-2 text-xs leading-relaxed text-ink">
                  {scanResult.scanData.decision.reason}
                </p>
              )}

              {/* Cuvées candidates : choix explicite, aucune cote avant ce choix */}
              {scanResult.scanData.decision?.outcome !== "confirmer" && candidates.length > 0 && (
                <fieldset className="space-y-1.5">
                  <legend className="label mb-1.5 text-slate">
                    {candidates.length > 1 ? t("chooseCuvee") : t("proposalToValidate")}
                  </legend>
                  {candidates.map((candidate) => (
                    <label
                      key={candidate.wineId}
                      className={cn(
                        "flex cursor-pointer items-start gap-2.5 rounded-md border px-3 py-2.5 text-sm transition-colors",
                        selectedWineId === candidate.wineId ? "border-wine bg-wine/5" : "border-line hover:border-input"
                      )}
                    >
                      <input
                        type="radio"
                        name="cuvee"
                        value={candidate.wineId}
                        checked={selectedWineId === candidate.wineId}
                        onChange={() => selectCandidate(candidate)}
                        className="mt-1 accent-wine"
                      />
                      <span>
                        <span className="font-medium text-ink">{candidate.name}</span>
                        <span className="block text-xs text-slate">
                          {candidate.producer}
                          {candidate.appellation ? ` · ${candidate.appellation}` : ""}
                        </span>
                      </span>
                    </label>
                  ))}
                </fieldset>
              )}

              {scanResult.scanData.outOfScope && (
                <p role="alert" className="rounded-md bg-status-sell/10 px-3 py-2 text-xs leading-relaxed text-status-sell">
                  {scanResult.scanData.identifiedBy === "code-barres" ? t("outOfScopeBarcode") : t("outOfScopeLabel")}
                </p>
              )}

              {/* Vérification avant ajout */}
              <fieldset className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_7rem]">
                <legend className="sr-only">{t("verifyLegend")}</legend>
                <label className="label space-y-1.5 text-slate">
                  {t("wineName")}
                  <Input
                    value={draft.nom}
                    onChange={(e) => changeNom(e.target.value)}
                    placeholder={t("wineNamePlaceholder")}
                    className="font-sans text-sm normal-case tracking-normal text-ink"
                  />
                </label>
                <label className="label space-y-1.5 text-slate">
                  {t("appellation")}
                  <Input
                    value={draft.appellation}
                    onChange={(e) => setDraft((d) => ({ ...d, appellation: e.target.value }))}
                    placeholder={t("appellationPlaceholder")}
                    className="font-sans text-sm normal-case tracking-normal text-ink"
                  />
                </label>
                <label className="label space-y-1.5 text-slate">
                  {t("vintage")}
                  <Input
                    value={draft.millesime}
                    onChange={(e) => changeMillesime(e.target.value)}
                    placeholder={t("vintagePlaceholder")}
                    inputMode="numeric"
                    aria-invalid={draftMillesimeInvalid}
                    className="font-sans text-sm normal-case tracking-normal text-ink"
                  />
                </label>
              </fieldset>
              {!scanResult.scanData.detectedVintage && (
                <p className="-mt-2 text-xs text-status-amber">
                  {vintageMandatory
                    ? t("vintageRequired", { mention: scanResult.scanData.agingMention ?? "" })
                    : t("vintageMissing")}
                </p>
              )}

              {/* Cote de marché : uniquement issue des ventes comparables */}
              {displayedValuation &&
              displayedValuation.basis === "ventes-comparables" &&
              displayedValuation.estimatedMid !== null ? (
                <section aria-label={t("marketQuote")} className="space-y-1.5">
                  <div className="grid grid-cols-[1fr_auto_1fr] items-end divide-x divide-line rounded-md border border-line bg-paper py-4">
                    <div className="px-3 text-center">
                      <p className="label mb-1.5 text-slate">{t("low")}</p>
                      <p className="font-mono text-sm tabular-nums text-ink">
                        {displayedValuation.estimatedLow !== null ? eur(displayedValuation.estimatedLow) : "—"}
                      </p>
                    </div>
                    <div className="px-4 text-center">
                      <p className="label mb-1.5 text-slate">{t("marketQuote")}</p>
                      <p className="figure text-3xl text-wine">{eur(displayedValuation.estimatedMid)}</p>
                    </div>
                    <div className="px-3 text-center">
                      <p className="label mb-1.5 text-slate">{t("high")}</p>
                      <p className="font-mono text-sm tabular-nums text-ink">
                        {displayedValuation.estimatedHigh !== null ? eur(displayedValuation.estimatedHigh) : "—"}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-slate">
                    {t("median", { count: displayedValuation.comparablesCount })}
                    {displayedValuation.sources.length > 0 && ` (${displayedValuation.sources.join(", ")})`}.
                    {displayedValuation.formatFactor && displayedValuation.formatFactor !== 1
                      ? ` ${t("formatQuote", { format: displayedValuation.format ?? "", factor: displayedValuation.formatFactor.toLocaleString(intl) })}`
                      : displayedValuation.formatAssumed
                      ? ` ${t("formatAssumed")}`
                      : ""}
                  </p>
                  <QuoteMeaning />
                  {displayedValuation.decision === "indicatif" && (
                    <p className="text-xs font-medium text-status-amber">
                      {t("indicative")}
                    </p>
                  )}
                </section>
              ) : displayedValuation ? (
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-md border border-line bg-paper p-3"
                >
                  <LineChart className="mt-0.5 h-4 w-4 shrink-0 text-slate" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-medium text-ink">
                      {t("insufficientTitle")}{" "}
                      {displayedValuation.comparablesCount === 0
                        ? t("noComparable")
                        : t("fewComparables", { count: displayedValuation.comparablesCount })}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate">
                      {displayedValuation.insufficientReason ?? t("insufficientDefault")}
                    </p>
                  </div>
                </div>
              ) : (
                <div
                  role="status"
                  data-testid="cote-en-attente"
                  className="flex items-start gap-2.5 rounded-md border border-dashed border-input p-3"
                >
                  <LineChart className="mt-0.5 h-4 w-4 shrink-0 text-slate" aria-hidden="true" />
                  <p className="text-xs text-slate">{t("pendingQuote", { reason: pendingReason ?? "" })}</p>
                </div>
              )}

              {/* Valeur déclarée */}
              <label className="label block space-y-1.5 text-slate">
                {t("declaredLabel")}
                <Input
                  type="text"
                  inputMode="decimal"
                  value={valeurDeclaree}
                  onChange={(e) => setValeurDeclaree(e.target.value)}
                  placeholder={t("declaredPlaceholder")}
                  aria-invalid={declaredValue === null}
                  aria-describedby="valeur-declaree-aide"
                  className="font-sans text-sm normal-case tracking-normal text-ink"
                />
                <span
                  id="valeur-declaree-aide"
                  role={declaredFeedback?.tone === "error" ? "alert" : undefined}
                  className={cn(
                    "block font-sans text-xs normal-case tracking-normal",
                    declaredFeedback?.tone === "error" ? "text-status-sell" : "text-slate",
                  )}
                >
                  {declaredFeedback?.text ?? t("declaredHelp")}
                </span>
              </label>

              {/* Région (#256) */}
              <div>
                <RegionSelect idPrefix="scan" value={region} onChange={(next) => setRegionChoice(next)} />
                {regionHintText && <FieldHint>{regionHintText}</FieldHint>}
              </div>

              {/* Quantity */}
              <QuantityField value={quantiteRaw} onChange={setQuantiteRaw} error={"error" in quantity ? quantityError(quantity.error) : null} />

              {error && <AddError message={error} />}
            </div>
          )}

          {/* ── STEP: MANUAL (sans photo, #256) ───────────── */}
          {step === "manual" && (
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-slate">
                {t("manualIntro")}
              </p>
              <label className="label block space-y-1.5 text-slate">
                {t("wineName")}
                <Input
                  value={draft.nom}
                  maxLength={200}
                  placeholder={t("manualNamePlaceholder")}
                  onChange={(e) => setDraft((d) => ({ ...d, nom: e.target.value }))}
                  className="font-sans text-sm normal-case tracking-normal text-ink"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="label block space-y-1.5 text-slate">
                  {t("appellation")}
                  <Input
                    value={draft.appellation}
                    maxLength={200}
                    placeholder={t("manualAppellationPlaceholder")}
                    onChange={(e) => setDraft((d) => ({ ...d, appellation: e.target.value }))}
                    className="font-sans text-sm normal-case tracking-normal text-ink"
                  />
                </label>
                <label className="label block space-y-1.5 text-slate">
                  {t("vintage")}
                  <Input
                    value={draft.millesime}
                    maxLength={4}
                    placeholder={t("manualVintagePlaceholder")}
                    onChange={(e) => setDraft((d) => ({ ...d, millesime: e.target.value }))}
                    className="font-sans text-sm normal-case tracking-normal text-ink"
                  />
                </label>
              </div>
              <div>
                <RegionSelect idPrefix="manuel" value={region} onChange={(next) => setRegionChoice(next)} />
                {regionHintText && <FieldHint>{regionHintText}</FieldHint>}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="label block space-y-1.5 text-slate">
                  {t("format")}
                  <select
                    className={selectClassName}
                    value={manualFormat}
                    onChange={(e) => setManualFormat(e.target.value as BottleFormatCode | "")}
                  >
                    <option value="">{tFields("format.bouteille")}</option>
                    {BOTTLE_FORMAT_CODES.filter((code) => code !== "bouteille").map((code) => (
                      <option key={code} value={code}>
                        {tFields(`format.${code}`)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="label block space-y-1.5 text-slate">
                  {t("declaredPerBottle")}
                  <Input
                    inputMode="decimal"
                    value={valeurDeclaree}
                    placeholder={t("optional")}
                    onChange={(e) => setValeurDeclaree(e.target.value)}
                    className="font-sans text-sm normal-case tracking-normal text-ink"
                  />
                  {declaredFeedback && <FieldHint tone={declaredFeedback.tone}>{declaredFeedback.text}</FieldHint>}
                </label>
              </div>
              <QuantityField value={quantiteRaw} onChange={setQuantiteRaw} error={"error" in quantity ? quantityError(quantity.error) : null} />
              {error && <AddError message={error} />}
            </div>
          )}

          {/* ── STEP: ERROR ───────────────────────────────── */}
          {step === "error" && (
            <div className="flex flex-col items-center py-6 gap-4 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-status-sell/10">
                <AlertTriangle className="h-5 w-5 text-status-sell" />
              </div>
              <div>
                <p className="display mb-2 text-2xl text-ink">
                  {t("scanFailed")}
                </p>
                <p className="text-xs text-slate max-w-xs mx-auto">{error}</p>
              </div>
              <Button variant="outline" size="sm" onClick={startManual} className="gap-2">
                <PenLine className="w-3.5 h-3.5" />
                {t("enterManually")}
              </Button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-line bg-paper px-5 py-4 sm:px-6">
          {step === "camera" ? (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={handleRetry}
              >
                {t("cancel")}
              </Button>
              <Button
                size="sm"
                onClick={capturePhoto}
                disabled={!videoReady}
                variant="wine"
                className="gap-2 px-5"
              >
                <Camera className="w-3.5 h-3.5" />
                {t("capture")}
              </Button>
            </>
          ) : step === "result" ? (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={handleRetry}
              >
                {t("rescan")}
              </Button>
              <Button
                size="sm"
                onClick={handleConfirm}
                disabled={adding || !draftComplete || region === ""}
                variant="wine"
                className="px-5"
              >
                {adding ? (
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                )}
                {t("add")}
              </Button>
            </>
          ) : step === "manual" ? (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={handleRetry}
              >
                {t("scanInstead")}
              </Button>
              <Button
                size="sm"
                onClick={handleManualConfirm}
                disabled={adding || !manualComplete}
                variant="wine"
                className="px-5"
              >
                {adding ? (
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                )}
                {t("add")}
              </Button>
            </>
          ) : step === "error" ? (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={onClose}
              >
                {t("cancel")}
              </Button>
              <Button
                size="sm"
                onClick={handleRetry}
                variant="wine"
                className="px-5"
              >
                {t("retry")}
              </Button>
            </>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={step === "processing"}
              className="ml-auto"
            >
              {t("cancel")}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Nombre de bouteilles : 1 à 999, message sous le champ au-delà (#256). */
function QuantityField({ value, onChange, error }: { value: string; onChange: (value: string) => void; error: string | null }) {
  const t = useTranslations("scan");
  return (
    <div>
      <div className="flex items-center gap-3">
        <label htmlFor="scan-quantite" className="label whitespace-nowrap text-slate">
          {t("quantityLabel")}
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
          className="w-24 text-sm tabular-nums"
        />
      </div>
      {error && <FieldHint tone="error">{error}</FieldHint>}
    </div>
  );
}

/** Erreur du serveur à l'ajout : affichée dans la fenêtre, jamais avalée (#256). */
function AddError({ message }: { message: string }) {
  return (
    <div role="alert" className="flex items-start gap-2 rounded-md bg-status-sell/10 px-3 py-2 text-xs leading-relaxed text-status-sell">
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}
