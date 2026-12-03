"use client";

import { Pencil, RotateCcw, ShoppingCart, Trash2, Archive, Wine } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Bottle, Listing } from "@/lib/api";
import { formatDate, formatEur, formatRelativeTime, regionBadgeStyle, regionLabel, WINE_TYPE_LABELS } from "@/components/dashboard/format";
import { BottleVisual } from "./bottle-visual";
import {
  COMMISSION_RATE,
  DELETABLE_STATUSES,
  deriveWineType,
  FORMAT_SHORT_LABELS,
  listingStatusConfig,
} from "./config";

const outlineAction =
  "border-line text-ink hover:border-wine/30 text-xs rounded-md h-8";

function PricePill({ value }: { value: number | null | undefined }) {
  return (
    <div className="absolute bottom-2 left-2 bg-paper-hi rounded-full px-3 py-1 border border-line/50">
      <span className="text-sm font-semibold text-wine font-mono">{value && value > 0 ? formatEur(value) : "—"}</span>
    </div>
  );
}

function RegionBadge({ region }: { region: string }) {
  return (
    <Badge variant="outline" className="text-[11px] font-medium text-ink" style={regionBadgeStyle(region)}>
      {regionLabel(region)}
    </Badge>
  );
}

function NetBreakdown({ label, price }: { label: string; price: number | null }) {
  const valid = price !== null && price > 0;
  const commission = valid ? price * COMMISSION_RATE : null;
  return (
    <div className="bg-paper-deep rounded-md p-3 space-y-1.5 text-xs">
      <div className="flex justify-between">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-mono font-semibold text-ink">{valid ? formatEur(price) : "—"}</span>
      </div>
      <div className="flex justify-between">
        <span className="text-muted-foreground">Commission (5 %)</span>
        <span className="font-mono text-muted-foreground">{commission !== null ? `− ${formatEur(commission, { precise: true })}` : "—"}</span>
      </div>
      <div className="flex justify-between border-t border-line pt-1.5">
        <span className="text-ink font-medium">Revenu net</span>
        <span className="font-mono font-semibold text-status-good">
          {valid && commission !== null ? formatEur(price - commission, { precise: true }) : "—"}
        </span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Annonce du membre (tous statuts)
// ---------------------------------------------------------------------------

export interface ListingActions {
  onEdit: (listing: Listing) => void;
  onRetire: (listing: Listing) => void;
  onRepublish: (listing: Listing) => void;
  onDelete: (listing: Listing) => void;
}

export function OwnListingCard({
  listing,
  busy,
  now,
  actions,
}: {
  listing: Listing;
  busy: boolean;
  now: number;
  actions: ListingActions;
}) {
  const statusCfg = listingStatusConfig[listing.status];
  const onSale = listing.status === "active" || listing.status === "reservee";
  const canRepublish = listing.status === "brouillon" || listing.status === "retiree";
  const canDelete = DELETABLE_STATUSES.includes(listing.status);
  const canEdit = listing.status !== "vendue";
  const name = `${listing.title} ${listing.vintage}`;

  return (
    <article
      aria-label={name}
      className={cn(
        "bg-card rounded-md border border-line overflow-hidden hover:border-ink transition-colors duration-300 flex flex-col",
        listing.status === "retiree" && "opacity-80",
      )}
    >
      <div className="relative">
        <BottleVisual wineType={listing.wineType} image={listing.images[0]} alt={name} />
        <PricePill value={listing.status === "vendue" ? (listing.soldPriceEur ?? listing.priceEur) : listing.priceEur} />
        <div className="absolute top-2 right-2">
          <Badge className={cn("text-[11px] gap-1 border", statusCfg.className)}>
            <statusCfg.Icon className="w-3 h-3" aria-hidden="true" />
            {statusCfg.label}
          </Badge>
        </div>
      </div>

      <div className="p-4 flex flex-col gap-3 flex-1">
        <div>
          <h3 className="font-semibold text-ink text-sm truncate">{listing.title}</h3>
          <p className="text-xs text-muted-foreground mt-0.5 truncate">
            {listing.vintage} · {FORMAT_SHORT_LABELS[listing.format]} · {WINE_TYPE_LABELS[listing.wineType]}
          </p>
        </div>

        <div className="flex items-center justify-between text-xs">
          <RegionBadge region={listing.region} />
          <span className="text-muted-foreground">
            {listing.quantity} btl.
          </span>
        </div>

        {listing.status === "vendue" ? (
          <div className="bg-status-good/10 rounded-md p-3 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Prix de vente</span>
              <span className="font-mono font-semibold text-ink">{formatEur(listing.soldPriceEur)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Vendue le</span>
              <span className="text-ink">{formatDate(listing.soldAt)}</span>
            </div>
          </div>
        ) : (
          <NetBreakdown label="Prix unitaire" price={listing.priceEur} />
        )}

        <p className="text-[11px] text-muted-foreground">
          {listing.status === "brouillon" ? "Créée" : "Mise à jour"} {formatRelativeTime(listing.updatedAt, now)}
        </p>

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2 mt-auto">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => actions.onEdit(listing)}
              className={cn("flex-1", outlineAction)}
            >
              <Pencil className="w-3 h-3 mr-1.5" aria-hidden="true" />
              Modifier
            </Button>
            {onSale && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => actions.onRetire(listing)}
                className="border-line text-muted-foreground hover:text-status-sell hover:border-status-sell/40 text-xs rounded-md h-8 px-3"
              >
                <Archive className="w-3 h-3 mr-1.5" aria-hidden="true" />
                Retirer
              </Button>
            )}
            {canRepublish && (
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() => actions.onRepublish(listing)}
                className="flex-1 bg-wine hover:bg-wine-hover text-paper-hi text-xs rounded-md h-8"
              >
                <RotateCcw className="w-3 h-3 mr-1.5" aria-hidden="true" />
                {listing.status === "brouillon" ? "Publier" : "Republier"}
              </Button>
            )}
            {canDelete && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => actions.onDelete(listing)}
                aria-label={`Supprimer l'annonce ${name}`}
                className="border-line text-muted-foreground hover:text-status-sell hover:border-status-sell/40 rounded-md h-8 w-8 p-0"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </Button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

// ---------------------------------------------------------------------------
// Bouteille de la cave, prête à être mise en vente
// ---------------------------------------------------------------------------

export function CellarBottleCard({
  bottle,
  activeListing,
  onSell,
  onEdit,
}: {
  bottle: Bottle;
  /** Annonce en vente (active ou réservée) issue de cette bouteille. */
  activeListing: Listing | null;
  onSell: (bottle: Bottle) => void;
  onEdit: (listing: Listing) => void;
}) {
  const statusCfg = activeListing ? listingStatusConfig[activeListing.status] : null;
  const value = bottle.valeurUnitaire > 0 ? bottle.valeurUnitaire : null;

  return (
    <article
      aria-label={`${bottle.nom} ${bottle.millesime}`}
      className="bg-card rounded-md border border-line overflow-hidden hover:border-ink transition-colors duration-300 flex flex-col"
    >
      <div className="relative">
        <BottleVisual wineType={deriveWineType(bottle)} />
        {/* Valeur déclarée par le propriétaire, pas une cote de marché. */}
        <PricePill value={value} />
        <div className="absolute top-2 right-2">
          {statusCfg ? (
            <Badge className={cn("text-[11px] gap-1 border", statusCfg.className)}>
              <statusCfg.Icon className="w-3 h-3" aria-hidden="true" />
              {statusCfg.label}
            </Badge>
          ) : (
            <Badge className="text-[11px] gap-1 border bg-paper-hi text-muted-foreground border-line">
              <Wine className="w-3 h-3" aria-hidden="true" />
              Dans ma cave
            </Badge>
          )}
        </div>
      </div>

      <div className="p-4 flex flex-col gap-3 flex-1">
        <div>
          <h3 className="font-semibold text-ink text-sm truncate">{bottle.nom}</h3>
          <p className="text-xs text-muted-foreground mt-0.5 truncate">
            {bottle.appellation || "—"} · {bottle.millesime || "—"}
          </p>
        </div>

        <div className="flex items-center justify-between text-xs">
          <RegionBadge region={bottle.region} />
          <span className="text-muted-foreground">{bottle.quantite} en stock</span>
        </div>

        <NetBreakdown label="Valeur de cote" price={value} />

        <div className="flex items-center gap-2 mt-auto">
          {activeListing ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onEdit(activeListing)}
              className={cn("flex-1", outlineAction)}
            >
              <Pencil className="w-3 h-3 mr-1.5" aria-hidden="true" />
              Modifier l&apos;annonce
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              onClick={() => onSell(bottle)}
              className="flex-1 bg-wine hover:bg-wine-hover text-paper-hi text-xs rounded-md h-8"
            >
              <ShoppingCart className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
              Mettre en vente
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}
