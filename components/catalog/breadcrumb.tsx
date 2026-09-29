import Link from "next/link";
import { ChevronRight } from "lucide-react";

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
      <ol className="flex flex-wrap items-center gap-1.5 text-sm text-slate">
        {items.map((item, index) => {
          const isLast = index === items.length - 1;

          return (
            <li key={`${item.label}-${index}`} className="flex items-center gap-1.5">
              {index > 0 && (
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate/50" aria-hidden="true" />
              )}
              {item.href && !isLast ? (
                <Link
                  href={item.href}
                  className="inline-flex min-h-8 items-center rounded py-1.5 transition-colors hover:text-wine focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine"
                >
                  {item.label}
                </Link>
              ) : (
                <span className="font-medium text-charcoal" aria-current={isLast ? "page" : undefined}>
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
