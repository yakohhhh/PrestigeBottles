"use client";

import { Fragment, useId, useMemo, useState } from "react";
import { ArrowUpDown, ChevronLeft, ChevronRight, RefreshCw, Search, SearchX, SlidersHorizontal, Tag } from "lucide-react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { MIN_PRICE_EUR, type Listing } from "@/lib/api";
import { DataNotice, EmptyState } from "@/components/dashboard/template-state";
import { formatNumber, PLACEHOLDER, regionLabel, WINE_TYPE_LABELS } from "@/components/dashboard/format";
import { ListingCard } from "./listing-card";
import { ALL_WINE_TYPES, wineTypeVisual } from "./config";
import { COUNTRY_LABELS, REGION_COUNTRIES, regionsOfCountry, type Region } from "@/backend/src/shared/regions";
import type { ExploreSort, ExploreState } from "./use-explore";

const sortOptions: { value: ExploreSort; label: string }[] = [
  { value: "recent", label: "Plus récentes" },
  { value: "prix-asc", label: "Prix croissant" },
  { value: "prix-desc", label: "Prix décroissant" },
];

/** Tri appliqué aussi à la page reçue, au cas où le serveur l'ignorerait. */
function sortPage(items: Listing[], sort: ExploreSort): Listing[] {
  const copy = [...items];
  if (sort === "prix-asc") copy.sort((a, b) => a.priceEur - b.priceEur);
  else if (sort === "prix-desc") copy.sort((a, b) => b.priceEur - a.priceEur);
  else copy.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return copy;
}

const sectionTitle = "text-[11px] font-semibold text-slate uppercase tracking-wider mb-2";

function FilterSidebar({ explore }: { explore: ExploreState }) {
  const ids = useId();
  const { query, inputs } = explore;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold text-charcoal uppercase tracking-wider flex items-center gap-1.5">
          <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
          Filtres
        </h3>
        {explore.hasFilters && (
          <button
            type="button"
            onClick={explore.reset}
            className="text-[11px] text-wine hover:text-wine-hover underline underline-offset-2"
          >
            Réinitialiser
          </button>
        )}
      </div>

      <fieldset>
        <legend className={cn(sectionTitle, "flex items-center gap-1")}>
          <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
          Trier par
        </legend>
        <div className="space-y-0.5">
          {sortOptions.map((opt) => (
            <button
              key={opt.value}
              type="button"
              aria-pressed={query.sort === opt.value}
              onClick={() => explore.setSort(opt.value)}
              className={cn(
                "w-full text-left text-sm px-2.5 py-1.5 rounded-lg transition-colors",
                query.sort === opt.value
                  ? "bg-wine/5 text-wine font-semibold"
                  : "text-slate hover:text-charcoal hover:bg-surface-bg",
              )}
            >
              {query.sort === opt.value && (
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-wine mr-2 align-middle" aria-hidden="true" />
              )}
              {opt.label}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="border-t border-surface-border" />

      <fieldset>
        <legend className={sectionTitle}>Prix (€)</legend>
        <div className="flex items-center gap-2">
          <label htmlFor={`${ids}-min`} className="sr-only">
            Prix minimum en euros
          </label>
          <Input
            id={`${ids}-min`}
            type="number"
            inputMode="numeric"
            placeholder={`Min ${MIN_PRICE_EUR}`}
            value={inputs.priceMin}
            onChange={(e) => explore.setPriceMin(e.target.value)}
            className="border-surface-border text-sm h-8 px-2"
            min={MIN_PRICE_EUR}
          />
          <span className="text-slate text-xs" aria-hidden="true">
            –
          </span>
          <label htmlFor={`${ids}-max`} className="sr-only">
            Prix maximum en euros
          </label>
          <Input
            id={`${ids}-max`}
            type="number"
            inputMode="numeric"
            placeholder="Max"
            value={inputs.priceMax}
            onChange={(e) => explore.setPriceMax(e.target.value)}
            className="border-surface-border text-sm h-8 px-2"
            min={MIN_PRICE_EUR}
          />
        </div>
        <p className="text-[11px] text-slate/70 mt-1.5">Toutes les annonces sont à {MIN_PRICE_EUR} € minimum.</p>
      </fieldset>

      <div className="border-t border-surface-border" />

      <fieldset>
        <legend className={sectionTitle}>Nature du vin</legend>
        <div className="flex flex-wrap gap-1.5">
          {ALL_WINE_TYPES.map((type) => {
            const active = query.wineType === type;
            return (
              <button
                key={type}
                type="button"
                aria-pressed={active}
                onClick={() => explore.setWineType(active ? null : type)}
                className={cn(
                  "flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-all",
                  active
                    ? "bg-charcoal text-white border-charcoal"
                    : "bg-white text-slate border-surface-border hover:border-charcoal/30",
                )}
              >
                <span className={cn("w-2 h-2 rounded-full", wineTypeVisual[type].dot)} aria-hidden="true" />
                {WINE_TYPE_LABELS[type]}
              </button>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}

export function ExploreTab({
  explore,
  now,
  onSellRequest,
}: {
  explore: ExploreState;
  now: number;
  /** Bascule vers « Mes annonces » pour publier une bouteille. */
  onSellRequest: () => void;
}) {
  const searchId = useId();
  const [showFilters, setShowFilters] = useState(false);
  const { listings, query, inputs } = explore;
  const data = listings.data;

  const items = useMemo(() => (data ? sortPage(data.items, query.sort) : []), [data, query.sort]);
  const regionsOnPage = useMemo(() => new Set(items.map((l) => l.region)).size, [items]);
  const stale = listings.loading && data !== null;

  const regionChip = (region: Region | null) => {
    const active = query.region === region;
    return (
      <button
        key={region ?? "toutes"}
        type="button"
        aria-pressed={active}
        onClick={() => explore.setRegion(region)}
        className={cn(
          "px-4 py-1.5 text-xs font-medium rounded-full border shrink-0 transition-all",
          active
            ? "bg-charcoal text-white border-charcoal"
            : "bg-white text-slate border-surface-border hover:border-charcoal/30 hover:text-charcoal",
        )}
      >
        {region ? regionLabel(region) : "Toutes"}
      </button>
    );
  };

  return (
    <div className="space-y-5">
      {/* Bandeau de chiffres réels */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 bg-white rounded-xl border border-surface-border text-xs text-slate">
        <span>
          <span className="font-bold text-charcoal font-mono">{data ? formatNumber(data.total) : PLACEHOLDER}</span>{" "}
          annonce{data?.total === 1 ? "" : "s"} {explore.hasFilters ? "correspondant à vos critères" : "en vente"}
        </span>
        <div className="w-px h-4 bg-surface-border" aria-hidden="true" />
        <span>
          <span className="font-bold text-charcoal font-mono">{data ? formatNumber(regionsOnPage) : PLACEHOLDER}</span>{" "}
          région{regionsOnPage === 1 ? "" : "s"} sur cette page
        </span>
        <div className="sm:ml-auto flex items-center gap-1.5 text-wine">
          <Tag className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="font-medium">Vins et champagnes entre membres, dès {MIN_PRICE_EUR} €</span>
        </div>
      </div>

      {/* Recherche */}
      <div className="relative">
        <label htmlFor={searchId} className="sr-only">
          Rechercher une annonce
        </label>
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate" aria-hidden="true" />
        <input
          id={searchId}
          type="search"
          placeholder="Rechercher un vin, une appellation…"
          value={inputs.search}
          onChange={(e) => explore.setSearch(e.target.value)}
          maxLength={100}
          className="w-full h-11 pl-11 pr-4 bg-white border border-surface-border rounded-xl text-sm text-charcoal placeholder:text-slate focus:outline-none focus:ring-2 focus:ring-wine/20 focus:border-wine/30 transition-all"
        />
      </div>

      {/* Régions (une seule à la fois), groupées par pays (#197) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none" role="group" aria-label="Filtrer par région">
        {regionChip(null)}
        {REGION_COUNTRIES.map((country) => (
          <Fragment key={country}>
            <span className="pl-2 shrink-0 text-[11px] font-semibold uppercase tracking-wide text-slate">
              {COUNTRY_LABELS[country].fr}
            </span>
            {regionsOfCountry(country).map(regionChip)}
          </Fragment>
        ))}
        {regionChip("Autre")}
        <div className="ml-auto shrink-0 flex items-center gap-1.5 text-xs text-slate" aria-live="polite">
          {stale && <RefreshCw className="w-3 h-3 animate-spin" aria-hidden="true" />}
          <span className="font-mono font-semibold text-charcoal">{data ? formatNumber(data.total) : PLACEHOLDER}</span>
          résultat{data?.total === 1 ? "" : "s"}
        </div>
      </div>

      {/* Filtres sur mobile */}
      <button
        type="button"
        aria-expanded={showFilters}
        aria-controls={`${searchId}-filters`}
        onClick={() => setShowFilters((v) => !v)}
        className="lg:hidden inline-flex items-center gap-1.5 rounded-full border border-surface-border bg-white px-4 py-1.5 text-xs font-medium text-charcoal"
      >
        <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
        {showFilters ? "Masquer les filtres" : "Trier et filtrer"}
      </button>

      <div className="flex flex-col lg:flex-row gap-6 items-start">
        <aside
          id={`${searchId}-filters`}
          aria-label="Filtres des annonces"
          className={cn(
            "w-full lg:w-52 shrink-0 lg:sticky lg:top-4 lg:block bg-white lg:bg-transparent rounded-xl border border-surface-border lg:border-0 p-4 lg:p-0",
            showFilters ? "block" : "hidden",
          )}
        >
          <FilterSidebar explore={explore} />
        </aside>

        <div className="flex-1 min-w-0 w-full space-y-5">
          {listings.error && (
            <DataNotice
              kind="error"
              title="Impossible de charger les annonces"
              onRetry={() => void listings.refresh()}
            />
          )}

          {listings.loading && !data ? (
            <div className="text-center py-24 bg-white rounded-2xl border border-surface-border" role="status">
              <RefreshCw className="w-6 h-6 mx-auto mb-3 text-surface-border animate-spin" aria-hidden="true" />
              <p className="text-sm text-slate">Chargement des annonces…</p>
            </div>
          ) : items.length > 0 ? (
            <div
              className={cn("grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5 transition-opacity", stale && "opacity-60")}
              aria-busy={stale}
            >
              {items.map((listing) => (
                <ListingCard key={listing.id} listing={listing} now={now} />
              ))}
            </div>
          ) : listings.error && !data ? null : data && data.total > 0 ? (
            <div className="bg-white rounded-2xl border border-surface-border">
              <EmptyState
                icon={SearchX}
                title="Cette page ne contient plus d'annonce"
                description="Des annonces ont été vendues ou retirées entre-temps."
                action={{ label: "Revenir à la première page", onClick: () => explore.setPage(1) }}
              />
            </div>
          ) : explore.hasFilters ? (
            <div className="bg-white rounded-2xl border border-surface-border">
              <EmptyState
                icon={SearchX}
                title="Aucune annonce ne correspond à vos critères"
                description="Élargissez la recherche ou retirez un filtre pour voir plus d'annonces."
                action={{ label: "Réinitialiser les filtres", onClick: explore.reset }}
              />
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-surface-border">
              <EmptyState
                icon={Tag}
                title="Aucune annonce pour le moment"
                description="Les membres n'ont encore publié aucune bouteille. Soyez le premier à proposer un vin ou un champagne de votre cave."
                action={{ label: "Mettre en vente une bouteille", onClick: onSellRequest }}
              />
            </div>
          )}

          {data && data.totalPages > 1 && (
            <nav aria-label="Pagination des annonces" className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => explore.setPage(query.page - 1)}
                disabled={query.page <= 1 || listings.loading}
                className="inline-flex items-center gap-1 rounded-full border border-surface-border bg-white px-4 py-1.5 text-xs font-medium text-charcoal hover:border-wine/30 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                Précédent
              </button>
              <span className="text-xs text-slate">
                Page <span className="font-mono font-semibold text-charcoal">{data.page}</span> sur{" "}
                <span className="font-mono">{data.totalPages}</span>
              </span>
              <button
                type="button"
                onClick={() => explore.setPage(query.page + 1)}
                disabled={query.page >= data.totalPages || listings.loading}
                className="inline-flex items-center gap-1 rounded-full border border-surface-border bg-white px-4 py-1.5 text-xs font-medium text-charcoal hover:border-wine/30 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Suivant
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </nav>
          )}
        </div>
      </div>
    </div>
  );
}
