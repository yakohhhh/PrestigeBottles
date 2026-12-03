"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useCatalogUrl } from "@/components/catalog/catalog-filters";
import { fetchProducts } from "@/lib/api";
import { isEligibleProduct, toCatalogProduct, type Product } from "@/lib/catalog/products";

const DEBOUNCE_MS = 300;
const MAX_SUGGESTIONS = 5;

/**
 * Recherche temps réel du catalogue (#27) : la grille suit la saisie via
 * `?q=` (debounce), et les suggestions (API produits) mènent directement à
 * la fiche.
 */
export function CatalogSearch() {
  const { searchParams, update } = useCatalogUrl();
  const urlQuery = searchParams.get("q") ?? "";
  const [value, setValue] = useState(urlQuery);
  // `pushed` : dernière requête envoyée dans l'URL (ou reçue d'elle).
  const [pushed, setPushed] = useState(urlQuery);
  const [seenUrlQuery, setSeenUrlQuery] = useState(urlQuery);
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<{ query: string; items: Product[] }>({ query: "", items: [] });

  // L'URL a changé sans nous (réinitialisation, retour arrière) : on s'aligne.
  if (urlQuery !== seenUrlQuery) {
    setSeenUrlQuery(urlQuery);
    if (urlQuery !== pushed) {
      setPushed(urlQuery);
      setValue(urlQuery);
    }
  }

  useEffect(() => {
    const query = value.trim();
    if (query === pushed) return;
    const timer = setTimeout(() => {
      setPushed(query);
      update((params) => (query ? params.set("q", query) : params.delete("q")));
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [value, pushed, update]);

  // Suggestions : même requête que la grille, limitée à quelques fiches.
  useEffect(() => {
    const query = value.trim();
    if (!query) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      fetchProducts({ search: query, pageSize: MAX_SUGGESTIONS })
        .then((page) => {
          if (!cancelled) {
            setFound({ query, items: page.items.filter(isEligibleProduct).map(toCatalogProduct) });
          }
        })
        .catch(() => {
          if (!cancelled) setFound({ query, items: [] });
        });
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [value]);

  const suggestions = value.trim() && found.query === value.trim() ? found.items : [];
  const showSuggestions = open && suggestions.length > 0;

  return (
    <div
      className="relative w-full sm:w-80"
      onBlur={(event) => {
        // Garde le panneau ouvert quand le focus passe sur une suggestion.
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") setOpen(false);
      }}
    >
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate" aria-hidden="true" />
      <Input
        type="search"
        role="combobox"
        aria-label="Rechercher une bouteille"
        aria-expanded={showSuggestions}
        aria-controls="catalog-suggestions"
        aria-autocomplete="list"
        placeholder="Rechercher un vin, un producteur…"
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        className="h-11 rounded-md border-line bg-paper-hi pl-10 text-sm hover:border-wine focus-visible:border-wine focus-visible:ring-wine/20"
      />

      {showSuggestions && (
        <ul
          id="catalog-suggestions"
          className="absolute left-0 right-0 top-full z-20 mt-2 divide-y divide-line overflow-hidden rounded-md border border-line bg-paper-hi shadow-lg"
        >
          {suggestions.map((product) => (
            <li key={product.slug}>
              <Link
                href={`/products/${product.slug}`}
                // Annule le debounce en attente : son `replace` écraserait la navigation vers la fiche.
                onClick={() => setPushed(value.trim())}
                className="flex flex-col gap-0.5 px-4 py-2.5 transition-colors hover:bg-paper-deep focus-visible:bg-paper-deep focus-visible:outline-none"
              >
                <span className="font-display text-base leading-tight text-ink">
                  {product.nom} <span className="italic text-slate">{product.millesime}</span>
                </span>
                <span className="label font-mono text-slate">{product.producteur}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
