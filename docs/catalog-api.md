# API catalogue produits (#26)

Le catalogue regroupe les références vendues sur la plateforme : **vins et champagnes uniquement, 50 € minimum**. Il est distinct de la cave personnelle (`/api/bottles`), qui reste privée et isolée par utilisateur, et des annonces entre membres (`/api/listings`, voir [la base de données](database.md#annonces-entre-membres)).

Les mêmes services, DTO et règles d'accès sont utilisés par le backend NestJS et par le backend embarqué de Vercel. Côté navigateur, les routes passent par le proxy `/backend-api/*`. Le client typé se trouve dans `lib/api.ts` : `fetchProducts`, `fetchProduct`, `fetchProductCategories`, `fetchAdminProducts`, `createProduct`, `updateProduct`, `deleteProduct`.

## Modèle

| Champ | Type | Règles |
| --- | --- | --- |
| `id` | UUID | attribué par le serveur |
| `name` | texte | 1 à 200 caractères |
| `slug` | texte | unique ; minuscules, chiffres et tirets ; généré depuis le nom et le millésime s'il est absent |
| `description` | texte | 1 à 5 000 caractères |
| `price` | nombre | euros TTC, 2 décimales maximum, **50 € minimum** |
| `compareAtPrice` | nombre, facultatif | prix barré, strictement supérieur à `price` |
| `images` | liste d'URL | 10 maximum ; URL HTTPS ou chemin servi par l'application (`/…`) |
| `category` | slug | `vins` ou `champagnes` |
| `subcategory` | slug, facultatif | sous-catégorie de `category` |
| `brand` | texte | producteur ou maison |
| `volume` | entier | contenance en mL, de 187 à 30 000 |
| `alcoholPercentage` | nombre | % vol., 1 décimale, 22 maximum (au-delà : spiritueux, exclu) |
| `vintage` | texte | millésime sur 4 chiffres ou `NV` |
| `region` | énumération | un code de `backend/src/shared/regions.ts` (`Bordeaux`, `Rioja`, `RiberaDelDuero`…, `Autre`) |
| `stock` | entier ≥ 0 | |
| `isActive` | booléen | `true` par défaut ; une référence inactive n'est visible que par les administrateurs |
| `createdAt`, `updatedAt` | date ISO | attribuées par le serveur |

Une catégorie a la forme `{ id, name, slug, image?, parentId }`, avec `parentId` à `null` pour une catégorie racine. Catégories racines : `vins`, `champagnes`. Sous-catégories : `vins-rouges`, `vins-blancs`, `vins-liquoreux`, `champagnes-millesimes`, `champagnes-non-millesimes`. Elles sont créées par la migration `20261018000300_catalogue_et_utilisateurs.sql` et recopiées dans `backend/src/products/catalog.data.ts` pour le mode sans base.

Un libellé (nom ou marque) de spiritueux — whisky, cognac, rhum… — est refusé même dans une catégorie de vins.

## Routes

| Méthode | Route | Accès | Réponse |
| --- | --- | --- | --- |
| GET | `/api/products` | public | page de références actives |
| GET | `/api/products/:slugOuId` | public | fiche, 404 si inexistante ou inactive |
| GET | `/api/categories` | public | liste des catégories |
| POST | `/api/products` | admin | 201 + référence créée |
| PUT | `/api/products/:id` | admin | référence mise à jour (champs fournis seulement) |
| DELETE | `/api/products/:id` | admin | 200 |
| GET | `/api/admin/products` | admin | même liste que `/api/products`, références inactives comprises |

Un `PUT` peut retirer `compareAtPrice` ou `subcategory` en envoyant `null`. Un changement de catégorie doit être accompagné de la sous-catégorie correspondante, ou de `subcategory: null`.

### Liste, filtres et tri

`GET /api/products?category=vins-rouges&priceMin=100&priceMax=500&sortBy=price&sortOrder=asc&page=1&pageSize=20`

| Paramètre | Effet |
| --- | --- |
| `page`, `pageSize` | pagination par offset ; `pageSize` entre 1 et 100, 20 par défaut |
| `search` | nom, marque et description, sans tenir compte de la casse ni des accents |
| `category` | slug d'une catégorie racine (toutes ses sous-catégories) ou d'une sous-catégorie |
| `brand` | marque exacte, sans tenir compte de la casse |
| `region`, `vintage` | valeur exacte |
| `priceMin`, `priceMax` | bornes incluses ; 400 si `priceMin > priceMax` |
| `inStock` | `true` : stock > 0, `false` : stock épuisé |
| `sortBy` | `createdAt` (défaut, nouveautés d'abord), `price`, `name`, `vintage` |
| `sortOrder` | `asc` ou `desc` (défaut) |

Réponse : `{ items, total, page, pageSize, totalPages }`, le même format que `/api/bottles`.

### Erreurs

Chaque erreur a un `code` stable et un message dans la langue de la requête (voir [les erreurs d'API](erreurs-api.md)).

- **400** : paramètre ou corps invalide, champ inconnu, catégorie inconnue ou hors vins/champagnes, prix sous 50 €, degré ou contenance hors bornes, spiritueux, prix barré incohérent, identifiant qui n'est pas un UUID. Le message précise la règle.
- **401** : session absente sur une route d'écriture.
- **403** : utilisateur non administrateur.
- **404** : référence inexistante, ou inactive sur une route publique.
- **409** : slug déjà utilisé.
- **429** : limitation de débit globale.

## Validation

Les entrées sont validées par les DTO `class-validator` du backend (`backend/src/products/dto`), comme le reste de l'API (#64). Le ticket mentionnait Zod, mais NestJS et le mode embarqué partagent déjà ces DTO : utiliser Zod côté serveur aurait introduit un second contrat à maintenir. Les champs inconnus sont refusés. Dans le corps JSON, les nombres doivent être de vrais nombres : `"12"` ou `""` sont refusés. Dans la query string, les nombres et booléens sont convertis (`?page=2&inStock=true`).

## Persistance

Dès que la base est configurée (`NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SECRET_KEY`), le catalogue est lu et écrit dans les tables `products` et `categories` (voir [la base de données](database.md)) : filtres, recherche sans accents, tri et pagination sont faits en SQL, l'unicité du slug est garantie par la base (409). Les écritures d'un administrateur sont durables et partagées par toutes les instances.

Sans base, le catalogue est en mémoire et **démarre vide** : aucune référence de démonstration n'est livrée. Les pages publiques affichent alors un catalogue vide jusqu'à la création de références par un administrateur.
