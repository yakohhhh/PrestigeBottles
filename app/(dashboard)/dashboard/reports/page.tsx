"use client";

import React, { useMemo, useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  ArrowLeft,
  Download,
  Eye,
  FileText,
  Landmark,
  Loader2,
  Scale,
  Shield,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  Wine,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  ApiError,
  createReport,
  fetchReport,
  type ReportLine,
  type ReportStatus,
  type ValuationReport,
} from "@/lib/api";
import { useCellar, usePortfolioAnalytics, useReports } from "@/lib/realtime";
import { RealtimeIndicator } from "@/components/realtime/realtime-indicator";
import { DataNotice, EmptyState } from "@/components/dashboard/template-state";
import { formatDate, formatDateTime, formatEur, formatNumber, PLACEHOLDER, useFormat } from "@/components/dashboard/format";
import { reportMarketTotal } from "@/lib/report-figures";

// ---------------------------------------------------------------------------
// Usages du rapport (informatif : un seul rapport, plusieurs usages)
// ---------------------------------------------------------------------------

const reportUsages = [
  {
    id: "succession",
    label: "Succession",
    desc: "Pièce datée pour un dossier notarial de succession ou de donation.",
    icon: Scale,
  },
  {
    id: "assurance",
    label: "Assurance",
    desc: "Justificatif de la valeur de marché pour votre assureur.",
    icon: Shield,
  },
  {
    id: "patrimoine",
    label: "Gestion patrimoniale",
    desc: "Instantané chiffré pour un bilan patrimonial, confiance par ligne.",
    icon: Landmark,
  },
  {
    id: "investissement",
    label: "Investissement",
    desc: "Point de référence daté pour suivre l'évolution d'un rapport à l'autre.",
    icon: TrendingUp,
  },
];

const reportContents = [
  "Cote unitaire par référence, issue des ventes conclues comparables",
  "Base de calcul, confiance et verdict d'authenticité par ligne",
  "« — » lorsqu'aucune vente comparable ne permet une cote fiable",
  "Horodatage de génération et identifiant unique",
  "Au-delà du seuil : contre-signature d'un expert accrédité, scellée côté serveur",
];

// ---------------------------------------------------------------------------
// Libellés
// ---------------------------------------------------------------------------

const REPORT_STATUS: Record<ReportStatus, { label: string; className: string }> = {
  auto: { label: "Automatique", className: "bg-status-stable/10 text-status-stable" },
  "en-attente-expert": { label: "En attente d'expert", className: "bg-status-amber/10 text-status-amber" },
  "certifie-expert": { label: "Certifié expert", className: "bg-status-good/10 text-status-good" },
  "rejete-expert": { label: "Rejeté", className: "bg-status-sell/10 text-status-sell" },
};

const CONFIDENCE_LABELS: Record<ReportLine["confidenceLevel"], { label: string; className: string }> = {
  eleve: { label: "Élevée", className: "bg-status-good/10 text-status-good" },
  moyen: { label: "Moyenne", className: "bg-status-amber/10 text-status-amber" },
  faible: { label: "Faible", className: "bg-status-sell/10 text-status-sell" },
};

const AUTHENTICITY_LABELS: Record<string, string> = {
  ok: "Aucune alerte",
  "a-verifier": "À vérifier",
  suspect: "Suspect",
};

const BASIS_LABELS: Record<string, string> = {
  "ventes-comparables": "Ventes comparables",
  "donnees-insuffisantes": "Données insuffisantes",
  "rapprochement-a-confirmer": "Rapprochement à confirmer",
  // Rapports antérieurs à la suppression du barème de repli.
  "repli-heuristique": "Barème de repli (ancien rapport)",
};

function reportReference(id: string) {
  return `PB-${id.slice(0, 8).toUpperCase()}`;
}

function bottleCount(report: ValuationReport) {
  return report.lines.reduce((sum, line) => sum + line.quantite, 0);
}

function downloadReportJson(report: ValuationReport) {
  const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `rapport-${reportReference(report.id)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function StatusBadge({ status }: { status: ReportStatus }) {
  const info = REPORT_STATUS[status];
  return (
    <Badge variant="outline" className={cn("rounded-full border-transparent font-sans tracking-normal", info.className)}>
      {info.label}
    </Badge>
  );
}

// ---------------------------------------------------------------------------
// Détail d'un rapport
// ---------------------------------------------------------------------------

interface DetailState {
  id: string;
  /** Version de la liste affichée tout de suite, remplacée par le détail. */
  report: ValuationReport;
  loading: boolean;
  error: string | null;
}

function SealStatus({ detail }: { detail: DetailState }) {
  if (detail.loading) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-slate">
        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
        Vérification du sceau…
      </span>
    );
  }
  const valid = detail.report.signatureValid;
  if (valid === true) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-status-good">
        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
        Sceau valide : le rapport n&apos;a pas été modifié depuis la signature.
      </span>
    );
  }
  if (valid === false) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-status-sell">
        <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
        Sceau invalide : le contenu ne correspond plus à la signature de l&apos;expert.
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-slate">
      <Shield className="w-3.5 h-3.5" aria-hidden="true" />
      Aucun sceau : ce rapport n&apos;a pas été contre-signé par un expert.
    </span>
  );
}

function ReportDetailDialog({ detail, onClose }: { detail: DetailState | null; onClose: () => void }) {
  const { regionLabel } = useFormat();
  const report = detail?.report;
  return (
    <Dialog open={detail !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
        {detail && report && (
          <>
            <DialogHeader>
              <DialogTitle className="display flex flex-wrap items-center gap-3 text-2xl text-ink">
                Rapport <span className="font-mono text-base tracking-normal">{reportReference(report.id)}</span>
                <StatusBadge status={report.status} />
              </DialogTitle>
              <DialogDescription>
                Généré le {formatDateTime(report.createdAt)} · {formatNumber(bottleCount(report))} bouteille
                {bottleCount(report) > 1 ? "s" : ""} · {report.lines.length} référence{report.lines.length > 1 ? "s" : ""}
              </DialogDescription>
            </DialogHeader>

            {detail.error && (
              <DataNotice
                kind="error"
                title="Détail indisponible"
                description={`${detail.error} Les informations ci-dessous proviennent de l'historique.`}
              />
            )}

            <div className="grid grid-cols-1 divide-y divide-line rounded-md border border-line sm:grid-cols-[1.4fr_1fr] sm:divide-x sm:divide-y-0">
              <div className="p-4 sm:p-5">
                <p className="label text-slate">Valorisation de marché totale</p>
                <p className="figure mt-3 text-4xl text-ink sm:text-5xl">{formatEur(reportMarketTotal(report))}</p>
                {(() => {
                  const unquoted = report.lines.filter((line) => line.valeurUnitaireMarche === null).length;
                  return unquoted > 0 ? (
                    <p className="mt-2 text-xs text-slate">
                      Hors {unquoted} ligne{unquoted > 1 ? "s" : ""} sans cote (données insuffisantes ou suspendue
                      {unquoted > 1 ? "s" : ""})
                    </p>
                  ) : null;
                })()}
              </div>
              <div className="p-4 sm:p-5">
                <p className="label text-slate">Seuil de revue expert</p>
                <p className="mt-3 text-xl font-semibold tabular-nums tracking-tight text-ink">{formatEur(report.expertThreshold)}</p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-md border border-line">
              <table className="w-full text-sm">
                <caption className="sr-only">Lignes du rapport {reportReference(report.id)}</caption>
                <thead>
                  <tr className="border-b border-line">
                    <th scope="col" className={cn(TH, "text-left")}>Vin</th>
                    <th scope="col" className={cn(TH, "text-left")}>Millésime</th>
                    <th scope="col" className={cn(TH, "text-right")}>
                      <abbr title="Quantité" className="no-underline">Qté</abbr>
                    </th>
                    <th scope="col" className={cn(TH, "text-right")}>Cote unitaire</th>
                    <th scope="col" className={cn(TH, "text-left")}>Confiance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {report.lines.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-xs text-slate">
                        Ce rapport ne contient aucune ligne.
                      </td>
                    </tr>
                  ) : (
                    report.lines.map((line) => {
                      const confidence = CONFIDENCE_LABELS[line.confidenceLevel];
                      return (
                        <tr key={line.bottleId}>
                          <td className="p-3">
                            <span className="font-medium text-ink">{line.nom}</span>
                            <p className="text-xs text-slate mt-0.5">
                              {regionLabel(line.region)} · {BASIS_LABELS[line.basis] ?? line.basis} · Authenticité :{" "}
                              {AUTHENTICITY_LABELS[line.authenticityVerdict] ?? line.authenticityVerdict}
                            </p>
                          </td>
                          <td className="p-3 font-mono tabular-nums text-ink">{line.millesime}</td>
                          <td className="p-3 text-right tabular-nums text-ink">{line.quantite}</td>
                          <td className="whitespace-nowrap p-3 text-right tabular-nums">
                            {line.valeurUnitaireMarche === null ? (
                              <span className="text-slate">
                                {PLACEHOLDER}{" "}
                                <span className="text-[11px]">
                                  {line.authenticityVerdict === "suspect" ? "suspendue" : "données insuffisantes"}
                                </span>
                              </span>
                            ) : (
                              <span className="font-semibold text-ink">{formatEur(line.valeurUnitaireMarche)}</span>
                            )}
                          </td>
                          <td className="p-3">
                            <Badge variant="outline" className={cn("rounded-full border-transparent", confidence?.className)}>
                              {confidence?.label ?? line.confidenceLevel}
                            </Badge>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="space-y-3 rounded-md border border-line p-4 sm:p-5">
              <h3 className="label text-slate">Revue expert</h3>
              {report.review ? (
                <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="label text-slate">Expert</dt>
                    <dd className="mt-1 text-ink">{report.review.expertName}</dd>
                  </div>
                  <div>
                    <dt className="label text-slate">Accréditation</dt>
                    <dd className="mt-1 text-ink">{report.review.accreditation}</dd>
                  </div>
                  <div>
                    <dt className="label text-slate">Décision</dt>
                    <dd className="mt-1 text-ink">
                      {report.review.decision === "certifie" ? "Certifié" : "Rejeté"}
                    </dd>
                  </div>
                  <div>
                    <dt className="label text-slate">Signé le</dt>
                    <dd className="mt-1 text-ink">{formatDateTime(report.review.signedAt)}</dd>
                  </div>
                  {report.review.comment && (
                    <div className="sm:col-span-2">
                      <dt className="label text-slate">Commentaire</dt>
                      <dd className="mt-1 text-ink">{report.review.comment}</dd>
                    </div>
                  )}
                </dl>
              ) : (
                <p className="text-sm leading-relaxed text-slate">
                  {report.status === "en-attente-expert"
                    ? `La valeur totale dépasse le seuil de ${formatEur(report.expertThreshold)} : le rapport attend la contre-signature d'un expert accrédité.`
                    : "Rapport automatique : sa valeur totale ne dépasse pas le seuil de revue expert."}
                </p>
              )}
              <div className="border-t border-line pt-3">
                <SealStatus detail={detail} />
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <Button type="button" variant="outline" onClick={onClose}>
                Fermer
              </Button>
              <Button
                type="button"
                variant="wine"
                onClick={() => downloadReportJson(report)}
              >
                <Download className="w-4 h-4 mr-2" aria-hidden="true" />
                Télécharger (JSON)
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

const TH = "label whitespace-nowrap px-3 py-3 font-normal text-slate";
const PANEL = "gap-0 rounded-md border-line bg-card p-0 shadow-none";

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function ReportsPage() {
  const reports = useReports();
  const cellar = useCellar();
  const portfolio = usePortfolioAnalytics();
  const [generating, setGenerating] = useState(false);
  const [detail, setDetail] = useState<DetailState | null>(null);

  const bottles = useMemo(() => cellar.data ?? [], [cellar.data]);
  const cellarPending = cellar.loading && cellar.data === null;
  const cellarEmpty = !cellarPending && bottles.length === 0;

  const history = useMemo(
    () =>
      (reports.data ?? [])
        .slice()
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [reports.data],
  );
  const knownThreshold = history[0]?.expertThreshold ?? null;

  // Aperçu construit à partir de la cave réelle : « — » tant qu'elle est vide.
  const preview = useMemo(() => {
    if (bottles.length === 0) return null;
    const totalBottles = bottles.reduce((sum, b) => sum + b.quantite, 0);
    const regions = new Set(bottles.map((b) => b.region)).size;
    const caveValue = bottles.reduce((sum, b) => sum + b.valeurUnitaire * b.quantite, 0);
    const top = [...bottles]
      .sort((a, b) => b.valeurUnitaire * b.quantite - a.valeurUnitaire * a.quantite)
      .slice(0, 3);
    return { totalBottles, references: bottles.length, regions, caveValue, top };
  }, [bottles]);

  // Cote, confiance et liquidité viennent uniquement de l'analyse de marché :
  // jamais de repli sur la valeur déclarée ni sur des scores par défaut.
  const analysis = preview ? portfolio.data : undefined;
  const marketValue = analysis ? analysis.roi.marketValueEur : null;
  const liquidity = analysis ? analysis.liquidity.weightedScore : null;
  const averageConfidence = analysis ? analysis.confidence.averageScore : null;
  const uncoveredBottles = analysis?.coverage.bottlesWithoutMarketValue ?? 0;
  // Rapprochement à confirmer (#254) : hors total et hors seuil expert, signalé à part.
  const bottlesToConfirm = analysis?.coverage.bottlesToConfirm ?? 0;

  async function handleGenerate() {
    setGenerating(true);
    try {
      const report = await createReport();
      reports.mutate((current) => [report, ...(current ?? []).filter((r) => r.id !== report.id)]);
      const reference = reportReference(report.id);
      if (report.status === "en-attente-expert") {
        toast.success(`Rapport ${reference} généré`, {
          description: `Valeur supérieure au seuil de ${formatEur(report.expertThreshold)} : il est en attente de contre-signature d'un expert.`,
        });
      } else {
        toast.success(`Rapport ${reference} généré`, {
          description: `Valorisation de marché totale : ${formatEur(reportMarketTotal(report))}.`,
        });
      }
    } catch (cause) {
      toast.error("La génération du rapport a échoué", {
        description: cause instanceof ApiError ? cause.message : "Le service ne répond pas. Réessayez dans un instant.",
      });
    } finally {
      setGenerating(false);
    }
  }

  async function openDetail(report: ValuationReport) {
    setDetail({ id: report.id, report, loading: true, error: null });
    try {
      const full = await fetchReport(report.id);
      setDetail((current) => (current?.id === report.id ? { ...current, report: full, loading: false } : current));
    } catch (cause) {
      const message = cause instanceof ApiError ? cause.message : "Le service ne répond pas.";
      setDetail((current) =>
        current?.id === report.id
          ? { ...current, report: { ...current.report, signatureValid: undefined }, loading: false, error: message }
          : current,
      );
    }
  }

  return (
    <div className="flex flex-col overflow-hidden h-full">
      <main className="flex-1 overflow-y-auto bg-background px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="mx-auto max-w-6xl space-y-6">
          <header className="space-y-5">
            <Link
              href="/dashboard"
              className="label inline-flex items-center gap-2 text-slate transition-colors hover:text-wine"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Retour au tableau de bord
            </Link>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="label text-gold-ink">Documents · horodatés et sourcés</p>
                <h2 className="display mt-3 text-4xl text-ink sm:text-5xl">Rapports de valorisation</h2>
                <p className="mt-3 text-sm text-slate">Figez la valeur de marché de votre cave dans un rapport daté.</p>
              </div>
              <RealtimeIndicator status={reports.status} updatedAt={reports.updatedAt} />
            </div>
          </header>

          {cellar.error && <DataNotice kind="error" onRetry={() => void cellar.refresh()} />}

          {/* Aperçu & génération */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
            {/* Le document, présenté comme une pièce */}
            <section
              aria-labelledby="apercu-title"
              className="flex min-w-0 flex-col rounded-md bg-night px-5 py-6 text-paper sm:px-8 sm:py-8"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-display text-lg leading-none tracking-tight">Prestige Bottles</p>
                  <p className="label mt-2 text-gold">Rapport de valorisation</p>
                </div>
                <div className="min-w-0 text-right">
                  <h3 id="apercu-title" className="label text-paper/50">
                    Aperçu du prochain rapport
                  </h3>
                  <p className="mt-2 hidden text-xs text-paper/60 sm:block">Référence attribuée à la génération</p>
                </div>
              </div>

              <div className="mt-8 border-t border-paper/15 pt-6">
                <p className="label text-gold">Valorisation de marché estimée (bouteilles cotées)</p>
                <p className="figure mt-4 text-[clamp(3rem,7vw,5rem)] text-paper">
                  {cellarPending ? "…" : formatEur(marketValue)}
                </p>
                {marketValue !== null && (
                  <p className="mt-2 text-xs text-paper/60">
                    Prix payé par l&apos;acheteur, frais inclus ; pas le montant perçu par un vendeur.
                  </p>
                )}
                <p className="mt-4 text-xs leading-relaxed text-paper/60">
                  {preview
                    ? `${formatNumber(preview.totalBottles)} bouteille${preview.totalBottles > 1 ? "s" : ""} · ${formatNumber(preview.references)} référence${preview.references > 1 ? "s" : ""} · ${formatNumber(preview.regions)} région${preview.regions > 1 ? "s" : ""} — montant définitif figé à la génération`
                    : "Aucune bouteille dans votre cave"}
                </p>
                {preview && uncoveredBottles > 0 && (
                  <p className="mt-1 text-xs leading-relaxed text-paper/60">
                    {formatNumber(uncoveredBottles)} bouteille{uncoveredBottles > 1 ? "s" : ""} sans cote (données
                    insuffisantes) : non comptée{uncoveredBottles > 1 ? "s" : ""} dans ce total.
                  </p>
                )}
                {preview && bottlesToConfirm > 0 && (
                  <p className="mt-1 text-xs leading-relaxed text-paper/60">
                    {formatNumber(bottlesToConfirm)} bouteille{bottlesToConfirm > 1 ? "s" : ""} à confirmer
                    (rapprochement incertain, à valider sur sa fiche) : non comptée{bottlesToConfirm > 1 ? "s" : ""}{" "}
                    dans ce total.
                  </p>
                )}
              </div>

              <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 border-y border-paper/15 py-5 sm:grid-cols-4">
                <div>
                  <dt className="label text-paper/50">Bouteilles</dt>
                  <dd className="mt-2 text-lg font-semibold tabular-nums">
                    {cellarPending ? "…" : preview ? formatNumber(preview.totalBottles) : PLACEHOLDER}
                  </dd>
                </div>
                <div>
                  <dt className="label text-paper/50">Régions</dt>
                  <dd className="mt-2 text-lg font-semibold tabular-nums">
                    {cellarPending ? "…" : preview ? formatNumber(preview.regions) : PLACEHOLDER}
                  </dd>
                </div>
                <div>
                  <dt className="label text-paper/50">Confiance moy.</dt>
                  <dd className="mt-2 text-lg font-semibold tabular-nums text-gold">
                    {cellarPending ? "…" : averageConfidence !== null ? `${averageConfidence}/100` : PLACEHOLDER}
                  </dd>
                </div>
                <div>
                  <dt className="label text-paper/50">Liquidité</dt>
                  <dd className="mt-2 text-lg font-semibold tabular-nums text-gold">
                    {cellarPending ? "…" : liquidity !== null ? `${Math.round(liquidity)}/100` : PLACEHOLDER}
                  </dd>
                </div>
              </dl>

              <div className="mt-6 flex-1">
                <p className="label text-paper/50">Premières lignes · valeur déclarée</p>
                <div className="mt-2 divide-y divide-paper/10">
                  {preview ? (
                    <>
                      {preview.top.map((bottle) => (
                        <div key={bottle.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                          <span className="truncate text-paper/80">
                            {bottle.nom} {bottle.millesime}
                            {bottle.quantite > 1 && <span className="text-paper/45"> × {bottle.quantite}</span>}
                          </span>
                          <span className="shrink-0 font-medium tabular-nums" title="Valeur déclarée">
                            {bottle.valeurUnitaire > 0 ? formatEur(bottle.valeurUnitaire * bottle.quantite) : PLACEHOLDER}
                          </span>
                        </div>
                      ))}
                      {preview.references > 3 && (
                        <p className="label pt-3 text-paper/45">
                          … et {preview.references - 3} autre{preview.references - 3 > 1 ? "s" : ""} référence
                          {preview.references - 3 > 1 ? "s" : ""}
                        </p>
                      )}
                    </>
                  ) : (
                    [0, 1, 2].map((i) => (
                      <div key={i} className="flex items-center justify-between py-2.5 text-sm">
                        <span className="text-paper/40">{PLACEHOLDER}</span>
                        <span className="tabular-nums text-paper/40">{PLACEHOLDER}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <p className="label mt-6 border-t border-paper/15 pt-4 text-paper/50">
                Horodatage de génération · base de calcul par ligne · ventes comparables
              </p>
            </section>

            {/* Générer */}
            <Card className={cn(PANEL, "min-w-0")}>
              <div className="border-b border-line px-5 py-4 sm:px-6">
                <h3 className="text-[15px] font-semibold text-ink">Générer le rapport</h3>
                <p className="label mt-1 text-slate">Toute la cave, à l&apos;instant de la génération</p>
                <div className="mt-3">
                  <RealtimeIndicator status={cellar.status} updatedAt={cellar.updatedAt} />
                </div>
              </div>

              {cellarEmpty && !cellar.error && (
                <div className="border-b border-line">
                  <EmptyState
                    compact
                    icon={Wine}
                    title="Votre cave est vide"
                    description="Ajoutez au moins une bouteille pour générer un rapport."
                    action={{ label: "Ajouter des bouteilles", href: "/dashboard/cave" }}
                  />
                </div>
              )}

              <div className="px-5 py-5 sm:px-6">
                <h4 className="label text-slate">Contenu du rapport</h4>
                <ul className="mt-3 space-y-2.5">
                  {reportContents.map((item) => (
                    <li key={item} className="flex gap-3 text-sm leading-snug text-ink">
                      <span className="mt-[0.6em] h-px w-3 shrink-0 bg-gold" aria-hidden="true" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="border-t border-line px-5 py-5 sm:px-6">
                <h4 className="label flex items-baseline justify-between gap-3 text-slate">
                  Revue par un expert au-delà d&apos;un seuil
                  {knownThreshold !== null && (
                    <span className="text-sm font-semibold normal-case tracking-normal tabular-nums text-ink">
                      {formatEur(knownThreshold)}
                    </span>
                  )}
                </h4>
                <p className="mt-2.5 text-xs leading-relaxed text-slate">
                  Au-delà du seuil de revue, le rapport passe « En attente d&apos;expert ». Un expert accrédité le
                  certifie ou le rejette ; sa décision est scellée côté serveur, et toute modification ultérieure
                  invalide ce sceau. En dessous, le rapport est publié au statut « Automatique ».
                </p>
              </div>

              <div className="mt-auto border-t border-line px-5 py-5 sm:px-6">
                <Button
                  type="button"
                  variant="wine"
                  onClick={() => void handleGenerate()}
                  disabled={generating || cellarPending || bottles.length === 0}
                  aria-busy={generating}
                  className="h-11 w-full"
                >
                  {generating ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" aria-hidden="true" />
                      Génération en cours…
                    </>
                  ) : (
                    "Générer le rapport"
                  )}
                </Button>
              </div>
            </Card>
          </div>

          {/* Usages */}
          <Card className={PANEL}>
            <div className="border-b border-line px-5 py-4 sm:px-6">
              <h3 className="text-[15px] font-semibold text-ink">Usages du rapport</h3>
              <p className="label mt-1 text-slate">Un seul instantané, quatre usages</p>
            </div>
            <ul className="grid grid-cols-1 gap-px bg-line sm:grid-cols-2 lg:grid-cols-4">
              {reportUsages.map((usage) => (
                <li key={usage.id} className="bg-card px-5 py-5 sm:px-6">
                  <usage.icon className="h-5 w-5 text-wine" aria-hidden="true" />
                  <h4 className="mt-3 text-sm font-semibold text-ink">{usage.label}</h4>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate">{usage.desc}</p>
                </li>
              ))}
            </ul>
          </Card>

          {/* Historique */}
          <Card className={PANEL}>
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
              <div>
                <h3 className="text-[15px] font-semibold text-ink">Historique des rapports</h3>
                <p className="label mt-1 text-slate">Du plus récent au plus ancien</p>
              </div>
              <span className="label whitespace-nowrap tabular-nums text-slate">
                {reports.data ? `${history.length} rapport${history.length > 1 ? "s" : ""}` : PLACEHOLDER}
              </span>
            </div>

            {reports.error && (
              <div className="border-b border-line p-5 sm:p-6">
                <DataNotice kind="error" onRetry={() => void reports.refresh()} />
              </div>
            )}

            {reports.loading && !reports.data ? (
              <p className="py-10 text-center text-sm text-slate">
                <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-slate" aria-hidden="true" />
                Chargement de l&apos;historique…
              </p>
            ) : history.length === 0 ? (
              !reports.error && (
                <EmptyState
                  icon={FileText}
                  title="Aucun rapport généré"
                  description="Vos rapports apparaîtront ici, avec leur statut de revue expert."
                />
              )
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px]">
                  <caption className="sr-only">Historique des rapports de valorisation</caption>
                  <thead>
                    <tr className="border-b border-line">
                      <th scope="col" className={cn(TH, "pl-5 text-left sm:pl-6")}>Référence</th>
                      <th scope="col" className={cn(TH, "text-left")}>Date</th>
                      <th scope="col" className={cn(TH, "text-right")}>Bouteilles</th>
                      <th scope="col" className={cn(TH, "text-right")}>Valeur</th>
                      <th scope="col" className={cn(TH, "text-left")}>Statut</th>
                      <th scope="col" className={cn(TH, "pr-5 text-right sm:pr-6")}>Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {history.map((report) => {
                      const reference = reportReference(report.id);
                      return (
                        <tr key={report.id} className="transition-colors hover:bg-paper/70">
                          <th scope="row" className="whitespace-nowrap py-3 pl-5 pr-3 text-left font-mono text-xs font-normal text-ink sm:pl-6">
                            {reference}
                          </th>
                          <td className="whitespace-nowrap p-3 font-mono text-xs tabular-nums text-slate">
                            {formatDate(report.createdAt)}
                          </td>
                          <td className="p-3 text-right text-sm tabular-nums text-ink">{formatNumber(bottleCount(report))}</td>
                          <td className="whitespace-nowrap p-3 text-right text-sm font-semibold tabular-nums text-ink">
                            {formatEur(reportMarketTotal(report))}
                          </td>
                          <td className="p-3">
                            <StatusBadge status={report.status} />
                          </td>
                          <td className="py-3 pl-3 pr-5 sm:pr-6">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => void openDetail(report)}
                                className="text-wine hover:text-wine-hover"
                                aria-label={`Voir le rapport ${reference}`}
                              >
                                <Eye className="w-4 h-4 mr-1" aria-hidden="true" />
                                Voir
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => downloadReportJson(report)}
                                className="text-slate hover:text-wine"
                                aria-label={`Télécharger le rapport ${reference} (JSON)`}
                                title="Télécharger (JSON)"
                              >
                                <Download className="w-4 h-4" aria-hidden="true" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      </main>

      <ReportDetailDialog detail={detail} onClose={() => setDetail(null)} />
    </div>
  );
}
