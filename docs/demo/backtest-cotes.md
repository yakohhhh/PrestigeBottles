# Backtest de la cote (#70)

Généré par `npm run backtest:cotes` (`scripts/backtest-cotes.mjs`, méthode `backtest-cotes-v1`, cote `cote-v2`). Déterministe : aucune horloge, aucun appel réseau ; deux exécutions donnent ce fichier au caractère près (vérifié par `backend/src/market/backtest.spec.ts`).

- Jeu « faits publics » : version 2026-11-01, 546 lignes, 546 observations écrites par le pipeline (aucun refus)
- Change : taux BCE du jour de chaque vente, instantané `docs/demo/donnees/taux-bce-backtest-2026-11-12.json` (capturé le 2026-11-12)

## Méthode

- **Cible** : chaque vente distincte d’un vin × millésime (maison + date + vacation ; bourse : place + jour), prix réalisé = médiane des prix nets (€ / 75 cl, frais acheteur inclus) de ses lots.
- **Sans fuite** : la cote est recalculée par `computeCote` avec `asOf` = jour de la vente à 00:00 UTC et aucune tolérance : seules les ventes des jours précédents (36 mois au plus) servent ; la vente cible et ses lots n’entrent pas.
- **Mesures** : erreur absolue médiane |médiane estimée − réalisé| / réalisé ; couverture = part des ventes dont le prix réalisé tombe dans [P25 ; P75] ; abstention = part des ventes sans cote (« données insuffisantes »). Sous 20 estimations, erreur et couverture sont « non mesurables » (seuil : `--n-min`).
- **Décision** : table codée `coteDecision` (`backend/src/market/cote.ts`), appliquée à la confiance mesurée de chaque estimation.

Jeu : 423 lots vendus, 282 vins × millésimes, 374 ventes cibles.

## Résultats (production)

| Segment | Ventes | Estimées | Abstention | Erreur médiane | Couverture P25–P75 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Tous les vins | 374 | 12 | 96,8 % | non mesurable (n = 12) | — |
| Vins espagnols | 22 | 0 | 100,0 % | non mesurable (n = 0) | — |
| Vins français | 299 | 3 | 99,0 % | non mesurable (n = 3) | — |
| Vins italiens | 33 | 8 | 75,8 % | non mesurable (n = 8) | — |
| Vins des États-Unis | 13 | 1 | 92,3 % | non mesurable (n = 1) | — |
| Champagnes | 38 | 0 | 100,0 % | non mesurable (n = 0) | — |
| Ventes aux enchères | 359 | 12 | 96,7 % | non mesurable (n = 12) | — |
| Transactions de bourse | 15 | 0 | 100,0 % | non mesurable (n = 0) | — |

### Par niveau de confiance

| Confiance | Ventes | Estimées | Abstention | Erreur médiane | Couverture P25–P75 |
| --- | ---: | ---: | ---: | ---: | ---: |
| faible | 8 | 8 | 0,0 % | non mesurable (n = 8) | — |
| moyenne | 4 | 4 | 0,0 % | non mesurable (n = 4) | — |
| élevée | 0 | 0 | — | non mesurable (n = 0) | — |

### Par décision

| Décision | Ventes | Estimées | Abstention | Erreur médiane | Couverture P25–P75 |
| --- | ---: | ---: | ---: | ---: | ---: |
| abstention | 362 | 0 | 100,0 % | non mesurable (n = 0) | — |
| indicative | 12 | 12 | 0,0 % | non mesurable (n = 12) | — |
| confirmée | 0 | 0 | — | non mesurable (n = 0) | — |

## Sensibilité (tous les vins, puis vins espagnols)

| Variante | Ventes | Estimées | Abstention | Erreur médiane | Couverture P25–P75 | Espagne : estimées | Espagne : erreur |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Production : 3 lots et 3 ventes distinctes, poids par vente, demi-vie 365 j | 374 | 12 | 96,8 % | non mesurable (n = 12) | — | 0 | non mesurable (n = 0) |
| Règle d’avant #194 : 3 lots, un lot = un poids | 374 | 21 | 94,4 % | 21,5 % | 42,9 % | 0 | non mesurable (n = 0) |
| 3 lots et 2 ventes distinctes | 374 | 19 | 94,9 % | non mesurable (n = 19) | — | 0 | non mesurable (n = 0) |
| Sans transactions de bourse (prix in bond, hors droits et TVA) | 374 | 10 | 97,3 % | non mesurable (n = 10) | — | 0 | non mesurable (n = 0) |
| Demi-vie 180 j | 374 | 12 | 96,8 % | non mesurable (n = 12) | — | 0 | non mesurable (n = 0) |
| Demi-vie 730 j | 374 | 12 | 96,8 % | non mesurable (n = 12) | — | 0 | non mesurable (n = 0) |

## Notes

- Seuils de confiance 70 / 45 conservés : estimations par niveau (faible 8, moyenne 4, élevée 0) sous le seuil de 20, aucune différence d'erreur n'est mesurable entre niveaux. La table de décision garde donc ces bornes ; à recalibrer quand chaque niveau dépasse 20 estimations.
- Règle des ventes distinctes (#194) : 12 ventes estimables contre 21 avec la règle des 3 lots (abstention 96,8 % contre 94,4 %). Erreur non comparable au seuil de 20 (avant : 21,5 %, après : non mesurable) : la règle est retenue pour sa définition (3 ventes = 3 ventes), pas pour un gain mesuré.
- Prix in bond (transactions de bourse, hors droits et TVA) : sans eux, 10 ventes estimables contre 12 ; écart d'erreur non mesurable au seuil de 20.
- Demi-vie : 365 j conservés (demi-vie 180 j : 12 estimées, non mesurable ; demi-vie 730 j : 12 estimées, non mesurable).
- Déflateur IPC « Vino de uva » de l'INE (CC BY 4.0) : non appliqué. Aucune vente espagnole n'est estimable sans fuite (0 sur 22) : un gain d'erreur ne pourrait pas être mesuré, et la série n'est pas versionnée (le backtest reste sans réseau).

## Estimations de la variante de production (12)

| Vin × millésime | Vente | Réalisé (€) | P25 / médiane / P75 (€) | Ventes antérieures | Confiance | Décision | Erreur | Dans P25–P75 |
| --- | --- | ---: | --- | ---: | ---: | --- | ---: | :---: |
| Antinori Tignanello 2016 | Waddington's, 2026-06-02 | 212,80 | 239,25 / 239,25 / 310,48 | 3 (3 lots) | 48 | indicative | 12,4 % | non |
| Antinori Tignanello 2016 | Waddington's, 2026-09-15 | 239,07 | 176,19 / 239,25 / 249,40 | 4 (5 lots) | 48 | indicative | 0,1 % | oui |
| Château Margaux 2005 | Waddington's, 2026-09-15 | 644,38 | 579,42 / 579,42 / 976,07 | 3 (4 lots) | 38 | indicative | 10,1 % | oui |
| Dominus 2013 | Waddington's, 2026-09-15 | 556,59 | 496,17 / 498,65 / 536,42 | 3 (5 lots) | 35 | indicative | 10,4 % | non |
| Petrus 1990 | Christie's, 2024-06-07 | 3671,29 | 4587,76 / 4587,76 / 5815,77 | 3 (4 lots) | 51 | indicative | 25,0 % | non |
| Petrus 1990 | Millon, 2026-01-29 | 2368,00 | 3671,29 / 4587,76 / 4587,76 | 3 (4 lots) | 46 | indicative | 93,7 % | non |
| Sassicaia 2015 | Waddington's, 2026-06-02 | 328,80 | 319,72 / 408,16 / 471,88 | 3 (4 lots) | 40 | indicative | 24,1 % | oui |
| Sassicaia 2016 | Waddington's, 2026-09-15 | 489,36 | 457,85 / 473,44 / 721,53 | 3 (4 lots) | 40 | indicative | 3,3 % | oui |
| Sassicaia 2017 | Waddington's, 2025-12-02 | 243,48 | 240,25 / 240,25 / 271,13 | 3 (4 lots) | 40 | indicative | 1,3 % | oui |
| Sassicaia 2017 | Waddington's, 2026-03-03 | 271,99 | 240,25 / 243,48 / 243,48 | 4 (5 lots) | 40 | indicative | 10,5 % | non |
| Sassicaia 2018 | Waddington's, 2025-12-02 | 245,94 | 314,18 / 351,14 / 409,41 | 3 (4 lots) | 40 | indicative | 42,8 % | non |
| Sassicaia 2019 | Waddington's, 2025-12-02 | 288,98 | 271,24 / 351,02 / 403,77 | 3 (3 lots) | 35 | indicative | 21,5 % | oui |

Demi-vie de référence : 365 jours.
