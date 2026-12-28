# Hypothèses à vérifier : seuil de 50 €, Espagne d'abord, cotation transparente ou offre

Chaque hypothèse distingue ce qui est **déjà prouvé par une source publique ou une mesure reproductible**, ce qui reste **inconnu**, et ce que les entretiens doivent montrer. Les sources ont été consultées le 19 octobre 2026, sauf celles de H2 (20 décembre 2026) ; les liens sont donnés à côté de chaque chiffre.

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

## H2 — L'Espagne d'abord

**Énoncé.** Des collectionneurs et des vendeurs en Espagne ont un besoin réel d'estimation. Le premier pilote peut donc se tenir à Barcelone, avec les vins espagnols en priorité.

Réécrite le 20 décembre 2026 (#214) : elle remplace « La France d'abord ». Aucun entretien n'avait été réalisé, donc aucun résultat n'est perdu. Sources, limites et concurrents : [note « Espagne d'abord »](09-note-espagne-dabord.md).

### Ce qui est établi (sources consultées le 20 décembre 2026)

| Constat | Chiffre | Source |
| --- | --- | --- |
| Consommation de vin en Espagne en 2025 | 9,4 Mhl, 6ᵉ pays au monde (France : 22,0 Mhl, 2ᵉ) | [OIV, 12/05/2026, diapositive 15](https://www.oiv.int/sites/default/files/2026-05/OIV_State_of_the_World_Wine_Sector_in_2025_PPT.pdf) |
| Évolution de cette consommation en 2025 | −5,2 % | [Interempresas, d'après l'OIVE, 14/02/2026](https://www.interempresas.net/Vitivinicola/622298-El-consumo-de-vino-en-Espana-cayo-un-5-2-por-ciento-en-2025-hasta-9-36-millones-de.html) |
| Prix moyen payé par les ménages espagnols en 2025 | 3,55 €/L | [MAPA, rapport annuel 2025, page 94 du PDF](https://servicio.mapama.gob.es/ca/dam/jcr:021c103a-f584-4d44-bebf-e1b44344ab11/Informe%20comsumo%202025_en%20l%C3%ADnea_.pdf) |
| Prix moyen des vins espagnols adjugés chez iDealwine en 2025 (chiffre de l'entreprise) | Environ 84 € la bouteille, contre 137 € toutes régions | [Vinetur, 02/10/2026](https://www.vinetur.com/es/20261001108151/idealwine-abre-en-espanol-su-web-de-subastas-de-vino-para-captar-compradores-en-espana.html) |
| Vente de vins de collection chez Setdart, 16 novembre 2026 (chiffre de l'entreprise) | 367 lots, environ 1 200 bouteilles | [Vinetur, 28/10/2026](https://www.vinetur.com/es/20261028109959/setdart-saca-a-subasta-una-coleccion-privada-con-1200-botellas-de-vinos-franceses-y-espanoles-de-alta-gama.html) |
| Ventes de vins espagnols que notre méthode sait estimer | 10 sur 152 (abstention : 93,4 %) | [Backtest, jeu du 12/12/2026](../demo/backtest-cotes.md) |

### Interprétation (à confirmer)

Un marché de collection existe en Espagne, mais il est étroit et iDealwine y est déjà, en espagnol. Le marché courant est bon marché et en baisse : il ne justifie pas ce choix. Le point faible est la donnée, car presque toutes les ventes espagnoles restent sans cote. En nombre de litres, la France reste un marché plus grand : elle est la solution de repli.

### Inconnu, à mesurer

Le nombre de collectionneurs en Espagne n'est publié nulle part, à notre connaissance. Restent à mesurer le besoin d'estimation dans les 12 derniers mois (question 3), les canaux utilisés (questions 1 et 2) et la part de vins espagnols dans les caves : près de la moitié des ventes d'iDealwine à ses clients d'Espagne sont des Bordeaux (même article de Vinetur).

**Critère de décision.** Maintenir l'Espagne si au moins 5 personnes sur 10 interrogées en Espagne décrivent un besoin vécu et daté dans les 12 derniers mois. Sinon, le premier test passe en France. Revue proposée le 26 février 2027, à confirmer en équipe ; avec moins de 10 entretiens à cette date, aucune décision n'est prise.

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
