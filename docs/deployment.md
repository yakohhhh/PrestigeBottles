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
- `NEXT_PUBLIC_CONTACT_EMAIL` : adresse de contact publiée sur les pages légales
  et `/contact` (#37). **Obligatoire avant l'ouverture du pilote** : la LSSI
  (art. 10.1 a), le RGPD (exercice des droits) et le DSA (point de contact)
  l'exigent. Une adresse d'équipe suffit, jamais une adresse personnelle : elle
  est publique. Sans elle, ces pages annoncent une adresse « en attente de
  publication ». Lue au build : redéployer après l'avoir changée.
- `AUTH_SECRET` : secret aléatoire partagé entre Next et Nest (32 octets minimum,
  par exemple `openssl rand -hex 32`). Obligatoire en production, jamais public.
  Absent, trop court ou égal au secret de développement : NestJS autonome
  refuse de démarrer, mais **Next (Vercel, mode embarqué) démarre** et toute
  l'API (`/backend-api/*`, `/backend-api/health` compris) répond 503 ; les
  pages s'affichent. Après chaque déploiement, `GET /backend-api/health` doit
  répondre 200 (voir [Erreur 503](#erreur-503-au-démarrage-embarqué)).
- `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` : même projet
  sur Next et Nest. Voir [configuration Auth](auth-configuration.md) pour les
  emails, les adresses de retour et Google.
- `SUPABASE_SECRET_KEY` : clé secrète (`sb_secret_…`) du même projet, côté
  serveur uniquement (jamais `NEXT_PUBLIC_`). Elle active la persistance du
  catalogue, des caves, rapports, paniers et annonces ; sans elle, ces données
  restent en mémoire. Elle est aussi exigée pour supprimer un compte (#262). L'ancienne `SUPABASE_SERVICE_ROLE_KEY` est acceptée.
  Voir [la base de données](database.md) (migrations, RLS, administrateurs).
- `ADMIN_EMAIL` / `ADMIN_PASSWORD` : création facultative d'un administrateur
  dans le mode démo sans Supabase uniquement (12 caractères minimum).
- `OLLAMA_URL` : optionnel ; sinon Tesseract sur Vercel.
- `OLLAMA_SCAN_MODEL` (ou `OLLAMA_MODEL`) : modèle Ollama du scan ; sans
  modèle explicite, aucun appel Ollama (plus de modèle par défaut).
- `OCR_ENGINE` : optionnel. `ppocr` active la lecture par PP-OCR
  ([scan](scan.md#pp-ocr-ocr_engineppocr)), Tesseract restant le repli.
  **Ordre à respecter : appliquer d'abord la migration
  `20261221000100_scan_moteur_ppocr.sql`** (`supabase db push`), puis définir
  la variable. Sans la migration, la base refuse d'enregistrer une bouteille
  dont la trace de scan porte le moteur `ppocr`. Pour revenir en arrière :
  retirer la variable (la migration peut rester).
- `OCR_LANGS` : langues Tesseract, `spa+fra+eng` par défaut.
- `TESSDATA_PATH` : dossier ou URL des modèles Tesseract. **Production (Vercel) :
  `TESSDATA_PATH=https://tessdata.projectnaptha.com/4.0.0`** (modèles `spa`,
  `fra`, `eng` de `OCR_LANGS`), dans les environnements Production et Preview.
  Avec une URL, les modèles sont mis en cache dans `os.tmpdir()` (`/tmp`, seul
  dossier inscriptible sur Vercel) : un téléchargement par instance, pas par
  scan. Chaque modèle téléchargé est comparé à l'empreinte du modèle officiel
  et refusé si elle diffère ([scan](scan.md#intégrité-des-modèles)) : changer
  de version demande de changer l'URL et les empreintes. Sans cette variable ni modèles déployés, l'OCR est indisponible en
  production (aucun téléchargement silencieux) et tous les scans s'abstiennent :
  voir [le scan](scan.md) et [les modèles OCR](repository.md#modèles-ocr).
- `REPORT_EXPERT_THRESHOLD` : seuil de revue des rapports, 10 000 EUR par défaut.
- `METRICS_TOKEN` : Bearer exigé par `GET /metrics` (Prometheus). Obligatoire en
  production, sinon l'endpoint est refusé. Voir [le monitoring](monitoring.md).
- `CRON_SECRET` : Bearer de `GET /api/cron/market-sync`. Obligatoire en
  production (503 sans lui, 401 pour un appel sans jeton).
- `NEXT_PUBLIC_ENABLE_FROZEN_FEATURES` : `1` réactive les modules gelés (#210)
  pour une démonstration ou les e2e. Variable `NEXT_PUBLIC_` : elle est
  **intégrée au bundle au build**. La changer sans **nouveau build** (sur Vercel :
  redéployer sans réutiliser le cache de build) dégèle le serveur mais pas
  l'interface : erreur React 418 (hydratation) sur `/`, `/cart` et
  `/dashboard/marketplace`. Même règle pour la remettre à `0`.

Deux choix assumés (#265), sans changement de code :

- `robots.txt` et le sitemap sont générés au build avec l'adresse connue à ce
  moment (`NEXT_PUBLIC_SITE_URL`, sinon l'URL de production Vercel) : changer
  de domaine demande un nouveau build.
- `/design-system` reste accessible en production : vitrine des composants,
  sans donnée ni action, exclue de `robots.txt` et marquée `noindex`.

La liste complète, avec les variables obligatoires en production marquées
`[PROD OBLIGATOIRE]` (dont `TESSDATA_PATH`), est dans [`.env.example`](../.env.example).

## Production du pilote (#193)

Les fonctions Vercel tournent à Dublin (`"regions": ["dub1"]` dans
`vercel.json`), à côté du projet Supabase (eu-west-1, Irlande) : données et
traitements restent dans l'UE. L'en-tête `x-vercel-id` d'une réponse doit
contenir `dub1`.

### Procédure (dans cet ordre)

1. **Restaurer Supabase.** Un projet gratuit inactif est mis en pause
   ([free project pausing](https://supabase.com/docs/guides/platform/free-project-pausing)) :
   tableau de bord Supabase → projet → *Restore*. Attendre l'état *Active*,
   puis lire les advisors (sécurité et performance) et corriger les alertes
   bloquantes avant d'ouvrir le service.
2. **Appliquer les migrations** de `supabase/migrations/` :
   `supabase link --project-ref <ref>` puis `supabase db push`
   (voir [la base de données](database.md#appliquer-les-migrations)).
   Vérifier avec `supabase migration list` que toutes sont appliquées.
3. **Renseigner les variables Vercel** (environnement Production, et Preview si
   utile) : toutes celles marquées `[PROD OBLIGATOIRE]` dans `.env.example`
   (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
   `SUPABASE_SECRET_KEY`, `AUTH_SECRET`, `NEXT_PUBLIC_SITE_URL`, `CRON_SECRET`,
   `TESSDATA_PATH=https://tessdata.projectnaptha.com/4.0.0`, celle-ci en
   Production et en Preview : sans elle, l'OCR est indisponible et tous les
   scans s'abstiennent, voir plus haut), `NEXT_PUBLIC_CONTACT_EMAIL` avant
   l'ouverture du pilote (voir plus haut), plus les clés facultatives des sources
   (`GRAPEMINDS_API_KEY`…). Côté GitHub,
   définir la variable de dépôt `PRODUCTION_URL` (domaine public de production,
   voir [CI/CD](ci-cd.md)).
4. **Déployer** : redéployer la production (les variables sont lues au
   runtime mais n'entrent en vigueur qu'au déploiement suivant).
5. **Première synchronisation** : appeler le cron une fois à la main
   (`curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://<domaine>/api/cron/market-sync`,
   voir [données de marché](market-data.md)), puis vérifier la ligne
   `sync_runs` correspondante.
6. **Contrôles** :
   - `GET /backend-api/market/overview` → `databaseConfigured: true`,
     `storage: "supabase"` (le workflow « Deployment checks » échoue sinon) ;
   - créer un compte et une bouteille de cave, redéployer, vérifier qu'ils
     sont toujours là ;
   - `GET /api/cron/market-sync` sans jeton → 401 ; le lendemain, une nouvelle
     ligne `sync_runs` (cron quotidien de 05:00 UTC) ;
   - `curl -sS -o /dev/null -D - https://<domaine>/backend-api/health | grep -i x-vercel-id`
     (requête GET : `curl -sI` envoie un HEAD, refusé en production avec un
     401) : dans `x-vercel-id` (forme `<PoP>::<région de la fonction>::<id>`),
     le **deuxième** segment vaut `dub1`. Le premier est le point de présence le
     plus proche du client et ne prouve rien.

Sans Supabase (mode mémoire), la première synchronisation de marché part dès
la construction du backend embarqué et la valorisation l'attend quand le
stockage est vide ; ce mode reste réservé aux démonstrations (données perdues
à chaque redémarrage d'instance).

### Règle de fusion actuelle sur `main`

- Ruleset « Protect main branch » : contrôles **Lint**, **Test** et **Build**
  obligatoires sur une branche **à jour** avec `main` (politique stricte), pas
  de force-push ; aucun contournement déclaré.
- Protection de branche : mêmes contrôles plus **CI gate**, **1 revue
  approbatrice** d'un autre membre, appliquée aussi aux administrateurs (pas de
  fusion administrateur en contournement).
- Vercel (offre Hobby) ne déploie que les commits du titulaire du
  compte : un commit poussé par un autre membre n'est pas déployé (7 blocages
  constatés le 19/10/2026). En pratique, la production ne suit `main` que si
  le commit de fusion est fait par ce titulaire.

### Décision à prendre : blocage de l'offre Hobby

| Option | Effet | Coût |
| --- | --- | --- |
| Vercel Pro | Collaboration d'équipe (rôles Owner/Member), déploiement des commits de tous les membres, logs d'exécution d'un jour, durée de fonction configurable | Offre affichée à 20 $ US/mois avec 20 $ de crédit d'usage inclus ([vercel.com/pricing](https://vercel.com/pricing)) ; siège développeur à 20 $ US par utilisateur et par mois, sièges lecteurs gratuits ([offre Hobby](https://vercel.com/docs/plans/hobby)) ; hors taxes. Total selon le nombre de membres qui déploient : à chiffrer (inclusion du premier siège dans le forfait à confirmer) |
| Autre hébergeur (conteneur Next + NestJS, région UE) | Plus de dépendance au compte titulaire ; backend NestJS hébergeable en processus long (plus de mode embarqué) | À chiffrer |
| Déploiement depuis GitHub Actions (`vercel deploy --prebuilt` avec un jeton du compte titulaire) | Garde Hobby ; chaque fusion sur `main` déploie, quel que soit l'auteur | 0 € en plus ; à vérifier : conformité avec les conditions d'utilisation de l'offre Hobby et gestion du jeton en secret d'environnement GitHub |

Recommandation à valider par l'équipe : décision écrite ici (option retenue,
date, responsable) avant l'ouverture du pilote.

## Migration du 2026-12-10 (#258)

Sans ordre imposé avec le code (`supabase db push`), idempotente :

| Migration | Effet | Si le code arrive avant |
| --- | --- | --- |
| `20261210000100_liquidite_calculee.sql` | description de `wine_market_summary.liquidity_score` (liquidité sur 36 mois) | aucun effet visible : seule la description SQL reste l'ancienne |

Liquidité et tendance de la synthèse se rafraîchissent progressivement, pas en
une fois : chaque passage sur les sources dues (`/api/cron/market-sync`, une
fois par jour, ou `POST /api/market/sync` sans `sourceId`) recalcule les
millésimes dont des observations ont changé, puis les synthèses de plus de
20 h, les plus anciennes d'abord, dans la limite de
`MARKET_RECOMPUTE_STALE_LIMIT` (300 par défaut) ; une source forcée
(`sourceId`) ne recalcule que ses millésimes. Une base de N synthèses demande
donc environ N / 300 passages. D'ici là, la page Marché
garde, pour les millésimes pas encore recalculés, les anciens scores sur 12 mois
(y compris un score pour une ou deux ventes) ; la cave et la fiche affichent
déjà les nouveaux. `SUMMARY_METHOD_VERSION` reste `v2` : il n'entre ni dans le
choix des synthèses à recalculer ni à l'écran, et le changer créerait une ligne
d'historique `wine_valuations` par millésime sans que la cote change.

## Migration du 2026-12-07 (#260)

À appliquer avant le code (`supabase db push`) ; idempotente :

| Migration | Effet | Si le code arrive avant |
| --- | --- | --- |
| `20261207000100_compteurs_encheres_regions.sql` | fonction `auction_region_counts()` : adjudications par région, compteurs des onglets « pays, puis région » de la page Marché | les enchères et leurs filtres fonctionnent, les onglets s'affichent sans compteur (avertissement `auction_region_counts indisponible` dans les journaux) |

Contrôle : `select * from public.auction_region_counts();` (une ligne par région
ayant au moins une adjudication).

## Migration du 2026-12-01 (#262)

À appliquer avant le code (`supabase db push`) ; idempotente :

| Migration | Effet | Si le code arrive avant |
| --- | --- | --- |
| `20261201000100_journal_suppression_comptes.sql` | table `account_audit_log` et déclencheur sur la suppression d'un compte | les comptes se suppriment normalement, mais sans trace durable |

Contrôle : `select tgname from pg_trigger where tgname = 'on_auth_user_deleted';`
(1 ligne attendue).

## Migrations du 2026-11-23, référentiel espagnol (#196, #198)

À appliquer avant le code (`supabase db push`), après celles de #225 ci-dessous
et avant celles du 2026-11-24 ; idempotentes :

| Migration | Effet | Si le code arrive avant |
| --- | --- | --- |
| `20261123000500_indications_geographiques.sql` | table `geographical_indications` (AOP/IGP eAmbrosia et terme national du MAPA) ; bases déjà semées : Priorat en « DOCa », mention de vieillissement (`metadata.agingMention`) et alias des vins espagnols | le code ne lit pas la table (aucune erreur) ; les vins déjà semés gardent « DOQ » et n'ont pas de mention de vieillissement (voir [le référentiel Espagne](referentiel-espagne.md)) |
| `20261123000600_type_vin_mute.sql` | valeur `vin_mute` de l'enum `wine_type` (jerez, porto, madère) et commentaires du dictionnaire | l'enregistrement d'un vin muté échoue (valeur d'enum inconnue) |
| `20261123000700_region_rias_baixas.sql` | valeur `RiasBaixas` de l'enum `wine_region`, avant `EspagneAutre` | l'enregistrement d'un vin de Rías Baixas échoue (valeur d'enum inconnue) ; voir [la taxonomie des régions](taxonomie-regions.md) |

Puis appliquer le seed du référentiel, qui remplit la table (il échoue si la
migration 000500 manque) : `psql "$DATABASE_URL" -f supabase/seed/referentiel.sql`.

Contrôles : `select count(*) from public.geographical_indications;` (149 après
le seed) ; `select enum_range(null::public.wine_type);` contient
`vin_mute` ; `select enum_range(null::public.wine_region);` contient
`RiasBaixas` avant `EspagneAutre`.

## Migrations du 2026-11-24 (#252, #256)

À appliquer avant le code (`supabase db push`), après celles de #225 ci-dessous ;
idempotentes :

| Migration | Effet | Si le code arrive avant |
| --- | --- | --- |
| `20261124000100_indices_sans_cotes_retirees.sql` | `refresh_market_indices()` ne publie un indice qu'à partir de 3 vins cotés et supprime la série d'un indice retombé sous ce seuil ; rejouée une fois (les 5 indices figés à « 100 pts » disparaissent) ; `market_sources.observations_count` recompté sur les observations actives | la page Marché garde les indices figés jusqu'à la migration ; l'API annonce déjà « indice indisponible » pour les indices manquants |
| `20261124000200_cave_format_emplacement.sql` | `cellar_bottles.format`, `emplacement` et leurs contraintes | les bouteilles se lisent et s'ajoutent normalement ; enregistrer un format ou un emplacement échoue (colonne inconnue) |

Contrôles : `select index_code, count(*) from public.market_index_points group by 1;`
(aucune ligne tant qu'aucun indice n'a 3 vins cotés) ;
`select column_name from information_schema.columns where table_name = 'cellar_bottles'
and column_name in ('format', 'emplacement');` (2 lignes attendues).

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
| `20261221000100_scan_moteur_ppocr.sql` | aucune colonne : la contrainte de `cellar_bottles.scan_engine` accepte aussi `ppocr` | sans effet tant que `OCR_ENGINE=ppocr` n'est pas défini ; avec la variable et sans la migration, l'ajout d'une bouteille scannée par PP-OCR échoue |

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

Le site, lui, démarre : Next ne valide pas la configuration au démarrage et
les pages publiques restent servies. Seul NestJS autonome (`npm run start
--workspace backend`) refuse de démarrer avec un `AUTH_SECRET` invalide.
Contrôle après déploiement : `GET /backend-api/health` doit répondre 200.

Pour le cas Vercel, vérifier `AUTH_SECRET` dans chaque environnement utilisé
(Production et Preview), puis redéployer. Utiliser un secret aléatoire de
32 octets minimum, jamais le secret de développement. Si un administrateur
est préconfiguré, renseigner ensemble `ADMIN_EMAIL` et `ADMIN_PASSWORD`
(12 caractères minimum). Les limites de persistance ci-dessous restent valables
même après correction de la configuration.

## Surveillance de la production (#161)

Le workflow `.github/workflows/production-check.yml` lance chaque heure
`scripts/production-check.mjs` sur `PRODUCTION_URL` et passe au rouge si :

- `GET /backend-api/health` ne répond pas `status: "ok"` ;
- `GET /backend-api/market/overview` n'annonce pas `storage: "supabase"`
  (données en mémoire, perdues à chaque démarrage à froid) ou ne compte aucune
  observation ;
- aucune source n'a été synchronisée depuis plus de 48 h ;
- une source a échoué **deux fois de suite** dans `sync_runs`
  (`consecutiveFailures` dans `sources`, passages en cours et ignorés exclus) ;
- la page d'accueil n'envoie pas les cinq en-têtes de sécurité attendus (CSP,
  HSTS, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`).

Le même workflow prévient l'équipe quand l'audit planifié des dépendances
(« Dependency audit », le lundi) échoue.

**À configurer par un administrateur du dépôt** (sans cela, seul l'échec du
workflow est visible, et GitHub n'écrit qu'à la personne qui l'a modifié en
dernier) :

| Où | Nom | Valeur |
| --- | --- | --- |
| Variable de dépôt | `PRODUCTION_URL` | domaine public de production (déjà demandée par le déploiement) |
| Secret de dépôt | `ALERT_WEBHOOK_URL` | URL de webhook entrant du canal d'équipe (Slack, Mattermost ou Discord : le message contient `text` et `content`) |

**Limites connues.** Le contrôle ne voit que ce que la production répond : il ne
remplace ni la collecte des erreurs serveur (aujourd'hui `console.error`,
journaux Vercel d'une heure sur l'offre Hobby), ni Prometheus et Alertmanager,
qui ne tournent qu'en local (`monitoring/`). Le cron GitHub peut prendre plusieurs
minutes de retard.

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

Quelques quotas sont en plus comptés dans Supabase (table `rate_limit_hits`,
fonction `hit_rate_limit`, #211). Ils tiennent donc entre instances et après un
démarrage à froid, et sont identiques en mode embarqué et NestJS
(`SHARED_LIMITS` dans `backend/src/common/shared-rate-limit.ts`) : 10 scans et
30 requêtes IA par minute et par utilisateur, 5 connexions par minute et par IP.
Les clés sont des empreintes HMAC, sans IP ni identifiant en clair. Sans base,
ou si elle ne répond pas, ces quotas sont comptés en mémoire, par instance.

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

Restent en mémoire, par instance : la limite globale de 100 requêtes/minute
et le verrouillage des connexions (les quotas de scan, d'IA et de connexion
sont partagés, voir plus haut). Le catalogue est en base dès que la clé secrète est fournie ;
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
