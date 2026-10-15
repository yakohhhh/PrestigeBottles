import { absoluteUrl } from "@/lib/site-url";
import type { Product } from "@/lib/catalog/products";

/**
 * Données structurées schema.org de la fiche produit (#28).
 *
 * Deux graphes distincts sont émis par la page : `Product` (avec son
 * `Offer`) et `BreadcrumbList`, qui reprend le fil d'ariane affiché — Google
 * demande que le balisage corresponde à ce que voit l'utilisateur.
 */

export function productJsonLd(product: Product) {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: `${product.nom} ${product.millesime}`,
    description: productDescription(product),
    image: product.images.map((image) => image.src),
    sku: product.slug,
    category: `Vin / ${product.region}`,
    brand: { "@type": "Brand", name: product.nom },
    additionalProperty: [
      { "@type": "PropertyValue", name: "Appellation", value: product.appellation },
      { "@type": "PropertyValue", name: "Millésime", value: product.millesime },
      { "@type": "PropertyValue", name: "Région", value: product.region },
      { "@type": "PropertyValue", name: "Cépage", value: product.caracteristiques.cepage },
      { "@type": "PropertyValue", name: "Contenance", value: product.caracteristiques.contenance },
    ],
    offers: {
      "@type": "Offer",
      url: absoluteUrl(`/products/${product.slug}`),
      priceCurrency: "EUR",
      price: product.prix,
      availability:
        product.quantite > 0
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/UsedCondition",
      seller: { "@type": "Organization", name: product.vendeur },
    },
  };
}

export function breadcrumbJsonLd(items: { label: string; href?: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.label,
      ...(item.href ? { item: absoluteUrl(item.href) } : {}),
    })),
  };
}

/**
 * Sérialise un graphe JSON-LD pour l'injecter dans un `<script>`.
 *
 * `JSON.stringify` laisse passer `<` : une valeur contenant `</script>`
 * fermerait la balise et injecterait du HTML. Les champs produit deviendront
 * éditables via l'API catalogue (#26) ; on remplace donc `<` par son échappement
 * `<`, que tout parseur JSON relit à l'identique (recommandation Next.js).
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/**
 * Description réutilisée par la balise meta, Open Graph et le JSON-LD :
 * une seule formulation, pour éviter que les trois divergent.
 */
export function productDescription(product: Product): string {
  const base = `${product.nom} ${product.millesime}, ${product.appellation} (${product.region}). ${product.caracteristiques.cepage}, apogée ${product.caracteristiques.apogee}.`;
  return product.description ? `${base} ${product.description}` : base;
}
