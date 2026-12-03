"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import { toast } from "sonner";
import { AlertCircle, Database, ExternalLink, FileUp, History, Loader2, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { RealtimeIndicator } from "@/components/realtime/realtime-indicator";
import { DataNotice, EmptyState } from "@/components/dashboard/template-state";
import { SourceAttribution } from "@/components/source-attribution";
import {
  PLACEHOLDER,
  formatDateTime,
  formatNumber,
  formatRelativeTime,
} from "@/components/dashboard/format";
import { useMarketOverview, useMarketSourceDetails, useSyncRuns } from "@/lib/realtime";
import {
  ApiError,
  importMarketData,
  triggerMarketSync,
  type ImportResult,
  type MarketSourceStatus,
  type PipelineStepSummary,
  type SyncRunSummary,
  type SyncStatus,
} from "@/lib/api";

// ─── Libellés ────────────────────────────────────────────────────────────────

const SOURCE_KIND_LABELS: Record<string, string> = {
  maison_encheres: "Maison de ventes",
  bourse: "Bourse",
  agregateur_prix: "Agrégateur de prix",
  marketplace: "Marketplace",
  referentiel: "Référentiel",
  notes_critiques: "Notes de critiques",
  change: "Taux de change",
  interne: "Interne",
};

const SOURCE_ACCESS_LABELS: Record<string, string> = {
  cle_api: "Clé API",
  oauth: "OAuth",
  licence: "Licence",
  public: "Accès public",
  import: "Import de fichier",
};

const SYNC_STATUS: Record<SyncStatus, { label: string; className: string }> = {
  succes: { label: "Succès", className: "bg-green-50 text-green-700 border-green-200" },
  partiel: { label: "Partiel", className: "bg-gold/10 text-gold-muted border-gold/20" },
  echec: { label: "Échec", className: "bg-red-50 text-red-600 border-red-200" },
  en_cours: { label: "En cours", className: "bg-blue-50 text-blue-700 border-blue-200" },
  ignore: { label: "Ignoré", className: "bg-surface-bg text-slate border-surface-border" },
};

/**
 * Sources consultées à la demande (miroir de `ON_DEMAND_SOURCE_IDS`,
 * backend/src/market-data/registry.ts) : jamais synchronisées. grapeminds
 * l'impose dans ses conditions (pas de stockage ni de collecte en masse).
 */
const ON_DEMAND_SOURCES = new Set(["open-food-facts", "grapeminds"]);

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const MAX_ERROR_ROWS = 200;
const TEMPLATE_PATH = "docs/templates/market-observations.csv";

const thClass = "p-3 text-xs font-medium uppercase tracking-wider text-slate";

// ─── Utilitaires ─────────────────────────────────────────────────────────────

function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

function errorMessage(error: unknown): string {
  if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
    return "Accès réservé aux administrateurs.";
  }
  if (error instanceof Error && error.message) return error.message;
  return "Une erreur inattendue est survenue.";
}

function isForbidden(error: Error | null): boolean {
  return error instanceof ApiError && (error.status === 401 || error.status === 403);
}

function inferFormat(fileName: string): "csv" | "json" | null {
  const extension = fileName.toLowerCase().split(".").pop();
  return extension === "csv" || extension === "json" ? extension : null;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Ko`;
  return `${(bytes / (1024 * 1024)).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`;
}

function runCounts(run: Pick<SyncRunSummary, "itemsInserted" | "itemsUpdated" | "itemsRejected">): string {
  return `${formatNumber(run.itemsInserted)} ajoutée(s), ${formatNumber(run.itemsUpdated)} mise(s) à jour, ${formatNumber(
    run.itemsRejected,
  )} rejetée(s)`;
}

function StatusBadge({ status }: { status: SyncStatus | null }) {
  if (!status) return <span className="text-xs text-slate">{PLACEHOLDER}</span>;
  const config = SYNC_STATUS[status];
  return <Badge className={cn("text-xs", config.className)}>{config.label}</Badge>;
}

const STEP_LABELS: Record<PipelineStepSummary["name"], string> = {
  import: "Import",
  nettoyage: "Nettoyage",
  normalisation: "Normalisation",
  rapprochement: "Rapprochement",
  dedoublonnage: "Dédoublonnage",
  stockage: "Stockage",
  journalisation: "Journalisation",
};

function formatMs(ms: number): string {
  return `${ms.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} ms`;
}

/** Journal par étape d'un passage : entrée → sortie, refus, durée (docs/pipeline-donnees.md). */
function PipelineSteps({ steps }: { steps: PipelineStepSummary[] }) {
  const total = steps.reduce((sum, step) => sum + step.durationMs, 0);
  return (
    <ol className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate" aria-label="Journal par étape">
      {steps.map((step) => {
        const rejected = Object.values(step.rejected).reduce((sum, count) => sum + count, 0);
        const reasons = Object.entries(step.rejected)
          .map(([reason, count]) => `${count} × ${reason}`)
          .join(", ");
        return (
          <li key={step.name} title={reasons || undefined}>
            <span className="font-medium text-charcoal">{STEP_LABELS[step.name] ?? step.name}</span>{" "}
            <span className="font-mono">
              {formatNumber(step.inCount)} → {formatNumber(step.outCount)}
            </span>
            {rejected > 0 && <span className="text-red-600"> (−{formatNumber(rejected)})</span>}
            {step.details?.fiches_referentiel ? (
              // Connecteur de référentiel (LWIN, #264) : vins appariés au référentiel, créés, complétés.
              <span>
                {" "}
                · {formatNumber(step.details.vins_apparies ?? 0)} vin(s) apparié(s), {formatNumber(step.details.vins_crees ?? 0)} créé(s),{" "}
                {formatNumber(step.details.vins_completes ?? 0)} complété(s)
              </span>
            ) : null}
            <span className="text-slate/80"> · {formatMs(step.durationMs)}</span>
          </li>
        );
      })}
      <li className="font-medium text-charcoal">Total {formatMs(total)}</li>
    </ol>
  );
}

function RejectionReasons({ reasons }: { reasons: Record<string, number> }) {
  const entries = Object.entries(reasons);
  if (entries.length === 0) return null;
  return (
    <ul className="mt-1 space-y-0.5 text-xs text-slate">
      {entries.map(([reason, count]) => (
        <li key={reason}>
          <span className="font-mono">{formatNumber(count)}</span> × {reason}
        </li>
      ))}
    </ul>
  );
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function AdminSourcesPage() {
  const now = useNow();
  const overview = useMarketOverview();
  // Détail des erreurs réservé à l'admin (#253) ; la liste publique ne garde qu'un libellé.
  const sourcesQuery = useMarketSourceDetails();
  const runsQuery = useSyncRuns();

  const sources = useMemo(
    () => sourcesQuery.data ?? overview.data?.sources ?? [],
    [sourcesQuery.data, overview.data],
  );
  const sourceNames = useMemo(() => new Map(sources.map((source) => [source.id, source.name])), [sources]);
  // Sans Supabase, le serveur synchronise et importe en mémoire (`storage: "memoire"`).
  const inMemory = overview.data?.storage === "memoire";
  const notConfigured = overview.data?.databaseConfigured === false && !inMemory;
  const forbidden = isForbidden(runsQuery.error) || isForbidden(sourcesQuery.error);

  const [pending, setPending] = useState<Record<string, boolean>>({});
  const syncingAll = Boolean(pending.__all__);
  const syncableCount = sources.filter((source) => source.configured && source.enabled && !ON_DEMAND_SOURCES.has(source.id)).length;

  async function runSync(source?: MarketSourceStatus) {
    const key = source?.id ?? "__all__";
    setPending((current) => ({ ...current, [key]: true }));
    try {
      const runs = await triggerMarketSync(source?.id);
      if (runs.length === 0) {
        toast.info(source ? `${source.name} : rien à synchroniser.` : "Aucune source à synchroniser.");
      } else {
        const failed = runs.filter((run) => run.status === "echec");
        const totals = runs.reduce(
          (sum, run) => ({
            itemsInserted: sum.itemsInserted + run.itemsInserted,
            itemsUpdated: sum.itemsUpdated + run.itemsUpdated,
            itemsRejected: sum.itemsRejected + run.itemsRejected,
          }),
          { itemsInserted: 0, itemsUpdated: 0, itemsRejected: 0 },
        );
        const title = source
          ? `${source.name} : synchronisation ${SYNC_STATUS[runs[0].status].label.toLowerCase()}`
          : `Synchronisation de ${runs.length} source(s) terminée`;
        const description = [
          runCounts(totals),
          ...failed.map((run) => `${sourceNames.get(run.sourceId) ?? run.sourceId} : ${run.error ?? "échec"}`),
        ].join(" · ");
        if (failed.length === runs.length) toast.error(title, { description });
        else if (failed.length > 0 || runs.some((run) => run.status === "partiel")) toast.warning(title, { description });
        else toast.success(title, { description });
      }
      void runsQuery.refresh();
      void sourcesQuery.refresh();
    } catch (error) {
      toast.error(source ? `${source.name} : synchronisation impossible` : "Synchronisation impossible", {
        description: errorMessage(error),
      });
    } finally {
      setPending((current) => {
        const next = { ...current };
        delete next[key];
        return next;
      });
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-4">
      {/* En-tête */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="mb-1 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold text-charcoal">Sources de données</h1>
            <RealtimeIndicator status={sourcesQuery.status} updatedAt={sourcesQuery.updatedAt} />
          </div>
          <p className="text-sm text-slate">
            État des connecteurs de marché, synchronisations et imports de fichiers
            {sources.length > 0
              ? ` · ${syncableCount} source${syncableCount > 1 ? "s" : ""} active${syncableCount > 1 ? "s" : ""} sur ${sources.length}`
              : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void runSync()}
          disabled={syncingAll || syncableCount === 0 || notConfigured || forbidden}
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-wine px-5 text-sm font-medium text-white transition-colors hover:bg-wine-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine disabled:cursor-not-allowed disabled:opacity-50"
        >
          {syncingAll ? (
            <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
          )}
          {syncingAll ? "Synchronisation…" : "Tout synchroniser"}
        </button>
      </div>

      {forbidden && (
        <DataNotice
          kind="error"
          title="Accès réservé aux administrateurs"
          description="Votre session ne dispose pas des droits d'administration. Reconnectez-vous avec un compte administrateur."
        />
      )}
      {notConfigured && <DataNotice kind="database" />}
      {inMemory && (
        <DataNotice
          kind="database"
          title="Données en mémoire (Supabase non configuré) : perdues au redémarrage"
          description="Synchronisations et imports s'exécutent en mémoire du serveur : configurez Supabase pour les conserver."
        />
      )}
      {sourcesQuery.error && !forbidden && sources.length === 0 && (
        <DataNotice kind="error" description={sourcesQuery.error.message} onRetry={() => void sourcesQuery.refresh()} />
      )}

      {/* Sources */}
      <section aria-labelledby="sources-title">
        <h2 id="sources-title" className="mb-3 text-sm font-semibold text-charcoal">
          Connecteurs
        </h2>
        {sources.length > 0 ? (
          <ul className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {sources.map((source) => (
              <SourceItem
                key={source.id}
                source={source}
                now={now}
                pending={Boolean(pending[source.id]) || syncingAll}
                disabled={notConfigured || forbidden}
                onSync={() => void runSync(source)}
              />
            ))}
          </ul>
        ) : (
          <Card className="gap-0 border-surface-border bg-white p-6">
            <EmptyState
              icon={Database}
              title={sourcesQuery.loading ? "Chargement des sources…" : "Aucune source déclarée"}
              description={
                sourcesQuery.loading ? undefined : "Les connecteurs sont déclarés côté serveur (registre des sources de marché)."
              }
            />
          </Card>
        )}
      </section>

      {/* Passages de synchronisation */}
      <SyncRunsCard
        runs={runsQuery.data ?? []}
        loading={runsQuery.loading}
        error={runsQuery.error}
        forbidden={forbidden}
        onRetry={() => void runsQuery.refresh()}
        sourceNames={sourceNames}
      />

      {/* Import */}
      <ImportCard
        sources={sources}
        disabled={notConfigured || forbidden}
        onImported={() => {
          void runsQuery.refresh();
          void sourcesQuery.refresh();
        }}
      />
    </div>
  );
}

// ─── Source ──────────────────────────────────────────────────────────────────

function SourceItem({
  source,
  now,
  pending,
  disabled,
  onSync,
}: {
  source: MarketSourceStatus;
  now: number;
  pending: boolean;
  disabled: boolean;
  onSync: () => void;
}) {
  const onDemand = ON_DEMAND_SOURCES.has(source.id);
  const canSync = source.configured && source.enabled && !disabled && !onDemand;
  const disabledReason = onDemand
    ? "Consultation à la demande uniquement : cette source ne se synchronise pas."
    : !source.configured
      ? "Identifiants manquants : configurez les variables d'environnement."
      : !source.enabled
        ? "Source désactivée."
        : disabled
          ? "Synchronisation indisponible."
          : undefined;

  return (
    <li className="flex flex-col gap-4 rounded-xl border border-surface-border bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-charcoal">{source.name}</h3>
            <Badge
              className={cn(
                "text-xs",
                source.configured
                  ? "border-green-200 bg-green-50 text-green-700"
                  : "border-gold/20 bg-gold/10 text-gold-muted",
              )}
            >
              {source.configured ? "Configurée" : "Non configurée"}
            </Badge>
            <Badge
              className={cn(
                "text-xs",
                source.enabled ? "border-wine/15 bg-wine/5 text-wine" : "border-surface-border bg-surface-bg text-slate",
              )}
            >
              {source.enabled ? "Activée" : "Désactivée"}
            </Badge>
          </div>
          <p className="mt-1 text-xs text-slate">
            {SOURCE_KIND_LABELS[source.kind] ?? source.kind} · {SOURCE_ACCESS_LABELS[source.access] ?? source.access}
            <span className="font-mono"> · {source.id}</span>
          </p>
          {source.homepage && (
            <a
              href={source.homepage}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-flex items-center gap-1 text-xs text-wine hover:underline"
            >
              {source.homepage.replace(/^https?:\/\//, "").replace(/\/$/, "")}
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
              <span className="sr-only">(nouvel onglet)</span>
            </a>
          )}
        </div>
        <button
          type="button"
          onClick={onSync}
          disabled={!canSync || pending}
          title={disabledReason}
          aria-describedby={disabledReason ? `sync-reason-${source.id}` : undefined}
          className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-surface-border bg-white px-4 text-xs font-medium text-charcoal transition-colors hover:border-wine/30 hover:text-wine focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pending ? (
            <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {pending ? "Synchronisation…" : "Synchroniser"}
          <span className="sr-only"> {source.name}</span>
        </button>
        {disabledReason && (
          <span id={`sync-reason-${source.id}`} className="sr-only">
            {disabledReason}
          </span>
        )}
      </div>

      {!source.configured && source.requiredEnv.length > 0 && (
        <div className="rounded-lg border border-gold/30 bg-gold/5 px-3 py-2 text-xs text-charcoal">
          <p className="font-medium">Variables d&apos;environnement à définir côté serveur :</p>
          <ul className="mt-1 flex flex-wrap gap-1.5">
            {source.requiredEnv.map((name) => (
              <li key={name}>
                <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] text-wine">{name}</code>
              </li>
            ))}
          </ul>
        </div>
      )}

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-3">
        <div>
          <dt className="text-slate">Dernière synchronisation</dt>
          <dd className="mt-0.5 font-medium text-charcoal">
            {source.lastSyncAt ? (
              <time dateTime={source.lastSyncAt} title={formatDateTime(source.lastSyncAt)}>
                {formatRelativeTime(source.lastSyncAt, now)}
              </time>
            ) : (
              "Jamais"
            )}
          </dd>
        </div>
        <div>
          <dt className="text-slate">Dernier statut</dt>
          <dd className="mt-0.5">
            <StatusBadge status={source.lastStatus} />
          </dd>
        </div>
        <div>
          <dt className="text-slate">Observations</dt>
          <dd className="mt-0.5 font-mono font-medium text-charcoal">{formatNumber(source.observationsCount)}</dd>
        </div>
      </dl>

      {source.lastError && (
        <details className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <summary className="cursor-pointer truncate font-medium">
            <AlertCircle className="mr-1 inline h-3.5 w-3.5 align-text-bottom" aria-hidden="true" />
            Dernière erreur : {source.lastError}
          </summary>
          <p className="mt-2 whitespace-pre-wrap break-words font-mono text-[11px]">{source.lastError}</p>
        </details>
      )}

      {source.licenseNote && <p className="text-xs leading-relaxed text-slate">{source.licenseNote}</p>}
      {source.attribution && <SourceAttribution attribution={source.attribution} />}
    </li>
  );
}

// ─── Passages de synchronisation ─────────────────────────────────────────────

function SyncRunsCard({
  runs,
  loading,
  error,
  forbidden,
  onRetry,
  sourceNames,
}: {
  runs: SyncRunSummary[];
  loading: boolean;
  error: Error | null;
  forbidden: boolean;
  onRetry: () => void;
  sourceNames: Map<string, string>;
}) {
  return (
    <Card className="gap-0 border-surface-border bg-white p-6">
      <div className="mb-4 flex items-center gap-2">
        <History className="h-4 w-4 text-wine" aria-hidden="true" />
        <h2 className="text-sm font-semibold text-charcoal">Passages récents</h2>
      </div>
      {error && !forbidden && runs.length === 0 && (
        <DataNotice kind="error" className="mb-4" description={error.message} onRetry={onRetry} />
      )}
      {runs.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full">
            <caption className="sr-only">Derniers passages de synchronisation, toutes sources</caption>
            <thead>
              <tr className="border-b border-surface-border">
                <th scope="col" className={cn(thClass, "text-left")}>Source</th>
                <th scope="col" className={cn(thClass, "text-left")}>Statut</th>
                <th scope="col" className={cn(thClass, "text-left")}>Début</th>
                <th scope="col" className={cn(thClass, "text-left")}>Fin</th>
                <th scope="col" className={cn(thClass, "text-right")}>Reçues</th>
                <th scope="col" className={cn(thClass, "text-right")}>Ajoutées</th>
                <th scope="col" className={cn(thClass, "text-right")}>Mises à jour</th>
                <th scope="col" className={cn(thClass, "text-right")}>Rejetées</th>
                <th scope="col" className={cn(thClass, "text-left")}>Erreur</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border">
              {runs.map((run, index) => (
                <React.Fragment key={run.id ?? `${run.sourceId}-${run.startedAt}-${index}`}>
                <tr className={cn("align-top", run.steps?.length ? "border-b-0" : undefined)}>
                  <th scope="row" className="p-3 text-left text-sm font-medium text-charcoal">
                    {sourceNames.get(run.sourceId) ?? run.sourceId}
                  </th>
                  <td className="p-3">
                    <StatusBadge status={run.status} />
                  </td>
                  <td className="whitespace-nowrap p-3 text-xs text-slate">
                    <time dateTime={run.startedAt}>{formatDateTime(run.startedAt)}</time>
                  </td>
                  <td className="whitespace-nowrap p-3 text-xs text-slate">
                    {run.finishedAt ? <time dateTime={run.finishedAt}>{formatDateTime(run.finishedAt)}</time> : PLACEHOLDER}
                  </td>
                  <td className="p-3 text-right font-mono text-sm text-charcoal">{formatNumber(run.itemsFetched)}</td>
                  <td className="p-3 text-right font-mono text-sm text-charcoal">{formatNumber(run.itemsInserted)}</td>
                  <td className="p-3 text-right font-mono text-sm text-charcoal">{formatNumber(run.itemsUpdated)}</td>
                  <td className="p-3 text-right font-mono text-sm text-charcoal">
                    {formatNumber(run.itemsRejected)}
                    <div className="text-left">
                      <RejectionReasons reasons={run.rejectionReasons} />
                    </div>
                  </td>
                  <td className="max-w-xs p-3 text-xs text-red-600">
                    {run.error ? (
                      <details>
                        <summary className="cursor-pointer truncate">{run.error}</summary>
                        <p className="mt-1 whitespace-pre-wrap break-words font-mono text-[11px]">{run.error}</p>
                      </details>
                    ) : (
                      <span className="text-slate">{PLACEHOLDER}</span>
                    )}
                  </td>
                </tr>
                {run.steps?.length ? (
                  <tr>
                    <td colSpan={9} className="px-3 pb-3 pt-0">
                      <PipelineSteps steps={run.steps} />
                    </td>
                  </tr>
                ) : null}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          compact
          icon={History}
          title={
            forbidden ? "Accès réservé aux administrateurs" : loading ? "Chargement des passages…" : "Aucune synchronisation"
          }
          description={
            forbidden || loading
              ? undefined
              : "Lancez une synchronisation ou importez un fichier : chaque passage est journalisé ici."
          }
        />
      )}
    </Card>
  );
}

// ─── Import de fichier ───────────────────────────────────────────────────────

function ImportCard({
  sources,
  disabled,
  onImported,
}: {
  sources: MarketSourceStatus[];
  disabled: boolean;
  onImported: () => void;
}) {
  const formId = useId();
  const importSources = useMemo(() => {
    const byImport = sources.filter((source) => source.access === "import");
    return byImport.length > 0 ? byImport : sources;
  }, [sources]);

  const [selectedSource, setSelectedSource] = useState("");
  const sourceId = importSources.some((source) => source.id === selectedSource)
    ? selectedSource
    : importSources[0]?.id ?? "";
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  function onFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const next = event.target.files?.[0] ?? null;
    setResult(null);
    setSubmitError(null);
    if (!next) {
      setFile(null);
      setFileError(null);
      return;
    }
    if (!inferFormat(next.name)) {
      setFile(null);
      setFileError("Format non pris en charge : choisissez un fichier .csv ou .json.");
      return;
    }
    if (next.size > MAX_IMPORT_BYTES) {
      setFile(null);
      setFileError(`Fichier trop volumineux (${formatBytes(next.size)}) : 5 Mo maximum.`);
      return;
    }
    setFile(next);
    setFileError(null);
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || !sourceId) return;
    const format = inferFormat(file.name);
    if (!format) return;
    setSubmitting(true);
    setSubmitError(null);
    setResult(null);
    try {
      const content = await file.text();
      const imported = await importMarketData({ sourceId, format, content });
      setResult(imported);
      const description = runCounts(imported);
      if (imported.status === "echec") toast.error("Import en échec", { description: imported.error ?? description });
      else if (imported.errors.length > 0 || imported.status === "partiel")
        toast.warning("Import partiel", { description });
      else toast.success("Import terminé", { description });
      onImported();
    } catch (error) {
      const message = errorMessage(error);
      setSubmitError(message);
      toast.error("Import impossible", { description: message });
    } finally {
      setSubmitting(false);
    }
  }

  const shownErrors = result ? result.errors.slice(0, MAX_ERROR_ROWS) : [];

  return (
    <Card className="gap-0 border-surface-border bg-white p-6">
      <div className="mb-4 flex items-center gap-2">
        <FileUp className="h-4 w-4 text-wine" aria-hidden="true" />
        <h2 className="text-sm font-semibold text-charcoal">Importer un fichier d&apos;observations</h2>
      </div>
      <p className="mb-4 text-xs leading-relaxed text-slate">
        Fichier CSV avec les en-têtes du gabarit <code className="font-mono text-wine">{TEMPLATE_PATH}</code> (dans la
        documentation du dépôt), ou tableau JSON de lignes au même format. 5 Mo maximum. Colonnes obligatoires :{" "}
        <code className="font-mono">wine_name</code>, <code className="font-mono">vintage</code>,{" "}
        <code className="font-mono">kind</code>, <code className="font-mono">price</code>,{" "}
        <code className="font-mono">observed_at</code> et <code className="font-mono">license</code> (référence du droit
        d&apos;usage).
      </p>

      <form onSubmit={onSubmit} className="flex flex-col gap-4 lg:flex-row lg:items-end">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${formId}-source`} className="text-xs font-medium text-charcoal">
            Source
          </label>
          <select
            id={`${formId}-source`}
            value={sourceId}
            onChange={(event) => setSelectedSource(event.target.value)}
            disabled={importSources.length === 0 || submitting}
            className="min-h-10 rounded-lg border border-surface-border bg-white px-3 text-sm text-charcoal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine disabled:opacity-50"
          >
            {importSources.length === 0 && <option value="">Aucune source disponible</option>}
            {importSources.map((source) => (
              <option key={source.id} value={source.id}>
                {source.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-1 flex-col gap-1.5">
          <label htmlFor={`${formId}-file`} className="text-xs font-medium text-charcoal">
            Fichier (.csv ou .json)
          </label>
          <input
            id={`${formId}-file`}
            type="file"
            accept=".csv,.json,text/csv,application/json"
            onChange={onFileChange}
            disabled={submitting}
            aria-invalid={fileError ? true : undefined}
            aria-describedby={fileError ? `${formId}-file-error` : `${formId}-help`}
            className="min-h-10 rounded-lg border border-surface-border bg-white px-3 py-2 text-sm text-charcoal file:mr-3 file:rounded-full file:border-0 file:bg-wine/5 file:px-3 file:py-1 file:text-xs file:font-medium file:text-wine"
          />
        </div>
        <button
          type="submit"
          disabled={!file || !sourceId || submitting || disabled}
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-wine px-5 text-sm font-medium text-white transition-colors hover:bg-wine-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? (
            <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
          ) : (
            <FileUp className="h-4 w-4" aria-hidden="true" />
          )}
          {submitting ? "Import en cours…" : "Importer"}
        </button>
      </form>
      <p id={`${formId}-help`} className="mt-2 text-xs text-slate">
        {file
          ? `${file.name} · ${formatBytes(file.size)} · format ${inferFormat(file.name)?.toUpperCase()}`
          : "Le format est déduit de l'extension du fichier."}
      </p>
      {fileError && (
        <p id={`${formId}-file-error`} role="alert" className="mt-2 text-xs font-medium text-red-600">
          {fileError}
        </p>
      )}
      {submitError && <DataNotice kind="error" className="mt-4" title="Import impossible" description={submitError} />}

      {result && (
        <div className="mt-6 space-y-4" role="status" aria-live="polite">
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge status={result.status} />
            <p className="text-sm text-charcoal">
              {formatNumber(result.itemsFetched)} ligne(s) lue(s) · {runCounts(result)}
            </p>
          </div>
          {result.error && <p className="text-xs text-red-600">{result.error}</p>}
          <RejectionReasons reasons={result.rejectionReasons} />

          {result.errors.length > 0 && (
            <div>
              <h3 className="mb-2 text-xs font-medium uppercase tracking-wider text-slate">
                Lignes refusées ({formatNumber(result.errors.length)})
              </h3>
              <div className="max-h-96 overflow-auto rounded-lg border border-surface-border">
                <table className="w-full">
                  <caption className="sr-only">Lignes refusées lors de l&apos;import</caption>
                  <thead className="sticky top-0 bg-white">
                    <tr className="border-b border-surface-border">
                      <th scope="col" className={cn(thClass, "w-24 text-right")}>Ligne</th>
                      <th scope="col" className={cn(thClass, "text-left")}>Motif</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-border">
                    {shownErrors.map((error, index) => (
                      <tr key={`${error.line}-${index}`}>
                        <th scope="row" className="p-3 text-right font-mono text-sm font-normal text-charcoal">
                          {error.line}
                        </th>
                        <td className="p-3 text-sm text-red-600">{error.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {result.errors.length > MAX_ERROR_ROWS && (
                <p className="mt-2 text-xs text-slate">
                  {formatNumber(MAX_ERROR_ROWS)} premières lignes affichées sur {formatNumber(result.errors.length)}.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
