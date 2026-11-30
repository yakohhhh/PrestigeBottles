# Cotes retirées par la règle des ventes distinctes (#194)

Généré par `renderRemovedCotes` (`scripts/faits-publics/regles.mjs`) depuis `backend/src/market-data/faits-publics.data.ts` (version 2026-11-23, ventes des 36 mois précédents). Vérifié par `backend/src/market/cote-parity.spec.ts` ; régénérer avec `MAJ_RAPPORTS=1 npx vitest run backend/src/market/cote-parity.spec.ts`.

Avant #194, une cote était publiée dès 3 **lots** vendus sur 36 mois, même tous adjugés dans la même vacation. Désormais il faut au moins 3 lots ET au moins N **ventes distinctes** (enchère : maison + date + vacation ; bourse : place + jour ; plateforme : annonce), calcul unique `backend/src/market/cote.ts`, et chaque vente pèse 1 dans la médiane.

Depuis #199, les prix hors taxes ou in bond (transactions de bourse Liv-ex, hors droits et TVA) n’entrent plus dans la cote ; la colonne « in bond compris » donne la mesure de #194 seule.

| Ventes distinctes minimales (N) | Cotes (in bond compris) | Cotes (in bond exclus, #199) |
| --- | ---: | ---: |
| 1 (règle d'avant : 3 lots suffisaient) | 80 | 80 |
| 2 | 67 | 67 |
| 3 (retenu) | 48 | 48 |

## Cotes retirées (32)

| Vin × millésime | Lots (in bond compris) | Ventes distinctes | Ventes (maison, date, vacation : lots) |
| --- | ---: | ---: | --- |
| Alión 2007 | 3 | 1 | Bonhams, 2026-01-29, « The Oasis Collection: No Reserve – Fine Wines » : 3 |
| Château Ausone 2010 | 3 | 1 | Bonhams, 2026-06-03, « Icons of Elegance: The Private Wine Collection of [nom du vendeur retiré] » : 3 |
| Château La Conseillante 2019 | 3 | 1 | Hôtel des ventes d'Avignon, 2024-12-14, « Grands Vins et Alcools » : 3 |
| Château Lafite Rothschild 1959 | 3 | 2 | Bonhams, 2026-06-29, « A Solstice of the Finest Wine featuring [a private collection – nom du vendeur retiré] » : 2 ; Bonhams, 2026-11-20, « The Olympus Cellar: The Gods » : 1 |
| Château Lafite Rothschild 1979 | 3 | 2 | Bonhams, 2025-05-24, « The Oasis Collection & The Vault of Legacies » : 2 ; Bonhams, 2026-09-28, « The Autumn Collectors' Cellars - Finest & Rarest Wines » : 1 |
| Château Lafite Rothschild 1989 | 3 | 1 | Bonhams, 2026-06-29, « A Solstice of the Finest Wine featuring [a private collection – nom du vendeur retiré] » : 3 |
| Château Lafite Rothschild 1991 | 3 | 2 | Bonhams, 2023-12-12, « Christmas Online / Unboxing Fine and Rare Wines » : 1 ; Bonhams, 2026-02-24, « Distinguished Discoveries: Best of British Cellars » : 2 |
| Château Lafite Rothschild 2005 | 3 | 2 | Bonhams, 2026-11-20, « The Olympus Cellar: The Gods » : 1 ; Munich Wine Company, 2026-11-16, « 222nd Online Fine Wine Auction (OA222 / 2026-XVI, n° 341) » : 2 |
| Château Latour 2014 | 4 | 1 | Bonhams, 2026-04-09, « Spring Treasures from Private Cellars – UK Edition » : 4 |
| Château Margaux 1995 | 3 | 2 | Hôtel des ventes d'Avignon, 2024-12-14, « Grands Vins et Alcools » : 2 ; Hôtel des ventes d'Avignon, 2025-11-15, « Grands Vins & Alcools » : 1 |
| Château Mouton Rothschild 1961 | 3 | 2 | Baghera/wines, 2025-04-11, « Kipling #10 – Legends, The 20th Century in Bottles » : 1 ; Bonhams, 2025-02-26, « The Melodic Cellar: A Musician's Life in Wine » : 2 |
| Château Mouton Rothschild 1978 | 3 | 1 | Bonhams, 2024-07-16, « Noble Classics: Signature Wines from Esteemed Private Cellars » : 3 |
| Dom Pérignon P2 2000 | 4 | 1 | Bonhams, 2024-04-23, « Distinguished Cellars from British Connoisseurs - Finest and Rarest Wines » : 4 |
| Dom Pérignon P2 2002 | 4 | 2 | Bonhams, 2023-12-12, « Christmas Online / Unboxing Fine and Rare Wines » : 1 ; Bonhams, 2024-04-23, « Distinguished Cellars from British Connoisseurs - Finest and Rarest Wines » : 3 |
| Dom Pérignon Rosé 2005 | 4 | 2 | Bonhams, 2024-04-23, « Distinguished Cellars from British Connoisseurs - Finest and Rarest Wines » : 3 ; Bonhams, 2024-09-17, « Vinous Classicism: Elegance and Excellence » : 1 |
| Domaine Armand Rousseau Chambertin 1999 | 4 | 2 | Bonhams, 2024-12-02, « Wine Legends: The Final Selection from an Exceptional Private Collection » : 1 ; Bonhams, 2025-09-30, « Wine Legends: Hidden Cuvées from An Exceptional Private Collection » : 3 |
| Domaine Armand Rousseau Chambertin-Clos de Bèze 2005 | 3 | 2 | Bonhams, 2026-09-15, « The Pursuit of Excellence: The Journey of a Wine Collector » : 1 ; Bonhams, 2026-09-29, « The Cellar of [nom du vendeur retiré]: The Legacy of a Pioneering Wine Writer » : 2 |
| Domaine Comte Georges de Vogüé Musigny Vieilles Vignes 2009 | 3 | 2 | Bonhams, 2026-02-26, « [Nom du vendeur retiré] : A Journey Through a Restaurant Cellar & The Best of French Cellars » : 1 ; Bonhams, 2026-10-20, « Exceptional Cuvées from a Distinguished Private Collector » : 2 |
| Domaine de la Grange des Pères Rouge 2018 | 3 | 1 | Bonhams, 2026-04-09, « Spring Treasures from Private Cellars – UK Edition » : 3 |
| Domaine de la Romanée-Conti La Tâche 1998 | 4 | 2 | Bonhams, 2024-12-02, « Wine Legends: The Final Selection from an Exceptional Private Collection » : 1 ; Bonhams, 2026-09-16, « A Gateway to Fine Wine: Distinguished Private Collections » : 3 |
| Domaine de la Romanée-Conti La Tâche 2017 | 3 | 1 | Bonhams, 2025-10-02, « Perfect Provenance: An Abundant Harvest of the Finest Wines » : 3 |
| Domaine de la Romanée-Conti Richebourg 2005 | 3 | 2 | Bonhams, 2024-12-02, « Wine Legends: The Final Selection from an Exceptional Private Collection » : 2 ; Bonhams, 2026-05-21, « Finest European Cellars: Icons, Mature & Essentials » : 1 |
| Domaine de la Romanée-Conti Romanée-Conti 1971 | 3 | 1 | Bonhams, 2025-02-26, « The Melodic Cellar: A Musician's Life in Wine » : 3 |
| Domaine Leroy Chambertin 1996 | 3 | 1 | Bonhams, 2025-06-03, « Signature Bottles: Exquisite Wines for the Connoisseur Collectors » : 3 |
| Gaja Barbaresco 2013 | 3 | 2 | Bonhams, 2025-10-02, « Perfect Provenance: An Abundant Harvest of the Finest Wines » : 2 ; Bonhams, 2026-10-22, « Autumn Treasures from Private Cellars - UK Edition » : 1 |
| Giacomo Conterno Barolo Monfortino Riserva 2013 | 3 | 2 | Bonhams, 2025-10-02, « Perfect Provenance: An Abundant Harvest of the Finest Wines » : 2 ; Bonhams, 2026-07-09, « Italian Masters : Iconic Wines from European Cellars » : 1 |
| Krug Clos du Mesnil 1995 | 3 | 2 | Bonhams, 2024-02-08, « Finest & Rarest Wines - Online Auction, London » : 1 ; Bonhams, 2025-03-29, « From Vine to Vault: Curated Rarities & Refined Gems » : 2 |
| Marqués de Murrieta Castillo Ygay Gran Reserva Especial 2004 | 3 | 1 | Bonhams, 2026-01-29, « The Oasis Collection: No Reserve – Fine Wines » : 3 |
| Petrus 1975 | 3 | 1 | Bonhams, 2024-04-02, « From Petrus to Clos de Vougeot – Finest & Rarest Wines » : 3 |
| Salon Blanc de Blancs Le Mesnil 1995 | 6 | 2 | Bonhams, 2024-06-17, « Iconic Wines From Passionate Collectors » : 1 ; Bonhams, 2025-04-25, « Wine Excellence from an Impeccable European Cellar - No Reserve » : 5 |
| Vega Sicilia Único 2006 | 5 | 2 | Bonhams, 2024-05-16, « Wine Treasures of Pristine Provenance » : 4 ; Bonhams, 2025-11-17, « Classic & Cult: The Art of Wine » : 1 |
| Vega Sicilia Único 2007 | 6 | 2 | Bonhams, 2024-05-16, « Wine Treasures of Pristine Provenance » : 5 ; Bonhams, 2024-09-25, « Timeless Wine Treasures: Multidimensional Journey » : 1 |

## Cotes conservées (48)

Lots et ventes retenus par la règle de production (in bond exclus) : Château Lafite Rothschild 1982 (8 lots, 6 ventes), Château Lafite Rothschild 1986 (3 lots, 3 ventes), Château Lafite Rothschild 1990 (5 lots, 4 ventes), Château Lafite Rothschild 2000 (5 lots, 5 ventes), Château Lafite Rothschild 2001 (4 lots, 4 ventes), Château Lafite Rothschild 2003 (5 lots, 3 ventes), Château Lafite Rothschild 2008 (3 lots, 3 ventes), Château Lafite Rothschild 2009 (4 lots, 3 ventes), Château Lafite Rothschild 2010 (6 lots, 4 ventes), Château Lafite Rothschild 2011 (3 lots, 3 ventes), Château Latour 1982 (4 lots, 4 ventes), Château Latour 1983 (4 lots, 3 ventes), Château Latour 1990 (3 lots, 3 ventes), Château Latour 1999 (4 lots, 4 ventes), Château Margaux 1986 (3 lots, 3 ventes), Château Mouton Rothschild 1985 (3 lots, 3 ventes), Château Mouton Rothschild 2009 (3 lots, 3 ventes), Clos de Tart 2018 (4 lots, 3 ventes), Dom Pérignon 1995 (4 lots, 3 ventes), Dom Pérignon 2000 (4 lots, 3 ventes), Dom Pérignon 2008 (5 lots, 3 ventes), Dom Pérignon Rosé 2006 (7 lots, 3 ventes), Dom Pérignon Rosé 2008 (5 lots, 4 ventes), Domaine de la Romanée-Conti Échezeaux 2018 (3 lots, 3 ventes), Domaine de la Romanée-Conti La Tâche 1971 (3 lots, 3 ventes), Domaine de la Romanée-Conti La Tâche 2006 (4 lots, 4 ventes), Domaine de la Romanée-Conti La Tâche 2009 (3 lots, 3 ventes), Domaine de la Romanée-Conti Richebourg 1998 (3 lots, 3 ventes), Domaine de la Romanée-Conti Romanée-Conti 2002 (3 lots, 3 ventes), Domaine de la Romanée-Conti Romanée-Conti 2005 (5 lots, 5 ventes), Krug Grande Cuvée NV (6 lots, 3 ventes), Krug Vintage 1985 (5 lots, 3 ventes), Krug Vintage 1996 (3 lots, 3 ventes), La Rioja Alta Gran Reserva 890 2004 (4 lots, 4 ventes), La Rioja Alta Gran Reserva 904 2011 (5 lots, 5 ventes), Marqués de Murrieta Castillo Ygay Gran Reserva Especial 2010 (3 lots, 3 ventes), Petrus 1982 (3 lots, 3 ventes), Salon Blanc de Blancs Le Mesnil 1996 (3 lots, 3 ventes), Vega Sicilia Único 1990 (4 lots, 4 ventes), Vega Sicilia Único 1994 (5 lots, 4 ventes), Vega Sicilia Único 1998 (4 lots, 3 ventes), Vega Sicilia Único 2000 (4 lots, 3 ventes), Vega Sicilia Único 2002 (4 lots, 3 ventes), Vega Sicilia Único 2004 (4 lots, 4 ventes), Vega Sicilia Único 2005 (4 lots, 3 ventes), Vega Sicilia Único 2009 (3 lots, 3 ventes), Vega Sicilia Único 2010 (5 lots, 5 ventes), Vega Sicilia Único Reserva Especial NV (9 lots, 5 ventes).
