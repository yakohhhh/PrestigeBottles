"use client";

import { createContext, useContext, useOptimistic, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowUpDown, ChevronDown, SlidersHorizontal } from "lucide-react";
import { Input } from "@/components/ui/input";
import { SORT_OPTIONS, type Facet } from "@/lib/catalog/query";
import { cn } from "@/lib/utils";

/**
 * Sidebar de filtres et tri du catalogue (#27). L'URL est la seule source
 * d'état : chaque changement la réécrit, la page serveur relit la grille.
 */

interface CatalogUrl {
  searchParams: URLSearchParams;
  /** Réécrit les paramètres d'URL ; tout changement de filtre repart page 1. */
  update: (mutate: (params: URLSearchParams) => void) => void;
}

const CatalogUrlContext = createContext<CatalogUrl | null>(null);

/**
 * État d'URL commun à la recherche, au tri et aux filtres. Optimiste : les
 * contrôles reflètent le clic sans attendre la réponse serveur. Partagé : une
 * modification encore en vol (un filtre coché) n'est pas effacée par celle qui
 * suit dans un autre contrôle (le tri), qui part du même état.
 */
export function CatalogUrlProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [searchParams, setOptimisticParams] = useOptimistic<URLSearchParams>(useSearchParams());
  const [, startTransition] = useTransition();

  function update(mutate: (params: URLSearchParams) => void) {
    const params = new URLSearchParams(searchParams);
    mutate(params);
    params.delete("page");
    const query = params.toString();
    startTransition(() => {
      setOptimisticParams(params);
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    });
  }

  return <CatalogUrlContext.Provider value={{ searchParams, update }}>{children}</CatalogUrlContext.Provider>;
}

export function useCatalogUrl(): CatalogUrl {
  const value = useContext(CatalogUrlContext);
  if (!value) throw new Error("useCatalogUrl doit être utilisé sous CatalogUrlProvider");
  return value;
}

const sectionTitle = "mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate";

/** Choix unique (l'API filtre sur un type et une région à la fois). */
function FacetList({
  title,
  name,
  items,
  selected,
  onSelect,
}: {
  title: string;
  name: string;
  items: Facet[];
  selected: string | null;
  onSelect: (value: string | null) => void;
}) {
  const options = [{ label: "Tous", value: "" }, ...items];
  return (
    <fieldset>
      <legend className={sectionTitle}>{title}</legend>
      <div className="space-y-0.5">
        {options.map((item) => {
          const active = (selected ?? "") === item.value;
          return (
            <label
              key={item.value || "tous"}
              className={cn(
                "flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm transition-colors",
                active
                  ? "bg-wine/5 font-semibold text-wine"
                  : "text-slate hover:bg-surface-bg hover:text-charcoal",
              )}
            >
              <input
                type="radio"
                name={name}
                checked={active}
                onChange={() => onSelect(item.value || null)}
                className="size-3.5 accent-wine"
              />
              <span className="flex-1">{item.label}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/**
 * Fourchette de prix. Champs contrôlés : valider « Min » en passant à « Max »
 * met l'URL à jour sans remonter le formulaire, le focus reste où il est.
 */
function PriceRange() {
  const { searchParams, update } = useCatalogUrl();
  const urlMin = searchParams.get("prixMin") ?? "";
  const urlMax = searchParams.get("prixMax") ?? "";
  const [min, setMin] = useState(urlMin);
  const [max, setMax] = useState(urlMax);
  const [seen, setSeen] = useState(`${urlMin}|${urlMax}`);

  // L'URL a changé (réinitialisation, retour arrière, valeur validée) : les
  // champs s'alignent, sans attendre un effet.
  if (`${urlMin}|${urlMax}` !== seen) {
    setSeen(`${urlMin}|${urlMax}`);
    setMin(urlMin);
    setMax(urlMax);
  }

  function setPrice(key: "prixMin" | "prixMax", value: string) {
    if (value === searchParams.get(key) || (!value && !searchParams.has(key))) return;
    update((params) => (value ? params.set(key, value) : params.delete(key)));
  }

  return (
    <fieldset>
      <legend className={sectionTitle}>Prix (€)</legend>
      <form
        className="flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          update((params) => {
            for (const [key, value] of [["prixMin", min], ["prixMax", max]] as const) {
              if (value) params.set(key, value);
              else params.delete(key);
            }
          });
        }}
      >
        <Input
          name="prixMin"
          type="number"
          min={50}
          inputMode="numeric"
          placeholder="50"
          aria-label="Prix minimum"
          value={min}
          onChange={(event) => setMin(event.target.value)}
          onBlur={() => setPrice("prixMin", min)}
          className="h-8 border-surface-border bg-white text-sm"
        />
        <span className="text-slate">–</span>
        <Input
          name="prixMax"
          type="number"
          min={50}
          inputMode="numeric"
          placeholder="Max"
          aria-label="Prix maximum"
          value={max}
          onChange={(event) => setMax(event.target.value)}
          onBlur={() => setPrice("prixMax", max)}
          className="h-8 border-surface-border bg-white text-sm"
        />
        {/* Entrée valide le formulaire sans bouton visible. */}
        <button type="submit" hidden />
      </form>
    </fieldset>
  );
}

const FILTER_KEYS = ["type", "region", "prixMin", "prixMax"] as const;

type Facets = { types: Facet[]; regions: Facet[] };

function FilterPanel({ facets, idPrefix }: { facets: Facets; idPrefix: string }) {
  const { searchParams, update } = useCatalogUrl();
  const hasActiveFilters = FILTER_KEYS.some((key) => searchParams.has(key));

  function select(key: "type" | "region", value: string | null) {
    update((params) => (value ? params.set(key, value) : params.delete(key)));
  }

  function reset() {
    update((params) => {
      for (const key of FILTER_KEYS) params.delete(key);
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-charcoal">
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Filtres
        </h2>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={reset}
            className="text-[11px] text-wine underline underline-offset-2 hover:text-wine-hover"
          >
            Réinitialiser
          </button>
        )}
      </div>

      <FacetList
        title="Type"
        name={`${idPrefix}-type`}
        items={facets.types}
        selected={searchParams.get("type")}
        onSelect={(value) => select("type", value)}
      />

      <div className="border-t border-surface-border" />

      <PriceRange />

      <div className="border-t border-surface-border" />

      <FacetList
        title="Région"
        name={`${idPrefix}-region`}
        items={facets.regions}
        selected={searchParams.get("region")}
        onSelect={(value) => select("region", value)}
      />
    </div>
  );
}

export function CatalogFilters({ facets }: { facets: Facets }) {
  return (
    <>
      {/* Mobile / tablette : panneau repliable natif. */}
      <details className="rounded-2xl border border-surface-border bg-surface-card p-4 lg:hidden">
        <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-charcoal">
          <SlidersHorizontal className="h-4 w-4" />
          Filtres
        </summary>
        <div className="mt-4">
          <FilterPanel facets={facets} idPrefix="mobile" />
        </div>
      </details>

      <aside aria-label="Filtres" className="hidden w-56 shrink-0 lg:block">
        <div className="sticky top-28">
          <FilterPanel facets={facets} idPrefix="desktop" />
        </div>
      </aside>
    </>
  );
}

export function CatalogSort() {
  const { searchParams, update } = useCatalogUrl();

  return (
    <label className="relative flex items-center">
      <span className="sr-only">Trier par</span>
      <ArrowUpDown className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate" />
      <select
        value={searchParams.get("sort") ?? "recent"}
        onChange={(event) =>
          update((params) =>
            event.target.value === "recent"
              ? params.delete("sort")
              : params.set("sort", event.target.value),
          )
        }
        className="h-11 w-full appearance-none rounded-full border border-surface-border bg-white pl-9 pr-8 text-sm text-charcoal outline-none transition-colors hover:border-wine focus-visible:border-wine focus-visible:ring-[3px] focus-visible:ring-wine/20 sm:w-48"
      >
        {SORT_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 h-3.5 w-3.5 text-slate" />
    </label>
  );
}
