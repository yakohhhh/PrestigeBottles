# Backtest de la cote (#70)

Généré par `npm run backtest:cotes` (`scripts/backtest-cotes.mjs`, méthode `backtest-cotes-v1`, cote `cote-v2`). Déterministe : aucune horloge, aucun appel réseau ; deux exécutions donnent ce fichier au caractère près (vérifié par `backend/src/market/backtest.spec.ts`).

- Jeu « faits publics » : version 2026-11-01, 546 lignes, 546 observations écrites par le pipeline (aucun refus)
- Change : taux BCE du jour de chaque vente, instantané `docs/demo/donnees/taux-bce-backtest-2026-11-12.json` (capturé le 2026-11-12)

## Méthode

- **Cible** : chaque vente distincte d’un vin × millésime (maison + date + vacation), prix réalisé = médiane des prix nets (€ / 75 cl, frais acheteur inclus) de ses lots. Les transactions HT ou in bond ne sont pas des cibles : la cote prédit un prix TTC payé (#199).
- **Sans fuite** : la cote est recalculée par `computeCote` avec `asOf` = jour de la vente à 00:00 UTC et aucune tolérance : seules les ventes des jours précédents (36 mois au plus) servent ; la vente cible et ses lots n’entrent pas.
- **Mesures** : erreur absolue médiane |médiane estimée − réalisé| / réalisé ; couverture = part des ventes dont le prix réalisé tombe dans [P25 ; P75] ; abstention = part des ventes sans cote (« données insuffisantes »). Sous 20 estimations, erreur et couverture sont « non mesurables » (seuil : `--n-min`).
- **Décision** : table codée `coteDecision` (`backend/src/market/cote.ts`), appliquée à la confiance mesurée de chaque estimation.

Jeu : 423 lots vendus, 282 vins × millésimes, 359 ventes cibles.

## Résultats (production)

| Segment | Ventes | Estimées | Abstention | Erreur médiane | Couverture P25–P75 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Tous les vins | 359 | 10 | 97,2 % | non mesurable (n = 10) | — |
| Vins espagnols | 22 | 0 | 100,0 % | non mesurable (n = 0) | — |
| Vins français | 287 | 2 | 99,3 % | non mesurable (n = 2) | — |
| Vins italiens | 32 | 7 | 78,1 % | non mesurable (n = 7) | — |
| Vins des États-Unis | 11 | 1 | 90,9 % | non mesurable (n = 1) | — |
| Champagnes | 37 | 0 | 100,0 % | non mesurable (n = 0) | — |
| Ventes aux enchères | 359 | 10 | 97,2 % | non mesurable (n = 10) | — |

### Par niveau de confiance

| Confiance | Ventes | Estimées | Abstention | Erreur médiane | Couverture P25–P75 |
| --- | ---: | ---: | ---: | ---: | ---: |
| faible | 8 | 8 | 0,0 % | non mesurable (n = 8) | — |
| moyenne | 2 | 2 | 0,0 % | non mesurable (n = 2) | — |
| élevée | 0 | 0 | — | non mesurable (n = 0) | — |

### Par décision

| Décision | Ventes | Estimées | Abstention | Erreur médiane | Couverture P25–P75 |
| --- | ---: | ---: | ---: | ---: | ---: |
| abstention | 349 | 0 | 100,0 % | non mesurable (n = 0) | — |
| indicative | 10 | 10 | 0,0 % | non mesurable (n = 10) | — |
| confirmée | 0 | 0 | — | non mesurable (n = 0) | — |

## Sensibilité (tous les vins, puis vins espagnols)

| Variante | Ventes | Estimées | Abstention | Erreur médiane | Couverture P25–P75 | Espagne : estimées | Espagne : erreur |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Production : 3 lots et 3 ventes distinctes, poids par vente, demi-vie 365 j, sans prix HT ni in bond | 359 | 10 | 97,2 % | non mesurable (n = 10) | — | 0 | non mesurable (n = 0) |
| Règle d’avant #194 : 3 lots, un lot = un poids, prix in bond compris | 359 | 20 | 94,4 % | 17,2 % | 45,0 % | 0 | non mesurable (n = 0) |
| 3 lots et 2 ventes distinctes | 359 | 17 | 95,3 % | non mesurable (n = 17) | — | 0 | non mesurable (n = 0) |
| Prix in bond admis (transactions de bourse hors droits et TVA, règle d’avant #199) | 359 | 12 | 96,7 % | non mesurable (n = 12) | — | 0 | non mesurable (n = 0) |
| Demi-vie 180 j | 359 | 10 | 97,2 % | non mesurable (n = 10) | — | 0 | non mesurable (n = 0) |
| Demi-vie 730 j | 359 | 10 | 97,2 % | non mesurable (n = 10) | — | 0 | non mesurable (n = 0) |

## Notes

- Seuils de confiance 70 / 45 conservés : estimations par niveau (faible 8, moyenne 2, élevée 0) sous le seuil de 20, aucune différence d'erreur n'est mesurable entre niveaux. La table de décision garde donc ces bornes ; à recalibrer quand chaque niveau dépasse 20 estimations.
- Règle des ventes distinctes (#194) : 10 ventes estimables contre 20 avec la règle des 3 lots (abstention 97,2 % contre 94,4 %). Erreur non comparable au seuil de 20 (avant : 17,2 %, après : non mesurable) : la règle est retenue pour sa définition (3 ventes = 3 ventes), pas pour un gain mesuré.
- Prix in bond (transactions de bourse, hors droits et TVA, #199) : écartés de la cote, 10 ventes estimables contre 12 en les admettant ; écart d'erreur non mesurable au seuil de 20. Écartés par définition (la cote est en € TTC payés), pas pour un gain mesuré.
- Demi-vie : 365 j conservés (demi-vie 180 j : 10 estimées, non mesurable ; demi-vie 730 j : 10 estimées, non mesurable).
- Déflateur IPC « Vino de uva » de l'INE (CC BY 4.0) : non appliqué. Aucune vente espagnole n'est estimable sans fuite (0 sur 22) : un gain d'erreur ne pourrait pas être mesuré, et la série n'est pas versionnée (le backtest reste sans réseau).

## Estimations de la variante de production (10)

| Vin × millésime | Vente | Réalisé (€) | P25 / médiane / P75 (€) | Ventes antérieures | Confiance | Décision | Erreur | Dans P25–P75 |
| --- | --- | ---: | --- | ---: | ---: | --- | ---: | :---: |
| Antinori Tignanello 2016 | Waddington's, 2026-09-15 | 239,07 | 239,25 / 239,25 / 310,48 | 3 (4 lots) | 40 | indicative | 0,1 % | non |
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
