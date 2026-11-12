# Cotes retirées par la règle des ventes distinctes (#194)

Généré par `renderRemovedCotes` (`scripts/faits-publics/regles.mjs`) depuis `backend/src/market-data/faits-publics.data.ts` (version 2026-11-01, ventes des 36 mois précédents). Vérifié par `backend/src/market/cote-parity.spec.ts` ; régénérer avec `MAJ_RAPPORTS=1 npx vitest run backend/src/market/cote-parity.spec.ts`.

Avant #194, une cote était publiée dès 3 **lots** vendus sur 36 mois, même tous adjugés dans la même vacation. Désormais il faut au moins 3 lots ET au moins N **ventes distinctes** (enchère : maison + date + vacation ; bourse : place + jour ; plateforme : annonce), calcul unique `backend/src/market/cote.ts`, et chaque vente pèse 1 dans la médiane.

Depuis #199, les prix hors taxes ou in bond (transactions de bourse Liv-ex, hors droits et TVA) n’entrent plus dans la cote ; la colonne « in bond compris » donne la mesure de #194 seule.

| Ventes distinctes minimales (N) | Cotes (in bond compris) | Cotes (in bond exclus, #199) |
| --- | ---: | ---: |
| 1 (règle d'avant : 3 lots suffisaient) | 29 | 29 |
| 2 | 24 | 24 |
| 3 (retenu) | 19 | 19 |

## Cotes retirées (10)

| Vin × millésime | Lots (in bond compris) | Ventes distinctes | Ventes (maison, date, vacation : lots) |
| --- | ---: | ---: | --- |
| Château Lafite Rothschild 1869 | 3 | 1 | Zachys, 2025-09-19, « The Jacqueline (de Rothschild) Piatigorsky Collection » : 3 |
| Château Lafite Rothschild 1870 | 5 | 2 | Sotheby's, 2026-04-17, « Immortal Vintages / 200 Years of Bordeaux » : 2 ; Zachys, 2025-09-19, « The Jacqueline (de Rothschild) Piatigorsky Collection » : 3 |
| Château Latour 1900 | 3 | 1 | Zachys, 2025-09-19, « The Jacqueline (de Rothschild) Piatigorsky Collection » : 3 |
| Dom Pérignon P2 2002 | 3 | 2 | Waddington's, 2024-06-04, « Fine Wine (Online Auction, May 27 – June 04, 2024) » : 2 ; Waddington's, 2026-06-02, « Fine Wine (Online Auction, closing June 02, 2026) » : 1 |
| Domaine de la Romanée-Conti La Tâche 1999 | 4 | 2 | Acker, 2026-03-28, « Acker La Paulée Auction 2026 » : 3 ; Acker, 2026-06-06, « Acker June Hong Kong Auction (6 juin 2026) » : 1 |
| Krug Grande Cuvée NV | 5 | 2 | Waddington's, 2024-06-04, « Fine Wine (Online Auction, May 27 – June 04, 2024) » : 2 ; Waddington's, 2025-09-16, « Fine Wine (Online Auction, September 08 – 16, 2025) » : 3 |
| La Rioja Alta Gran Reserva 904 2010 | 3 | 1 | Strauss & Co, 2026-07-20, « Italy, Spain and Portugal Fine Wine Auction (vente en ligne chronométrée, 1 – 20 juillet 2026) » : 3 |
| Louis Roederer Cristal 2008 | 4 | 2 | Strauss & Co, 2024-09-09, « Burgundy and Champagne (vente en ligne chronométrée, 28 août – 9 septembre 2024) » : 2 ; Waddington's, 2024-06-04, « Fine Wine (Online Auction, May 27 – June 04, 2024) » : 2 |
| Louis Roederer Cristal 2012 | 5 | 1 | Waddington's, 2024-06-04, « Fine Wine (Online Auction, May 27 – June 04, 2024) » : 5 |
| Sassicaia 2021 | 3 | 1 | Waddington's, 2025-12-02, « Fine Wine (Online Auction, November 24 – December 02, 2025) » : 3 |

## Cotes conservées (19)

Lots et ventes retenus par la règle de production (in bond exclus) : Antinori Tignanello 2016 (5 lots, 4 ventes), Château Latour 1961 (3 lots, 3 ventes), Château Margaux 2005 (4 lots, 3 ventes), Dom Pérignon 1996 (3 lots, 3 ventes), Domaine de la Romanée-Conti La Tâche 1971 (3 lots, 3 ventes), Domaine de la Romanée-Conti La Tâche 1990 (3 lots, 3 ventes), Domaine de la Romanée-Conti Romanée-Conti 1999 (4 lots, 3 ventes), Dominus 2013 (6 lots, 4 ventes), Louis Roederer Cristal 2009 (3 lots, 3 ventes), Louis Roederer Cristal Rosé 2012 (6 lots, 3 ventes), Petrus 1990 (3 lots, 3 ventes), Salon Blanc de Blancs Le Mesnil 1996 (3 lots, 3 ventes), Sassicaia 2014 (3 lots, 3 ventes), Sassicaia 2015 (5 lots, 4 ventes), Sassicaia 2016 (5 lots, 4 ventes), Sassicaia 2017 (6 lots, 5 ventes), Sassicaia 2018 (4 lots, 3 ventes), Sassicaia 2019 (4 lots, 4 ventes), Sassicaia 2020 (3 lots, 3 ventes).
