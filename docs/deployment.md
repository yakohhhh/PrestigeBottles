# Déploiement

Le navigateur appelle `/backend-api/*`. Ce route handler authentifie l'identité
IP transmise à NestJS ; les requêtes métier portent le cookie HttpOnly ou un
Bearer JWT. Il ne recopie jamais les en-têtes IP/proxy fournis par le client.

| Mode | Configuration | API |
| --- | --- | --- |
| Local | Défaut | NestJS `http://127.0.0.1:3001/api` |
| Embarqué | `VERCEL=1` ou `EMBEDDED_BACKEND=1`, sans URL externe | Services métier dans Next |
| Externe | `BACKEND_ORIGIN=https://backend.example` ou `BACKEND_INTERNAL_URL=https://backend.example/api` | Backend configuré |

`BACKEND_INTERNAL_URL` a priorité et inclut `/api`. Avec `BACKEND_ORIGIN` seul,
ce suffixe est ajouté. Les API métier utilisent cette cible ; lorsque Supabase
est configuré, l'authentification web contacte directement Supabase côté serveur.
La configuration est lue au runtime ; redéployer après changement des variables Vercel.
L'API `/api/embedded/*` est désactivée quand un backend externe est configuré.

## Configuration

- `NEXT_PUBLIC_SITE_URL` : origine publique du site (par exemple
  `https://prestigebottles.example`), utilisée pour les URL canoniques, le
  sitemap et `robots.txt`. Sur Vercel, l'URL de production fournie par la
  plateforme est utilisée si cette variable est absente.
- `AUTH_SECRET` : secret aléatoire partagé entre Next et Nest (32 octets minimum,
  par exemple `openssl rand -hex 32`). Obligatoire en production, jamais public.
- `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` : même projet
  sur Next et Nest. Voir [configuration Auth](auth-configuration.md) pour les
  emails, les adresses de retour et Google.
- `SUPABASE_SECRET_KEY` : clé secrète (`sb_secret_…`) du même projet, côté
  serveur uniquement (jamais `NEXT_PUBLIC_`). Elle active la persistance du
  catalogue, des caves, rapports, paniers et annonces ; sans elle, ces données
  restent en mémoire. L'ancienne `SUPABASE_SERVICE_ROLE_KEY` est acceptée.
  Voir [la base de données](database.md) (migrations, RLS, administrateurs).
- `ADMIN_EMAIL` / `ADMIN_PASSWORD` : création facultative d'un administrateur
  dans le mode démo sans Supabase uniquement (12 caractères minimum).
- `OLLAMA_URL` : optionnel ; sinon Tesseract sur Vercel.
- `OLLAMA_SCAN_MODEL` (ou `OLLAMA_MODEL`) : modèle Ollama du scan ; sans
  modèle explicite, aucun appel Ollama (plus de modèle par défaut).
- `OCR_LANGS` : langues Tesseract, `spa+fra+eng` par défaut.
- `TESSDATA_PATH` : dossier ou URL des modèles Tesseract. **Production (Vercel) :
  `TESSDATA_PATH=https://tessdata.projectnaptha.com/4.0.0`** (modèles `spa`,
  `fra`, `eng` de `OCR_LANGS`), dans les environnements Production et Preview.
  Avec une URL, les modèles sont mis en cache dans `os.tmpdir()` (`/tmp`, seul
  dossier inscriptible sur Vercel) : un téléchargement par instance, pas par
  scan. Sans cette variable ni modèles déployés, l'OCR est indisponible en
  production (aucun téléchargement silencieux) et tous les scans s'abstiennent :
  voir [le scan](scan.md) et [les modèles OCR](repository.md#modèles-ocr).
- `REPORT_EXPERT_THRESHOLD` : seuil de revue des rapports, 10 000 EUR par défaut.
- `METRICS_TOKEN` : Bearer exigé par `GET /metrics` (Prometheus). Obligatoire en
  production, sinon l'endpoint est refusé. Voir [le monitoring](monitoring.md).

## Ordre de déploiement : migrations avant le code (#225)

Le code de #225 lit et écrit des colonnes créées par trois migrations ; une
quatrième retire aux visiteurs la lecture du détail des comparables de
l'historique des cotes. Elles doivent être **appliquées à la base de
production avant le déploiement du code** (`supabase db push`, voir
[la base de données](database.md)) :

| Migration | Colonnes | Si le code arrive avant |
| --- | --- | --- |
| `20261123000100_observations_base_fiscale.sql` | `market_observations.tax_country`, `price_tax_basis`, `includes_excise` | les lectures d'observations (cave, page Marché, synthèses) échouent ou tombent en « données insuffisantes » pour toutes les cotes |
| `20261123000200_dictionnaire_colonnes.sql` | commentaires de colonnes, notes de licence des sources (aucune colonne) | sans effet sur le code, mais le dictionnaire de la base ne correspond plus à la doc |
| `20261123000300_cave_decision_scan.sql` | `cellar_bottles.scan_decision`, `scan_decision_reason`, `scan_wine_id`, `scan_engine`, `scan_corrected` et leurs contraintes | l'ajout d'une bouteille scannée à la cave échoue (colonnes inconnues) |
| `20261123000400_historique_cotes_comparables_prive.sql` | aucune colonne : `wine_valuations.comparables` (copies des ventes retenues : source, prix, date, maison, référence) n'est plus lisible par `anon` ni `authenticated`, les autres colonnes le restent | sans effet sur le code (clé secrète) ; tant qu'elle n'est pas appliquée, le détail des comparables reste lisible avec la clé publique |

Elles sont numérotées après `20261117000300_indice_espagne.sql`, dernière
migration déjà appliquée en production : `supabase db push` refuse une
migration plus ancienne que la dernière jouée. Toutes sont idempotentes.

Ordre à suivre :

1. Appliquer les migrations 20261123000100 à 20261123000400 (`supabase db push`
   sur le projet de production), puis vérifier les colonnes :
   `select column_name from information_schema.columns where table_name in
   ('market_observations', 'cellar_bottles') and (column_name like 'scan_%' or
   column_name in ('tax_country', 'price_tax_basis', 'includes_excise'));`
   (8 lignes attendues), et les droits de lecture de l'historique des cotes :
   `select has_column_privilege('anon', 'public.wine_valuations', 'comparables',
   'select') as anon_comparables, has_column_privilege('authenticated',
   'public.wine_valuations', 'comparables', 'select') as membre_comparables,
   has_column_privilege('anon', 'public.wine_valuations', 'estimate_mid',
   'select') as anon_cote;` (attendu : `false`, `false`, `true`).
2. Définir `TESSDATA_PATH=https://tessdata.projectnaptha.com/4.0.0` sur Vercel
   (Production et Preview).
3. Déployer le code (fusion sur `main`).
4. Lancer la synchronisation de la source `faits-publics`
   (`POST /api/market/sync` avec `{ "sourceId": "faits-publics" }`, compte
   administrateur) sans attendre le cron quotidien : les observations des
   lignes retirées du jeu (sites non autorisés, dont Waddington's) passent à
   `excluded`, les lignes de l'historique des cotes (`wine_valuations`) qui
   les citent sont supprimées et les synthèses sont recalculées. Le journal
   de la synchronisation compte `exclues_hors_jeu` et
   `historique_cotes_supprime` (étape `stockage`). Contrôles :
   `select exclusion_reason, count(*) from public.market_observations where
   source_id = 'faits-publics' group by 1;`, puis aucune ligne d'historique ne
   doit citer une observation retirée (0 attendu) :
   `select count(*) from public.wine_valuations v where exists (select 1 from
   jsonb_array_elements(v.comparables) c join public.market_observations o on
   o.id::text = c->>'observationId' where o.source_id = 'faits-publics' and
   o.exclusion_reason like 'retirée du jeu de données de la source%');`.
5. Les fiches de légalité relues par l'agent seul sont provisoires jusqu'au
   **2026-12-31** : sans relecture humaine nommée d'ici là (#69, #207), la
   synchronisation suivante exclut toutes les observations `faits-publics`
   (voir [les faits publics](donnees-faits-publics.md#sources-et-légalité-69)).

## Erreur 503 au démarrage embarqué

Si le chargement ou la construction des services échoue, l'API embarquée répond
503 avec un message d'indisponibilité. Sans Supabase, l'inscription et la
connexion utilisent aussi ces services et répondent de la même manière.
Aucune session n'est créée. Le détail technique reste dans les logs serveur
(`backend-bridge` ou `embedded-backend`) : le message public ne suppose pas
que toute erreur vient du secret et n'affiche pas la configuration interne.

Pour le cas Vercel, vérifier `AUTH_SECRET` dans chaque environnement utilisé
(Production et Preview), puis redéployer. Utiliser un secret aléatoire de
32 octets minimum, jamais le secret de développement. Si un administrateur
est préconfiguré, renseigner ensemble `ADMIN_EMAIL` et `ADMIN_PASSWORD`
(12 caractères minimum). Les limites de persistance ci-dessous restent valables
même après correction de la configuration.

## IP et limites

Next accepte `x-real-ip` uniquement sur Vercel, où la plateforme l'écrase.
Pour un autre hébergeur, `TRUST_PROXY_HEADERS=1` exige un proxy qui écrase ce
champ et empêche tout accès direct à Next. Sans cette configuration, Next
utilise une identité loopback commune, adaptée au développement local.

Les appels Next → Nest transmettent une identité signée HMAC, liée au chemin,
à la méthode et à un horodatage expirant après une minute. Nest ignore les
`X-Forwarded-For` non authentifiés et utilise sinon l'IP de la connexion.
Les limites embarquées sont 100 requêtes/minute, 5 connexions ou changements
 de mot de passe/minute, 3 inscriptions/minute, par IP et par instance.

## Limites à connaître avant de stocker des données

Avec Supabase complet (URL, clé publique **et** `SUPABASE_SECRET_KEY`, migrations
appliquées), sont persistants et partagés entre instances, en mode embarqué
comme NestJS :

- les comptes et sessions (Supabase Auth) ;
- le catalogue (`products`, `categories`) ;
- les caves (`cellar_bottles`), y compris état et garde ;
- l'historique des valorisations (`bottle_valuation_versions`) ;
- les rapports et leurs contre-signatures (`valuation_reports`) ;
- les paniers (`carts`) et les annonces entre membres (`marketplace_listings`).

Restent en mémoire, par instance : les limiteurs de débit et le verrouillage
des connexions. Le catalogue est en base dès que la clé secrète est fournie ;
les données personnelles exigent en plus l'authentification Supabase, leurs
lignes étant rattachées à `auth.users`.

Sans clé secrète (ou avec `PB_DISABLE_DATABASE=1`), tout reste en mémoire :
perdu au redémarrage, propre à chaque instance, et **vide au démarrage** —
aucun catalogue ni cave de démonstration n'est chargé. Sans Supabase, les
comptes du mode démo restent eux aussi en mémoire.

L'OCR peut dépasser le budget de temps d'une fonction au démarrage à froid.
Les données de marché proviennent uniquement des connecteurs configurés
(API officielles, flux sous licence, imports) et sont synchronisées par
`GET /api/cron/market-sync` (`CRON_SECRET`, `vercel.json`) : voir
[données de marché](market-data.md). Aucune vente n'est simulée.
Les indicateurs de commandes restent indisponibles avant l'intégration checkout.

## Vérification

`npm run build:backend`, `npm run build`, puis `npm run test:smoke` vérifient le
mode NestJS. `EMBEDDED_BACKEND=1 npm run test:smoke` vérifie les mêmes parcours
sans lancer Nest. La CI exécute les deux. Les secrets de test sont temporaires
et générés par le script ; aucun secret de production n'est requis au build.
La CI vérifie aussi l'authentification persistante sur une instance Supabase
locale avec `npm run test:supabase` dans les deux modes ; aucun accès cloud n'est
nécessaire. Les commandes sont détaillées dans [configuration Auth](auth-configuration.md).
