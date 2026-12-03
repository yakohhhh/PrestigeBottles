import { useId } from "react";
import { ShoppingCart, Sparkles, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { Listing } from "@/lib/api";
import { formatEur, formatRelativeTime, regionBadgeStyle, regionLabel, WINE_TYPE_LABELS } from "@/components/dashboard/format";
import { BottleVisual } from "./bottle-visual";
import { FORMAT_SHORT_LABELS, isNewListing } from "./config";

/**
 * Annonce publique d'un membre. L'identité du vendeur n'est jamais exposée ;
 * la réservation n'est pas encore ouverte (pas de faux parcours d'achat).
 */
export function ListingCard({ listing, now }: { listing: Listing; now: number }) {
  const hintId = useId();
  const name = `${listing.title} ${listing.vintage}`;
  const fresh = isNewListing(listing.createdAt, now);

  return (
    <article
      aria-label={name}
      className="bg-card rounded-md border border-line overflow-hidden group hover:border-ink transition-colors duration-300 flex flex-col"
    >
      <div className="relative">
        <BottleVisual wineType={listing.wineType} image={listing.images[0]} alt={name} />

        <div className="absolute bottom-2 left-2 bg-paper-hi rounded-full px-3 py-1 border border-line/50">
          <span className="text-sm font-semibold text-wine font-mono">{formatEur(listing.priceEur)}</span>
        </div>

        {fresh && (
          <div className="absolute top-2 left-2 flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold bg-wine text-paper-hi">
            <Sparkles className="w-3 h-3" aria-hidden="true" />
            Nouveau
          </div>
        )}
        {listing.status === "reservee" && (
          <div className="absolute top-2 right-2 rounded-full px-2.5 py-1 text-[11px] font-semibold bg-paper-hi text-status-amber border border-status-amber/30">
            Réservée
          </div>
        )}
      </div>

      <div className="p-4 flex flex-col gap-3 flex-1">
        <div>
          <h3 className="font-semibold text-ink text-sm leading-tight truncate">{listing.title}</h3>
          <p className="text-xs text-muted-foreground mt-0.5 truncate">
            {listing.vintage} · {FORMAT_SHORT_LABELS[listing.format]} · {WINE_TYPE_LABELS[listing.wineType]}
          </p>
        </div>

        <div className="flex items-center justify-between">
          <Badge
            variant="outline"
            className="text-[11px] font-medium text-ink"
            style={regionBadgeStyle(listing.region)}
          >
            {regionLabel(listing.region)}
          </Badge>
          <span className="text-[11px] text-muted-foreground">
            {listing.quantity} btl. dispo.
          </span>
        </div>

        <div className="border-t border-line" />

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <div className="w-6 h-6 rounded-full bg-wine/10 text-wine flex items-center justify-center shrink-0" aria-hidden="true">
              <UserRound className="w-3.5 h-3.5" />
            </div>
            <span className="text-xs text-muted-foreground truncate">Membre Prestige Bottles</span>
          </div>
          <span className="text-[11px] text-muted-foreground shrink-0">{formatRelativeTime(listing.createdAt, now)}</span>
        </div>

        {listing.description && (
          <p className="text-[11px] text-muted-foreground bg-paper-deep rounded-md px-2.5 py-2 leading-relaxed line-clamp-2">
            {listing.description}
          </p>
        )}

        <div className="mt-auto pt-1">
          <button
            type="button"
            aria-disabled="true"
            aria-describedby={hintId}
            title="Bientôt disponible"
            onClick={(event) => event.preventDefault()}
            className="flex h-8 w-full items-center justify-center rounded-md bg-wine/40 text-xs text-paper-hi cursor-not-allowed"
          >
            <ShoppingCart className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
            Réserver
          </button>
          <p id={hintId} className="text-[10px] text-muted-foreground text-center mt-1">
            Bientôt disponible : la réservation entre membres arrive prochainement.
          </p>
        </div>
      </div>
    </article>
  );
}
