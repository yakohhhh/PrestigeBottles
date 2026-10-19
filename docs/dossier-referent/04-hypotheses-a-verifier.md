# Hypothèses à vérifier : seuil de 50 €, France d'abord, cotation transparente ou offre

Chaque hypothèse distingue ce qui est **déjà prouvé par une source publique ou une mesure reproductible**, ce qui reste **inconnu**, et ce que les entretiens doivent montrer. Les sources ont été consultées le 19 octobre 2026 ; les liens sont donnés à côté de chaque chiffre.

## H1 — Le seuil de 50 € par bouteille

**Énoncé.** Une estimation de revente n'a de valeur, pour l'utilisateur, que pour les bouteilles d'au moins 50 € (équivalent 75 cl). Le produit applique déjà cette règle : domaine SQL `prix_eligible` (`supabase/migrations/20261018000100_referentiel_vins.sql`) et `MIN_BOTTLE_PRICE_EUR` (`backend/src/shared/eligibility.ts`).

### Ce qui est établi

| Constat | Chiffre | Source |
| --- | --- | --- |
| Prix moyen d'une bouteille adjugée chez iDealwine, toutes régions, en 2025 | 137 € (−8,2 % sur un an) | [Baromètre iDealwine 2026, sur l'année 2025](https://www.idealwine.info/?p=21242) |
| Prix moyen adjugé, Bordeaux, en 2025 | 119 € | [iDealwine — vendre ses Bordeaux](https://www.idealwine.com/fr/vendre-vins-bordeaux) |
| Prix moyen adjugé, Beaujolais / Alsace / Champagne, en 2025 | 44 € / 56 € / 201 € | [Baromètre iDealwine 2026](https://www.idealwine.info/?p=21242) |
| Prix moyen des seconds vins de Bordeaux adjugés en 2025 | 75 € | [iDealwine — vendre ses Bordeaux](https://www.idealwine.com/fr/vendre-vins-bordeaux) |
| Part des prix de vin **en magasin** (en euros) atteignant 50 € dans la base publique Open Prices | **13 sur 720, soit 1,8 %** ; 2 sur 720 atteignent 100 € | Mesure reproductible ci-dessous, 19/10/2026 08:45 UTC |

Mesure Open Prices, à relancer pour vérifier (API publique, sans clé, données sous licence ODbL) :

```bash
B="https://prices.openfoodfacts.org/api/v1/prices"
curl -s "$B?product__categories_tags__contains=en:wines&currency=EUR&size=1" | jq .total               # 720
curl -s "$B?product__categories_tags__contains=en:wines&currency=EUR&price__gte=50&size=1" | jq .total  # 13
```

### Ce que l'on en déduit (interprétation de l'équipe, à confirmer)

- Le seuil de 50 € est **cohérent avec le marché des enchères** : le prix moyen adjugé y est plus de deux fois supérieur. Il exclut toutefois des régions entières en moyenne (Beaujolais, 44 €), donc une part du volume adjugé.
- Les sources de prix de détail ouvertes **ne suffiront pas** à coter ce segment : 98,2 % de leurs prix de vin sont sous 50 €. La cote devra s'appuyer sur des résultats d'enchères ou des transactions sous licence.
- **Écart avec le dossier de mentorat du 29 septembre**, qui proposait un pilote limité au Bordeaux rouge entre 100 et 1 000 €. Les deux seuils sont à arbitrer en équipe : 50 € élargit la couverture mais rapproche de bouteilles dont la revente coûte proportionnellement plus cher en frais.

### Inconnu, à mesurer en entretien

- Le montant **spontané** sous lequel un collectionneur ou un vendeur ne s'intéresse plus à la valeur de revente (question 10 du guide, sans citer 50 €).
- La part de leurs bouteilles au-dessus de ce montant (question 11).

**Critère de décision.** Maintenir 50 € si au moins 6 personnes sur 10 citent spontanément un seuil compris entre 30 et 80 €. Le remonter vers 100 € si la majorité cite au moins 100 €. Dans les deux cas, publier les réponses brutes.

## H2 — La France d'abord

**Énoncé.** Le premier pilote cible des collectionneurs et des bouteilles en France métropolitaine.

### Ce qui est établi

| Constat | Chiffre | Source |
| --- | --- | --- |
| Consommation de vin en France en 2025 | 22,0 Mhl, 2ᵉ marché mondial (11 %) derrière les États-Unis (31,9 Mhl) | [OIV, State of the World Wine Sector in 2025, diapositives](https://www.oiv.int/sites/default/files/2026-05/OIV_State_of_the_World_Wine_Sector_in_2025_PPT.pdf) |
| Consommation mondiale en 2025 | 208 Mhl, −2,7 % sur un an | [OIV, communiqué du 12 mai 2026](https://www.oiv.int/sites/default/files/2026-05/OIV_FR_Press_release_State-of_the_World-Wine_Sector.pdf) |
| Exportations françaises en 2025 | 1er exportateur en valeur, avec le prix moyen le plus élevé (8,94 €/L) | [OIV, diapositives 2025](https://www.oiv.int/sites/default/files/2026-05/OIV_State_of_the_World_Wine_Sector_in_2025_PPT.pdf) |
| Activité d'un opérateur français d'enchères en ligne en 2025 | 297 654 flacons adjugés (309 924 équivalents 75 cl), 33,9 M€ hors frais, 42,4 M€ frais acheteur compris | [Baromètre iDealwine 2026](https://www.idealwine.info/?p=21242) |
| Vente à distance d'alcool dans l'UE | Accises dues dans le pays de destination, avec formalités avant expédition | [Commission européenne — vente à distance de produits soumis à accise](https://taxation-customs.ec.europa.eu/taxation/excise-duties/common-excise-duty-provisions/distance-selling-excise-goods_en) |
| Vente d'alcool en ligne en France | Licence adaptée exigée, vente aux mineurs interdite | [Service-Public.fr — vente d'alcool](https://entreprendre.service-public.fr/vosdroits/F22379) |

### Interprétation (à confirmer)

Un marché secondaire actif et observable existe en France, au moins chez un opérateur. Commencer par la France évite au pilote la complexité fiscale de l'expédition transfrontalière. Aucune de ces sources ne mesure en revanche le nombre de collectionneurs ni leur besoin d'estimation.

### Inconnu, à mesurer

Le nombre de personnes qui ont eu besoin d'une estimation dans les 12 derniers mois (question 3) et les canaux qu'elles utilisent (questions 1 et 2). La part des acheteurs français chez iDealwine n'est pas publiée dans le baromètre consulté.

**Critère de décision.** Maintenir la France si au moins 5 des personnes interrogées en France décrivent un besoin vécu dans les 12 derniers mois. Sinon, conduire le contre-test prévu en Espagne (dossier de mentorat).

## H3 — Cotation transparente ou mécanisme d'offre

**Énoncé.** L'utilisateur accorde plus de confiance à une fourchette accompagnée de ses preuves (ventes, dates, frais, nombre d'observations, sources) qu'à un chiffre unique, et/ou préfère recevoir une offre ferme.

### Ce qui est établi

- **Les deux modèles existent déjà** sur le marché :
  - iDealwine propose une estimation gratuite avant mise en vente aux enchères ([vendre ses vins](https://www.idealwine.com/fr/vendre-mes-vins)).
  - CellarTracker valorise une cave à partir de prix communautaires et de moyennes d'enchères ([aide CellarTracker](https://support.cellartracker.com/article/20-automatic-cellar-valuation)).
  - Wine-Searcher vend des rapports de valorisation fondés sur des prix de détail ([Wine-Searcher Trade](https://www.wine-searcher.com/trade/valuation)).
- **Le prototype implémente la transparence**, vérifiable dans le dépôt :
  - fourchette P25–P75, nombre de ventes, sources et date ;
  - statut « données insuffisantes » sous 3 ventes conclues ;
  - liste des sources consultées par bouteille.

  Voir `backend/src/market/market-valuation.service.ts`, `backend/src/market-data/bottle-lookup.service.ts` et la carte « Recherche de ventes et de prix » de la fiche bouteille.

### Inconnu, à mesurer

Si la transparence change la décision : réaction aux deux écrans réels (question 9) et préférence déclarée puis vécue entre fourchette, offre et intermédiaire (questions 12 et 13).

**Critère de décision.**
- **Investir dans l'offre ferme** (marketplace) si au moins 6 personnes sur 10 choisissent l'offre ferme et qu'au moins 3 d'entre elles ont déjà vendu par un canal équivalent (fait vécu).
- **Garder la cotation transparente comme cœur du produit** si la majorité cite des critères de preuve (dates, frais, nombre de ventes) comme condition de confiance.
