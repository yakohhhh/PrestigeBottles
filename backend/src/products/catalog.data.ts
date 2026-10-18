import { Category } from './product.types';

/**
 * Catégories du catalogue : vins et champagnes uniquement. Copie exacte du
 * référentiel inséré par la migration `20261018000300_catalogue_et_utilisateurs.sql`
 * (même id, nom, slug, parent et ordre) : modifier les deux ensemble.
 *
 * Aucune référence produit n'est livrée avec le code : le catalogue vient de
 * la base (`public.products`) ou, sans base, démarre vide.
 */
export const CATALOG_CATEGORIES: readonly Category[] = [
  { id: 'cat-vins', name: 'Vins', slug: 'vins', parentId: null },
  { id: 'cat-vins-rouges', name: 'Vins rouges', slug: 'vins-rouges', parentId: 'cat-vins' },
  { id: 'cat-vins-blancs', name: 'Vins blancs', slug: 'vins-blancs', parentId: 'cat-vins' },
  { id: 'cat-vins-liquoreux', name: 'Vins liquoreux', slug: 'vins-liquoreux', parentId: 'cat-vins' },
  { id: 'cat-champagnes', name: 'Champagnes', slug: 'champagnes', parentId: null },
  { id: 'cat-champagnes-millesimes', name: 'Champagnes millésimés', slug: 'champagnes-millesimes', parentId: 'cat-champagnes' },
  { id: 'cat-champagnes-non-millesimes', name: 'Champagnes non millésimés', slug: 'champagnes-non-millesimes', parentId: 'cat-champagnes' },
];
