import Link from "next/link";

export interface BreadcrumbItem {
  label: string;
  /** Absent sur le dernier maillon : la page courante n'est pas un lien. */
  href?: string;
}

/**
 * Fil d'ariane du catalogue (#28).
 *
 * Balisé en `<nav><ol>` avec `aria-current="page"` sur le maillon final :
 * c'est ce que les lecteurs d'écran et les moteurs attendent. Le balisage
 * structuré `BreadcrumbList` est ajouté séparément par la fiche produit,
 * avec le reste du JSON-LD.
 */
export function Breadcrumb({ items }: { items: BreadcrumbItem[] }) {
  return (
    <nav aria-label="Fil d'ariane">
      <ol className="label font-mono flex flex-wrap items-center gap-x-2 text-slate">
        {items.map((item, index) => {
          const isLast = index === items.length - 1;

          return (
            <li key={`${item.label}-${index}`} className="flex items-center gap-x-2">
              {index > 0 && (
                <span className="text-slate/50" aria-hidden="true">
                  /
                </span>
              )}
              {item.href && !isLast ? (
                <Link
                  href={item.href}
                  className="inline-flex min-h-8 items-center rounded-sm transition-colors duration-300 hover:text-wine focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine"
                >
                  {item.label}
                </Link>
              ) : (
                <span className="text-ink" aria-current={isLast ? "page" : undefined}>
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
