import { Region } from '../shared/types';

/**
 * Catalogue produits (#26) : références vendues sur la plateforme, distinctes
 * des caves personnelles (`Bottle`, isolées par utilisateur).
 */
export interface Category {
  id: string;
  name: string;
  /** Identifiant d'URL unique, utilisé par les filtres (`?category=vins-rouges`). */
  slug: string;
  image?: string;
  /** `null` pour une catégorie racine, sinon l'id de la catégorie parente. */
  parentId: string | null;
}

export interface Product {
  id: string;
  name: string;
  /** Identifiant d'URL unique (`/products/[slug]`, #28). */
  slug: string;
  description: string;
  /** Prix TTC en euros. */
  price: number;
  /** Prix barré, toujours supérieur à `price` lorsqu'il est renseigné. */
  compareAtPrice?: number;
  images: string[];
  /** Slug de la catégorie racine. */
  category: string;
  /** Slug de la sous-catégorie, enfant de `category`. */
  subcategory?: string;
  /** Producteur ou maison (château, domaine, maison de champagne…). */
  brand: string;
  /** Contenance en millilitres. */
  volume: number;
  /** Degré d'alcool en % vol. */
  alcoholPercentage: number;
  /** Millésime sur 4 chiffres, ou `NV` pour un non millésimé. */
  vintage: string;
  region: Region;
  stock: number;
  /** Une référence inactive n'apparaît que dans les vues d'administration. */
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedProducts {
  items: Product[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
