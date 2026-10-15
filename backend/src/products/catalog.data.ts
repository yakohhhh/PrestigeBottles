import { Category, Product } from './product.types';

/**
 * Catalogue initial : en l'absence de base de données, le catalogue est chargé
 * en mémoire au démarrage (comme les autres services du backend). Les références
 * reprennent les annonces de la marketplace.
 */
export const SEED_CATEGORIES: Category[] = [
  { id: 'cat-vins', name: 'Vins', slug: 'vins', parentId: null },
  { id: 'cat-vins-rouges', name: 'Vins rouges', slug: 'vins-rouges', parentId: 'cat-vins' },
  { id: 'cat-vins-blancs', name: 'Vins blancs', slug: 'vins-blancs', parentId: 'cat-vins' },
  { id: 'cat-vins-liquoreux', name: 'Vins liquoreux', slug: 'vins-liquoreux', parentId: 'cat-vins' },
  { id: 'cat-champagnes', name: 'Champagnes', slug: 'champagnes', parentId: null },
  { id: 'cat-champagnes-millesimes', name: 'Champagnes millésimés', slug: 'champagnes-millesimes', parentId: 'cat-champagnes' },
  { id: 'cat-champagnes-non-millesimes', name: 'Champagnes non millésimés', slug: 'champagnes-non-millesimes', parentId: 'cat-champagnes' },
  { id: 'cat-spiritueux', name: 'Spiritueux', slug: 'spiritueux', parentId: null },
  { id: 'cat-cognacs', name: 'Cognacs', slug: 'cognacs', parentId: 'cat-spiritueux' },
  { id: 'cat-whiskies', name: 'Whiskies', slug: 'whiskies', parentId: 'cat-spiritueux' },
];

/** Visuel provisoire (hôte autorisé dans `images.remotePatterns`) en attendant les photos produits. */
const PLACEHOLDER_IMAGE = 'https://images.unsplash.com/photo-1510812431401-41d2bd2722f3?q=80&w=1200&auto=format&fit=crop';

export type SeedProduct = Omit<Product, 'id' | 'slug' | 'images' | 'isActive' | 'createdAt' | 'updatedAt'> &
  Partial<Pick<Product, 'images' | 'isActive'>>;

const SEED_LISTINGS: Omit<SeedProduct, 'images'>[] = [
  { name: 'Château Pétrus', brand: 'Château Pétrus', description: 'Pomerol mythique, merlot de très grande garde.', price: 3200, category: 'vins', subcategory: 'vins-rouges', volume: 750, alcoholPercentage: 14.5, vintage: '2018', region: 'Bordeaux', stock: 2 },
  { name: 'Château Margaux', brand: 'Château Margaux', description: 'Premier grand cru classé de Margaux.', price: 890, compareAtPrice: 950, category: 'vins', subcategory: 'vins-rouges', volume: 750, alcoholPercentage: 13.5, vintage: '2015', region: 'Bordeaux', stock: 3 },
  { name: 'Château Latour', brand: 'Château Latour', description: 'Premier grand cru classé de Pauillac.', price: 1200, category: 'vins', subcategory: 'vins-rouges', volume: 750, alcoholPercentage: 13.5, vintage: '2010', region: 'Bordeaux', stock: 1 },
  { name: 'Château Cheval Blanc', brand: 'Château Cheval Blanc', description: 'Saint-Émilion grand cru classé. Conservation parfaite en cave climatisée.', price: 680, category: 'vins', subcategory: 'vins-rouges', volume: 750, alcoholPercentage: 14, vintage: '2016', region: 'Bordeaux', stock: 4 },
  { name: "Château d'Yquem", brand: "Château d'Yquem", description: 'Sauternes premier cru supérieur, millésime exceptionnel.', price: 520, category: 'vins', subcategory: 'vins-liquoreux', volume: 750, alcoholPercentage: 13.5, vintage: '2015', region: 'Bordeaux', stock: 3 },
  { name: 'Romanée-Conti Grand Cru', brand: 'Domaine de la Romanée-Conti', description: "Provenance vérifiée, caisse bois d'origine.", price: 14500, category: 'vins', subcategory: 'vins-rouges', volume: 750, alcoholPercentage: 13.5, vintage: '2019', region: 'Bourgogne', stock: 1 },
  { name: 'Chambolle-Musigny 1er Cru Les Amoureuses', brand: 'Domaine Georges Roumier', description: 'Premier cru parmi les plus recherchés de la Côte de Nuits.', price: 340, category: 'vins', subcategory: 'vins-rouges', volume: 750, alcoholPercentage: 13, vintage: '2020', region: 'Bourgogne', stock: 6 },
  { name: 'Montrachet Grand Cru', brand: 'Domaine Leflaive', description: 'Grand cru blanc de Puligny-Montrachet.', price: 890, category: 'vins', subcategory: 'vins-blancs', volume: 750, alcoholPercentage: 13.5, vintage: '2021', region: 'Bourgogne', stock: 2 },
  { name: 'Gevrey-Chambertin 1er Cru Les Cazetiers', brand: 'Domaine Armand Rousseau', description: 'Premier cru de Gevrey-Chambertin.', price: 420, category: 'vins', subcategory: 'vins-rouges', volume: 750, alcoholPercentage: 13.5, vintage: '2018', region: 'Bourgogne', stock: 3 },
  { name: 'Dom Pérignon Vintage', brand: 'Dom Pérignon', description: 'Cuvée de prestige millésimée.', price: 185, category: 'champagnes', subcategory: 'champagnes-millesimes', volume: 750, alcoholPercentage: 12.5, vintage: '2013', region: 'Champagne', stock: 6 },
  { name: 'Krug Grande Cuvée', brand: 'Krug', description: "Assemblage de plus de cent vins d'une dizaine d'années.", price: 220, category: 'champagnes', subcategory: 'champagnes-non-millesimes', volume: 750, alcoholPercentage: 12, vintage: 'NV', region: 'Champagne', stock: 3 },
  { name: 'Cristal', brand: 'Louis Roederer', description: 'Cuvée de prestige millésimée de la maison Roederer.', price: 280, category: 'champagnes', subcategory: 'champagnes-millesimes', volume: 750, alcoholPercentage: 12, vintage: '2014', region: 'Champagne', stock: 4 },
  { name: 'Hermitage La Chapelle', brand: 'Paul Jaboulet Aîné', description: 'Syrah emblématique de la colline de l’Hermitage.', price: 450, category: 'vins', subcategory: 'vins-rouges', volume: 750, alcoholPercentage: 14, vintage: '2017', region: 'Rhone', stock: 2 },
  { name: 'Côte-Rôtie La Turque', brand: 'E. Guigal', description: 'Une des « La La » de Guigal.', price: 380, category: 'vins', subcategory: 'vins-rouges', volume: 750, alcoholPercentage: 13.5, vintage: '2019', region: 'Rhone', stock: 3 },
  { name: 'Opus One', brand: 'Opus One Winery', description: 'Assemblage bordelais de la Napa Valley.', price: 395, category: 'vins', subcategory: 'vins-rouges', volume: 750, alcoholPercentage: 14.5, vintage: '2020', region: 'Autre', stock: 3 },
  { name: 'Sassicaia', brand: 'Tenuta San Guido', description: 'Bolgheri Sassicaia DOC.', price: 270, category: 'vins', subcategory: 'vins-rouges', volume: 750, alcoholPercentage: 14, vintage: '2019', region: 'Autre', stock: 5 },
  { name: 'Penfolds Grange', brand: 'Penfolds', description: 'Shiraz australienne de la Barossa Valley.', price: 650, category: 'vins', subcategory: 'vins-rouges', volume: 750, alcoholPercentage: 14.5, vintage: '2016', region: 'Autre', stock: 2 },
  { name: 'Screaming Eagle Cabernet Sauvignon', brand: 'Screaming Eagle', description: 'Cabernet sauvignon culte de la Napa Valley.', price: 2800, category: 'vins', subcategory: 'vins-rouges', volume: 750, alcoholPercentage: 14.5, vintage: '2018', region: 'Autre', stock: 1 },
  { name: 'Hennessy Paradis', brand: 'Hennessy', description: "Assemblage d'eaux-de-vie de Cognac très anciennes.", price: 1150, category: 'spiritueux', subcategory: 'cognacs', volume: 700, alcoholPercentage: 40, vintage: 'NV', region: 'Autre', stock: 2 },
  { name: 'The Macallan 25 ans Sherry Oak', brand: 'The Macallan', description: 'Single malt du Speyside vieilli en fûts de xérès.', price: 2400, category: 'spiritueux', subcategory: 'whiskies', volume: 700, alcoholPercentage: 43, vintage: 'NV', region: 'Autre', stock: 0, isActive: false },
];

export const SEED_PRODUCTS: SeedProduct[] = SEED_LISTINGS.map((product) => ({ ...product, images: [PLACEHOLDER_IMAGE] }));
