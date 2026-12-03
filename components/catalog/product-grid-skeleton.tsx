import { Skeleton } from "@/components/ui/skeleton";
import { CATALOG_PAGE_SIZE } from "@/lib/catalog/query";

/** Classes de la grille, partagées avec la page catalogue. */
export const CATALOG_GRID = "grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-3 lg:gap-y-14";

/** Silhouette de la grille du catalogue, aux proportions de `ProductCard`. */
export function ProductGridSkeleton() {
  return (
    <div role="status" aria-label="Chargement du catalogue">
      <div className="mb-8 border-b border-line pb-3">
        <Skeleton className="h-4 w-40" />
      </div>
      <ul className={CATALOG_GRID}>
        {Array.from({ length: CATALOG_PAGE_SIZE }, (_, index) => (
          <li key={index}>
            <Skeleton className="aspect-4/5 w-full" />
            <div className="space-y-2.5 pt-4">
              <Skeleton className="h-3 w-1/2" />
              <Skeleton className="h-6 w-full" />
              <Skeleton className="mt-4 h-6 w-1/3" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
