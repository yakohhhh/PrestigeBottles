# Backtest de la cote (#70)

Généré par `npm run backtest:cotes` (`scripts/backtest-cotes.mjs`, méthode `backtest-cotes-v1`, cote `cote-v2`). Déterministe : aucune horloge, aucun appel réseau ; deux exécutions donnent ce fichier au caractère près (vérifié par `backend/src/market/backtest.spec.ts`).

- Jeu « faits publics » : version 2026-11-01, 167 lignes, 167 observations écrites par le pipeline (aucun refus)
- Change : taux BCE du jour de chaque vente, instantané `docs/demo/donnees/taux-bce-backtest-2026-11-12.json` (capturé le 2026-11-12)

## Méthode

- **Cible** : chaque vente distincte d’un vin × millésime (maison + date + vacation), prix réalisé = médiane des prix nets (€ / 75 cl, frais acheteur inclus) de ses lots. Les transactions HT ou in bond ne sont pas des cibles : la cote prédit un prix TTC payé (#199).
- **Sans fuite** : la cote est recalculée par `computeCote` avec `asOf` = jour de la vente à 00:00 UTC et aucune tolérance : seules les ventes des jours précédents (36 mois au plus) servent ; la vente cible et ses lots n’entrent pas.
- **Mesures** : erreur absolue médiane |médiane estimée − réalisé| / réalisé ; couverture = part des ventes dont le prix réalisé tombe dans [P25 ; P75] ; abstention = part des ventes sans cote (« données insuffisantes »). Sous 20 estimations, erreur et couverture sont « non mesurables » (seuil : `--n-min`).
- **Décision** : table codée `coteDecision` (`backend/src/market/cote.ts`), appliquée à la confiance mesurée de chaque estimation.

Jeu : 121 lots vendus, 105 vins × millésimes, 113 ventes cibles.

## Résultats (production)

| Segment | Ventes | Estimées | Abstention | Erreur médiane | Couverture P25–P75 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Tous les vins | 113 | 0 | 100,0 % | non mesurable (n = 0) | — |
| Vins espagnols | 1 | 0 | 100,0 % | non mesurable (n = 0) | — |
| Vins français | 107 | 0 | 100,0 % | non mesurable (n = 0) | — |
| Vins italiens | 0 | 0 | — | non mesurable (n = 0) | — |
| Vins des États-Unis | 2 | 0 | 100,0 % | non mesurable (n = 0) | — |
| Champagnes | 8 | 0 | 100,0 % | non mesurable (n = 0) | — |
| Ventes aux enchères | 113 | 0 | 100,0 % | non mesurable (n = 0) | — |

### Par niveau de confiance

| Confiance | Ventes | Estimées | Abstention | Erreur médiane | Couverture P25–P75 |
| --- | ---: | ---: | ---: | ---: | ---: |
| faible | 0 | 0 | — | non mesurable (n = 0) | — |
| moyenne | 0 | 0 | — | non mesurable (n = 0) | — |
| élevée | 0 | 0 | — | non mesurable (n = 0) | — |

### Par décision

| Décision | Ventes | Estimées | Abstention | Erreur médiane | Couverture P25–P75 |
| --- | ---: | ---: | ---: | ---: | ---: |
| abstention | 113 | 0 | 100,0 % | non mesurable (n = 0) | — |
| indicative | 0 | 0 | — | non mesurable (n = 0) | — |
| confirmée | 0 | 0 | — | non mesurable (n = 0) | — |

## Sensibilité (tous les vins, puis vins espagnols)

| Variante | Ventes | Estimées | Abstention | Erreur médiane | Couverture P25–P75 | Espagne : estimées | Espagne : erreur |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Production : 3 lots et 3 ventes distinctes, poids par vente, demi-vie 365 j, sans prix HT ni in bond | 113 | 0 | 100,0 % | non mesurable (n = 0) | — | 0 | non mesurable (n = 0) |
| Règle d’avant #194 : 3 lots, un lot = un poids, prix in bond compris | 113 | 0 | 100,0 % | non mesurable (n = 0) | — | 0 | non mesurable (n = 0) |
| 3 lots et 2 ventes distinctes | 113 | 0 | 100,0 % | non mesurable (n = 0) | — | 0 | non mesurable (n = 0) |
| Prix in bond admis (transactions de bourse hors droits et TVA, règle d’avant #199) | 113 | 0 | 100,0 % | non mesurable (n = 0) | — | 0 | non mesurable (n = 0) |
| Demi-vie 180 j | 113 | 0 | 100,0 % | non mesurable (n = 0) | — | 0 | non mesurable (n = 0) |
| Demi-vie 730 j | 113 | 0 | 100,0 % | non mesurable (n = 0) | — | 0 | non mesurable (n = 0) |

## Notes

- Seuils de confiance 70 / 45 conservés : estimations par niveau (faible 0, moyenne 0, élevée 0) sous le seuil de 20, aucune différence d'erreur n'est mesurable entre niveaux. La table de décision garde donc ces bornes ; à recalibrer quand chaque niveau dépasse 20 estimations.
- Règle des ventes distinctes (#194) : 0 ventes estimables contre 0 avec la règle des 3 lots (abstention 100,0 % contre 100,0 %). Erreur non comparable au seuil de 20 (avant : non mesurable, après : non mesurable) : la règle est retenue pour sa définition (3 ventes = 3 ventes), pas pour un gain mesuré.
- Prix in bond (transactions de bourse, hors droits et TVA, #199) : écartés de la cote, 0 ventes estimables contre 0 en les admettant ; écart d'erreur non mesurable au seuil de 20. Écartés par définition (la cote est en € TTC payés), pas pour un gain mesuré.
- Demi-vie : 365 j conservés (demi-vie 180 j : 0 estimées, non mesurable ; demi-vie 730 j : 0 estimées, non mesurable).
- Déflateur IPC « Vino de uva » de l'INE (CC BY 4.0) : non appliqué. Aucune vente espagnole n'est estimable sans fuite (0 sur 1) : un gain d'erreur ne pourrait pas être mesuré, et la série n'est pas versionnée (le backtest reste sans réseau).

## Estimations de la variante de production (0)

| Vin × millésime | Vente | Réalisé (€) | P25 / médiane / P75 (€) | Ventes antérieures | Confiance | Décision | Erreur | Dans P25–P75 |
| --- | --- | ---: | --- | ---: | ---: | --- | ---: | :---: |

Demi-vie de référence : 365 jours.
