/** Cible du lien d'évitement : à poser avec `tabIndex={-1}` sur le conteneur du contenu. */
export const CONTENT_ID = "contenu";

/**
 * Lien d'évitement (#212) : premier arrêt du clavier, visible au focus
 * seulement, il saute la navigation répétée sur chaque page.
 */
export function SkipLink({ label }: { label: string }) {
  return (
    <a
      href={`#${CONTENT_ID}`}
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-paper focus:px-4 focus:py-3 focus:text-sm focus:font-medium focus:text-ink focus:outline-2 focus:outline-offset-2 focus:outline-wine"
    >
      {label}
    </a>
  );
}
