"use client";

import { useEffect, useState } from "react";
import type { ListListingsParams, Region, WineTypeCode } from "@/lib/api";
import { useListings } from "@/lib/realtime";

export type ExploreSort = "recent" | "prix-asc" | "prix-desc";

export const EXPLORE_PAGE_SIZE = 24;
const DEBOUNCE_MS = 300;

/**
 * Tri côté serveur (`sortBy` / `sortOrder` du DTO `ListListingsQueryDto`) :
 * pas encore déclaré dans `ListListingsParams`, d'où ce type étendu.
 */
interface ListingsQuery extends ListListingsParams {
  sortBy?: "createdAt" | "priceEur";
  sortOrder?: "asc" | "desc";
}

const SORT_PARAMS: Record<ExploreSort, Pick<ListingsQuery, "sortBy" | "sortOrder">> = {
  recent: { sortBy: "createdAt", sortOrder: "desc" },
  "prix-asc": { sortBy: "priceEur", sortOrder: "asc" },
  "prix-desc": { sortBy: "priceEur", sortOrder: "desc" },
};

interface Committed {
  search: string;
  priceMin: string;
  priceMax: string;
  region: Region | null;
  wineType: WineTypeCode | null;
  sort: ExploreSort;
  page: number;
}

const INITIAL: Committed = {
  search: "",
  priceMin: "",
  priceMax: "",
  region: null,
  wineType: null,
  sort: "recent",
  page: 1,
};

function parsePrice(value: string): number | undefined {
  if (value.trim() === "") return undefined;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

/**
 * État de l'onglet « Explorer » : la saisie (recherche, prix) est appliquée
 * après 300 ms sans frappe ; les filtres sont envoyés au serveur et tout
 * changement de filtre ramène à la première page.
 */
export function useExplore() {
  const [searchInput, setSearchInput] = useState("");
  const [priceMinInput, setPriceMinInput] = useState("");
  const [priceMaxInput, setPriceMaxInput] = useState("");
  const [query, setQuery] = useState<Committed>(INITIAL);

  useEffect(() => {
    const timer = setTimeout(() => {
      const search = searchInput.trim().slice(0, 100);
      setQuery((prev) =>
        prev.search === search && prev.priceMin === priceMinInput && prev.priceMax === priceMaxInput
          ? prev
          : { ...prev, search, priceMin: priceMinInput, priceMax: priceMaxInput, page: 1 },
      );
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchInput, priceMinInput, priceMaxInput]);

  const params: ListingsQuery = {
    page: query.page,
    pageSize: EXPLORE_PAGE_SIZE,
    search: query.search || undefined,
    region: query.region ?? undefined,
    wineType: query.wineType ?? undefined,
    priceMin: parsePrice(query.priceMin),
    priceMax: parsePrice(query.priceMax),
    ...SORT_PARAMS[query.sort],
  };
  const listings = useListings(params);

  const hasFilters = Boolean(
    query.search || query.region || query.wineType || parsePrice(query.priceMin) !== undefined || parsePrice(query.priceMax) !== undefined,
  );

  return {
    listings,
    query,
    inputs: { search: searchInput, priceMin: priceMinInput, priceMax: priceMaxInput },
    hasFilters,
    setSearch: setSearchInput,
    setPriceMin: setPriceMinInput,
    setPriceMax: setPriceMaxInput,
    setRegion: (region: Region | null) => setQuery((prev) => ({ ...prev, region, page: 1 })),
    setWineType: (wineType: WineTypeCode | null) => setQuery((prev) => ({ ...prev, wineType, page: 1 })),
    setSort: (sort: ExploreSort) => setQuery((prev) => ({ ...prev, sort, page: 1 })),
    setPage: (page: number) => setQuery((prev) => ({ ...prev, page: Math.max(1, page) })),
    reset: () => {
      setSearchInput("");
      setPriceMinInput("");
      setPriceMaxInput("");
      setQuery(INITIAL);
    },
  };
}

export type ExploreState = ReturnType<typeof useExplore>;
