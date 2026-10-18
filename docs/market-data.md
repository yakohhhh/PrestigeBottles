# Données de marché : sources, synchronisation, cote

Ce document décrit la couche « données de marché » : d'où viennent les prix,
comment ils sont ingérés, comment la cote d'une bouteille est calculée et
comment l'exploiter. Schéma SQL : `supabase/migrations/2026101800*.sql`.
Contrat d'API : `backend/src/market-data/contract.ts`.

## Principes

- **Aucun scraping.** Seulement des API officielles, des flux sous licence
  (accord écrit), des données ouvertes et des imports administrateur dont les
  droits d'usage sont établis. Les sites dont les conditions l'interdisent
  (iDealwine, Vivino, sites des maisons de ventes) ne sont jamais aspirés :
  leurs résultats n'entrent que par flux licencié ou import au format modèle.
- **Aucune donnée inventée.** Sans source configurée, les réponses sont vides
  et l'état est explicite (`databaseConfigured: false`, source `ignore`,
  `basis: donnees-insuffisantes`). Le référentiel de départ
  (`supabase/seed/referentiel.sql`) ne contient aucun prix.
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
        │  appariement : LWIN → nom exact / alias → trigramme (search_wines, seuil 0,6)
        │  clé de déduplication → upsert par lots (on conflict dedup_key)
        ▼
  market_observations ──► MarketSummaryService.recompute()
                              │ wine_market_summary (cote, contexte, tendance, liquidité)
                              │ wine_valuations (historique si les preuves changent)
                              └ refresh_market_indices() → market_index_points
        │
        ▼ lecture (RLS publique) + Supabase Realtime
  MarketQueryService → /api/market/* (NestJS ou backend embarqué)
  SupabaseObservationsSource → moteur de valorisation des caves (insights, OCR)
```

Fichiers principaux (`backend/src/market-data/`) :

| Fichier | Rôle |
| --- | --- |
| `contract.ts` | Types et routes partagés avec le frontend |
| `registry.ts` | Miroir TS des lignes `market_sources` (statuts sans base) |
| `connectors/*.ts` | Un connecteur par source, interface `MarketConnector` |
| `http.ts` | `fetch` avec délai, reprises 429/5xx, `Retry-After`, budget, URL expurgées |
| `ingestion.service.ts` | Validation, conversion, éligibilité, appariement, écriture |
| `matcher.ts`, `reference.ts` | Appariement au référentiel, écriture producteurs / vins |
| `summary.ts`, `market-summary.service.ts` | Synthèse par millésime et historique |
| `market-sync.service.ts` | Orchestration, import administrateur |
| `market-query.service.ts` | Lecture publique (vues `market_wines`, `auction_results`) |
| `supabase-store.ts` | Seul accès base en écriture (clé secrète serveur) |
| `create-services.ts` | Assemblage commun NestJS / backend embarqué |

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
| `global-wine-score` | clé API | `wine_vintages.critic_score` | `GLOBAL_WINE_SCORE_TOKEN` | Plan d'API GlobalWineScore (10 requêtes / minute respectées). |
| `wine-searcher` | clé API | `prix_marchand` (moyenne, min, max) | `WINE_SEARCHER_API_KEY` | Contrat commercial « Trade API ». Contexte, jamais une vente. |
| `liv-ex` | clé API | `transaction_bourse`, `offre_bourse`, `demande_bourse` | `LIVEX_CLIENT_KEY`, `LIVEX_CLIENT_SECRET` | Adhésion Liv-ex + contrat Price Data API. |
| `ebay` | OAuth | `annonce_marketplace`, `vente_marketplace` | `EBAY_CLIENT_ID`, `EBAY_CLIENT_SECRET` | eBay API License Agreement ; Marketplace Insights sur accès accordé par eBay. |
| `idealwine` | licence | enchères | `IDEALWINE_FEED_URL`, `IDEALWINE_FEED_TOKEN` | Aucune API publique ; CGU interdisant la réutilisation : flux uniquement sur accord écrit. |
| `sothebys`, `christies`, `acker`, `zachys`, `bonhams`, `baghera`, `drouot`, `winebid` | licence | enchères | `<PREFIX>_FEED_URL`, `<PREFIX>_FEED_TOKEN` (préfixe = id en majuscules) | Flux licencié ou import au format modèle. |
| `hart-davis-hart` | licence | enchères | `HDH_FEED_URL`, `HDH_FEED_TOKEN` | Idem. |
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

**LWIN** — télécharger l'export CSV officiel depuis
<https://www.liv-ex.com/lwin/> (inscription gratuite), l'héberger à une URL
`https://` privée (bucket Supabase Storage signé, par exemple) et la renseigner
dans `LWIN_CSV_URL`. Colonnes lues par nom : `LWIN`, `STATUS`, `DISPLAY_NAME`,
`PRODUCER_TITLE`, `PRODUCER_NAME`, `WINE`, `COUNTRY`, `REGION`, `SUB_REGION`,
`COLOUR`, `TYPE`, `SUB_TYPE`, `DESIGNATION`, `CLASSIFICATION`. Seuls les
`TYPE` contenant « Wine » sont gardés (fortifiés → `vin_liquoreux`).
`LWIN_IMPORT_MODE=connus` (défaut) n'enrichit que les vins de producteurs déjà
présents ; `tous` crée aussi les producteurs, dans la limite de
`LWIN_MAX_ROWS` lignes (défaut 20 000) par passage. Un LWIN n'est rattaché
qu'à une correspondance exacte (jamais approchée).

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
| eBay | Compte développeur (developer.ebay.com), application de production ; demande spécifique pour Marketplace Insights. |
| Maisons de ventes, iDealwine | Accord écrit de diffusion des résultats (flux ou fichiers), à archiver ; référence du contrat dans la colonne `license`. |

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
  solliciter une API en panne à chaque passage.
- Après les sources : recalcul des synthèses des millésimes touchés, puis des
  synthèses de plus de 20 h (`MARKET_RECOMPUTE_STALE_LIMIT`, défaut 300), puis
  `refresh_market_indices()`.
- Administration : `POST /api/market/sync` (`{ "sourceId": "liv-ex" }` force une
  source ; corps vide = sources dues), `GET /api/market/sync-runs`.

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

`supabase/seed/referentiel.sql` (idempotent, aucun prix) : 60 appellations,
~100 producteurs et ~130 cuvées notoires (Bordeaux, Bourgogne, Champagne dont
non millésimés, Rhône, Loire, Alsace, grands vins étrangers), avec des alias
usuels pour l'appariement. Les codes LWIN et identifiants Wikidata sont
ajoutés ensuite par leurs connecteurs. À appliquer après les migrations :
`psql "$DATABASE_URL" -f supabase/seed/referentiel.sql` (ou éditeur SQL Supabase).

## Import administrateur

`POST /api/market/import` (rôle admin), corps JSON :

```json
{ "sourceId": "import-manuel", "format": "csv", "content": "wine_name,vintage,…" }
```

`sourceId` : `import-manuel` ou une source licenciée (`sothebys`, `drouot`…)
pour un fichier fourni par la maison elle-même. 5 000 lignes et 1 Mo au plus
par envoi. Réponse `ImportResult` : compteurs, statut (`succes`, `partiel`,
`echec`) et erreurs par ligne. Gabarits et description des colonnes :
[`docs/templates/`](templates/README.md).

## Pipeline d'ingestion

1. **Validation** : millésime (4 chiffres plausibles ou `NV`), date non future,
   devise ISO, prix positif.
2. **Spiritueux** refusés sur le libellé (`looksLikeSpirit`).
3. **Change** : `fx_rates` au jour de l'observation (7 jours de tolérance),
   sinon Frankfurter `/{date}` puis stockage ; échec → `taux_change_indisponible`.
4. **75 cl** : `price_eur_75cl = price_eur × 750 / volume_ml` (volume explicite,
   sinon celui du format) ; < 50 € → `prix_inferieur_seuil`.
5. **Appariement** : LWIN-11 / LWIN-7 ; clé normalisée exacte (nom, producteur
   + nom, alias `wines.metadata.aliases`, abréviations « Ch. », « Dom. »,
   « DRC ») départagée par le producteur ; sinon `search_wines` (trigrammes) avec
   similarité ≥ 0,6 et 0,05 d'écart avec le second candidat. Millésime absent
   d'un vin connu → créé. Vin absent → `vin_non_apparie`, sauf import / flux
   licencié portant `producer` + `wine_type` (création producteur + vin). Jamais
   de création depuis un titre d'annonce ou un agrégateur.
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
  (min, moyenne des prix individuels ou des moyennes publiées, max), annonces
  vues dans les 14 derniers jours (nombre, minimum), meilleure demande / offre
  de bourse des 30 derniers jours.
- **Tendance 12 mois** : médiane des ventes des 12 derniers mois vs les 12 mois
  précédents, en % ; nulle sans au moins 2 ventes dans chaque période.
- **Liquidité (0-100)** :
  `60 × min(1, ln(1 + n) / ln(25)) + 40 × (mois distincts avec vente / 12)`,
  n = ventes conclues des 12 derniers mois.
- **Éligibilité** (`is_eligible`, colonne générée) :
  `coalesce(estimate_mid, retail_avg_eur, listings_min_eur, last_sale_eur, 0) ≥ 50`.
- **Historique** (`wine_valuations`) : une ligne par jeu de preuves (empreinte
  SHA-256 des ventes retenues), uniquement s'il existe au moins une vente.
- **Indices** (`refresh_market_indices()`) : PB-ALL et par région, base 100 au
  premier point, à partir des synthèses éligibles `ventes-comparables`.

La valorisation des caves (`MarketValuationService`) lit les mêmes ventes via
`SupabaseObservationsSource` ; sans base ou sans assez de ventes, son repli
heuristique documenté (`basis: repli-heuristique`) reste inchangé.

## API de lecture

| Route | Accès | Réponse |
| --- | --- | --- |
| `GET /api/market/overview` | public | totaux, indices (variation 30 j / 12 mois), plus fortes hausses / baisses, dernières enchères, sources |
| `GET /api/market/wines` | public | `market_wines` paginé ; `eligibleOnly` vrai par défaut ; `search` tolérant (`search_wines`), `region`, `wineType`, `vintage`, `sortBy`, `sortOrder` |
| `GET /api/market/wines/:wineVintageId` | public | fiche, historique, ventes / offres / annonces séparées |
| `GET /api/market/auctions` | public | `auction_results` paginé (`region`, `wineType`, `sourceId`, `from`) |
| `GET /api/market/sources` | public | statut des sources (`configured` calculé depuis l'environnement) |
| `GET /api/market/barcode/:code` | public | identification Open Food Facts, sans prix |
| `GET /api/market/sync-runs` | admin | journal |
| `POST /api/market/sync`, `POST /api/market/import` | admin | voir plus haut |

Sans Supabase configuré, toutes les routes publiques répondent des structures
vides (`databaseConfigured: false`, sources issues du registre TypeScript) ;
la fiche d'un millésime répond 404.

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
| Toutes les sources `ignore`, « Base de données non configurée » | `NEXT_PUBLIC_SUPABASE_URL` ou `SUPABASE_SECRET_KEY` absent | Renseigner les deux côté serveur. |
| Source `ignore`, « Non configurée : X, Y » | Variables manquantes | Ajouter X, Y puis redéployer (lecture au runtime). |
| Route cron 401 | En-tête absent ou secret différent | Vérifier `CRON_SECRET` dans l'environnement Vercel (Production). |
| Route cron 503 | `CRON_SECRET` absent en production | Le définir (32 octets aléatoires). |
| Statut `partiel` récurrent | Budget de 50 s atteint | Réduire `*_MAX_QUERIES`, augmenter la fréquence du cron, ou `MARKET_SYNC_BUDGET_MS` si la fonction le permet. |
| Beaucoup de `vin_non_apparie` | Référentiel incomplet | Appliquer `supabase/seed/referentiel.sql`, importer LWIN, ajouter des alias (`wines.metadata.aliases`). |
| Beaucoup de `taux_change_indisponible` | Frankfurter injoignable | Vérifier l'accès sortant ; `FRANKFURTER_API_URL` pour un miroir. |
| `echec` « HTTP 401 » / « HTTP 403 » | Clé refusée par la source | Régénérer la clé ; vérifier le plan d'API. |
| Cote toujours `donnees-insuffisantes` | Moins de 3 ventes conclues en 36 mois | Normal tant que seules des offres sont connues ; brancher un flux d'enchères ou importer des résultats. |
| Synchronisation bloquée « déjà en cours » | Exécution interrompue il y a moins de 15 min | Attendre ; elle sera marquée `echec` au passage suivant. |
