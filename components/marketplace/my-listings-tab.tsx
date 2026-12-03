"use client";

import { useMemo, useState, type ComponentType } from "react";
import { toast } from "sonner";
import { CheckCircle, RefreshCw, ShoppingCart, Tag, Wallet, Wine } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { deleteListing, updateListing, type Bottle, type Listing } from "@/lib/api";
import type { LiveQueryResult } from "@/lib/realtime";
import { DataNotice, EmptyState } from "@/components/dashboard/template-state";
import { formatEur, formatNumber, PLACEHOLDER } from "@/components/dashboard/format";
import { CellarBottleCard, OwnListingCard, type ListingActions } from "./my-listing-cards";
import { ListingFormModal, type ListingFormTarget } from "./listing-form-modal";
import { ConfirmDialog } from "./confirm-dialog";
import { COMMISSION_RATE, errorText, ON_SALE_STATUSES } from "./config";

/** Ordre d'affichage : ce qui demande une action d'abord. */
const STATUS_ORDER: Record<Listing["status"], number> = {
  active: 0,
  reservee: 1,
  brouillon: 2,
  retiree: 3,
  vendue: 4,
};

function StatCard({
  label,
  value,
  hint,
  Icon,
  iconBg,
  iconColor,
}: {
  label: string;
  value: string;
  hint?: string;
  Icon: ComponentType<{ className?: string }>;
  iconBg: string;
  iconColor: string;
}) {
  return (
    <Card className="flex flex-row items-center gap-3 rounded-md border-line bg-card p-4 shadow-none">
      <div className={cn("w-10 h-10 rounded-md flex items-center justify-center shrink-0", iconBg)}>
        <Icon className={cn("w-5 h-5", iconColor)} aria-hidden="true" />
      </div>
      <div className="min-w-0">
        <p className="label font-mono text-muted-foreground">{label}</p>
        <p className="mt-1.5 text-xl font-medium tabular-nums text-ink">{value}</p>
        {hint && <p className="text-[11px] text-muted-foreground/80 leading-tight mt-0.5 truncate">{hint}</p>}
      </div>
    </Card>
  );
}

function Loading({ label }: { label: string }) {
  return (
    <div className="text-center py-16 bg-card rounded-md border border-line" role="status">
      <RefreshCw className="w-6 h-6 mx-auto mb-3 text-muted-foreground animate-spin" aria-hidden="true" />
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  );
}

const GRID = "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5";

export function MyListingsTab({
  cellar,
  myListings,
  now,
}: {
  cellar: LiveQueryResult<Bottle[]>;
  myListings: LiveQueryResult<Listing[]>;
  now: number;
}) {
  const [formTarget, setFormTarget] = useState<ListingFormTarget | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Listing | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const bottles = cellar.data;
  const listings = myListings.data;

  const sortedListings = useMemo(
    () =>
      listings
        ? [...listings].sort(
            (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || b.updatedAt.localeCompare(a.updatedAt),
          )
        : null,
    [listings],
  );

  /** Annonce en vente (active ou réservée) par bouteille de la cave. */
  const onSaleByBottle = useMemo(() => {
    const map = new Map<string, Listing>();
    for (const listing of listings ?? []) {
      if (listing.cellarBottleId && ON_SALE_STATUSES.includes(listing.status)) {
        map.set(listing.cellarBottleId, listing);
      }
    }
    return map;
  }, [listings]);

  const stats = useMemo(() => {
    if (!listings) return null;
    const onSale = listings.filter((l) => ON_SALE_STATUSES.includes(l.status));
    const sold = listings.filter((l) => l.status === "vendue");
    return {
      onSale: onSale.length,
      sold: sold.length,
      soldTotal: sold.reduce((sum, l) => sum + (l.soldPriceEur ?? 0), 0),
      netEstimate: onSale.reduce((sum, l) => sum + l.priceEur * l.quantity * (1 - COMMISSION_RATE), 0),
    };
  }, [listings]);

  const bottleStock = (listing: Listing) =>
    listing.cellarBottleId ? bottles?.find((b) => b.id === listing.cellarBottleId)?.quantite : undefined;

  async function runAction(listing: Listing, action: () => Promise<unknown>, success: string, failure: string) {
    setBusyId(listing.id);
    try {
      await action();
      toast.success(success);
      return true;
    } catch (error) {
      toast.error(failure, { description: errorText(error, "Le service ne répond pas. Réessayez dans un instant.") });
      return false;
    } finally {
      setBusyId(null);
    }
  }

  const actions: ListingActions = {
    onEdit: (listing) => setFormTarget({ mode: "edit", listing, maxQuantity: bottleStock(listing) }),
    onRetire: (listing) =>
      void runAction(
        listing,
        () => updateListing(listing.id, { status: "retiree" }),
        "Annonce retirée de la vente",
        "Impossible de retirer l'annonce",
      ),
    onRepublish: (listing) =>
      void runAction(
        listing,
        async () => {
          // Une annonce retirée repasse par le brouillon avant d'être publiée.
          if (listing.status === "retiree") await updateListing(listing.id, { status: "brouillon" });
          await updateListing(listing.id, { status: "active" });
        },
        "Annonce publiée",
        "Impossible de publier l'annonce",
      ),
    onDelete: (listing) => setPendingDelete(listing),
  };

  return (
    <div className="space-y-8">
      {/* Statistiques */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Bouteilles de ma cave"
          value={bottles ? formatNumber(bottles.length) : PLACEHOLDER}
          hint={bottles ? "références" : undefined}
          Icon={Wine}
          iconBg="bg-wine/5"
          iconColor="text-wine"
        />
        <StatCard
          label="En vente actuellement"
          value={stats ? formatNumber(stats.onSale) : PLACEHOLDER}
          hint={stats ? "annonces actives ou réservées" : undefined}
          Icon={ShoppingCart}
          iconBg="bg-wine/10"
          iconColor="text-wine"
        />
        <StatCard
          label="Vendues"
          value={stats ? formatNumber(stats.sold) : PLACEHOLDER}
          hint={stats ? (stats.sold > 0 ? `${formatEur(stats.soldTotal)} encaissés` : "aucune vente conclue") : undefined}
          Icon={CheckCircle}
          iconBg="bg-status-good/10"
          iconColor="text-status-good"
        />
        <StatCard
          label="Revenus nets estimés"
          value={stats && stats.onSale > 0 ? formatEur(stats.netEstimate) : PLACEHOLDER}
          hint="annonces en vente, après commission de 5 %"
          Icon={Wallet}
          iconBg="bg-status-amber/10"
          iconColor="text-status-amber"
        />
      </div>

      {/* Mes annonces */}
      <section aria-labelledby="mes-annonces-title" className="space-y-4">
        <div>
          <h2 id="mes-annonces-title" className="text-base font-semibold text-ink">
            Mes annonces
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {sortedListings
              ? `${sortedListings.length} annonce${sortedListings.length !== 1 ? "s" : ""}, tous statuts confondus`
              : "Brouillons, annonces en vente, réservées, vendues et retirées"}
          </p>
        </div>

        {myListings.error && (
          <DataNotice
            kind="error"
            title="Impossible de charger vos annonces"
            onRetry={() => void myListings.refresh()}
          />
        )}

        {myListings.loading && !sortedListings ? (
          <Loading label="Chargement de vos annonces…" />
        ) : sortedListings && sortedListings.length > 0 ? (
          <div className={GRID}>
            {sortedListings.map((listing) => (
              <OwnListingCard
                key={listing.id}
                listing={listing}
                busy={busyId === listing.id}
                now={now}
                actions={actions}
              />
            ))}
          </div>
        ) : !myListings.error ? (
          <div className="bg-card rounded-md border border-line">
            <EmptyState
              icon={Tag}
              compact
              title="Vous n'avez encore aucune annonce"
              description="Choisissez une bouteille de votre cave ci-dessous et fixez votre prix (50 € minimum) pour la proposer aux membres."
            />
          </div>
        ) : null}
      </section>

      {/* Mettre en vente depuis ma cave */}
      <section aria-labelledby="depuis-ma-cave-title" className="space-y-4">
        <div>
          <h2 id="depuis-ma-cave-title" className="text-base font-semibold text-ink">
            Mettre en vente depuis ma cave
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {bottles
              ? `${bottles.length} référence${bottles.length !== 1 ? "s" : ""} dans votre cave · vins et champagnes, 50 € minimum par bouteille`
              : "Vins et champagnes, 50 € minimum par bouteille"}
          </p>
        </div>

        {cellar.error && (
          <DataNotice kind="error" title="Impossible de charger votre cave" onRetry={() => void cellar.refresh()} />
        )}

        {cellar.loading && !bottles ? (
          <Loading label="Chargement de votre cave…" />
        ) : bottles && bottles.length > 0 ? (
          <div className={GRID}>
            {bottles.map((bottle) => (
              <CellarBottleCard
                key={bottle.id}
                bottle={bottle}
                activeListing={onSaleByBottle.get(bottle.id) ?? null}
                onSell={(b) => setFormTarget({ mode: "create", bottle: b })}
                onEdit={actions.onEdit}
              />
            ))}
          </div>
        ) : !cellar.error ? (
          <div className="bg-card rounded-md border border-line">
            <EmptyState
              icon={Wine}
              title="Votre cave est vide"
              description="Ajoutez vos bouteilles à votre cave pour pouvoir les mettre en vente auprès des membres Prestige Bottles."
              action={{ label: "Ajouter une bouteille", href: "/dashboard/cave" }}
            />
          </div>
        ) : null}
      </section>

      {formTarget && <ListingFormModal target={formTarget} onClose={() => setFormTarget(null)} />}

      {pendingDelete && (
        <ConfirmDialog
          title="Supprimer l'annonce ?"
          description={`« ${pendingDelete.title} ${pendingDelete.vintage} » sera supprimée définitivement. La bouteille reste dans votre cave.`}
          confirmLabel="Supprimer"
          onClose={() => setPendingDelete(null)}
          onConfirm={() =>
            runAction(
              pendingDelete,
              () => deleteListing(pendingDelete.id),
              "Annonce supprimée",
              "Impossible de supprimer l'annonce",
            )
          }
        />
      )}
    </div>
  );
}
