# Base de données (Supabase)

Les services métier (NestJS et backend embarqué de Vercel) lisent et écrivent
dans Supabase (PostgreSQL) via PostgREST. Le schéma est décrit par les
migrations de `supabase/migrations/`.

## Choix de la persistance

Chaque service choisit son dépôt une seule fois, à sa construction :

| Données | En base si | Sinon |
| --- | --- | --- |
| Catalogue (`products`, `categories`) | `databaseConfigured()` | mémoire, vide au démarrage |
| Caves, historique des valorisations, rapports, paniers, annonces | `userDataPersisted()` | mémoire, par instance |

- `databaseConfigured()` : `NEXT_PUBLIC_SUPABASE_URL` et la clé secrète sont
  renseignées, et `PB_DISABLE_DATABASE` ne vaut pas `1`.
- `userDataPersisted()` : base configurée **et** authentification Supabase
  active. Les données personnelles sont rattachées à `auth.users` : avec les
  comptes de démonstration en mémoire, elles restent en mémoire elles aussi.

La sélection se fait dans `create…Repository()` (par exemple
`backend/src/bottles/bottles.repository.ts`). Les tests passent un dépôt au
constructeur (`new BottlesService(new SupabaseBottlesRepository(db))`) ; en
NestJS, le jeton d'injection (`BOTTLES_REPOSITORY`…) est facultatif et n'est
pas fourni en production.

Le mode mémoire ne charge aucune donnée de démonstration : catalogue, caves et
annonces démarrent vides. Les jeux de données des tests sont définis dans les
tests (`backend/src/bottles/testing/cellar.fixture.ts`, fixtures des specs).

## Variables d'environnement

| Variable | Rôle |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | URL du projet (déjà utilisée par l'authentification) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | clé publique (authentification) |
| `SUPABASE_SECRET_KEY` | clé secrète `sb_secret_…` du projet ; `SUPABASE_SERVICE_ROLE_KEY` (ancienne clé `service_role`) est acceptée à la place |
| `PB_DISABLE_DATABASE` | `1` force le mode mémoire (diagnostic) |

La clé secrète contourne la RLS. Elle reste côté serveur (Nest, route
handlers et backend embarqué de Next), n'est jamais préfixée `NEXT_PUBLIC_` et
ne doit pas être exposée au navigateur. La renseigner dans les mêmes
environnements Vercel que l'URL (Production et Preview), puis redéployer.

## Tables et services

| Table | Service / dépôt | Clé de propriété |
| --- | --- | --- |
| `categories` | `ProductsService` / `SupabaseProductsRepository` | — (lecture publique) |
| `products` | `ProductsService` / `SupabaseProductsRepository` | — (écriture admin) |
| `cellar_bottles` | `BottlesService` / `SupabaseBottlesRepository` (utilisé par stockage, insights, analytics, alertes, IA, scan, admin) | `owner_id` |
| `bottle_valuation_versions` | `ValuationHistoryService` / `SupabaseValuationHistoryRepository` | `owner_id` |
| `valuation_reports` | `ReportsService` / `SupabaseReportsRepository` | `owner_id` (l'expert admin lit tout) |
| `carts` | `CartService` / `SupabaseCartRepository` | `owner_id` (clé primaire) |
| `marketplace_listings` | `ListingsService` / `SupabaseListingsRepository` | `seller_id` |
| `profiles` | `AdminService` (nombre de comptes), export du compte | `id` |
| `watchlist`, `price_alerts` | export du compte (#262) | `user_id` |
| `account_audit_log` | déclencheur `on_auth_user_deleted` (#262) | aucune donnée personnelle |

Les lignes sont converties vers les types de l'API (`Bottle`, `Product`,
`Category`, `Cart`, `ValuationReport`, `ValuationVersion`,
`MarketplaceListing`) par des fonctions `…FromRow` / `…ToRow` : les réponses
HTTP gardent le même format qu'en mémoire (camelCase, dates ISO `…Z`, montants
numériques).

Quelques règles communes (`backend/src/database/postgrest.ts`) :

- **Propriétaire explicite** : chaque requête sur des données personnelles
  filtre `owner_id` / `seller_id`, la clé secrète n'appliquant pas la RLS.
- **Identifiants** : un identifiant qui n'est pas un UUID est traité comme
  introuvable sans interroger la base (404, jamais d'erreur SQL).
- **Listes** : filtres, tri et pagination sont faits en SQL (`range`,
  `count=exact`). Les lectures complètes (cave entière, rapports) sont lues par
  tranches de 1 000 lignes, la limite `max-rows` de Supabase.
- **Recherche** : expression régulière insensible à la casse et aux accents
  (`imatch`) sur le nom, l'appellation, la marque ou la description. La saisie
  est réduite aux lettres, chiffres, espaces, tirets et apostrophes. L'index
  trigramme `products_name_trgm` (`normalize_wine_name`) n'est pas encore
  utilisé : une RPC `search_products(query)` sur le modèle de `search_wines`
  pourra remplacer ce filtre si le catalogue grossit.
- **Erreurs** : violation d'unicité → 409 ; contrainte de validation ou
  référence inconnue → 400 ; autre erreur → 500, détail SQL dans les logs
  seulement.
- **Écritures concurrentes** : les transitions (contre-signature d'un rapport,
  statut d'une annonce, nouvelle version de valorisation) portent l'état
  attendu dans le `WHERE` ou s'appuient sur une contrainte d'unicité.

Le sceau HMAC des rapports (voir [la valorisation](valuation.md)) est calculé
sur le rapport tel qu'il est relu en base : dates normalisées et lignes jsonb
relues identiquement à chaque lecture, le sceau reste vérifiable.

## Périmètre du site

Vins et champagnes uniquement, 50 € minimum, dans le code
(`backend/src/shared/eligibility.ts`, DTO et services) comme dans le schéma
(domaine `prix_eligible`, contrainte `products_vins_champagnes`) :

- **catalogue** : catégorie `vins` ou `champagnes` et sous-catégorie
  correspondante, prix ≥ 50 €, 22 % vol. maximum, contenance de 187 mL à 30 L,
  libellé de spiritueux refusé ;
- **annonces** : type `vin_*` ou `champagne`, prix ≥ 50 € par équivalent
  bouteille 75 cl (un magnum à 80 € est refusé), libellé de spiritueux refusé ;
- **caves** : inventaire privé, aucune limite de prix (une bouteille à 15 €
  reste enregistrable).

## Annonces entre membres

| Méthode | Route | Accès |
| --- | --- | --- |
| GET | `/api/listings` | public : annonces `active` (ou `?status=reservee` / `vendue`) |
| GET | `/api/listings/mine` | vendeur connecté, tous statuts |
| GET | `/api/listings/:id` | public si active, réservée ou vendue ; brouillon ou retirée : vendeur et admin seulement (session facultative), 404 sinon |
| POST | `/api/listings` | membre connecté (201) |
| PATCH | `/api/listings/:id` | vendeur |
| DELETE | `/api/listings/:id` | vendeur, brouillon ou annonce retirée |
| POST | `/api/listings/:id/mark-sold` | admin, `{ soldPriceEur }` |

Transitions du vendeur : `brouillon → active | retiree`, `active → reservee |
retiree`, `reservee → active | retiree`, `retiree → brouillon`. Une annonce
réservée ne change que de statut. `vendue` n'est posé que par
`mark-sold` (annonce active ou réservée) ; le déclencheur
`record_platform_sale` enregistre alors la vente comme observation de marché
si `wine_vintage_id` est renseigné. La liste publique n'expose ni le vendeur
ni la bouteille de cave d'origine.

Filtres de liste : `search`, `region`, `wineType`, `vintage`, `format`,
`priceMin`, `priceMax`, `sortBy` (`createdAt`, `priceEur`, `vintage`),
`sortOrder`, `page`, `pageSize` (100 maximum).

## RLS

Toutes les tables ont la RLS active (migration 3/4) :

- catalogue et référentiel : lecture publique (`products` actifs seulement),
  écriture réservée à `public.is_admin()` ;
- caves, historique, paniers, suivi, alertes : `owner_id = auth.uid()` ;
- rapports : propriétaire ou administrateur en lecture ;
- annonces : lecture publique des statuts `active`, `reservee`, `vendue`,
  écriture par le vendeur, sans pouvoir poser `vendue`, suppression des
  brouillons et annonces retirées ;
- données de marché : lecture publique, sauf les observations exclues
  (`market_observations`) et le détail des comparables de l'historique des
  cotes (`wine_valuations.comparables`, lecture retirée à `anon` et
  `authenticated` par `20261123000400_historique_cotes_comparables_prive.sql`).

Le backend utilise la clé secrète et applique lui-même ces règles ; la RLS
protège tout accès direct avec la clé publique (navigateur, Realtime).

## Appliquer les migrations

Dans l'ordre des préfixes :

1. `20261018000100_referentiel_vins.sql` — types, fonctions, référentiel ;
2. `20261018000200_donnees_marche.sql` — sources, observations de marché ;
3. `20261018000300_catalogue_et_utilisateurs.sql` — profils, catalogue, caves,
   rapports, paniers, annonces, RLS, catégories initiales ;
4. `20261018000400_temps_reel.sql` — publication Realtime.

Avec la CLI Supabase : `supabase link --project-ref <ref>` puis
`supabase db push`. En local : `supabase start` puis `supabase db reset`.
Les migrations sont idempotentes (`if not exists`, `on conflict`). Une
nouvelle migration doit être datée après la dernière migration appliquée en
production (`supabase db push` refuse une version plus ancienne) ; quand le
code lit ses colonnes, elle est jouée **avant** le déploiement du code (voir
[l'ordre de déploiement](deployment.md#ordre-de-déploiement--migrations-avant-le-code-225)).

Aucune référence produit n'est insérée par les migrations : le catalogue est
alimenté par les administrateurs (`POST /api/products`).

## Promouvoir un administrateur

Le rôle est lu dans `app_metadata.role` (jamais `user_metadata`, modifiable
par l'utilisateur). Dans l'éditeur SQL du projet :

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role": "admin"}'::jsonb
where email = 'admin@example.com';
```

Ou avec l'API d'administration : `supabase.auth.admin.updateUserById(id, {
app_metadata: { role: 'admin' } })`. L'utilisateur doit se reconnecter pour
que son jeton porte le nouveau rôle.
