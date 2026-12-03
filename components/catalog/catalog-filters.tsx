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

const sectionTitle = "label font-mono mb-3 text-slate";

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
      <div>
        {options.map((item) => {
          const active = (selected ?? "") === item.value;
          return (
            <label
              key={item.value || "tous"}
              className={cn(
                "flex min-h-8 cursor-pointer items-center gap-2.5 py-1 text-sm transition-colors duration-300",
                active ? "font-medium text-wine" : "text-slate hover:text-ink",
              )}
            >
              <input
                type="radio"
                name={name}
                checked={active}
                onChange={() => onSelect(item.value || null)}
                className="size-3 accent-wine"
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
          className="h-9 font-mono text-sm tabular-nums"
        />
        <span className="font-mono text-xs text-slate">–</span>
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
          className="h-9 font-mono text-sm tabular-nums"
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
      {/* Sur téléphone, le résumé du panneau repliable porte déjà le titre. */}
      <div className={cn("flex items-center justify-between", idPrefix === "mobile" ? "-mb-2" : "min-h-6")}>
        <h2 className={cn("label font-mono text-ink", idPrefix === "mobile" && "sr-only")}>Filtres</h2>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={reset}
            className="label font-mono text-wine underline underline-offset-4 transition-colors hover:text-wine-hover"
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

      <div className="border-t border-line" />

      <PriceRange />

      <div className="border-t border-line" />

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
      {/* Mobile / tablette : panneau repliable natif, entre deux filets. */}
      <details className="group -mt-8 border-b border-line lg:hidden">
        <summary className="label font-mono flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 text-ink [&::-webkit-details-marker]:hidden">
          <span className="flex items-center gap-2">
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            Filtres
          </span>
          <ChevronDown
            className="h-3.5 w-3.5 text-slate transition-transform duration-300 group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <div className="pb-6 pt-2">
          <FilterPanel facets={facets} idPrefix="mobile" />
        </div>
      </details>

      <aside aria-label="Filtres" className="hidden w-52 shrink-0 lg:block">
        <div className="sticky top-28 max-h-[calc(100dvh-8.5rem)] overflow-y-auto border-t border-line pb-2 pr-2 pt-4">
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
      <ArrowUpDown className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate" aria-hidden="true" />
      <select
        value={searchParams.get("sort") ?? "recent"}
        onChange={(event) =>
          update((params) =>
            event.target.value === "recent"
              ? params.delete("sort")
              : params.set("sort", event.target.value),
          )
        }
        className="h-11 w-full appearance-none rounded-md border border-line bg-paper-hi pl-9 pr-8 text-sm text-ink outline-none transition-colors duration-300 hover:border-wine focus-visible:border-wine focus-visible:ring-[3px] focus-visible:ring-wine/20 sm:w-48"
      >
        {SORT_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 h-3.5 w-3.5 text-slate" aria-hidden="true" />
    </label>
  );
}
