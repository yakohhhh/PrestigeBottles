import Link from "next/link";
import type { ComponentType, ReactNode } from "react";
import { AlertCircle, Database, Hourglass, RefreshCw, SearchX } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/**
 * Gabarits d'état vide : la mise en page reste en place (cartes, graphiques
 * avec valeurs « — ») et un message explique pourquoi les données manquent,
 * avec une action quand il y en a une.
 */

type IconType = ComponentType<{ className?: string }>;

export interface TemplateAction {
  label: string;
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
}

function ActionButton({ action, secondary = false }: { action: TemplateAction; secondary?: boolean }) {
  const className = secondary
    ? "inline-flex h-10 items-center justify-center rounded-md border border-line bg-transparent px-4 text-[13px] font-medium text-ink transition-colors duration-300 hover:border-ink disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine"
    : "inline-flex h-10 items-center justify-center rounded-md bg-wine px-4 text-[13px] font-medium text-paper-hi transition-colors duration-300 hover:bg-wine-hover disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine";
  if (action.href) {
    return (
      <Link href={action.href} className={className}>
        {action.label}
      </Link>
    );
  }
  return (
    <button type="button" onClick={action.onClick} disabled={action.disabled} className={className}>
      {action.label}
    </button>
  );
}

/** Message centré dans une carte vide (tableau, liste, graphique). */
export function EmptyState({
  icon: Icon = SearchX,
  title,
  description,
  action,
  className,
  compact = false,
}: {
  icon?: IconType;
  title: string;
  description?: ReactNode;
  action?: TemplateAction;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center",
        compact ? "gap-2.5 py-8" : "gap-3 py-14",
        className,
      )}
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-paper">
        <Icon className="h-[18px] w-[18px] text-slate" aria-hidden="true" />
      </div>
      <p className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{title}</p>
      {description && <p className="max-w-sm text-[13px] leading-relaxed text-slate">{description}</p>}
      {action && (
        <div className="mt-2">
          <ActionButton action={action} />
        </div>
      )}
    </div>
  );
}

export type DataNoticeKind = "database" | "sync" | "insufficient" | "error";

const NOTICES: Record<DataNoticeKind, { icon: IconType; className: string }> = {
  database: { icon: Database, className: "border-line bg-card before:bg-gold" },
  sync: { icon: Hourglass, className: "border-line bg-card before:bg-gold" },
  insufficient: { icon: SearchX, className: "border-line bg-card before:bg-status-stable" },
  error: { icon: AlertCircle, className: "border-status-sell/25 bg-status-sell/10 before:bg-status-sell" },
};

/** Bandeau explicatif en tête de page ou de carte. */
export function DataNotice({
  kind,
  title,
  description,
  action,
  secondaryAction,
  onRetry,
  className,
}: {
  kind: DataNoticeKind;
  title?: string;
  description?: ReactNode;
  action?: TemplateAction;
  /** Second choix, présenté en retrait (ex. « Ce n'est pas ce vin »). */
  secondaryAction?: TemplateAction;
  onRetry?: () => void;
  className?: string;
}) {
  const notice = NOTICES[kind];
  const t = useTranslations("notice");
  const Icon = notice.icon;
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      className={cn(
        "relative flex flex-col gap-3 overflow-hidden rounded-md border py-3.5 pl-5 pr-4 before:absolute before:inset-y-0 before:left-0 before:w-0.5 sm:flex-row sm:items-start",
        notice.className,
        className,
      )}
    >
      <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", kind === "error" ? "text-status-sell" : "text-gold-ink")} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className={cn("text-sm font-medium", kind === "error" ? "text-status-sell" : "text-ink")}>
          {title ?? t(`${kind}Title`)}
        </p>
        <p className={cn("mt-0.5 text-[13px] leading-relaxed", kind === "error" ? "text-ink/80" : "text-slate")}>
          {description ?? t(`${kind}Description`)}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {action && <ActionButton action={action} />}
        {secondaryAction && <ActionButton action={secondaryAction} secondary />}
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line bg-card px-3 text-[13px] font-medium text-ink transition-colors duration-300 hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            {t("retry")}
          </button>
        )}
      </div>
    </div>
  );
}

/** Zone de graphique sans données : même hauteur, grille discrète, message. */
export function ChartPlaceholder({
  height = 280,
  title,
  description,
  action,
}: {
  height?: number;
  title: string;
  description?: ReactNode;
  action?: TemplateAction;
}) {
  return (
    <div
      className="relative flex items-center justify-center overflow-hidden rounded-md border border-dashed border-line bg-paper/60"
      style={{ height }}
    >
      <div aria-hidden="true" className="absolute inset-x-6 inset-y-8 flex flex-col justify-between">
        {[0, 1, 2, 3].map((line) => (
          <div key={line} className="border-t border-dashed border-line/80" />
        ))}
      </div>
      <EmptyState title={title} description={description} action={action} compact className="relative bg-transparent px-6" />
    </div>
  );
}
