# Backtest de la cote (#70)

Généré par `npm run backtest:cotes` (`scripts/backtest-cotes.mjs`, méthode `backtest-cotes-v1`, cote `cote-v2`). Déterministe : aucune horloge, aucun appel réseau ; deux exécutions donnent ce fichier au caractère près (vérifié par `backend/src/market/backtest.spec.ts`).

- Jeu « faits publics » : version 2026-12-12, 1208 lignes, 1208 observations écrites par le pipeline (aucun refus)
- Change : taux BCE du jour de chaque vente, instantané `docs/demo/donnees/taux-bce-backtest-2026-12-13.json` (capturé le 2026-12-13)

## Méthode

- **Cible** : chaque vente distincte d’un vin × millésime (maison + date + vacation), prix réalisé = médiane des prix nets (€ / 75 cl, frais acheteur inclus) de ses lots. Les transactions HT ou in bond ne sont pas des cibles : la cote prédit un prix TTC payé (#199).
- **Sans fuite** : la cote est recalculée par `computeCote` avec `asOf` = jour de la vente à 00:00 UTC et aucune tolérance : seules les ventes des jours précédents (36 mois au plus) servent ; la vente cible et ses lots n’entrent pas.
- **Mesures** : erreur absolue médiane |médiane estimée − réalisé| / réalisé ; couverture = part des ventes dont le prix réalisé tombe dans [P25 ; P75] ; abstention = part des ventes sans cote (« données insuffisantes »). Sous 20 estimations, erreur et couverture sont « non mesurables » (seuil : `--n-min`).
- **Décision** : table codée `coteDecision` (`backend/src/market/cote.ts`), appliquée à la confiance mesurée de chaque estimation.

Jeu : 1162 lots vendus, 775 vins × millésimes, 1028 ventes cibles.

## Résultats (production)

| Segment | Ventes | Estimées | Abstention | Erreur médiane | Couverture P25–P75 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Tous les vins | 1028 | 25 | 97,6 % | 7,7 % | 24,0 % |
| Vins espagnols | 152 | 10 | 93,4 % | non mesurable (n = 10) | — |
| Vins français | 840 | 15 | 98,2 % | non mesurable (n = 15) | — |
| Vins italiens | 28 | 0 | 100,0 % | non mesurable (n = 0) | — |
| Vins des États-Unis | 2 | 0 | 100,0 % | non mesurable (n = 0) | — |
| Champagnes | 123 | 2 | 98,4 % | non mesurable (n = 2) | — |
| Ventes aux enchères | 1028 | 25 | 97,6 % | 7,7 % | 24,0 % |

### Par niveau de confiance

| Confiance | Ventes | Estimées | Abstention | Erreur médiane | Couverture P25–P75 |
| --- | ---: | ---: | ---: | ---: | ---: |
| faible | 20 | 20 | 0,0 % | 8,0 % | 25,0 % |
| moyenne | 5 | 5 | 0,0 % | non mesurable (n = 5) | — |
| élevée | 0 | 0 | — | non mesurable (n = 0) | — |

### Par décision

| Décision | Ventes | Estimées | Abstention | Erreur médiane | Couverture P25–P75 |
| --- | ---: | ---: | ---: | ---: | ---: |
| abstention | 1003 | 0 | 100,0 % | non mesurable (n = 0) | — |
| indicative | 25 | 25 | 0,0 % | 7,7 % | 24,0 % |
| confirmée | 0 | 0 | — | non mesurable (n = 0) | — |

## Sensibilité (tous les vins, puis vins espagnols)

| Variante | Ventes | Estimées | Abstention | Erreur médiane | Couverture P25–P75 | Espagne : estimées | Espagne : erreur |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Production : 3 lots et 3 ventes distinctes, poids par vente, demi-vie 365 j, sans prix HT ni in bond | 1028 | 25 | 97,6 % | 7,7 % | 24,0 % | 10 | non mesurable (n = 10) |
| Règle d’avant #194 : 3 lots, un lot = un poids, prix in bond compris | 1028 | 46 | 95,5 % | 7,9 % | 28,3 % | 17 | non mesurable (n = 17) |
| 3 lots et 2 ventes distinctes | 1028 | 41 | 96,0 % | 8,6 % | 31,7 % | 15 | non mesurable (n = 15) |
| Prix in bond admis (transactions de bourse hors droits et TVA, règle d’avant #199) | 1028 | 25 | 97,6 % | 7,7 % | 24,0 % | 10 | non mesurable (n = 10) |
| Demi-vie 180 j | 1028 | 25 | 97,6 % | 8,6 % | 24,0 % | 10 | non mesurable (n = 10) |
| Demi-vie 730 j | 1028 | 25 | 97,6 % | 8,3 % | 36,0 % | 10 | non mesurable (n = 10) |

## Notes

- Seuils de confiance 70 / 45 conservés : estimations par niveau (faible 20, moyenne 5, élevée 0) sous le seuil de 20, aucune différence d'erreur n'est mesurable entre niveaux. La table de décision garde donc ces bornes ; à recalibrer quand chaque niveau dépasse 20 estimations.
- Règle des ventes distinctes (#194) : 25 ventes estimables contre 46 avec la règle des 3 lots (abstention 97,6 % contre 95,5 %). Erreur médiane 7,7 % contre 7,9 %.
- Prix in bond (transactions de bourse, hors droits et TVA, #199) : écartés de la cote, 25 ventes estimables contre 25 en les admettant, erreur médiane 7,7 % contre 7,7 %.
- Demi-vie : 365 j conservés (demi-vie 180 j : 25 estimées, 8,6 % ; demi-vie 730 j : 25 estimées, 8,3 %).
- Déflateur IPC « Vino de uva » de l'INE (CC BY 4.0) : non appliqué. Aucune vente espagnole n'est estimable sans fuite (10 sur 152) : un gain d'erreur ne pourrait pas être mesuré, et la série n'est pas versionnée (le backtest reste sans réseau).

## Estimations de la variante de production (25)

| Vin × millésime | Vente | Réalisé (€) | P25 / médiane / P75 (€) | Ventes antérieures | Confiance | Décision | Erreur | Dans P25–P75 |
| --- | --- | ---: | --- | ---: | ---: | --- | ---: | :---: |
| Château Lafite Rothschild 1982 | Bonhams, 2025-04-28 | 1210,60 | 1645,05 / 2004,17 / 2004,17 | 3 (3 lots) | 48 | indicative | 65,5 % | non |
| Château Lafite Rothschild 1982 | Bonhams, 2026-02-24 | 1562,25 | 1210,60 / 1645,05 / 2004,17 | 4 (4 lots) | 43 | indicative | 5,3 % | oui |
| Château Lafite Rothschild 1982 | Bonhams, 2026-11-20 | 1692,78 | 1562,25 / 1562,25 / 2004,17 | 5 (5 lots) | 51 | indicative | 7,7 % | oui |
| Château Lafite Rothschild 1990 | Bonhams, 2026-11-20 | 592,48 | 593,71 / 602,21 / 602,21 | 3 (3 lots) | 35 | indicative | 1,6 % | non |
| Château Lafite Rothschild 2000 | Bonhams, 2025-11-22 | 813,09 | 859,86 / 880,44 / 880,44 | 3 (3 lots) | 35 | indicative | 8,3 % | non |
| Château Lafite Rothschild 2000 | Bonhams, 2026-03-09 | 856,41 | 813,09 / 859,86 / 880,44 | 4 (4 lots) | 35 | indicative | 0,4 % | oui |
| Château Lafite Rothschild 2001 | Bonhams, 2026-03-09 | 459,76 | 462,06 / 462,06 / 546,21 | 3 (3 lots) | 35 | indicative | 0,5 % | non |
| Château Lafite Rothschild 2010 | Bonhams, 2026-11-20 | 604,57 | 622,00 / 649,67 / 672,87 | 3 (5 lots) | 35 | indicative | 7,5 % | non |
| Château Latour 1982 | Bonhams, 2025-12-09 | 1342,70 | 1393,86 / 1393,86 / 1550,88 | 3 (3 lots) | 50 | indicative | 3,8 % | non |
| Château Latour 1999 | Bonhams, 2026-05-30 | 479,52 | 346,77 / 346,77 / 371,70 | 3 (3 lots) | 40 | indicative | 27,7 % | non |
| Dom Pérignon 2000 | Hôtel des Ventes de Lyon, 2026-06-02 | 152,40 | 190,49 / 204,64 / 204,64 | 3 (4 lots) | 35 | indicative | 34,3 % | non |
| Dom Pérignon Rosé 2008 | Bonhams, 2025-07-15 | 228,60 | 294,58 / 296,29 / 351,33 | 3 (4 lots) | 35 | indicative | 29,6 % | non |
| Domaine de la Romanée-Conti La Tâche 2006 | Bonhams, 2026-05-21 | 4216,00 | 4024,30 / 4024,30 / 4024,30 | 3 (3 lots) | 40 | indicative | 4,5 % | non |
| Domaine de la Romanée-Conti Romanée-Conti 2005 | Bonhams, 2026-09-16 | 19335,52 | 17952,23 / 17952,23 / 17952,23 | 3 (3 lots) | 61 | indicative | 7,1 % | non |
| Domaine de la Romanée-Conti Romanée-Conti 2005 | Bonhams, 2026-11-07 | 24800,00 | 17952,23 / 17952,23 / 19335,52 | 4 (4 lots) | 61 | indicative | 27,6 % | non |
| La Rioja Alta Gran Reserva 890 2004 | Bonhams, 2026-09-22 | 144,67 | 143,67 / 143,67 / 224,62 | 3 (3 lots) | 40 | indicative | 0,7 % | oui |
| La Rioja Alta Gran Reserva 904 2011 | Bonhams, 2026-04-29 | 57,84 | 64,20 / 72,12 / 72,12 | 3 (3 lots) | 35 | indicative | 24,7 % | non |
| La Rioja Alta Gran Reserva 904 2011 | Bonhams, 2026-09-28 | 69,58 | 57,84 / 64,20 / 72,12 | 4 (4 lots) | 40 | indicative | 7,7 % | oui |
| Vega Sicilia Único 1990 | Bonhams, 2026-10-22 | 532,89 | 506,31 / 506,31 / 506,31 | 3 (3 lots) | 35 | indicative | 5,0 % | non |
| Vega Sicilia Único 1994 | Bonhams, 2026-11-21 | 725,48 | 470,77 / 470,77 / 473,68 | 3 (4 lots) | 35 | indicative | 35,1 % | non |
| Vega Sicilia Único 2004 | Bonhams, 2026-02-19 | 283,82 | 323,47 / 323,47 / 353,08 | 3 (3 lots) | 40 | indicative | 14,0 % | non |
| Vega Sicilia Único 2010 | Bonhams, 2025-12-10 | 331,00 | 359,42 / 359,42 / 467,73 | 3 (3 lots) | 40 | indicative | 8,6 % | non |
| Vega Sicilia Único 2010 | Bonhams, 2026-02-19 | 331,12 | 331,00 / 359,42 / 359,42 | 4 (4 lots) | 40 | indicative | 8,6 % | oui |
| Vega Sicilia Único Reserva Especial NV | Bonhams, 2026-09-15 | 299,20 | 307,72 / 307,72 / 323,47 | 3 (6 lots) | 40 | indicative | 2,9 % | non |
| Vega Sicilia Único Reserva Especial NV | Bonhams, 2026-09-29 | 361,65 | 299,20 / 305,50 / 307,72 | 4 (7 lots) | 40 | indicative | 15,5 % | non |

Demi-vie de référence : 365 jours.
