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
- `TESSDATA_PATH` : dossier ou URL des modèles Tesseract. En production, sans
  cette variable ni modèles déployés, l'OCR est indisponible (aucun
  téléchargement silencieux) : voir [le scan](scan.md) et
  [les modèles OCR](repository.md#modèles-ocr).
- `REPORT_EXPERT_THRESHOLD` : seuil de revue des rapports, 10 000 EUR par défaut.
- `METRICS_TOKEN` : Bearer exigé par `GET /metrics` (Prometheus). Obligatoire en
  production, sinon l'endpoint est refusé. Voir [le monitoring](monitoring.md).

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
