import { ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SourceAttribution as SourceAttributionData } from "@/lib/api";

/**
 * Mention d'attribution exigée par la licence d'une source de données
 * (LWIN, CC BY 4.0 : #274), affichée là où ses données sont montrées. Le
 * texte vient du registre des sources ; il n'est jamais réécrit ici.
 */
// Langue passée par l'écran (#203), pas lue du cookie : les pages restées en français l'affichent en français.
const LABELS = {
  fr: { source: "Source", licence: "Licence", newTab: "(nouvel onglet)" },
  es: { source: "Fuente", licence: "Licencia", newTab: "(nueva pestaña)" },
} as const;

export function SourceAttribution({
  attribution,
  className,
  lang = "fr",
}: {
  attribution: SourceAttributionData;
  className?: string;
  lang?: keyof typeof LABELS;
}) {
  const labels = LABELS[lang];
  return (
    <p lang={lang} className={cn("text-xs leading-relaxed text-slate", className)}>
      {lang === "es" && attribution.textEs ? attribution.textEs : attribution.text}
      <span aria-hidden="true"> · </span>
      <span className="inline-flex flex-wrap gap-x-3">
        <a
          href={attribution.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-6 items-center gap-1 font-medium text-wine underline-offset-2 hover:underline"
        >
          {labels.source}
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
          <span className="sr-only">{labels.newTab}</span>
        </a>
        <a
          href={attribution.licenseUrl}
          target="_blank"
          rel="noopener noreferrer license"
          className="inline-flex min-h-6 items-center gap-1 font-medium text-wine underline-offset-2 hover:underline"
        >
          {labels.licence}
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
          <span className="sr-only">{labels.newTab}</span>
        </a>
      </span>
    </p>
  );
}
