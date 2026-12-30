# Valorisation adossée au marché & insights

## Architecture (backend)

```
market/
  cote.ts                      # calcul unique de la cote : ventes distinctes, estimation, confiance, explication (#194)
  market-source.interface.ts   # contrat des sources de comparables du moteur
  sources/local-snapshot.*     # fixtures synthétiques réservées aux tests
  sources/supabase-observations.source.ts  # ventes conclues ingérées (market_observations)
  market-valuation.service.ts  # valorisation des caves : sources → computeCote, puis état (#69)
  explainable-estimate.ts      # fiche marché : computeCote, sinon repère « prix de détail »
  condition-factors.ts         # pondération état/provenance : ullage, OWC, étiquette… (#71)
  confidence.ts                # score de confiance basé données (#70)
  authenticity.ts              # règles de cohérence & signaux contrefaçon (#73)
  recommendation.ts            # règles explicables boire/garder/vendre (#81)
market-data/                   # connecteurs, ingestion, synchronisation, API marché (docs/market-data.md)
insights/                      # composition des briques ci-dessus + endpoints
reports/                       # rapports + contre-signature expert (#78)
```

## Moteur de valorisation (#69)

- **Entrée** : nom/domaine, millésime, appellation, état (#71).
- **Comparables** : collectés auprès de toutes les sources actives (`MARKET_SOURCES`,
  `createMarketSources()`). Quand Supabase est configuré, `SupabaseObservationsSource`
  fournit les **ventes conclues** réellement ingérées par les connecteurs de
  `backend/src/market-data/` (enchères sous licence ou importées, transactions
  Liv-ex, ventes de la plateforme) sur 36 mois.
  Prix marchands, annonces et cotations de bourse n'en font jamais partie.
- **eBay exclu des cotes** (#69) : la licence de l'API eBay interdit de
  modéliser des prix. `COTE_EXCLUDED_SOURCES` (`cote.ts`) écarte toute
  observation de la source `ebay` (annonces comme ventes Marketplace
  Insights), et tout lieu ramené à la maison « eBay », de la cote, de la
  tendance et de la liquidité, dans la cave, la synthèse et la fiche marché
  (`market/ebay-exclusion.spec.ts`). Elles restent affichées comme contexte
  (annonces, dernière vente). Les ventes de la plateforme (`vente_plateforme`)
  restent admises.
  Appariement prudent (nom exact, ou similarité trigramme ≥ 0,6 avec marge sur le
  second candidat), sinon aucun comparable. Sans Supabase, `MemoryObservationsSource`
  applique les mêmes règles aux ventes du stockage mémoire des données de marché
  (mode `memoire`, instance du processus partagée avec les pages Marché). Le jeu
  local reste synthétique et chargé uniquement dans les tests. Aucun plafond
  de nombre de ventes (lecture par pages en base) : la cave lit les mêmes
  ventes que la synthèse. Sans au moins 3 lots de 3 ventes distinctes, le
  moteur renvoie `donnees-insuffisantes` : aucun montant (low/mid/high à null).
- **Un seul calcul** (#194) : `computeCote()` (`market/cote.ts`, fonction pure,
  `asOf` fourni par l'appelant) sert la cave (`MarketValuationService`), la
  synthèse publique `wine_market_summary` (`market-data/summary.ts`), la fiche
  marché (`explainable-estimate.ts`) et le décompte du jeu « faits publics »
  (`scripts/faits-publics/regles.mjs`, qui importe `cote.ts` tel quel). Test
  de parité sur les données réelles : `market/cote-parity.spec.ts`.
- **Vente distincte** (`saleKeyOf`) : enchère = maison + jour + vacation ;
  bourse = place + jour ; plateforme (marketplace, ventes Prestige Bottles) =
  annonce. Maison : table libellé → maison (`HOUSE_TABLE`), à défaut le
  libellé jusqu'à la première virgule ou parenthèse. Vacation : nom de la
  vente sans parenthèses ni ponctuation ; des lots sans vacation rejoignent la
  vacation nommée de la même maison le même jour (règle prudente).
- **Règle** : au moins 3 lots ET au moins 3 ventes distinctes sur 36 mois
  (`COTE_MIN_LOTS`, `COTE_MIN_DISTINCT_SALES`). N = 3 plutôt que 2 : « 3 ventes »
  veut dire trois ventes, comme la règle publiée. Mesuré sur le jeu du
  2026-11-01 (3 lots / N = 2 / N = 3) : 29 / 24 / 19 cotes avant les retraits
  de légalité (546 lignes), 16 / 14 / 12 après le registre de #69
  (257 lignes), **aucune** depuis le retrait de Waddington's (167 lignes,
  fiche « à demander »). Détail :
  [demo/cotes-retirees-194.md](demo/cotes-retirees-194.md).
- **Algo** : prix nets comparables (frais acheteur inclus) à l'équivalent
  75 cl ; chaque vente pèse 0,5^(âge / 365 j) × format (0,7 hors 75 cl), poids
  partagé entre ses lots ; `mid` = médiane pondérée, `low/high` = P25/P75
  pondérés ; l'état s'applique en dernier (cave). Synthèse et fiche gardent
  les centimes, la cave arrondit à l'euro.
- **Comptes** : `stats.comparablesCount` et `wine_market_summary.comparables_count`
  comptent des **ventes distinctes** ; `stats.lotsCount` les lots ;
  `liquidity_score` et la tendance 12 mois comptent aussi des ventes
  (voir « Liquidité et tendance » ci-dessous).
- **Traçabilité** : chaque estimation expose `comparablesUsed` (source, maison,
  vente distincte, pays, devise, prix, date, pondération, référence),
  `sources`, `asOf`, `explanation` et `marketConfidence`.
- **Données insuffisantes** (< 3 lots ou < 3 ventes distinctes) : `basis: donnees-insuffisantes`,
  `estimatedLow/Mid/High: null` + `insufficientReason`. Les rares ventes
  trouvées restent listées dans `comparablesUsed`/`stats`. Il n'existe plus de
  barème de repli : aucune estimation n'est inventée (scan, cave, alertes,
  rapports). Déterministe : deux appels identiques → même résultat.
- **Valeur déclarée ≠ cote** : `valeurUnitaire` d'une bouteille est la valeur
  déclarée par le propriétaire (prix d'achat ou estimation, 0 = non
  renseignée). La cote de marché n'est jamais recopiée dedans ; le scan ne
  l'alimente qu'avec la saisie facultative « Prix d'achat / valeur déclarée ».
  `confiance` à 0 signifie « inconnu » et n'entre pas dans le score de
  confiance. Les champs saisis `liquidite` et `tendance12m` restent dans
  l'API et la base pour compatibilité, mais ne sont plus affichés ni
  utilisés (#258).
- **Agrégats** (`/api/analytics/portfolio`) : la valeur de marché ne somme que
  les bouteilles cotées ; `coverage` compte les bouteilles avec/sans cote ; la
  plus-value latente ne porte que sur les positions cotées ET à valeur
  déclarée ; volatilité/liquidité valent null sans donnée. `positions` liste
  chaque référence avec sa liquidité, sa tendance et sa confiance calculées :
  la Cave, le tableau de bord, la page Liquidité et le rapport les lisent. L'alerte « pic de
  valeur » exige une cote ; aucune alerte d'apogée n'est émise sans fenêtre
  de dégustation sourcée (#79). L'historique (#72) n'archive
  que des cotes issues de ventes comparables.

## Liquidité et tendance (#258)

Une seule définition, calculée sur les ventes conclues retenues par la cote
(`computeCote`, 36 mois, ventes distinctes, eBay et prix hors taxes exclus) :
`market/liquidity.ts`. La valorisation de la cave (`MarketValuation.liquidity`,
`.trend12m`) et la synthèse publique (`wine_market_summary.liquidity_score`,
`trend_12m_pct`) l'appellent toutes les deux. La fiche bouteille, la page
Liquidité, le tableau de bord, la Cave, le rapport, les alertes, les
recommandations et la page Marché montrent donc le même chiffre. Aucune
valeur saisie par le propriétaire n'y entre.

- **Liquidité** (0-100), en trois composantes :
  - volume, ≤ 50 : 50 × min(1, ventes distinctes / 12) ;
  - maisons, ≤ 20 : 20 × min(1, maisons distinctes / 4) ;
  - fréquence, ≤ 30, selon le délai moyen entre deux ventes : ≤ 30 j → 30,
    ≤ 90 → 22, ≤ 180 → 15, ≤ 365 → 8, au-delà 0.

  Le délai moyen vaut (date du calcul − plus ancienne vente) / nombre de
  ventes. Il compte donc le temps écoulé depuis la dernière vente : un vin
  vendu deux fois il y a deux ans n'est pas liquide. Niveaux, partagés dans
  `shared/liquidity-levels.ts` : haute ≥ 75, moyenne ≥ 50, basse en dessous ;
  les alertes et recommandations disent « liquidité élevée » au seul niveau
  « haute ». Sous 3 ventes distinctes sur 36 mois (`COTE_MIN_DISTINCT_SALES`,
  le minimum de la cote), le score vaut `null` (« — », exclu des moyennes,
  jamais compté « basse ») : avec une ou deux ventes, le délai moyen serait
  inventé (une seule vente d'hier vaudrait la fréquence maximale, plus que
  trois ventes dans trois maisons). Ventes, maisons et dernière vente restent
  renseignées, avec l'explication « Données insuffisantes : 2 ventes
  distinctes sur 36 mois (minimum 3) : liquidité non calculée. ». Sinon,
  chaque calcul porte son explication : « 7 ventes distinctes sur 36 mois,
  3 maisons de ventes, une vente tous les 120 jours en moyenne (dernière le
  12/05/2026) ».
- **Tendance 12 mois** : médiane des ventes distinctes (médiane de leurs
  lots, équivalent 75 cl) des 12 derniers mois comparée à celle des 12 mois
  précédents. Il faut au moins 2 ventes distinctes dans chaque période, sinon
  `pct: null` et l'écran affiche « — ». L'alerte « tendance baissière »
  (≤ −2 %), la volatilité du portefeuille et les recommandations lisent cette
  même valeur.
- **Rapprochement à confirmer ou infirmé** (#254) : les ventes du vin proposé
  ne sont pas attribuées à la bouteille ; liquidité et tendance restent
  inconnues (`WITHHELD_LIQUIDITY`, `WITHHELD_TREND`), avec une explication qui
  le dit plutôt que de prétendre qu'aucune vente n'existe.
- **Moyennes de la cave** (`/api/analytics/portfolio`) : liquidité moyenne
  pondérée par les quantités, sur les seules bouteilles dont la liquidité est
  calculée ; `referencesWithoutLiquidity` compte les autres.

## Score de confiance (#70)

- **Confiance de la cote** : barème unique `marketConfidence()` (`cote.ts`),
  calculé par `computeCote()` et repris tel quel par la synthèse, la fiche
  marché (`explainableEstimate.confidence`) et la cave
  (`MarketValuation.marketConfidence`) : volume en ventes distinctes,
  indépendance (sources et maisons), fraîcheur, dispersion, nature, frais
  acheteur inconnus ; 60 au plus pour un repère « prix de détail », 20 sans
  données suffisantes.
- **Confiance d'une bouteille** : `computeConfidence()` (`confidence.ts`)
  ajoute à la cote ce qui relève de la bouteille : confiance OCR, saisie de
  l'état, signaux d'incohérence. Son entrée `comparablesCount` compte des
  ventes distinctes (#194).
- Niveaux : `eleve` ≥ 70, `moyen` ≥ 45, sinon `faible` ; raisons lisibles, chacune
  avec son `code` et ses `params` (#204, [erreurs-api.md](erreurs-api.md)).
  Peu ou pas de ventes ⇒ score bas explicite.

## Base fiscale et repères de détail (#199)

- **Champs** : chaque observation porte `tax_country` (pays dont la fiscalité
  s'applique, lieu de vente ; null in bond), `price_tax_basis` (`ttc`, `ht`,
  `in_bond` — hors droits et TVA —, `inconnu`) et `includes_excise`
  (migration `20261123000100_observations_base_fiscale.sql`, reprise des
  lignes existantes depuis `includes_vat`). Règle unique `taxRegimeOf`
  (`cote.ts`), appliquée au schéma canonique, à l'API (`MarketObservation`)
  et aux lignes antérieures à la migration.
- **Cote** : les prix `ht` et `in_bond` n'y entrent pas (la cote est en € TTC
  payés) ; option `includeUntaxed` réservée au backtest. Mesure
  (docs/demo/backtest-cotes.md, variante « prix in bond admis ») : avant le
  retrait de Waddington's, 2 ventes estimables de moins, écart d'erreur non
  mesurable (n < 20) ; depuis, aucune vente n'est estimable, avec ou sans prix
  in bond. Aucune cote du jeu « faits publics » n'était retirée par cette règle.
- **Prix de détail** : 90 jours partout (`retailWindowDays`, avec l'exception
  documentée d'Open Prices, 365 jours) : synthèse et estimation explicable
  appliquent la même fenêtre. Une fiche de monopole = lieu + numéro d'article
  (`retailSheetKey`) : le même article relevé deux fois, ou sous deux formes
  d'adresse (Systembolaget 9038501), compte une fois, au prix le plus récent.
- **Repères** : `explainableEstimate.benchmarks` donne, pour chaque prix de
  détail retenu, le lieu, le pays, la base fiscale, les accises et un
  drapeau `foreign` (hors de France, marché de référence de la plateforme) ;
  l'explication les cite et avertit qu'un repère étranger n'est pas un prix
  français. Affichage : `components/dashboard/retail-benchmarks.tsx`.

## Rejeu à date, backtest et décision (#70)

- **`asOf`** : `computeCote(lots, { asOf })` ne lit aucune horloge ; les ventes
  postérieures à `asOf` sont écartées (tolérance d'un jour en production pour
  les fuseaux des sources, `futureToleranceDays: 0` pour un rejeu sans fuite).
  `MarketValuationService.estimate(query, { asOf })`, `computeSummary(id, obs, now)`
  et `computeExplainableEstimate(obs, { now })` transmettent leur date ; seul
  le service lit l'horloge quand aucune date n'est donnée.
- **Backtest** : `npm run backtest:cotes` (`scripts/backtest-cotes.mjs`,
  cœur `market/backtest.ts`) rejoue le pipeline réel en mémoire sur le jeu
  « faits publics » avec les taux BCE d'un instantané versionné
  (`docs/demo/donnees/taux-bce-backtest-*.json`, aucun appel réseau ;
  `-- --capturer` en enregistre un nouveau). Pour chaque vente distincte, la
  cote est recalculée au jour de la vente avec les seules ventes antérieures
  et comparée au prix payé : erreur absolue médiane, couverture P25–P75,
  abstention, erreur par niveau de confiance et par décision, segments (dont
  « vins espagnols »), « non mesurable » sous 20 estimations (`--n-min`).
  Sensibilité : règle d'avant #194, N = 2, prix in bond admis, demi-vie
  180 / 730 j. Les transactions HT ou in bond ne sont pas des cibles. Rapport : [demo/backtest-cotes.md](demo/backtest-cotes.md) (+ `.json`),
  vérifié par `market/backtest.spec.ts`. Toute PR qui modifie le moteur joint
  le diff de ce rapport.
- **Déflateur IPC « Vino de uva » (INE)** : non appliqué. Aucune vente
  espagnole n'est estimable sans fuite, un gain d'erreur ne serait pas
  mesurable ; la série n'est pas versionnée.
- **Table de décision** (`coteDecision`, `cote.ts`) : `abstention` sans cote
  (données insuffisantes, ou simple repère de prix de détail) ; `confirmee` si
  la confiance de la cote atteint 70 ; `indicatif` en dessous. Exposée dans
  `MarketValuation.decision`, `explainableEstimate.decision` et la dernière
  ligne de l'explication. Les seuils 70 / 45 ne sont pas recalibrés : le
  backtest compte moins de 20 estimations par niveau de confiance (aucun
  niveau « élevée »), aucun écart d'erreur entre niveaux n'est mesurable.

## Détection de contrefaçon (#73)

`checkAuthenticity()` : millésime futur/impossible, domaine connu dans la
mauvaise région, appellation incompatible, NV hors Champagne, prix aberrant vs
marché, millésime faible survendu (pattern de faux connu). Verdict `suspect`
⇒ **valorisation suspendue** (valeurs nulles + raison) et confiance plafonnée.

## Recommandations (#81)

`recommend()` : fenêtre de dégustation sourcée (#79), tendance 12 mois et
liquidité calculées sur les ventes (#258, inconnues = aucune règle
déclenchée), écart marché/valeur en cave. Chaque action (`boire`/`garder`/
`vendre`) est justifiée et indicative. Vue cave : `GET /api/insights/recommendations`
(+ page `/dashboard/recommandations`).

Fenêtre de dégustation (#79) : uniquement une plage publiée par une source
citée (`SourcedDrinkRange`, champ `source` de `DrinkWindow`). Le barème
générique par région (« Autre : 3 à 15 ans ») est retiré : il déclarait
« dépassé » un Gran Reserva de Rioja de 2010, qui exige 5 ans de
vieillissement. Sans source, la fenêtre est inconnue et `recommend()` ne
conseille ni de boire ni de garder : il renvoie `null` (aucune
recommandation) si aucune règle de marché ne s'applique, et la vue cave
compte ces références dans `summary.sansRecommandation`. La fiche grapeminds
(#221, à la demande) reste la seule fenêtre affichée, avec sa source.
`summary.vendre` (« à vendre ce trimestre ») ne compte que les ventes à
l'horizon `ce-trimestre`. Aucun lien vers la marketplace (gelée, #210) :
l'alerte « pic de valeur » renvoie aux ventes comparables, sans conseiller de
vendre. Les colonnes `drink_from` / `drink_to` du référentiel n'ont pas de
source associée : la fiche bouteille ne les affiche pas.

Bouteille suspecte (#73) : aucun conseil, même si les ventes du vin baissent
et qu'il est liquide. `recommend()` renvoie `null`, la vue cave la compte dans
`summary.aVerifier` (à part de `sansRecommandation`), et les alertes ne gardent
que « faire vérifier avant toute vente », sans alerte de tendance.

## Rapports & contre-signature expert (#78)

- `POST /api/reports` (authentifié) : snapshot valorisé de la cave.
  Total > seuil (`REPORT_EXPERT_THRESHOLD`, défaut 10 000 €) ⇒ statut
  `en-attente-expert`, sinon `auto`.
- `POST /api/reports/:id/certify|reject` (expert accrédité — rôle admin) :
  enregistre identité, accréditation, commentaire, date et une **empreinte
  HMAC-SHA-256** du rapport et de tous les champs de revue. `GET /api/reports/:id` renvoie `signatureValid`
  (toute altération invalide le sceau serveur). L'accréditation reste déclarative : ce sceau ne constitue pas une signature légale ni une validation de qualification professionnelle. La rotation du secret invalide les anciens sceaux ; une gestion de clés dédiée reste nécessaire pour des rapports durables.

## Endpoints

| Méthode | Route | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/insights/bottles/:id` | JWT | valorisation marché + confiance + authenticité + reco (+ fenêtre #79) |
| GET | `/api/insights/bottles/:id/valuations` | JWT | historique versionné & auditable des valorisations (#72) |
| GET | `/api/insights/recommendations` | JWT | actions recommandées au niveau cave |
| GET | `/api/analytics/portfolio` | JWT | ROI, volatilité, liquidité, diversification (#80) |
| GET | `/api/alerts` | JWT | alertes pic de valeur / tendance baissière / incohérences (#82) |
| GET | `/api/storage/warehouses` | JWT | entrepôts partenaires pro & sous douane (#85) |
| PUT | `/api/storage/bottles/:id/custody` | JWT | affecter la garde d'une bouteille (#85) |
| GET | `/api/storage/sellable` | JWT | bouteilles vendables sans déplacement (#85) |
| POST | `/api/ai/query` | JWT | requête en langage naturel sur la cave (#88) |
| GET | `/api/ai/reports/:id/succession-narrative` | JWT | récit de succession généré depuis un rapport (#88) |
| POST | `/api/reports` | JWT | crée un rapport de valorisation |
| GET | `/api/reports`, `/api/reports/:id` | JWT | liste / détail (+ `signatureValid`) |
| POST | `/api/reports/:id/certify` / `:id/reject` | JWT + admin | contre-signature expert |
| GET | `/api/market/*` | public / admin | données de marché, voir [market-data.md](market-data.md) |
| PATCH | `/api/auth/profile` | JWT | mise à jour du profil (#25) |
| POST | `/api/auth/change-password` | JWT | changement de mot de passe (#25) |
| GET | `/api/account/export` | JWT | export des données du compte (#262) |
| POST | `/api/account/delete` | JWT + mot de passe | suppression définitive du compte (#262) |
