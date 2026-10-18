import { Skeleton } from "@/components/ui/skeleton";
import { CATALOG_PAGE_SIZE } from "@/lib/catalog/query";

/** Silhouette de la grille du catalogue, aux proportions de `ProductCard`. */
export function ProductGridSkeleton() {
  return (
    <div role="status" aria-label="Chargement du catalogue">
      <Skeleton className="mb-4 h-5 w-40 bg-surface-border/60" />
      <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: CATALOG_PAGE_SIZE }, (_, index) => (
          <li
            key={index}
            className="overflow-hidden rounded-2xl border border-surface-border bg-surface-card"
          >
            <Skeleton className="aspect-4/3 w-full rounded-none bg-surface-border/60" />
            <div className="space-y-2.5 p-5">
              <Skeleton className="h-3 w-2/3 bg-surface-border/60" />
              <Skeleton className="h-5 w-full bg-surface-border/60" />
              <Skeleton className="h-4 w-1/3 bg-surface-border/60" />
              <Skeleton className="mt-4 h-6 w-1/2 bg-surface-border/60" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
