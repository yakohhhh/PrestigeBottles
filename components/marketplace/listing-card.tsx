import { useId } from "react";
import { ShoppingCart, Sparkles, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import type { Listing } from "@/lib/api";
import { formatEur, formatRelativeTime, regionLabel, WINE_TYPE_LABELS } from "@/components/dashboard/format";
import { BottleVisual } from "./bottle-visual";
import { DEFAULT_REGION_STYLE, FORMAT_SHORT_LABELS, isNewListing, regionStyles } from "./config";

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
      className="bg-white rounded-2xl border border-surface-border overflow-hidden group hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 flex flex-col"
    >
      <div className="relative">
        <BottleVisual wineType={listing.wineType} image={listing.images[0]} alt={name} />

        <div className="absolute bottom-2 left-2 bg-white/95 backdrop-blur-sm rounded-full px-3 py-1 shadow-sm border border-surface-border/50">
          <span className="text-sm font-bold text-wine font-mono">{formatEur(listing.priceEur)}</span>
        </div>

        {fresh && (
          <div className="absolute top-2 left-2 flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-sm bg-blue-600 text-white">
            <Sparkles className="w-3 h-3" aria-hidden="true" />
            Nouveau
          </div>
        )}
        {listing.status === "reservee" && (
          <div className="absolute top-2 right-2 rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-sm bg-amber-50 text-amber-700 border border-amber-200">
            Réservée
          </div>
        )}
      </div>

      <div className="p-4 flex flex-col gap-3 flex-1">
        <div>
          <h3 className="font-bold text-charcoal text-sm leading-tight truncate">{listing.title}</h3>
          <p className="text-xs text-slate mt-0.5 truncate">
            {listing.vintage} · {FORMAT_SHORT_LABELS[listing.format]} · {WINE_TYPE_LABELS[listing.wineType]}
          </p>
        </div>

        <div className="flex items-center justify-between">
          <Badge
            variant="outline"
            className={cn("text-[11px] font-medium", regionStyles[listing.region] ?? DEFAULT_REGION_STYLE)}
          >
            {regionLabel(listing.region)}
          </Badge>
          <span className="text-[11px] text-slate">
            {listing.quantity} btl. dispo.
          </span>
        </div>

        <div className="border-t border-surface-border" />

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <div className="w-6 h-6 rounded-full bg-wine/10 text-wine flex items-center justify-center shrink-0" aria-hidden="true">
              <UserRound className="w-3.5 h-3.5" />
            </div>
            <span className="text-xs text-slate truncate">Membre Prestige Bottles</span>
          </div>
          <span className="text-[11px] text-slate/70 shrink-0">{formatRelativeTime(listing.createdAt, now)}</span>
        </div>

        {listing.description && (
          <p className="text-[11px] text-slate bg-surface-bg rounded-lg px-2.5 py-2 leading-relaxed line-clamp-2">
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
            className="flex h-8 w-full items-center justify-center rounded-full bg-wine/40 text-xs text-white cursor-not-allowed"
          >
            <ShoppingCart className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
            Réserver
          </button>
          <p id={hintId} className="text-[10px] text-slate/70 text-center mt-1">
            Bientôt disponible : la réservation entre membres arrive prochainement.
          </p>
        </div>
      </div>
    </article>
  );
}
