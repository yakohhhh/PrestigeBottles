# Rapport de démonstration du pipeline de données

> Généré par `npm run demo:pipeline` (instantané figé), méthode `demo-pipeline-v1`. Tous les chiffres ci-dessous sont calculés par le pipeline à partir des données reçues ; rien n'est saisi à la main. Les durées mesurées, seule partie variable d'une exécution à l'autre, sont dans [rapport-pipeline-durees.md](rapport-pipeline-durees.md).

- **Date de référence** (fenêtres de récence, pondération) : 2026-10-19T08:47:25.229Z
- **Source** : Open Prices — Open Food Facts contributors — ODbL 1.0 (Open Database License) — API https://prices.openfoodfacts.org/api/v1/prices (documentation https://prices.openfoodfacts.org/api/docs)
- **Capture de l'instantané** : 2026-10-19T08:47:25.229Z
- **Requête** : catégories `en:wines`, `en:champagnes`, `en:sparkling-wines`, `en:red-wines`, `en:white-wines`, `en:rose-wines` ; paramètres price__gte : 20 ; order_by : -date ; size : 100 ; 10 pages max par catégorie
- **Reçu** : 7 requêtes, 103 prix distincts ; devises EUR : 97 ; USD : 4 ; PLN : 1 ; TWD : 1 ; relevés du 2020-05-27 au 2026-09-24
- **Taux BCE** : dernière publication 2026-10-16 (9 devises) ; série journalière 2024-05-17 → 2026-04-10 (PLN, USD, 485 jours) préchargée
- **Référentiel de départ** : 155 cuvées (aucun prix) ; 163 après le passage

## Journal par étape

### Taux BCE (frankfurter-bce)

Statut `succes` — reçus 9, insérés 0, mis à jour 0, refusés 0

| Étape | Entrée | Sortie | Refus par motif | Compteurs |
| --- | ---: | ---: | --- | --- |
| Import | 9 | 0 | — | taux_de_change : 9 |
| Nettoyage | 0 | 0 | — | — |
| Normalisation | 0 | 0 | — | — |
| Rapprochement | 0 | 0 | — | — |
| Dédoublonnage | 0 | 0 | — | — |
| Stockage | 0 | 0 | — | taux_de_change : 9 |
| Journalisation | 0 | 0 | — | — |

### Open Prices — premier passage

Statut `succes` — reçus 103, insérés 11, mis à jour 0, refusés 92

| Étape | Entrée | Sortie | Refus par motif | Compteurs |
| --- | ---: | ---: | --- | --- |
| Import | 103 | 12 | prix_inferieur_seuil : 79 ; contenance_inconnue : 7 ; spiritueux : 4 ; ligne_invalide : 1 | produits_code_barres : 8 |
| Nettoyage | 12 | 12 | — | — |
| Normalisation | 12 | 12 | — | format_deduit-du-volume : 12 |
| Rapprochement | 12 | 11 | vin_non_apparie : 1 | methode_code-barres : 11 ; vins_crees : 8 |
| Dédoublonnage | 11 | 11 | — | — |
| Stockage | 11 | 11 | — | inserees : 11 |
| Journalisation | 12 | 12 | — | motifs_distincts : 5 |

### Open Prices — rejeu

Statut `succes` — reçus 103, insérés 0, mis à jour 11, refusés 92

| Étape | Entrée | Sortie | Refus par motif | Compteurs |
| --- | ---: | ---: | --- | --- |
| Import | 103 | 12 | prix_inferieur_seuil : 79 ; contenance_inconnue : 7 ; spiritueux : 4 ; ligne_invalide : 1 | produits_code_barres : 8 |
| Nettoyage | 12 | 12 | — | — |
| Normalisation | 12 | 12 | — | format_deduit-du-volume : 12 |
| Rapprochement | 12 | 11 | vin_non_apparie : 1 | methode_code-barres : 11 |
| Dédoublonnage | 11 | 11 | — | deja_connues : 11 |
| Stockage | 11 | 11 | — | mises_a_jour : 11 |
| Journalisation | 12 | 12 | — | motifs_distincts : 5 |

## Rapprochement au référentiel

- Observations écrites : **11**
- Rattachées à une cuvée du référentiel de départ : **0** (0,0 %)
- Rattachées à une cuvée créée depuis le code-barres (catégories Open Food Facts) : **11** (100,0 %) — 8 cuvée(s) créée(s), dont 6 chez un producteur déjà au référentiel (cuvée courante absente d'un référentiel centré sur les cuvées de prestige)
- Méthodes d'appariement : code-barres : 11

**Exemples rattachés au référentiel de départ**

Aucun.

**Exemples de cuvées créées depuis le code-barres**

| Produit publié (marque — nom) | Cuvée du référentiel | Millésime | Méthode |
| --- | --- | --- | --- |
| Deutz — Champagne AOP, brut | Deutz Brut | NV | code-barres |
| Deutz — Champagne Rosé Brut | Deutz Rosé Brut | NV | code-barres |
| Laurent Perrier — Champagne cuvée rosé brut | Laurent-Perrier Cuvée rosé brut | NV | code-barres |
| Moet & Chandon — Champagne Rosé Impérial | Moët & Chandon Rosé Impérial | NV | code-barres |
| Ruinart — Champagne Ruinart | Ruinart (cuvée non précisée) | NV | code-barres |
| Ruinart — Champagne Brut Rosé | Ruinart Brut Rosé | NV | code-barres |

## Dédoublonnage

- Prix signalés en double par Open Prices (`duplicate_of`) : 0
- Fusionnés dans le lot (même `dedup_key`) : 0
- Déjà connus au premier passage : 0
- Rejeu immédiat du même passage : 0 insertion(s), 11 mise(s) à jour, 92 refus — aucun doublon créé.

## Couverture finale

- 11 observations, 8 cuvées, 8 millésimes (vin × millésime)
- Millésimes éligibles (valeur de référence ≥ 50 € / 75 cl) : 5 sur 8
- Par région (cuvées) : Champagne : 8
- Par type (cuvées) : champagne : 8

## Estimations explicables (vins × millésimes avec au moins 2 observations)

| Cuvée | Millésime | Base | Fourchette (P25 – médiane – P75, € / 75 cl) | n | Sources | Lieux | Période | Confiance |
| --- | --- | --- | --- | ---: | ---: | ---: | --- | --- |
| Deutz Rosé Brut | NV | Prix de détail (pas une valeur de revente) | 65,42 € – 65,42 € – 65,42 € | 3 | 1 | 1 | 2024-10-01 → 2024-11-26 | 25/100 (faible) |
| Ruinart Brut Rosé | NV | Prix de détail (pas une valeur de revente) | 90,00 € – 90,00 € – 99,90 € | 2 | 1 | 2 | 2025-02-01 → 2026-02-10 | 20/100 (faible) |

<details><summary>Explication pas à pas de chaque estimation</summary>

**Deutz Rosé Brut NV**

1. 3 observations reçues pour ce vin × millésime ; 0 lot vendu retenu de 0 vente distincte, 3 prix de détail exploitables (moins de 3 ans).
1. Base : 0 vente distincte (0 lot, minimum 3 ventes distinctes), donc pas de cote ; 3 prix de détail relevés en magasin servent de repère. Un prix de détail n'est pas une valeur de revente.
1. Prix de détail (€ TTC / 75 cl) : de 65,42 € à 65,42 €.
1. Pondération : poids = 0,5^(âge en jours / 365) × (1 en 75 cl, 0,7 pour un autre format) ; plus récent le 2024-11-26 (poids 0,269), plus ancien le 2024-10-01 (poids 0,241).
1. Fourchette = quantiles pondérés P25 / médiane / P75 : 65,42 € / 65,42 € / 65,42 €.
1. Dispersion (P75 − P25) / médiane : 0 %.
1. Confiance 25/100 (faible).

**Ruinart Brut Rosé NV**

1. 2 observations reçues pour ce vin × millésime ; 0 lot vendu retenu de 0 vente distincte, 2 prix de détail exploitables (moins de 3 ans).
1. Base : 0 vente distincte (0 lot, minimum 3 ventes distinctes), donc pas de cote ; 2 prix de détail relevés en magasin servent de repère. Un prix de détail n'est pas une valeur de revente.
1. Prix de détail (€ TTC / 75 cl) : de 90,00 € à 99,90 €.
1. Pondération : poids = 0,5^(âge en jours / 365) × (1 en 75 cl, 0,7 pour un autre format) ; plus récent le 2026-02-10 (poids 0,620), plus ancien le 2025-02-01 (poids 0,305).
1. Fourchette = quantiles pondérés P25 / médiane / P75 : 90,00 € / 90,00 € / 99,90 €.
1. Dispersion (P75 − P25) / médiane : 11 %.
1. Confiance 20/100 (faible).

</details>

## Limites observées (calculées sur ces données)

- **Millésimes** : 10 observations sur 11 sont « NV » (90,9 %) : les fiches produit portent rarement le millésime, un prix « NV » ne s'applique pas à une bouteille millésimée.
- **Contenance** : 7 prix sur 103 reçus refusés faute de contenance (6,8 %) ; format déduit de la contenance pour 12 observation(s), supposé 75 cl pour 0.
- **Appellation** : 8 cuvées sur 8 sans appellation connue (100,0 %).
- **Périmètre** : 4 spiritueux et 0 produits hors périmètre refusés.
- **Seuil de 50 € / 75 cl** : 79 prix refusés sur 103 reçus (76,7 %), malgré le filtre `price__gte` de la requête (le seuil porte sur l'équivalent 75 cl en euros).
- **Prix remisés** conservés et signalés : 0 ; preuves : PRICE_TAG : 11.
- **Concentration géographique** : pays FR : 11 ; 2 ville(s), 2 enseigne(s) ou magasin(s). Villes les plus représentées : Lyon (9), Grenoble (2). Enseignes : Super U (9), Carrefour (2).
- **Dispersion des prix** : 2 vin(s) × millésime(s) avec au moins 2 prix ; écart (max − min) / médiane médian 5,2 % ; maximum 10,4 % (Ruinart Brut Rosé NV).
- **Ancienneté** : 6 observation(s) sur 11 ont plus d'un an à la date de référence (elles pèsent moins de la moitié d'une observation du jour).
- **Nature** : prix-de-detail : 11 — moins de 3 ventes conclues : aucune cote ne peut être publiée, seuls des repères « prix de détail ».
- **Temps de traitement** : voir [rapport-pipeline-durees.md](rapport-pipeline-durees.md).
