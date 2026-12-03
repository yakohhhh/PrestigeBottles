import { ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SourceAttribution as SourceAttributionData } from "@/lib/api";

/**
 * Mention d'attribution exigée par la licence d'une source de données
 * (LWIN, CC BY 4.0 : #274), affichée là où ses données sont montrées. Le
 * texte vient du registre des sources ; il n'est jamais réécrit ici.
 */
export function SourceAttribution({
  attribution,
  className,
}: {
  attribution: SourceAttributionData;
  className?: string;
}) {
  return (
    <p className={cn("text-xs leading-relaxed text-slate", className)}>
      {attribution.text}
      <span aria-hidden="true"> · </span>
      <span className="inline-flex flex-wrap gap-x-3">
        <a
          href={attribution.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-6 items-center gap-1 font-medium text-wine underline-offset-2 hover:underline"
        >
          Source
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
          <span className="sr-only">(nouvel onglet)</span>
        </a>
        <a
          href={attribution.licenseUrl}
          target="_blank"
          rel="noopener noreferrer license"
          className="inline-flex min-h-6 items-center gap-1 font-medium text-wine underline-offset-2 hover:underline"
        >
          Licence
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
          <span className="sr-only">(nouvel onglet)</span>
        </a>
      </span>
    </p>
  );
}
