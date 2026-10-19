import { absoluteUrl } from "@/lib/site-url";
import { regionLabel, type Product } from "@/lib/catalog/products";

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
    ...(product.images.length > 0 ? { image: product.images.map((image) => image.src) } : {}),
    sku: product.slug,
    category: `${product.type} / ${regionLabel(product.region)}`,
    brand: { "@type": "Brand", name: product.producteur },
    additionalProperty: [
      { "@type": "PropertyValue", name: "Producteur", value: product.caracteristiques.producteur },
      { "@type": "PropertyValue", name: "Millésime", value: product.caracteristiques.millesime },
      { "@type": "PropertyValue", name: "Région", value: regionLabel(product.region) },
      { "@type": "PropertyValue", name: "Contenance", value: product.caracteristiques.contenance },
      { "@type": "PropertyValue", name: "Degré", value: product.caracteristiques.degre },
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
      seller: { "@type": "Organization", name: "Prestige Bottles" },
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
  const millesime = product.millesime === "NV" ? "non millésimé" : product.millesime;
  const base = `${product.nom} ${millesime}, ${product.producteur} (${regionLabel(product.region)}). ${product.type}, ${product.caracteristiques.contenance}.`;
  return product.description ? `${base} ${product.description}` : base;
}
