---
marp: true
title: Prestige Bottles — charge réelle et preuves
paginate: true
---

# Prestige Bottles
## Charge réelle et preuves obtenues

Support pour l'échange avec Martin Vermelle — préparé pour David Simonian et l'équipe
État au 19 octobre 2026 · branche `feat/database-supabase-realtime-market-data` (PR #179)

Règle du support : **chaque chiffre a une source ou une commande à rejouer**. Ce qui n'est pas prouvé est marqué « à valider ».

---

## Ce que nous construisons

Une **estimation de revente explicable** pour des vins et champagnes de 50 € et plus : fourchette, nombre de ventes, date, sources et niveau de confiance.

Quand les preuves manquent, le produit affiche **« données insuffisantes »** plutôt qu'un chiffre.

Trois risques guident tout le reste :
1. un prix trompeur ;
2. une bouteille mal identifiée ;
3. une donnée sans traçabilité.

---

## Preuve 1 — Une chaîne de données complète et rejouable

`npm run demo:pipeline` : import → nettoyage → normalisation → rapprochement → dédoublonnage → stockage → journalisation.

| Étape (instantané réel Open Prices, 19/10/2026) | Entrée → sortie |
| --- | --- |
| Import (refus : 79 sous 50 €, 7 sans contenance, 4 spiritueux, 1 invalide) | 103 → 12 |
| Rapprochement (1 vin non apparié) | 12 → 11 |
| Stockage ; rejeu immédiat : 0 doublon | 11 → 11 |

15 ms pour le passage complet. Rapport identique à chaque exécution.
Source : `docs/demo/rapport-pipeline.md`.

---

## Preuve 2 — Une estimation explicable, honnête sur ses limites

| Cuvée | Base | Fourchette | n | Confiance |
| --- | --- | --- | ---: | --- |
| Ruinart Brut Rosé NV | Prix de détail | 90,00 – 99,90 € | 2 | 20/100 |
| Deutz Rosé Brut NV | Prix de détail | 65,42 € | 3 | 25/100 |

- Calcul : médiane et quartiles pondérés par l'ancienneté (demi-vie d'un an), explication pas à pas.
- Une **cote** exige au moins 3 ventes conclues ; un prix de magasin n'est **jamais** présenté comme une valeur de revente.

Source : `backend/src/market/explainable-estimate.ts`, 910 tests verts.

---

## Constat clé — le verrou, c'est la couverture

- **1,8 %** des prix de vin en euros de la base ouverte Open Prices atteignent 50 € (13 sur 720, mesure du 19/10/2026).
- **29** cotes publiables seulement, issues de 539 faits publics relevés à la main avec leur source (contrôle indépendant : 44 sur 45 confirmés). Aucune API ouverte ne fournit de vente conclue.
- Le marché existe pourtant : iDealwine a adjugé **309 924 bouteilles (équivalent 75 cl)** en 2025, à **137 €** en moyenne ([baromètre iDealwine 2026](https://www.idealwine.info/?p=21242)).

→ La prochaine étape est **contractuelle** : élargir la couverture avec des ventes sous licence (maisons de ventes, Liv-ex) ou les ventes eBay via son API officielle.

---

## Charge réelle — 8 lots

| Lot | État | Difficulté principale |
| --- | --- | --- |
| Données | Fait, démontrable | Rapprochement des libellés ; accès aux ventes |
| Algorithmes | Fait, non calibré | Mesurer l'erreur sur de vraies ventes |
| Sécurité | Fait | Temps réel sans exposer de données privées |
| Administration | Fait | Imports volumineux en serverless |
| Observabilité | Partiel | Alertes sur les échecs de synchronisation |
| UX | Fait, à tester | Faire comprendre « prix affiché » ≠ « vente » |
| Conformité | À cadrer | Vente d'alcool, licences de données |
| Marketplace | **Gelé** | Pas de demande prouvée (H3) |

Détail des risques, dépendances, critères et responsables pressentis : `05-architecture-et-lots.md`.

---

## Ce que nous ne prétendons pas

- **Aucun entretien réalisé** à ce jour : guide et grilles prêts, recrutement à faire.
- **Aucune licence de données de ventes** obtenue.
- **Aucune transaction réelle** ; la marketplace, les rapports « expert », la garde en entrepôt et l'IA sont gelés.
- **Précision de l'estimation non mesurée** : le protocole existe, il manque les ventes.

---

## Preuves de marché à obtenir (priorité 2)

10 à 11 entretiens prévus : cavistes, collectionneurs, vendeurs occasionnels, acheteurs réguliers, professionnels de la vente. Notes séparées en verbatims, faits, interprétations et décisions ; une décision exige au moins 3 faits concordants venant d'au moins 2 profils.

| Hypothèse | Déjà sourcé | À mesurer |
| --- | --- | --- |
| Seuil de 50 € | Prix moyen adjugé 137 € ; Beaujolais 44 € | Seuil cité spontanément |
| France d'abord (remplacée le 20/12/2026 par [« Espagne d'abord »](09-note-espagne-dabord.md)) | 22,0 Mhl consommés, 2ᵉ marché mondial ([OIV](https://www.oiv.int/sites/default/files/2026-05/OIV_State_of_the_World_Wine_Sector_in_2025_PPT.pdf)) | Besoin vécu dans les 12 derniers mois |
| Transparence ou offre | Les deux modèles existent | Préférence vécue, pas déclarée |

---

## Décisions demandées

1. **Seuil** : 50 € (règle actuelle) ou 100–1 000 € sur le Bordeaux (dossier de mentorat) ? À trancher après les entretiens.
2. **Source de ventes** : contacter Liv-ex et une maison de ventes pour un échantillon sous licence ; ouvrir un compte développeur eBay.
3. **Responsables** des 8 lots : propositions dans `05-architecture-et-lots.md`, à confirmer.
4. **Marketplace** : gelée jusqu'au résultat de l'hypothèse H3.
