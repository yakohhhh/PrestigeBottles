"use client";

import React, { useMemo, useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  ArrowLeft,
  BadgeCheck,
  BookOpen,
  Check,
  Database,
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
  UserCheck,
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
import { formatDate, formatDateTime, formatEur, formatNumber, PLACEHOLDER } from "@/components/dashboard/format";

// ---------------------------------------------------------------------------
// Usages du rapport (informatif : un seul rapport, plusieurs usages)
// ---------------------------------------------------------------------------

const reportUsages = [
  {
    id: "succession",
    label: "Succession",
    desc: "Pièce à joindre à un dossier notarial de succession ou de donation : valorisation détaillée référence par référence, datée.",
    icon: Scale,
  },
  {
    id: "assurance",
    label: "Assurance",
    desc: "Justificatif de la valeur de marché de votre cave pour échanger avec votre assureur sur sa couverture.",
    icon: Shield,
  },
  {
    id: "patrimoine",
    label: "Gestion patrimoniale",
    desc: "Instantané chiffré de la cave à intégrer dans un bilan patrimonial, avec niveau de confiance par ligne.",
    icon: Landmark,
  },
  {
    id: "investissement",
    label: "Investissement",
    desc: "Point de référence daté pour suivre l'évolution de la valeur de vos bouteilles d'un rapport à l'autre.",
    icon: TrendingUp,
  },
];

const reportContents = [
  "Valorisation de marché unitaire par référence, issue des ventes conclues comparables",
  "Base de calcul, niveau de confiance et verdict d'authenticité pour chaque ligne",
  "Valorisation suspendue (« — ») lorsqu'aucune vente comparable ne permet une cote fiable",
  "Horodatage de génération et identifiant unique du rapport",
  "Au-delà du seuil de valeur : contre-signature d'un expert accrédité, scellée côté serveur",
];

// ---------------------------------------------------------------------------
// Libellés
// ---------------------------------------------------------------------------

const REPORT_STATUS: Record<ReportStatus, { label: string; className: string }> = {
  auto: { label: "Automatique", className: "bg-surface-bg text-slate border-surface-border" },
  "en-attente-expert": { label: "En attente d'expert", className: "bg-gold/10 text-gold-muted border-gold/20" },
  "certifie-expert": { label: "Certifié expert", className: "bg-green-50 text-green-700 border-green-200" },
  "rejete-expert": { label: "Rejeté", className: "bg-red-50 text-red-700 border-red-200" },
};

const CONFIDENCE_LABELS: Record<ReportLine["confidenceLevel"], { label: string; className: string }> = {
  eleve: { label: "Élevée", className: "bg-green-50 text-green-700 border-green-200" },
  moyen: { label: "Moyenne", className: "bg-gold/10 text-gold-muted border-gold/20" },
  faible: { label: "Faible", className: "bg-red-50 text-red-700 border-red-200" },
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
    <Badge variant="outline" className={cn("text-xs", info.className)}>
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
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-green-700">
        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
        Sceau valide : le rapport n&apos;a pas été modifié depuis la signature.
      </span>
    );
  }
  if (valid === false) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700">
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
  const report = detail?.report;
  return (
    <Dialog open={detail !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto bg-white">
        {detail && report && (
          <>
            <DialogHeader>
              <DialogTitle className="flex flex-wrap items-center gap-2 text-charcoal">
                Rapport <span className="font-mono">{reportReference(report.id)}</span>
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-surface-border bg-surface-bg p-4">
                <p className="text-[11px] uppercase tracking-wider text-slate">Valorisation de marché totale</p>
                <p className="mt-1 text-2xl font-bold text-charcoal font-mono">{formatEur(report.totalMarketValue)}</p>
                {(() => {
                  const unquoted = report.lines.filter((line) => line.valeurUnitaireMarche === null).length;
                  return unquoted > 0 ? (
                    <p className="mt-1 text-[11px] text-slate">
                      Hors {unquoted} ligne{unquoted > 1 ? "s" : ""} sans cote (données insuffisantes ou suspendue
                      {unquoted > 1 ? "s" : ""})
                    </p>
                  ) : null;
                })()}
              </div>
              <div className="rounded-xl border border-surface-border bg-surface-bg p-4">
                <p className="text-[11px] uppercase tracking-wider text-slate">Seuil de revue expert</p>
                <p className="mt-1 text-2xl font-bold text-charcoal font-mono">{formatEur(report.expertThreshold)}</p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-surface-border">
              <table className="w-full text-sm">
                <caption className="sr-only">Lignes du rapport {reportReference(report.id)}</caption>
                <thead>
                  <tr className="border-b border-surface-border bg-surface-bg/60">
                    <th scope="col" className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">Vin</th>
                    <th scope="col" className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">Millésime</th>
                    <th scope="col" className="text-center p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      <abbr title="Quantité" className="no-underline">Qté</abbr>
                    </th>
                    <th scope="col" className="text-right p-3 text-xs text-slate font-medium uppercase tracking-wider">Cote unitaire</th>
                    <th scope="col" className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">Confiance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border">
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
                            <span className="font-medium text-charcoal">{line.nom}</span>
                            <p className="text-xs text-slate mt-0.5">
                              {line.region} · {BASIS_LABELS[line.basis] ?? line.basis} · Authenticité :{" "}
                              {AUTHENTICITY_LABELS[line.authenticityVerdict] ?? line.authenticityVerdict}
                            </p>
                          </td>
                          <td className="p-3 font-mono text-charcoal">{line.millesime}</td>
                          <td className="p-3 text-center text-charcoal">{line.quantite}</td>
                          <td className="p-3 text-right font-mono">
                            {line.valeurUnitaireMarche === null ? (
                              <span className="text-slate">
                                {PLACEHOLDER}{" "}
                                <span className="text-[11px]">
                                  {line.authenticityVerdict === "suspect" ? "suspendue" : "données insuffisantes"}
                                </span>
                              </span>
                            ) : (
                              <span className="font-semibold text-charcoal">{formatEur(line.valeurUnitaireMarche)}</span>
                            )}
                          </td>
                          <td className="p-3">
                            <Badge variant="outline" className={cn("text-[11px]", confidence?.className)}>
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

            <div className="rounded-xl border border-surface-border p-4 space-y-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-charcoal">
                <UserCheck className="w-4 h-4 text-wine" aria-hidden="true" />
                Revue expert
              </h3>
              {report.review ? (
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs">
                  <div>
                    <dt className="text-slate">Expert</dt>
                    <dd className="text-charcoal font-medium">{report.review.expertName}</dd>
                  </div>
                  <div>
                    <dt className="text-slate">Accréditation</dt>
                    <dd className="text-charcoal font-medium">{report.review.accreditation}</dd>
                  </div>
                  <div>
                    <dt className="text-slate">Décision</dt>
                    <dd className="text-charcoal font-medium">
                      {report.review.decision === "certifie" ? "Certifié" : "Rejeté"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate">Signé le</dt>
                    <dd className="text-charcoal font-medium">{formatDateTime(report.review.signedAt)}</dd>
                  </div>
                  {report.review.comment && (
                    <div className="sm:col-span-2">
                      <dt className="text-slate">Commentaire</dt>
                      <dd className="text-charcoal">{report.review.comment}</dd>
                    </div>
                  )}
                </dl>
              ) : (
                <p className="text-xs text-slate">
                  {report.status === "en-attente-expert"
                    ? `La valeur totale dépasse le seuil de ${formatEur(report.expertThreshold)} : le rapport attend la contre-signature d'un expert accrédité.`
                    : "Rapport automatique : sa valeur totale ne dépasse pas le seuil de revue expert."}
                </p>
              )}
              <div className="pt-1">
                <SealStatus detail={detail} />
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <Button type="button" variant="outline" onClick={onClose} className="border-surface-border">
                Fermer
              </Button>
              <Button
                type="button"
                onClick={() => downloadReportJson(report)}
                className="bg-wine hover:bg-wine-hover text-white"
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
          description: `Valorisation de marché totale : ${formatEur(report.totalMarketValue)}.`,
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
      <main className="flex-1 overflow-y-auto p-6 bg-surface-bg">
        <div className="max-w-5xl mx-auto space-y-6">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 text-sm text-slate hover:text-wine transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Retour au tableau de bord
          </Link>

          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-charcoal">Rapports de valorisation</h2>
              <p className="text-slate text-sm mt-1">
                Figez la valeur de marché de votre cave dans un rapport daté, contre-signé par un expert au-delà
                d&apos;un seuil de valeur
              </p>
            </div>
            <RealtimeIndicator status={reports.status} updatedAt={reports.updatedAt} />
          </div>

          {/* Usages */}
          <Card className="p-6 border-surface-border bg-white">
            <h3 className="text-sm font-semibold text-charcoal mb-1">Usages du rapport</h3>
            <p className="text-xs text-slate mb-4">
              Le rapport généré est un seul et même instantané de valorisation, utilisable pour chacun de ces usages.
            </p>
            <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {reportUsages.map((usage) => (
                <li key={usage.id} className="p-4 rounded-xl border border-surface-border">
                  <div className="w-10 h-10 rounded-lg flex items-center justify-center mb-3 bg-wine/5 text-wine">
                    <usage.icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <h4 className="font-semibold text-charcoal text-sm mb-1">{usage.label}</h4>
                  <p className="text-xs text-slate leading-relaxed">{usage.desc}</p>
                </li>
              ))}
            </ul>
          </Card>

          {/* Aperçu & génération */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h3 className="text-sm font-semibold text-charcoal">Aperçu du prochain rapport</h3>
              <RealtimeIndicator status={cellar.status} updatedAt={cellar.updatedAt} />
            </div>

            {cellar.error && <DataNotice kind="error" onRetry={() => void cellar.refresh()} className="mb-4" />}

            <div className="bg-charcoal rounded-xl p-6 sm:p-8 mb-6">
              <div className="max-w-lg mx-auto space-y-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 bg-wine rounded-lg flex items-center justify-center">
                      <Wine className="w-4 h-4 text-white" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="text-white font-semibold text-sm">Prestige Bottles</div>
                      <div className="text-white/40 text-[10px] uppercase tracking-wider">Rapport de valorisation</div>
                    </div>
                  </div>
                  <div className="text-right hidden sm:block">
                    <div className="text-white/40 text-[10px] uppercase tracking-wider">Référence</div>
                    <div className="text-white/60 text-xs">Attribuée à la génération</div>
                  </div>
                </div>

                <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div>
                    <dt className="text-white/30 text-[10px] uppercase tracking-wider mb-1">Bouteilles</dt>
                    <dd className="text-white text-sm font-medium">
                      {cellarPending ? "…" : preview ? formatNumber(preview.totalBottles) : PLACEHOLDER}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-white/30 text-[10px] uppercase tracking-wider mb-1">Régions</dt>
                    <dd className="text-white text-sm font-medium">
                      {cellarPending ? "…" : preview ? formatNumber(preview.regions) : PLACEHOLDER}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-white/30 text-[10px] uppercase tracking-wider mb-1">Confiance moy.</dt>
                    <dd className="text-gold text-sm font-semibold">
                      {cellarPending ? "…" : averageConfidence !== null ? `${averageConfidence}/100` : PLACEHOLDER}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-white/30 text-[10px] uppercase tracking-wider mb-1">Liquidité</dt>
                    <dd className="text-gold text-sm font-semibold">
                      {cellarPending ? "…" : liquidity !== null ? `${Math.round(liquidity)}/100` : PLACEHOLDER}
                    </dd>
                  </div>
                </dl>

                <div className="border-t border-white/10 pt-4">
                  <div className="text-[10px] text-wine uppercase tracking-widest font-semibold mb-1">
                    Valorisation de marché estimée (bouteilles cotées)
                  </div>
                  <div className="text-3xl font-bold text-white">
                    {cellarPending ? "…" : formatEur(marketValue)}
                  </div>
                  <div className="text-xs text-white/40 mt-1">
                    {preview
                      ? `${formatNumber(preview.totalBottles)} bouteille${preview.totalBottles > 1 ? "s" : ""} · ${formatNumber(preview.references)} référence${preview.references > 1 ? "s" : ""} · ${formatNumber(preview.regions)} région${preview.regions > 1 ? "s" : ""} — montant définitif figé à la génération`
                      : "Aucune bouteille dans votre cave"}
                  </div>
                  {preview && uncoveredBottles > 0 && (
                    <div className="text-xs text-white/50 mt-1">
                      {formatNumber(uncoveredBottles)} bouteille{uncoveredBottles > 1 ? "s" : ""} sans cote (données
                      insuffisantes) : non comptée{uncoveredBottles > 1 ? "s" : ""} dans ce total.
                    </div>
                  )}
                  {preview && bottlesToConfirm > 0 && (
                    <div className="text-xs text-white/50 mt-1">
                      {formatNumber(bottlesToConfirm)} bouteille{bottlesToConfirm > 1 ? "s" : ""} à confirmer
                      (rapprochement incertain, à valider sur sa fiche) : non comptée{bottlesToConfirm > 1 ? "s" : ""}{" "}
                      dans ce total.
                    </div>
                  )}
                </div>

                <div className="border-t border-white/10 pt-4 space-y-2">
                  {preview ? (
                    <>
                      {preview.top.map((bottle) => (
                        <div key={bottle.id} className="flex items-center justify-between gap-3 text-xs">
                          <span className="text-white/60 truncate">
                            {bottle.nom} {bottle.millesime}
                            {bottle.quantite > 1 && <span className="text-white/30"> × {bottle.quantite}</span>}
                          </span>
                          <span className="text-white font-mono font-medium shrink-0" title="Valeur déclarée">
                            {bottle.valeurUnitaire > 0 ? formatEur(bottle.valeurUnitaire * bottle.quantite) : PLACEHOLDER}
                          </span>
                        </div>
                      ))}
                      {preview.references > 3 && (
                        <div className="text-[10px] text-white/30 text-center pt-1">
                          … et {preview.references - 3} autre{preview.references - 3 > 1 ? "s" : ""} référence
                          {preview.references - 3 > 1 ? "s" : ""}
                        </div>
                      )}
                    </>
                  ) : (
                    [0, 1, 2].map((i) => (
                      <div key={i} className="flex items-center justify-between text-xs">
                        <span className="text-white/30">{PLACEHOLDER}</span>
                        <span className="text-white/30 font-mono">{PLACEHOLDER}</span>
                      </div>
                    ))
                  )}
                </div>

                <div className="border-t border-white/10 pt-4 flex flex-wrap gap-3">
                  <div className="flex items-center gap-1.5 text-[10px] text-white/40">
                    <BadgeCheck className="w-3 h-3" aria-hidden="true" />
                    <span>Horodatage de génération</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] text-white/40">
                    <BookOpen className="w-3 h-3" aria-hidden="true" />
                    <span>Base de calcul par ligne</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] text-white/40">
                    <Database className="w-3 h-3" aria-hidden="true" />
                    <span>Ventes comparables</span>
                  </div>
                </div>
              </div>
            </div>

            {cellarEmpty && !cellar.error && (
              <EmptyState
                compact
                icon={Wine}
                title="Votre cave est vide"
                description="Le rapport valorise les bouteilles de votre cave : ajoutez-en au moins une pour pouvoir le générer."
                action={{ label: "Ajouter des bouteilles", href: "/dashboard/cave" }}
                className="mb-6"
              />
            )}

            {/* Contenu du rapport */}
            <div className="bg-wine/5 rounded-xl p-4 border border-wine/10 mb-4">
              <h4 className="text-xs font-medium text-wine mb-3">Contenu du rapport</h4>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {reportContents.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-xs text-charcoal/70">
                    <Check className="w-3 h-3 text-wine shrink-0 mt-0.5" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            {/* Seuil expert */}
            <div className="bg-surface-bg rounded-xl p-4 border border-surface-border mb-6">
              <h4 className="flex items-center gap-2 text-xs font-medium text-charcoal mb-2">
                <UserCheck className="w-3.5 h-3.5 text-wine" aria-hidden="true" />
                Revue par un expert au-delà d&apos;un seuil
              </h4>
              <p className="text-xs text-charcoal/70 leading-relaxed">
                Lorsque la valorisation de marché totale dépasse le seuil de revue
                {knownThreshold !== null ? <> ({formatEur(knownThreshold)})</> : null}, le rapport passe au statut
                « En attente d&apos;expert ». Un expert accrédité le certifie ou le rejette ; sa décision est scellée
                côté serveur, et toute modification ultérieure du rapport invalide ce sceau. En dessous du seuil, le
                rapport est publié au statut « Automatique ».
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <p className="text-xs text-slate">
                Le rapport reprend l&apos;ensemble de votre cave au moment de la génération.
              </p>
              <Button
                type="button"
                onClick={() => void handleGenerate()}
                disabled={generating || cellarPending || bottles.length === 0}
                aria-busy={generating}
                className="bg-wine hover:bg-wine-hover text-white font-semibold px-6 shadow-lg shadow-wine/20 w-full sm:w-auto"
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

          {/* Historique */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-charcoal">Historique des rapports</h3>
              <Badge variant="outline" className="bg-surface-bg text-slate border-surface-border text-xs">
                {reports.data ? `${history.length} rapport${history.length > 1 ? "s" : ""}` : PLACEHOLDER}
              </Badge>
            </div>

            {reports.error && <DataNotice kind="error" onRetry={() => void reports.refresh()} className="mb-4" />}

            {reports.loading && !reports.data ? (
              <p className="py-10 text-center text-sm text-slate">
                <Loader2 className="w-5 h-5 mx-auto mb-2 animate-spin text-surface-border" aria-hidden="true" />
                Chargement de l&apos;historique…
              </p>
            ) : history.length === 0 ? (
              !reports.error && (
                <EmptyState
                  icon={FileText}
                  title="Aucun rapport généré"
                  description="Vos rapports de valorisation apparaîtront ici, avec leur statut de revue expert."
                />
              )
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <caption className="sr-only">Historique des rapports de valorisation</caption>
                  <thead>
                    <tr className="border-b border-surface-border">
                      <th scope="col" className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">Référence</th>
                      <th scope="col" className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">Date</th>
                      <th scope="col" className="text-right p-3 text-xs text-slate font-medium uppercase tracking-wider">Bouteilles</th>
                      <th scope="col" className="text-right p-3 text-xs text-slate font-medium uppercase tracking-wider">Valeur</th>
                      <th scope="col" className="text-center p-3 text-xs text-slate font-medium uppercase tracking-wider">Statut</th>
                      <th scope="col" className="text-center p-3 text-xs text-slate font-medium uppercase tracking-wider">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-border">
                    {history.map((report) => {
                      const reference = reportReference(report.id);
                      return (
                        <tr key={report.id} className="hover:bg-surface-bg/50 transition-colors">
                          <th scope="row" className="p-3 text-left text-xs font-mono font-normal text-slate">
                            {reference}
                          </th>
                          <td className="p-3 text-sm text-slate">{formatDate(report.createdAt)}</td>
                          <td className="p-3 text-sm text-right text-charcoal">{formatNumber(bottleCount(report))}</td>
                          <td className="p-3 text-sm text-right font-mono font-medium text-charcoal">
                            {formatEur(report.totalMarketValue)}
                          </td>
                          <td className="p-3 text-center">
                            <StatusBadge status={report.status} />
                          </td>
                          <td className="p-3">
                            <div className="flex items-center justify-center gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => void openDetail(report)}
                                className="text-wine hover:text-wine-hover hover:bg-wine/5 text-xs"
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
                                className="text-slate hover:text-wine hover:bg-wine/5"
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
