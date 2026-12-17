# Données de marché : sources, synchronisation, cote

Ce document décrit la couche « données de marché » : d'où viennent les prix,
comment ils sont ingérés, comment la cote d'une bouteille est calculée et
comment l'exploiter. Schéma SQL : `supabase/migrations/202610*.sql`.
Contrat d'API : `backend/src/market-data/contract.ts`.

## Principes

- **Aucun scraping.** Seulement des API officielles, des flux sous licence
  (accord écrit), des données ouvertes et des imports administrateur dont les
  droits d'usage sont établis. Les sites dont les conditions l'interdisent
  (iDealwine, Vivino, sites des maisons de ventes) ne sont jamais aspirés :
  leurs résultats n'entrent que par flux licencié ou import au format modèle.
  Seule exception, encadrée : la source `faits-publics`, une liste relue en
  revue de code de faits publiés (résultat annoncé par une maison ou la presse,
  transaction publiée, prix public d'un monopole), relevés à la main, un par
  ligne, avec l'URL de leur page ; aucun robot, aucun texte copié
  ([donnees-faits-publics.md](donnees-faits-publics.md)).
- **Aucune donnée inventée.** Sans source configurée, les réponses sont vides
  et l'état est explicite (`databaseConfigured: false`, `storage`, source
  `ignore`, `basis: donnees-insuffisantes`). Sans Supabase, seules des données
  réelles de sources publiques sont collectées, en mémoire (voir « Mode
  mémoire »). Le référentiel de départ (`referentiel.data.ts` →
  `supabase/seed/referentiel.sql`) ne contient aucun prix.
- **Une offre n'est pas une vente.** Prix marchands, annonces et cotations de
  bourse sont publiés comme contexte ; seule une vente conclue
  (`REALIZED_KINDS`) entre dans l'estimation.
- **Périmètre** : vins et champagnes uniquement, 50 € minimum pour
  l'équivalent bouteille 75 cl (`backend/src/shared/eligibility.ts`, domaine SQL
  `prix_eligible`). Les spiritueux et les prix inférieurs sont refusés à l'ingestion.

## Architecture

```
                       ┌──────────── sources ────────────┐
  Vercel Cron / pg_cron│ Frankfurter (BCE)   Wikidata     │
  GET /api/cron/       │ LWIN (CSV)          GlobalWineScore
  market-sync ───────► │ Wine-Searcher       Liv-ex       │
  (Bearer CRON_SECRET) │ eBay                10 flux licenciés
  ou auto-sync.ts      │ Open Prices (ODbL)               │
  (mémoire / dév.)     │ Faits publics (jeu versionné)    │
                       │ Import admin (CSV/JSON)          │
                       └──────────────┬───────────────────┘
                                      │ connecteurs (market-data/connectors/*)
                                      ▼
  MarketSyncService.runDue()   ordre : change → référentiel → notes → prix → interne
        │  budget 50 s, garde « en_cours » 15 min, sources non configurées = ignore
        ▼
  MarketIngestionService.ingest()
        │  taux BCE (fx_rates, Frankfurter si date absente) → prix en €
        │  équivalent 75 cl (format / volume) → refus spiritueux / < 50 €
        │  produits à code-barres (Open Prices) → rattachement / création de la cuvée
        │  appariement : code-barres → LWIN → nom exact / alias → trigramme (search_wines, seuil 0,6)
        │  clé de déduplication → upsert par lots (on conflict dedup_key)
        ▼
  market_observations ──► MarketSummaryService.recompute()
                              │ wine_market_summary (cote, contexte, tendance, liquidité)
                              │ wine_valuations (historique si les preuves changent)
                              └ refresh_market_indices() → market_index_points
        │
        ▼ lecture (RLS publique) + Supabase Realtime
  MarketQueryService → /api/market/* (NestJS ou backend embarqué)
    └ sans Supabase : MemoryMarketQueries sur MemoryMarketStore (storage: memoire)
  SupabaseObservationsSource → moteur de valorisation des caves (insights, OCR)
    └ sans Supabase : MemoryObservationsSource sur le même MemoryMarketStore
```

Fichiers principaux (`backend/src/market-data/`) :

| Fichier | Rôle |
| --- | --- |
| `contract.ts` | Types et routes partagés avec le frontend |
| `registry.ts` | Miroir TS des lignes `market_sources` (statuts sans base) |
| `connectors/*.ts` | Un connecteur par source, interface `MarketConnector` |
| `http.ts` | `fetch` avec délai, reprises 429/5xx, `Retry-After`, budget, URL expurgées |
| `ingestion.service.ts` | Validation, conversion, éligibilité, appariement, écriture |
| `matcher.ts`, `reference.ts` | Appariement au référentiel (code-barres, LWIN, nom), écriture producteurs / vins |
| `barcode-product.ts` | Produits à code-barres : vin / champagne avéré, type, région, pays, nom de cuvée |
| `referentiel.data.ts` | Référentiel de départ, source unique (seed SQL généré, chargement mémoire) |
| `summary.ts`, `market-summary.service.ts` | Synthèse par millésime et historique |
| `market-sync.service.ts` | Orchestration, import administrateur |
| `market-query.service.ts` | Lecture publique (vues `market_wines`, `auction_results`) |
| `memory-store.ts`, `memory-query.service.ts` | Stockage et lecture en mémoire (Supabase non configuré, tests) |
| `supabase-store.ts` | Seul accès base en écriture (clé secrète serveur) |
| `create-services.ts` | Assemblage commun NestJS / backend embarqué, choix du stockage |
| `auto-sync.ts` | Synchronisation automatique dans le processus (mémoire, développement) |

## Sources

« Configurée » = toutes les variables `required_env` présentes côté serveur
(calculé à chaque requête, jamais stocké). Une source non configurée n'est
jamais appelée : son statut passe à `ignore` avec la liste des variables manquantes.

| Source (`id`) | Accès | Produit | Variables | Licence / précautions |
| --- | --- | --- | --- | --- |
| `frankfurter-bce` | public | `fx_rates` (USD, GBP, CHF, HKD, SGD, JPY, AUD, CAD, CNY) | aucune (`FRANKFURTER_API_URL` optionnelle) | Taux de référence BCE, API sans clé. |
| `wikidata` | public | `producers` (nom, `wikidata_id`, pays, région déduite, site) | aucune | CC0. Référentiel uniquement, jamais de prix. User-Agent descriptif obligatoire. |
| `lwin` | import | `producers`, `appellations`, `wines.lwin7` | `LWIN_CSV_URL` | Licence Creative Commons de Liv-ex ; fichier officiel téléchargé depuis liv-ex.com/lwin. Vins et fortifiés seulement. |
| `open-food-facts` | public | identification par code-barres (`GET /api/market/barcode/:code`) | aucune | ODbL ; jamais de prix ; pas de synchronisation. |
| `grapeminds` | clé API | rien en base : fiche du vin à la demande (`GET /api/market/wine-profile`) | `GRAPEMINDS_API_KEY` | Conditions grapeminds : ni stockage ni archivage, ni aspiration, ni enrichissement de bases externes ; attribution « Données grapeminds ». Jamais synchronisée (voir plus bas). |
| `global-wine-score` | clé API | `wine_vintages.critic_score` | `GLOBAL_WINE_SCORE_TOKEN` | Plan d'API GlobalWineScore (10 requêtes / minute respectées). |
| `wine-searcher` | clé API | `prix_marchand` (moyenne, min, max) | `WINE_SEARCHER_API_KEY` | Contrat commercial « Trade API ». Contexte, jamais une vente. |
| `open-prices` | public | `prix_marchand` (prix relevés en rayon / sur ticket), cuvées à code-barres | aucune | Open Prices d'Open Food Facts, base ODbL, API sans clé (attribution « Open Prices (Open Food Facts) », User-Agent identifiant l'application). Contexte, jamais une vente. |
| `liv-ex` | clé API | `transaction_bourse`, `offre_bourse`, `demande_bourse` | `LIVEX_CLIENT_KEY`, `LIVEX_CLIENT_SECRET` | Adhésion Liv-ex + contrat Price Data API. |
| `ebay` | OAuth | `annonce_marketplace`, `vente_marketplace` | `EBAY_CLIENT_ID`, `EBAY_CLIENT_SECRET` | eBay API License Agreement ; Marketplace Insights sur accès accordé par eBay. |
| `idealwine` | licence | enchères | `IDEALWINE_FEED_URL`, `IDEALWINE_FEED_TOKEN` | Aucune API publique ; CGU interdisant la réutilisation : flux uniquement sur accord écrit. |
| `sothebys`, `christies`, `acker`, `zachys`, `bonhams`, `baghera`, `drouot`, `winebid` | licence | enchères | `<PREFIX>_FEED_URL`, `<PREFIX>_FEED_TOKEN` (préfixe = id en majuscules) | Flux licencié ou import au format modèle. |
| `hart-davis-hart` | licence | enchères | `HDH_FEED_URL`, `HDH_FEED_TOKEN` | Idem. |
| `faits-publics` | public | `enchere_frais_inclus`, `enchere_marteau`, `transaction_bourse`, `prix_marchand` | aucune | Jeu versionné dans le code (`faits-publics.data.ts`) : faits publiés relevés à la main, URL de la page source par ligne, aucun texte copié ; retrait sur demande d'un ayant droit ([donnees-faits-publics.md](donnees-faits-publics.md)). |
| `import-manuel` | import | toutes natures sauf `vente_plateforme` | aucune | Fichiers dont les droits sont établis (colonne `license` obligatoire). |
| `prestige-bottles` | interne | `vente_plateforme` | aucune | Écrite par le déclencheur SQL `record_platform_sale` ; la synchronisation recalcule les synthèses des millésimes vendus. |

### Détails par connecteur

**Frankfurter** — `GET {FRANKFURTER_API_URL}/latest?base=EUR&symbols=…` à chaque
passage (toutes les 12 h) ; l'ingestion appelle `/{AAAA-MM-JJ}` pour une date
d'observation sans taux connu (taux du jour ouvré précédent jusqu'à 7 jours).

**Wikidata** — requête SPARQL sur les entités « winery » (Q156362 et
sous-classes, dont les maisons de champagne) situées en France, plus les
domaines étrangers ayant au moins `WIKIDATA_MIN_SITELINKS` articles (défaut 8),
`WIKIDATA_LIMIT` lignes (défaut 3000). Complète `wikidata_id` / site des
producteurs existants (même slug ou même nom) et crée les autres.

**LWIN** — le fichier officiel est public : Liv-ex le publie sur
`https://s3-eu-west-1.amazonaws.com/lwin-dictionary/latest/LWINdatabase.csv`
(49 Mo, 22 colonnes, ~213 000 lignes, régénéré au moins chaque jour ; le
formulaire de <https://www.liv-ex.com/lwin-database-download/> ne sert qu'à
recevoir les mises à jour, il renvoie ce même lien). Renseigner cette URL dans
`LWIN_CSV_URL` (ou celle d'un miroir Supabase Storage si l'on veut figer une
version relue). Licence **CC BY 4.0** (page de licence Liv-ex, lue le
2026-11-23) : l'attribution s'affiche là où les données sont montrées, pas
seulement dans cette documentation (#274). Texte exact :

> Identifiants LWIN et données descriptives : base LWIN de Liv-ex Ltd
> (liv-ex.com/lwin), licence CC BY 4.0 ; données adaptées par Prestige Bottles

Il est défini une seule fois, `LWIN_ATTRIBUTION` dans
`backend/src/market-data/contract.ts`, rattaché à la source `lwin` du registre
(`registry.ts`, champ `attribution`, à côté de `licenseNote`) et affiché par le
composant `components/source-attribution.tsx`, avec un lien vers la page LWIN
et vers le texte de la licence, sur : la page Marché (`/dashboard/marche`,
carte de la source dans le bloc « Sources de données »), la fiche bouteille
quand le vin rapproché porte un `lwin7`, l'aviso legal
(`/aviso-legal`, section « Fuentes de datos » / « Sources de données ») et l'administration des
sources. Il n'existe pas de page publique des sources. **Ne pas renseigner
`LWIN_CSV_URL` en production avant la mise en ligne de ces mentions.**
Un champ absent y vaut la chaîne `NA` : le connecteur la traite comme vide
(sinon « Chateau Margaux NA », producteurs « NA … »). Colonnes lues par nom : `LWIN`, `STATUS`, `DISPLAY_NAME`,
`PRODUCER_TITLE`, `PRODUCER_NAME`, `WINE`, `COUNTRY`, `REGION`, `SUB_REGION`,
`COLOUR`, `TYPE`, `SUB_TYPE`, `DESIGNATION`, `CLASSIFICATION`. Seuls les
`TYPE` contenant « Wine » sont gardés (fortifiés, Jerez compris → `vin_mute`).
`LWIN_IMPORT_MODE=connus` (défaut) n'enrichit que les vins de producteurs déjà
présents ; `tous` crée aussi les producteurs, dans la limite de
`LWIN_MAX_ROWS` lignes (défaut 20 000) par passage. `LWIN_COUNTRIES=ES`
(codes ou noms de pays, séparés par des virgules) restreint l'import à ces
pays **avant** le plafond : les autres lignes sont comptées
`pays_non_retenu`. Un LWIN n'est rattaché
qu'à une correspondance exacte (jamais approchée).

Rapport d'un passage `lwin` (#264) : `sync_runs.steps`, étape
`rapprochement`, détails `fiches_referentiel` (fiches lues après filtres),
`vins_apparies` (rapprochées d'un vin déjà au référentiel, par LWIN ou nom
exact), `vins_crees`, `vins_completes` (LWIN ou classement ajouté) et
`producteurs_crees` ; un compteur absent vaut 0. L'administration des sources
les affiche sous le passage (« N vin(s) apparié(s), N créé(s), N complété(s) ») ;
même contenu dans la réponse de `GET /api/market/sync-runs` et de la route cron.

#### Activation en production (#264)

1. **Attribution** : visible sur le site depuis #274 (fermé) ; rien à faire.
2. **Variables Vercel (Production)** :
   - `LWIN_CSV_URL=https://s3-eu-west-1.amazonaws.com/lwin-dictionary/latest/LWINdatabase.csv` ;
   - `LWIN_COUNTRIES=ES` (Espagne d'abord : 8 807 vins espagnols retenus, sous
     le plafond, statut `succes`) **ou** `LWIN_MAX_ROWS=200000` pour tous les
     pays (184 797 lignes retenues). Avec les valeurs par défaut (tous pays,
     plafond 20 000), chaque passage s'arrête aux 20 000 premières lignes du
     fichier et finit `partiel` : jamais `succes`, et les vins plus loin dans
     le fichier ne sont jamais lus ;
   - `LWIN_IMPORT_MODE` : laisser `connus` (défaut).
3. **Version** : le fichier `latest` est régénéré par Liv-ex ; sa version est
   la date `Last-Modified` de l'URL (`curl -sI "$LWIN_CSV_URL" | grep -i last-modified`).
   Lu le 2026-12-01 : `Last-Modified: Mon, 30 Nov 2026 18:46:11 GMT`,
   49 377 931 octets, 213 015 lignes de données. Pour figer une version relue,
   la copier dans un stockage privé (Supabase Storage) sous un nom daté et
   pointer `LWIN_CSV_URL` dessus.
4. **Premier passage** : depuis l'administration des sources, synchroniser la
   source `lwin` seule (`POST /api/market/sync` `{ "sourceId": "lwin" }`) :
   elle a alors tout le budget du passage. Ensuite, le cron Vercel
   (`/api/cron/market-sync`, chaque jour à 05:00 UTC, `vercel.json`) la
   relance quand elle est due, soit tous les 7 jours (`sync_interval_minutes`
   = 10080), en phase « référentiel », après les taux BCE.
5. **Contrôle** : passage `lwin` au statut `succes`, nombre de vins appariés
   dans le journal du passage (point précédent).

Fait le 2026-12-01 (variables `LWIN_CSV_URL` et `LWIN_COUNTRIES=ES` en
Production, redéploiement). Premier passage au cron du 2026-12-02 (05:59 UTC) :
`succes` en 17 s, 213 020 lignes lues, 8 807 fiches espagnoles retenues, 729
rapprochées, soit 725 vins avec un `lwin7` en base.

**Durée et budget.** Les deux routes (cron et administration) sont des
fonctions Vercel de `maxDuration` 60 s ; un passage dispose de
`MARKET_SYNC_BUDGET_MS` (50 s par défaut). Seul le téléchargement est borné
par ce budget (délai de 45 s au plus) ; l'écriture en base ne l'est pas. Mesure
locale du 2026-12-01 (Apple M5 Pro, Node 22, stockage en mémoire, fichier
réel, rien en production) :

| Réglage | Passage complet (téléchargement compris) | Dont calcul seul (fichier local) | Pic mémoire (RSS) | Fiches lues → appariés / créés / complétés | Écritures au 1er passage |
| --- | ---: | ---: | ---: | --- | --- |
| `LWIN_COUNTRIES=ES` | 3,4 s | 1,3 s | 1,3 Go | 8 807 → 93 / 636 / 89 | 89 mises à jour de vin, 3 appellations, 636 vins (2 lots de 500) |
| `LWIN_MAX_ROWS=200000` | 3,7 s | 1,9 s | 1,4 Go | 184 797 → 156 / 2 393 / 150 | 150 mises à jour de vin, 112 appellations, 2 393 vins (5 lots) |
| défaut (20 000) | — | 1,3 s | 1,3 Go | 20 000 → 109 / 835 / 107 (`partiel`) | 107 mises à jour de vin, 72 appellations, 835 vins (2 lots) |

Avec Supabase, chaque mise à jour de vin et chaque appellation créée est une
requête, l'une après l'autre : environ 100 requêtes au premier passage pour
l'Espagne, 270 pour tous les pays, plus la lecture paginée du référentiel. Le
premier passage tient dans les 50 s si une requête prend en moyenne moins
d'environ 460 ms (Espagne) ou 170 ms (tous pays) ; la latence réelle entre la
fonction (région `dub1`) et la base n'est pas mesurée ici. Les passages suivants
n'écrivent rien (mesuré : 0 écriture, toutes les fiches appariées) et ne font
que les lectures. Les chiffres ci-dessus viennent du référentiel de départ : la
base de production peut apparier davantage. Le pic de 1,3 à 1,4 Go est à
comparer à la mémoire de la fonction (réglage du projet Vercel, non fixé dans
`vercel.json`).

**Si le premier passage dépasse 60 s** (passage `en_cours`, puis `echec`
« Interrompue (délai de la fonction dépassé) » au bout de 15 min) : ses
écritures déjà faites restent valables (vins créés par slug sans doublon, LWIN
déjà posés) et le passage suivant reprend avec moins d'écritures. Pour finir
d'un coup : restreindre `LWIN_COUNTRIES=ES`, ou lancer la source `lwin` une fois
depuis un processus long (backend NestJS local ou job CI) avec les variables
serveur de production, `MARKET_SYNC_BUDGET_MS=600000` et
`MARKET_AUTO_SYNC_MINUTES=0` (sinon la synchronisation automatique de
développement lancerait toutes les sources dues), via
`POST /api/market/sync` `{ "sourceId": "lwin" }` (port 3001) avec un compte administrateur.

**GlobalWineScore** — `GET /globalwinescores/latest/?limit=100` avec
`Authorization: Token …`, au plus `GWS_MAX_PAGES` pages (défaut 5), une requête
toutes les 6 s. Note rattachée par LWIN-11 / LWIN-7 puis nom exact.

**Wine-Searcher** — l'URL et les paramètres exacts dépendent du contrat « Trade
API » souscrit : `WINE_SEARCHER_API_URL` (défaut
`https://api.wine-searcher.com/wine-select-api.lml`), paramètres `Xkey`,
`Xformat=J`, `Xwinename`, `Xvintage`, `Xcurrencycode`
(`WINE_SEARCHER_CURRENCY`, défaut EUR). Une requête par vin suivi × millésime,
au plus `WINE_SEARCHER_MAX_QUERIES` (défaut 50) par passage, fenêtre glissante
quotidienne sur l'ensemble des vins suivis. La lecture des champs est tolérante
(`price-average` / `price_average`…). **Hypothèse** : prix par bouteille 75 cl.
Clés de déduplication : `wine-searcher:{millésime}:{avg|min|max}:{jour}`.

**Liv-ex** — `POST {LIVEX_API_URL}{LIVEX_PRICE_DATA_PATH}` (défaut
`https://api.liv-ex.com/data/v1/priceData`), en-têtes `CLIENT_KEY`,
`CLIENT_SECRET`, `Accept: application/json`, corps `{ "lwin": [LWIN-11…],
"currency": "gbp" }` par lots de `LIVEX_BATCH_SIZE` (défaut 50). Seuls les
millésimes portant un `lwin11` sont interrogés. **Hypothèse documentée** : prix
Liv-ex par caisse ; la taille de caisse et la contenance sont lues dans la
réponse (`caseSize`, `bottleSize`, ou LWIN-18 = LWIN-11 + caisse sur 2 chiffres
+ contenance en ml sur 5 chiffres), sinon `LIVEX_DEFAULT_CASE_SIZE` (12) ×
75 cl. Le chemin exact et les noms de champs sont à confirmer avec la
documentation fournie à l'adhésion (lecture tolérante : `lastTrade`,
`bestBid`, `bestOffer`, `priceData` / `data` / `items`).

**eBay** — jeton d'application (client credentials, scope
`https://api.ebay.com/oauth/api_scope`), puis Browse API
`GET /buy/browse/v1/item_summary/search` par vin suivi et place de marché
(`EBAY_MARKETPLACES`, défaut `EBAY_FR,EBAY_GB,EBAY_DE`, en-tête
`X-EBAY-C-MARKETPLACE-ID`), filtre de prix ≈ 50 € convertis dans la devise du
site, catégories `EBAY_WINE_CATEGORY_IDS` (à déterminer par place de marché via
la Taxonomy API). Les titres sont filtrés : spiritueux exclus, millésime
identique exigé, ≥ 60 % des mots du nom du vin présents ; un lot (« x6 »,
« 6 bouteilles ») est ramené à la bouteille. Une annonce = une ligne mise à
jour à chaque passage (`ebay:annonce:{itemId}`). Avec `EBAY_MARKETPLACE_INSIGHTS=1`
(accès restreint accordé par eBay, scope `buy.marketplace.insights`), les ventes
conclues de `item_sales/search` deviennent des `vente_marketplace`.
Au plus `EBAY_MAX_QUERIES` (défaut 30) requêtes Browse par passage.

**Open Prices** — base ouverte de prix relevés par les contributeurs d'Open
Food Facts (photos d'étiquettes en rayon `PRICE_TAG`, tickets `RECEIPT`),
<https://prices.openfoodfacts.org>, données ODbL, API publique sans clé.
`GET {OPEN_PRICES_API_URL}/prices?product__categories_tags__contains=<catégorie>&price__gte=20&order_by=-date&size=100&page=N`
(défaut `https://prices.openfoodfacts.org/api/v1`, 100 = taille de page
maximale), une requête par seconde au plus (`OPEN_PRICES_MIN_INTERVAL_MS`),
pour chaque catégorie de `OPEN_PRICES_CATEGORIES` (défaut `en:wines`,
`en:champagnes`, `en:sparkling-wines`, `en:red-wines`, `en:white-wines`,
`en:rose-wines`), au plus `OPEN_PRICES_MAX_PAGES` pages (défaut 10) ;
dédoublonnage par identifiant de prix. Le seuil de requête (20, toutes
devises, `OPEN_PRICES_QUERY_MIN_PRICE`) laisse passer les demi-bouteilles ; le
seuil réel (50 € l'équivalent 75 cl) est appliqué après conversion BCE et
contenance (`product_quantity` + unité, sinon `quantity`, sinon libellé du
ticket ; contenance inconnue → `contenance_inconnue`). Un prix = une
observation `prix_marchand` : lieu = magasin OpenStreetMap, pays du magasin,
URL `https://prices.openfoodfacts.org/prices/{id}`, référence = id du prix,
licence `ODbL — Open Prices (Open Food Facts)` ; `raw` garde le type de
preuve, le libellé du ticket et le drapeau `discounted` (prix promotionnel
conservé mais signalé). Prix au kilo / de catégorie, doublons signalés par la
source (`duplicate_of`), spiritueux et produits hors catégories vin sont refusés.

*Référentiel depuis les codes-barres.* Open Prices est aussi une base de
référence : un produit avéré vin / champagne par ses catégories, avec une
marque, est rattaché (ou créé) dans l'ordre :
1. code-barres déjà connu (`wines.metadata.barcodes`) ;
2. nom exact de la cuvée construite (producteur canonique + mentions
   distinctives du nom commercial, sans répéter la marque ni « Champagne » :
   « Champagne Rosé Impérial » de « Moet & Chandon » → « Moët & Chandon Rosé
   Impérial ») ;
3. cuvée du même producteur dont tous les mots distinctifs figurent dans le
   nom du produit (« Krug Grande Cuvée 171ème Édition » → « Krug Grande
   Cuvée » du référentiel ; égalité = ambigu = pas de rattachement) ;
4. sinon création : producteur (marque ; rattachée à un producteur existant
   par clé exacte ou, avec au moins deux mots distinctifs, au seul producteur
   qui la prolonge : « Veuve Clicquot » → « Veuve Clicquot Ponsardin ») et
   cuvée ; type depuis les catégories (`en:champagnes` → champagne,
   `en:sparkling-wines` → effervescent, rosé, liquoreux, rouge, blanc) ; région
   Champagne pour un champagne, sinon appellation connue citée par une
   catégorie (`fr:saint-joseph`) ou indices de région, sinon « Autre » ; pays
   depuis `en:wines-from-…` (une région française reconnue implique FR). Sans
   type → `type_de_vin_inconnu`, sans origine établie → `origine_inconnue` :
   rien n'est créé. Sans mention distinctive, le nom reste honnête :
   « Ruinart (cuvée non précisée) ». Les libellés publiés sont gardés dans
   `metadata.sourceProductName` / `sourceBrand`.

*Millésime.* Les fiches produit portent rarement un millésime : le prix est
rattaché au millésime cité dans le nom (« Millésime 2011 ») sinon à une ligne
`NV`. Pour un vin tranquille, `NV` signifie ici « millésime non précisé par la
source » : le prix en rayon concerne le produit, quel que soit le millésime en
rayon ce jour-là.

**Faits publics** — `backend/src/market-data/faits-publics.data.ts`, lu par
`FaitsPublicsConnector` (aucun appel aux sites cités). Chaque ligne suit le
gabarit d'import (`parseTemplateJson`, mêmes contrôles qu'un import
administrateur) et nomme exactement un vin du référentiel ; `raw` garde le
titre et la date de la page source, la note de conversion (lot, caisse) et la
version du jeu (`jeu_de_donnees`). Les transactions de bourse publiées sont des
prix « in bond » (`includes_vat: false`, TVA `ht` dans `raw.canonique`), les
prix des monopoles sont TTC et restent du contexte (`prix_marchand`). Les taux
BCE des dates observées sont demandés en une requête Frankfurter par année
(`/{début}..{fin}`) et rendus dans `fxRates` ; en cas d'échec, avertissement
et repli date par date à l'ingestion. Passage quotidien, en tête de la phase
« prix » : rejeu idempotent (`faits-publics:<external_ref>`) qui ne réécrit que
les lignes nouvelles ou modifiées (empreinte `raw.empreinte`), une passe ratée
ou coupée par le budget est reprise au passage suivant (voir « Synchronisation »).
Règles de collecte, couverture et retrait :
[donnees-faits-publics.md](donnees-faits-publics.md).

**grapeminds** — API Wine de grapeminds
(<https://grapeminds.eu/developers/wine-api>), base
`GRAPEMINDS_API_URL` (défaut `https://api.grapeminds.eu/public/v1`), en-têtes
`Authorization: Bearer <GRAPEMINDS_API_KEY>`, `Accept: application/json`,
`Accept-Language: fr`. Elle décrit un vin : producteur, région, couleur et
type, cépages, description, notes de dégustation, accords mets-vins, profil
gustatif (sucrosité, acidité, tanins, alcool, corps, longueur, entiers de 1 à
10) et fenêtre de dégustation (`/drinking-periods/{id}?lang=fr`, `from` / `to`
en années **après le millésime**, converties en années civiles ; un vin non
millésimé n'a pas de fenêtre). Aucun prix.

*Consultation à la demande uniquement.* Les conditions
(<https://grapeminds.eu/terms-publicapi>) réservent les données à l'usage
interne de l'intégration et interdisent, sans accord écrit, leur stockage ou
archivage permanent, leur réutilisation hors de cet usage, l'aspiration en
masse et l'enrichissement de bases externes (ou l'entraînement d'IA). D'où :
- aucun connecteur dans `createConnectors()` : ni cron, ni synchronisation
  automatique, ni bouton « Synchroniser » (l'administration le désactive,
  `POST /market/sync` répond 400 « consultation à la demande uniquement
  (conditions grapeminds) ») ; la ligne `market_sources` (migration
  `20261019000600_source_grapeminds.sql`) ne sert qu'à afficher l'état ;
- rien n'est écrit dans Supabase ni dans le référentiel du marché ;
- un appel n'a lieu que lorsqu'un membre connecté ouvre la fiche d'une
  bouteille (`GET /api/market/wine-profile`, session requise, 10 appels /
  minute) : recherche, fiche, fenêtre, soit 3 appels au plus ;
- cache **en mémoire** du processus, par chemin et langue
  (`GRAPEMINDS_CACHE_TTL_MS`, défaut 24 h ; 500 entrées au plus,
  `GRAPEMINDS_CACHE_MAX_ENTRIES`), perdu au redémarrage ; les erreurs et le
  « contenu en cours de génération » ne sont pas mis en cache ; une fiche
  reçue sans texte français (grapeminds génère ses traductions à la demande,
  `contentLanguage: 'en'`) n'est gardée que 15 minutes ;
- attribution « Données grapeminds » avec lien sur la carte « Fiche du vin ».

*Quota.* Plan gratuit : 250 appels par **mois** partagés par toutes les clés du
compte (60 / minute, 5 / seconde, rafale de 10) ; chaque appel compte, `/ping`
compris. Le client lit `X-Monthly-Limit` / `X-Monthly-Remaining` et refuse
d'appeler dès qu'il reste `GRAPEMINDS_MIN_REMAINING` appels (défaut 5) :
statut `quota-epuise`. Un 429 n'est réessayé qu'une fois, et seulement si
`Retry-After` ≤ 2 s ; 401 / 403 → `non-autorise` ; erreur réseau ou délai
(`GRAPEMINDS_TIMEOUT_MS`, défaut 8 s) → `indisponible`. Un 404
`{ generating: true }` sur la fenêtre signifie qu'elle est en cours de
génération : la carte propose de réessayer (~30 s), sans relance automatique.
La clé n'apparaît jamais dans une URL, un message d'erreur ou un journal.

*Rapprochement.* La recherche (`/wines/search?q=`) ne trie pas comme on
l'attend : « Chateau Margaux » renvoie d'abord « Pavillon Rouge du Château
Margaux », puis « Pavillon Blanc » et « Château Rauzan-Gassies » rangé sous le
producteur « Chateau Margaux ». `pickGrapemindsMatch`
(`connectors/grapeminds-match.ts`) note chaque candidat : rappel des mots du
nom demandé, précision sur la partie cuvée du libellé (après la virgule),
bonus si le producteur du candidat figure dans la demande, pénalités pour les
mots forts absents de la demande (davantage pour « pavillon », « second »,
« blanc »…). « Rapprochement probable » au-dessus de 0,8 avec 0,05 d'avance sur
le vin suivant, « incertain » sinon (la carte demande de vérifier), aucun vin
retenu sous 0,5. Le membre peut choisir un autre candidat (`id=` : pas de
nouvelle recherche, confiance « choisi »).

**Flux licenciés** — `GET <PREFIX>_FEED_URL` avec
`Authorization: Bearer <PREFIX>_FEED_TOKEN`, réponse JSON (tableau d'`ImportRow`
ou `{ "rows": [...] }`) ou CSV aux en-têtes du gabarit. Seules les natures
d'enchères sont acceptées ; une ligne portant `producer` et `wine_type` peut
créer le vin absent du référentiel.

### Obtenir les accès

| Source | Démarche |
| --- | --- |
| LWIN | Formulaire de téléchargement sur liv-ex.com/lwin (gratuit, licence CC). |
| GlobalWineScore | Demande d'accès API sur globalwinescore.com (plans payants). |
| Wine-Searcher | Offre « Trade / API » sur wine-searcher.com/trade (contrat commercial). |
| Liv-ex | Adhésion marchand Liv-ex, puis activation de la Price Data API. |
| grapeminds | Compte développeur sur grapeminds.eu, clé API (plan gratuit : 250 appels / mois) ; usage soumis aux conditions de l'API publique (pas de stockage, attribution). |
| Open Prices | Aucune démarche : API publique ; respecter l'ODbL (attribution, partage à l'identique des bases dérivées) et un User-Agent identifiant (`OPEN_PRICES_USER_AGENT`). |
| Faits publics | Aucune démarche : relevé à la main selon les règles de [donnees-faits-publics.md](donnees-faits-publics.md), relu en revue de code. |
| eBay | Compte développeur (developer.ebay.com), application de production ; demande spécifique pour Marketplace Insights. |
| Maisons de ventes, iDealwine | Accord écrit de diffusion des résultats (flux ou fichiers), à archiver ; référence du contrat dans la colonne `license`. |

## Mode mémoire (Supabase non configuré)

Sans `NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SECRET_KEY`, `createMarketDataServices()`
choisit `MemoryMarketStore` (même contrat que `SupabaseMarketStore`) :

- le référentiel de départ (`referentiel.data.ts`) est chargé au démarrage ;
- les sources publiques sans clé se synchronisent dans la mémoire du
  processus : Frankfurter (taux BCE), Wikidata (producteurs), Open Prices
  (prix en rayon ≥ 50 € / 75 cl et cuvées à code-barres), faits publics
  (ventes et prix publiés, avec leur page source) ; les sources à clé
  restent `ignore` ; l'import administrateur fonctionne aussi ;
- synthèses, éligibilité (`is_eligible`) et indices
  (`refresh_market_indices()`) sont recalculés en TypeScript ;
- toutes les routes de lecture répondent avec des données
  (`MemoryMarketQueries`, mêmes projections que les vues SQL) et
  `databaseConfigured: false`, **`storage: 'memoire'`** : l'interface affiche
  « Données en mémoire (Supabase non configuré) : perdues au redémarrage ».

Les données sont perdues à chaque redémarrage (en développement, à chaque
rechargement de `ts-node-dev`) puis recollectées par la synchronisation
automatique. Sur Vercel sans Supabase, chaque instance de fonction a sa propre
mémoire. `MARKET_MEMORY_STORE=0` désactive ce mode (réponses vides,
`storage: 'aucun'`, synchronisations `ignore`). Sans au moins 3 ventes
conclues sur 36 mois, une cote reste `donnees-insuffisantes` (tendance et
liquidité nulles) : seuls les prix marchands (min / moyenne / max) et la
dernière vente connue sont publiés. Les ventes du jeu `faits-publics` suffisent
pour quelques dizaines de millésimes seulement (liste dans
[donnees-faits-publics.md](donnees-faits-publics.md)).

## Synchronisation automatique

`backend/src/market-data/auto-sync.ts` lance `runDue()` dans le processus
serveur : une première passe 3 s après le démarrage (NestJS :
`MarketDataModule.onApplicationBootstrap` ; Next embarqué : dès la construction
du backend embarqué, ou au premier appel `/api/market/*`), puis toutes les
`MARKET_AUTO_SYNC_MINUTES` minutes.

- Démarrage à froid en mode mémoire (#193) : tant que le stockage est vide,
  `MemoryObservationsSource` lance la première passe sans attendre le délai
  (`firstAutoSyncRun`) et l'attend au plus 25 s au total pour le processus (`FIRST_SYNC_WAIT_MS`, échéance partagée par toutes les valorisations qui attendent la même passe) ;
  tableau de bord, scan et valorisation d'une instance neuve ne répondent
  donc plus « données insuffisantes » faute de synchronisation. Au-delà, la
  valorisation part avec ce qui est déjà ingéré et la passe continue.

- Défaut : 60 min en mode mémoire et en développement ; désactivée en
  production avec Supabase (la planification reste au cron ci-dessous).
  `MARKET_AUTO_SYNC_MINUTES=0` la désactive partout.
- Une seule programmation par processus, jamais deux passes simultanées,
  jamais bloquante pour les requêtes ; minuteries `unref` (n'empêchent pas
  l'arrêt).
- Jamais pendant les tests (`NODE_ENV=test`, `VITEST`) ni pendant `next build`
  (`NEXT_PHASE=phase-production-build`).
- Budget d'une passe : `MARKET_AUTO_SYNC_BUDGET_MS` (défaut 240 s, hors
  contrainte serverless).
- En local, Next relaie `/backend-api` vers NestJS (:3001) : c'est le
  processus Nest qui collecte et sert les données (journal :
  `[market-data] synchronisation automatique …`).

## Synchronisation

- `GET /api/cron/market-sync` (Next, runtime Node, `maxDuration` 60 s),
  autorisé par `Authorization: Bearer ${CRON_SECRET}` (comparaison à temps
  constant ; 401 sinon ; 503 si `CRON_SECRET` manque en production ; ouvert en
  développement sans secret).
- Chaque passage exécute les sources **activées, configurées et dues**
  (`last_sync_at + sync_interval_minutes` dépassé) dans l'ordre change →
  référentiel → notes → prix → interne, dans `MARKET_SYNC_BUDGET_MS` (50 s par
  défaut). Une source qui ne tient plus dans le budget attend le passage suivant.
- Une synchronisation `en_cours` de moins de 15 min bloque sa source ; au-delà,
  elle est marquée `echec` (fonction interrompue).
- Statuts : `succes`, `partiel` (budget atteint ou erreurs partielles),
  `echec` (message expurgé, sans secret), `ignore` (non configurée, déjà en
  cours, base absente). `last_sync_at` est mis à jour même en échec, pour ne pas
  solliciter une API en panne à chaque passage — sauf écriture coupée par le
  budget (ci-dessous).
- Écriture dans le budget : les observations sont écrites par lots de 250 et
  l'échéance est vérifiée entre deux lots, 3 s avant la fin du budget
  (`INGEST_RESERVE_MS`). Ce qui ne tient pas est **reporté** (journal :
  `stockage.reportees`) : le passage est clos `partiel` avec le message
  « Budget de temps atteint : N observation(s) reportée(s) au passage
  suivant », jamais laissé `en_cours` ; `last_sync_at` n'avance pas, la source
  reste due et reprend au passage suivant. La réconciliation d'un jeu complet
  (`dataset-withdrawal.ts`) attend le passage qui termine.
- Resynchronisation sans réécriture : chaque observation porte l'empreinte de
  son contenu (`raw.empreinte`, sha-256 de la ligne hors `sync_run_id`). Une
  observation déjà en base avec la même clé et la même empreinte n'est pas
  réécrite (`stockage.inchangees`) : rejouer le même jeu n'écrit rien, et un
  passage coupé reprend là où il s'est arrêté sans état à conserver. Un
  changement de contenu (ligne corrigée, version du jeu, code du pipeline)
  change l'empreinte : la ligne est réécrite. Les millésimes des lignes
  inchangées gardent leur recalcul quotidien (synthèse absente ou de plus de
  20 h).
- Lots plutôt qu'une requête par ligne : millésimes nouveaux créés par lots
  de 500 (`ensureVintages`), taux BCE lus par devise et par période
  (`FxService.preload`, une page de 1 000 taux) et seuls les taux absents ou
  changés écrits, empreintes lues par pages pour une source à jeu complet.
- Repli Frankfurter date par date (taux absent de `fx_rates`) borné : chaque
  appel reçoit l'échéance (réserve d'écriture comprise) et un premier échec
  coupe le repli pour le reste du passage. Frankfurter en panne ne coûte plus
  ~2 s par date sans taux (passage coupé à 60 s et laissé `en_cours`) : les
  lignes concernées sont refusées `taux_change_indisponible` et reprises au
  passage suivant, les autres sont écrites.
- Après les sources : recalcul des synthèses des millésimes touchés, puis des
  synthèses de plus de 20 h (`MARKET_RECOMPUTE_STALE_LIMIT`, défaut 300), puis
  `refresh_market_indices()`.
- Administration : `POST /api/market/sync` (`{ "sourceId": "liv-ex" }` force une
  source ; corps vide = sources dues), `GET /api/market/sync-runs`.

Coût mesuré de `faits-publics` (requêtes PostgREST comptées par
`market-sync-budget.spec.ts` sur `SupabaseMarketStore` et une base simulée ;
durée estimée à 30–80 ms par requête, plus 6 appels Frankfurter) :

| Passage | Avant (2026-12-01) | Après |
| --- | ---: | ---: |
| 1 190 lignes, base à 167 observations (production) | 1 517 requêtes, 46–121 s : coupé à 60 s | 59 requêtes, 2–5 s |
| 1 190 lignes, base vide (référentiel seul) | 1 741 requêtes, 52–139 s | 63 requêtes, 2–5 s |
| Même jeu, cron du lendemain | 147 requêtes, 4–12 s | 53 requêtes (synthèses seules), 2–4 s |
| Même jeu, relance le même jour | 147 requêtes | 26 requêtes, aucune écriture de données |
| 1 600 lignes (veille suivante, +410) | 262 requêtes | 60 requêtes |

Avant : deux requêtes par millésime nouveau (lecture puis création,
`ensureVintage`, 90 % du total) et une par date en devise (`findFxRate`).

Déclenchement manuel (par exemple après avoir ajouté une clé) :

```bash
curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://<domaine>/api/cron/market-sync
```

### Planification

`vercel.json` déclare un cron quotidien à 05:00 UTC, compatible avec l'offre
Hobby (un déclenchement par jour). Sur l'offre Pro, rapprocher la fréquence :

```json
{ "crons": [{ "path": "/api/cron/market-sync", "schedule": "*/15 * * * *" }] }
```

Les intervalles par source (`market_sources.sync_interval_minutes`) restent
la limite réelle : un passage toutes les 15 min n'appelle Liv-ex qu'une fois par jour.

Alternative sans dépendre de Vercel Cron : `pg_cron` + `pg_net` dans Supabase
(extensions à activer dans le tableau de bord). Stocker le secret dans Vault :

```sql
select vault.create_secret('<CRON_SECRET>', 'market_sync_cron_secret');

select cron.schedule(
  'market-sync',
  '*/15 * * * *',
  $$
  select net.http_get(
    url := 'https://<domaine>/api/cron/market-sync',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'market_sync_cron_secret')
    ),
    timeout_milliseconds := 60000
  );
  $$
);
-- Arrêt : select cron.unschedule('market-sync');
```

## Référentiel de départ

Source unique : `backend/src/market-data/referentiel.data.ts` (idempotent,
aucun prix) : 80 appellations, 181 producteurs et 284 cuvées notoires
(Bordeaux, Bourgogne, Champagne dont non millésimés, Rhône, Loire, Alsace,
grands vins étrangers dont 155 espagnols : Ribera del Duero, Rioja, Priorat,
Toro, Bierzo, Jerez et Manzanilla, Rías Baixas, Penedès, Cava et Corpinnat,
autres DO — pilote Espagne, voir `docs/referentiel-espagne.md`), avec des
alias usuels pour l'appariement. Les codes
LWIN et identifiants Wikidata sont ajoutés ensuite par leurs connecteurs.
Le seed contient aussi les 149 indications géographiques espagnoles de vin
(eAmbrosia × MAPA, `ig-espagne.data.ts`, table `geographical_indications`) :
voir `docs/referentiel-espagne.md`.

- `supabase/seed/referentiel.sql` est **généré** :
  `node scripts/generate-referentiel-seed.mjs` (Node ≥ 22.18 lit le module
  TypeScript directement) ; `--check` échoue si le SQL n'est plus à jour (un
  test le vérifie). Ne pas éditer le SQL à la main.
- Le stockage en mémoire charge le même module au démarrage.
- À appliquer après les migrations :
  `psql "$DATABASE_URL" -f supabase/seed/referentiel.sql` (ou éditeur SQL Supabase).

## Import administrateur

`POST /api/market/import` (rôle admin), corps JSON :

```json
{ "sourceId": "import-manuel", "format": "csv", "content": "wine_name,vintage,…" }
```

`sourceId` : `import-manuel` ou une source licenciée (`sothebys`, `drouot`…)
pour un fichier fourni par la maison elle-même (règle `isImportableSource`, la
même pour l'écran `/admin/sources` ; LWIN n'en fait pas partie). 5 000 lignes
par envoi, et 1 Mo pour le corps JSON entier (`MAX_JSON_BODY_BYTES`) :
l'échappement des guillemets et des retours à la ligne compte, l'écran le
vérifie avant l'envoi. Réponse `ImportResult` : compteurs, statut (`succes`,
`partiel`, `echec`) et erreurs par ligne. En CSV, le numéro est celui de la
ligne du fichier, en-tête compris (en-tête = ligne 1) ; en JSON, le rang de
l'élément dans le tableau (1 = premier) ; 0 pour une erreur qui porte sur tout
le fichier. Gabarits et description des colonnes :
[`docs/templates/`](templates/README.md).

## Pipeline d'ingestion

Schéma canonique, convention de prix, journal par étape (`sync_runs.steps`)
et démonstration reproductible : voir [pipeline-donnees.md](pipeline-donnees.md).

1. **Validation** : millésime (4 chiffres plausibles ou `NV`), date non future,
   devise ISO, prix positif.
2. **Spiritueux** refusés sur le libellé (`looksLikeSpirit`).
3. **Change** : `fx_rates` au jour de l'observation (7 jours de tolérance),
   sinon Frankfurter `/{date}` puis stockage ; échec → `taux_change_indisponible`.
4. **75 cl** : `price_eur_75cl = price_eur × 750 / volume_ml` (volume explicite,
   sinon celui du format) ; < 50 € → `prix_inferieur_seuil`.
5. **Appariement** : code-barres (`wines.metadata.barcodes`) ; LWIN-11 / LWIN-7 ; clé normalisée exacte (nom, producteur
   + nom, alias `wines.metadata.aliases`, abréviations « Ch. », « Dom. »,
   « DRC ») départagée par le producteur ; sinon `search_wines` (trigrammes) avec
   similarité ≥ 0,6 et 0,05 d'écart avec le second candidat, parmi les vins de
   même mention de vieillissement espagnole que le libellé (une Reserva n'est
   jamais une Gran Reserva, voir `docs/referentiel-espagne.md`). Millésime absent
   d'un vin connu → créé. Vin absent → `vin_non_apparie`, sauf import / flux
   licencié portant `producer` + `wine_type` (création producteur + vin) et
   produit à code-barres d'une base de référence (Open Prices, voir plus haut).
   Jamais de création depuis un titre d'annonce ou un agrégateur de prix.
6. **Déduplication** : `source:référence externe`, sinon
   `source:h:sha256(vin, millésime, nature, prix, devise, jour, lieu, lot, format)`.
   Upsert par lots de 500 `on conflict (dedup_key)` ; les doublons d'un même lot
   sont fusionnés (le dernier l'emporte) ; inserts et mises à jour sont comptés séparément.
7. **Journal** : `sync_runs` (compteurs, `rejection_reasons`), puis
   `market_sources.last_*` et `observations_count`.

## Cote et synthèse (`wine_market_summary`)

Calcul par millésime (`backend/src/market-data/summary.ts`), même moteur que
la valorisation des caves (`computeComparableStats`) :

- **Estimation** (`estimate_low/mid/high`) : uniquement les ventes conclues
  (`enchere_*`, `transaction_bourse`, `vente_marketplace`, `vente_plateforme`)
  des 36 derniers mois. Prix ramenés à 75 cl, pondérés par récence (demi-vie
  12 mois) et format (0,7 hors bouteille) ; médiane pondérée et P25 / P75. Un
  prix marteau dont la commission est connue est majoré de celle-ci.
  **Moins de 3 ventes ⇒ `donnees-insuffisantes`**, estimations nulles,
  `insufficient_reason` explicite.
- **Dernière vente** : prix 75 cl, date, lieu.
- **Contexte** (jamais dans l'estimation) : prix marchands des 90 derniers jours
  (365 jours pour Open Prices, relevés participatifs épars :
  `RETAIL_WINDOW_DAYS_BY_SOURCE`) (min, moyenne des prix individuels ou des
  moyennes publiées, max), annonces
  vues dans les 14 derniers jours (nombre, minimum), meilleure demande / offre
  de bourse des 30 derniers jours.
- **Tendance 12 mois** : médiane des ventes distinctes des 12 derniers mois vs
  les 12 mois précédents, en % ; nulle sans au moins 2 ventes dans chaque
  période. Même calcul que la cave (`market/liquidity.ts`, #258).
- **Liquidité (0-100)**, sur les ventes retenues par la cote (36 mois), même
  calcul que la cave (#258, détail dans [valuation.md](valuation.md#liquidité-et-tendance-258)) :
  volume `50 × min(1, ventes distinctes / 12)` + maisons `20 × min(1, maisons / 4)`
  + fréquence selon le délai moyen entre deux ventes (≤ 30 j → 30, ≤ 90 → 22,
  ≤ 180 → 15, ≤ 365 → 8) ; nulle (inconnue) sous 3 ventes distinctes conclues
  sur 36 mois, le minimum de la cote.
- **Éligibilité** (`is_eligible`, colonne générée) :
  `coalesce(estimate_mid, retail_avg_eur, listings_min_eur, last_sale_eur, 0) ≥ 50`.
- **Historique** (`wine_valuations`) : une ligne par jeu de preuves (empreinte
  SHA-256 des ventes retenues), uniquement s'il existe au moins une vente.
  Le détail `comparables` (source, prix, date, maison, référence de chaque
  vente) n'est lisible que par le serveur ; une ligne qui cite une vente
  retirée du jeu de sa source est supprimée (`dataset-withdrawal.ts`).
- **Indices** (`refresh_market_indices()`, ou son équivalent TypeScript en
  mode mémoire) : PB-ALL, par région et PB-ES, base 100 au premier point, à
  partir des synthèses éligibles `ventes-comparables`. Un indice n'est publié
  qu'à partir de 3 vins cotés (`MIN_INDEX_CONSTITUENTS`) ; chaque recalcul
  repart des cotes courantes et supprime toute la série d'un indice retombé
  sous ce seuil (#252 : plus de « 100 pts » figé après le retrait de ventes).
  `GET /api/market/overview` liste ces indices dans `unavailableIndices`
  (« indice indisponible : X vins cotés, 3 requis »).
- **Compteur des sources** (`market_sources.observations_count`) : observations
  actives seulement, recompté après une écriture ou une réconciliation du jeu.

Rapprochement d'une bouteille de cave (#254) : un nom identique, un alias
sans ambiguïté ou les mêmes mots dans un autre ordre (« Chambertin Armand
Rousseau ») donnent un rapprochement `certain`. Une similarité approchée reste
`a-confirmer` : la cote du vin proposé n'est attribuée à la bouteille (valeur
de marché, plus-value, top 5, rapport et seuil expert) qu'après « C'est bien ce
vin » sur sa fiche (`PUT /api/insights/bottles/:id/market-match`). La décision
(`confirmer` / `infirmer`) est enregistrée dans `cellar_bottles.scan_decision`
et `scan_wine_id` (identifiant du vin rapproché) ; les bouteilles à confirmer
sont comptées à part (`coverage.bottlesToConfirm`). Une bouteille au
rapprochement infirmé n'attend plus de décision : sans cote, elle compte parmi
les bouteilles sans cote (`coverage.bottlesWithoutMarketValue`). Règle unique :
`backend/src/market/match-status.ts`.

La valorisation des caves (`MarketValuationService`) lit les mêmes ventes via
`SupabaseObservationsSource`, ou sans Supabase via `MemoryObservationsSource`
(stockage mémoire du processus, celui des pages Marché) : la fiche d'une
bouteille de cave affiche la même cote que la page Marché. Avec moins de 3
ventes conclues, elle renvoie `donnees-insuffisantes`, sans aucun montant.

## API de lecture

| Route | Accès | Réponse |
| --- | --- | --- |
| `GET /api/market/overview` | public | totaux, indices (variation 30 j / 12 mois), plus fortes hausses / baisses, dernières enchères, sources |
| `GET /api/market/wines` | public | `market_wines` paginé (`page`, `pageSize`) ; `eligibleOnly` vrai par défaut ; `search` tolérant (`search_wines`), classé par pertinence sans `sortBy` : nom ou alias identique, nom qui commence par la recherche, nom qui la contient, puis similarité (#260) ; `region`, `wineType`, `vintage`, `sortBy`, `sortOrder` |
| `GET /api/market/wines/:wineVintageId` | public | fiche, historique, ventes / offres / annonces séparées |
| `GET /api/market/auctions` | public | `auction_results` paginé (`region`, `country` = toutes les régions d'un pays de la taxonomie, `wineType`, `sourceId`, `from`) ; `regionCounts` : adjudications par région pour les onglets de la page Marché (`auction_region_counts()`, `null` si la fonction manque) (#260) |
| `GET /api/market/sources` | public | statut des sources (`configured` calculé depuis l'environnement) |
| `GET /api/market/barcode/:code` | public | identification Open Food Facts, sans prix |
| `GET /api/market/wine-profile?name=&vintage=&appellation=&producer=&id=` | session, 10 / min | fiche du vin grapeminds (`WineProfile`) : `status` (`ok`, `non-configure`, `introuvable`, `quota-epuise`, `non-autorise`, `indisponible`), vin rapproché et confiance, candidats, cépages, description, accords, profil gustatif, fenêtre en années civiles, quota, attribution ; jamais stockée |
| `GET /api/market/sync-runs` | admin | journal |
| `POST /api/market/sync`, `POST /api/market/import` | admin | voir plus haut |

`MarketOverview.storage` (`supabase` | `memoire` | `aucun`) indique où vivent
les données. Sans Supabase configuré, les routes lisent le stockage en mémoire
(`storage: 'memoire'`, voir « Mode mémoire ») ; avec `MARKET_MEMORY_STORE=0`,
elles répondent des structures vides (`databaseConfigured: false`, sources
issues du registre TypeScript) et la fiche d'un millésime répond 404.

Mode embarqué (Vercel) : `lib/server/market-routes.ts` expose
`handleMarketRoute(request, path, user)` (mêmes services, mêmes DTO), appelé
par `app/api/embedded/[...path]/route.ts` ; les services sont assemblés par
`createMarketDataServices()` (`backend/src/market-data/create-services.ts`).

## Temps réel

Publication `supabase_realtime` (migration 4/4) : `market_observations`,
`wine_market_summary`, `market_index_points`, `market_sources`, `sync_runs`
(lecture admin seulement, RLS). Un client abonné à `wine_market_summary`
voit la cote évoluer à la fin de chaque synchronisation ; `market_sources`
reflète les statuts en direct.

## Variables d'environnement

Voir la section « Données de marché » de `.env.example`. Toutes sont
facultatives : seules les sources dont les variables sont présentes sont
appelées. `CRON_SECRET` est obligatoire en production pour la route cron.

## Dépannage

| Symptôme | Cause probable | Action |
| --- | --- | --- |
| Toutes les sources `ignore`, « Base de données non configurée » | Ni Supabase ni mode mémoire (`MARKET_MEMORY_STORE=0`) | Renseigner `NEXT_PUBLIC_SUPABASE_URL` et `SUPABASE_SECRET_KEY`, ou retirer `MARKET_MEMORY_STORE=0`. |
| Page Marché vide en local sans Supabase | Première passe automatique pas encore terminée, ou `MARKET_AUTO_SYNC_MINUTES=0` | Attendre quelques secondes après le démarrage de Nest (journal `[market-data]`) ; vérifier l'accès sortant à prices.openfoodfacts.org. |
| Open Prices : beaucoup de `prix_inferieur_seuil` | Normal : la base couvre surtout la grande distribution | Seuls les prix ≥ 50 € / 75 cl sont gardés. |
| Source `ignore`, « Non configurée : X, Y » | Variables manquantes | Ajouter X, Y puis redéployer (lecture au runtime). |
| Route cron 401 | En-tête absent ou secret différent | Vérifier `CRON_SECRET` dans l'environnement Vercel (Production). |
| Route cron 503 | `CRON_SECRET` absent en production | Le définir (32 octets aléatoires). |
| Statut `partiel` récurrent | Budget de 50 s atteint | Réduire `*_MAX_QUERIES`, augmenter la fréquence du cron, ou `MARKET_SYNC_BUDGET_MS` si la fonction le permet. « N observation(s) reportée(s) » : la source reprend seule au passage suivant (`last_sync_at` inchangé) ; `POST /api/market/sync` avec son `sourceId` la termine sans attendre. |
| `lwin` toujours `partiel` | Plafond `LWIN_MAX_ROWS` (20 000) atteint : seules les premières lignes du fichier sont lues | `LWIN_COUNTRIES=ES` ou `LWIN_MAX_ROWS=200000` (« Activation en production », section LWIN). |
| Beaucoup de `vin_non_apparie` | Référentiel incomplet | Appliquer `supabase/seed/referentiel.sql`, importer LWIN, ajouter des alias (`wines.metadata.aliases`). |
| Beaucoup de `taux_change_indisponible` | Frankfurter injoignable | Vérifier l'accès sortant ; `FRANKFURTER_API_URL` pour un miroir. |
| `echec` « HTTP 401 » / « HTTP 403 » | Clé refusée par la source | Régénérer la clé ; vérifier le plan d'API. |
| Cote toujours `donnees-insuffisantes` | Moins de 3 ventes conclues en 36 mois | Normal tant que seules des offres sont connues ; brancher un flux d'enchères ou importer des résultats. |
| Synchronisation bloquée « déjà en cours » | Exécution interrompue il y a moins de 15 min | Attendre ; elle sera marquée `echec` au passage suivant. |
