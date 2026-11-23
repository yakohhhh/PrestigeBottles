# Instantanés de données réelles (démonstration du pipeline)

Données d'entrée figées de `npm run demo:pipeline` (voir
[../../pipeline-donnees.md](../../pipeline-donnees.md)). Elles ont été
enregistrées telles que renvoyées par les API publiques, sans aucune
modification, par `npm run demo:pipeline -- --capturer`
(`scripts/demo/capture.mjs`). Le pipeline les rejoue à l'identique : aucune
requête réseau en mode instantané.

## `open-prices-instantane-2026-10-19.json`

| | |
| --- | --- |
| Source | **Open Prices — Open Food Facts contributors** (https://prices.openfoodfacts.org) |
| Licence | Open Database License (ODbL) 1.0 — https://opendatacommons.org/licenses/odbl/1-0/ |
| Attribution | « Open Prices — Open Food Facts contributors » |
| API | `GET https://prices.openfoodfacts.org/api/v1/prices` — documentation https://prices.openfoodfacts.org/api/docs |
| Capture | 2026-10-19T08:47:25.229Z (champ `capturedAt`) |
| User-Agent | `PrestigeBottles/1.0 (https://github.com/prestigebottles; cotes vins et champagnes)` |
| Rythme | une requête par seconde |
| Prix distincts | **103** (champ `itemCount`), dédoublonnés par identifiant de prix comme dans le connecteur |
| Taille | 453 805 octets — SHA-256 `edec5b5f9cdec17fea78fb7cf7944febafc15ebe4b8a855d7b832c94bb5b2569` |

Paramètres exacts : ceux du connecteur `open-prices`
(`backend/src/market-data/connectors/open-prices.connector.ts`), une requête
par catégorie et par page, au plus 10 pages par catégorie :

```
product__categories_tags__contains=<catégorie>
price__gte=20
order_by=-date
size=100
page=<n>
```

| Catégorie | Page | `total` annoncé | Prix reçus |
| --- | ---: | ---: | ---: |
| `en:wines` | 1 | 103 | 100 |
| `en:wines` | 2 | 103 | 3 |
| `en:champagnes` | 1 | 88 | 88 |
| `en:sparkling-wines` | 1 | 88 | 88 |
| `en:red-wines` | 1 | 4 | 4 |
| `en:white-wines` | 1 | 3 | 3 |
| `en:rose-wines` | 1 | 27 | 27 |

Toutes les catégories plus étroites sont incluses dans `en:wines` : l'union
compte 103 prix. Les URL exactes de chaque requête et les identifiants reçus
sont dans le champ `requests`.

Contenu : les objets `items` sont les réponses brutes de l'API (prix, devise,
date, produit Open Food Facts imbriqué, magasin OpenStreetMap, métadonnées de
la preuve). Les champs `owner` et `owner_comment` (pseudonyme et commentaire
des contributeurs) sont **retirés** à la capture : ils n'apportent rien à la
démonstration (minimisation des données personnelles, RGPD) ; l'attribution
collective « Open Prices — Open Food Facts contributors » reste due. Les
images des preuves (tickets, étiquettes), publiées sous licence CC BY-SA 4.0,
ne sont **pas** téléchargées : seuls leurs chemins figurent dans les réponses.

Conditions ODbL : citer la source (attribution ci-dessus), partager sous la
même licence toute base dérivée de ces données, ne pas la combiner avec des
données non libres qu'on ne pourrait pas republier. Les rapports
`../rapport-pipeline.*` sont des productions issues de cette base et portent
la même attribution.

## `taux-bce-instantane-2026-10-19.json`

| | |
| --- | --- |
| Source | Taux de référence de la **Banque centrale européenne**, via Frankfurter (https://frankfurter.dev, API v1) |
| Conditions | Données publiques de la BCE : reproduction fidèle et citation de la BCE comme source (https://www.ecb.europa.eu/home/disclaimer/html/index.en.html) |
| Capture | 2026-10-19T08:47:36.400Z |
| Derniers taux | `GET https://api.frankfurter.dev/v1/latest?base=EUR&symbols=USD,GBP,CHF,HKD,SGD,JPY,AUD,CAD,CNY` → publication BCE du 2026-10-16 |
| Série journalière | `GET https://api.frankfurter.dev/v1/2024-05-19..2026-04-12?base=EUR&symbols=PLN,TWD,USD` → 485 jours ouvrés du 2024-05-17 au 2026-04-10 |
| Taille | 37 615 octets — SHA-256 `67118511a4abf3ae13167730be94eae0df533c93d1c824a835e97f93e0ba9b79` |

La série couvre les dates des prix en devise étrangère de l'instantané
(USD, PLN, TWD), une semaine avant la première. La BCE ne publie pas de taux
pour le dollar de Taïwan (TWD) : la réponse n'en contient pas, et un prix en
TWD ne peut pas être converti (motif `taux_change_indisponible` s'il atteint
la normalisation).

## `taux-bce-backtest-2026-11-12.json`

| | |
| --- | --- |
| Source | Taux de référence de la **Banque centrale européenne**, via Frankfurter (https://frankfurter.dev, API v1) |
| Conditions | Données publiques de la BCE : reproduction fidèle et citation de la BCE comme source (https://www.ecb.europa.eu/home/disclaimer/html/index.en.html) |
| Capture | 2026-11-12T14:29:55.699Z (champ `capturedAt`) |
| Requêtes | une série par année civile, celles du connecteur `faits-publics` (`fxSeriesWindows`), liste exacte dans `requests` |
| Contenu | `rates` : taux du jour ouvré (1 EUR = x devise), tels que renvoyés, de 2010 à 2026-10-30 |

Sert au backtest de la cote (`npm run backtest:cotes`, docs/valuation.md
« Rejeu à date, backtest et décision ») : le jeu « faits publics » est converti
au taux BCE du jour de chaque vente, comme en production, sans appel réseau.
Nouvel instantané : `npm run backtest:cotes -- --capturer` (le plus récent est
lu, par ordre des noms de fichier).

## Régénérer

```bash
npm run demo:pipeline -- --capturer   # nouvel instantané daté du jour (UTC)
npm run demo:pipeline                 # rejoue le plus récent (ordre des noms de fichier)
```

Un nouvel instantané donne d'autres chiffres : régénérer et versionner
`../rapport-pipeline.{md,json}` (le test `pipeline-demo.spec.ts` vérifie que le
rapport versionné correspond au code et à l'instantané).
