# Cotes retirées par la règle des ventes distinctes (#194)

Généré par `renderRemovedCotes` (`scripts/faits-publics/regles.mjs`) depuis `backend/src/market-data/faits-publics.data.ts` (version 2026-11-01, ventes des 36 mois précédents). Vérifié par `backend/src/market/cote-parity.spec.ts` ; régénérer avec `MAJ_RAPPORTS=1 npx vitest run backend/src/market/cote-parity.spec.ts`.

Avant #194, une cote était publiée dès 3 **lots** vendus sur 36 mois, même tous adjugés dans la même vacation. Désormais il faut au moins 3 lots ET au moins N **ventes distinctes** (enchère : maison + date + vacation ; bourse : place + jour ; plateforme : annonce), calcul unique `backend/src/market/cote.ts`, et chaque vente pèse 1 dans la médiane.

Depuis #199, les prix hors taxes ou in bond (transactions de bourse Liv-ex, hors droits et TVA) n’entrent plus dans la cote ; la colonne « in bond compris » donne la mesure de #194 seule.

| Ventes distinctes minimales (N) | Cotes (in bond compris) | Cotes (in bond exclus, #199) |
| --- | ---: | ---: |
| 1 (règle d'avant : 3 lots suffisaient) | 0 | 0 |
| 2 | 0 | 0 |
| 3 (retenu) | 0 | 0 |

## Cotes retirées (0)

| Vin × millésime | Lots (in bond compris) | Ventes distinctes | Ventes (maison, date, vacation : lots) |
| --- | ---: | ---: | --- |

## Cotes conservées (0)

Lots et ventes retenus par la règle de production (in bond exclus) : .
