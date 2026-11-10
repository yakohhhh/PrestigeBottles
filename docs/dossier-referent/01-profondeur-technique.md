# Priorité 1 — Profondeur technique : ce qui est fait et comment le vérifier

Tout ce qui suit est rejouable sur la branche `feat/database-supabase-realtime-market-data` (PR #179). Chaque chiffre vient d'une commande citée ; aucun n'a été saisi à la main.

## Rejouer la démonstration

```bash
npm ci
npm run demo:pipeline        # instantané figé : résultat identique à chaque exécution
npm run demo:pipeline -- --live   # mêmes étapes sur les API en direct
npx vitest run               # 910 tests, 103 fichiers (19/10/2026)
```

La démo écrit [`docs/demo/rapport-pipeline.md`](../demo/rapport-pipeline.md) (et `.json`). Deux exécutions produisent des fichiers identiques octet pour octet, vérifié par `diff` et par un test automatisé. Les durées, seules variables, sont dans [`rapport-pipeline-durees.md`](../demo/rapport-pipeline-durees.md).

## 1. Sources légalement exploitables

| Source | Ce qu'elle apporte | Accès | Licence |
| --- | --- | --- | --- |
| [Open Prices](https://prices.openfoodfacts.org/api/docs) | Prix relevés en magasin, avec preuve (étiquette ou ticket) | API REST documentée, sans clé | ODbL ([conditions Open Food Facts](https://world.openfoodfacts.org/terms-of-use)) |
| Open Food Facts | Identification par code-barres : marque, catégories, contenance | API REST | ODbL |
| [BCE via Frankfurter](https://frankfurter.dev) | Taux de change de référence datés | API publique | Données publiques BCE |
| Wikidata | Producteurs et maisons de champagne | SPARQL public | CC0 |
| LWIN (Liv-ex) | Identifiants de vins | Fichier CSV à importer | Creative Commons (variante exacte à confirmer : la page Liv-ex refuse les requêtes automatisées) |
| [grapeminds](https://grapeminds.eu/developers/wine-api) | Fiche du vin : cépages, accords, profil gustatif, fenêtre de dégustation (pas de prix) | API REST, clé, 250 appels/mois gratuits | [Conditions](https://grapeminds.eu/terms-publicapi) : usage interne, pas de stockage ⇒ consultation à la demande, cache en mémoire seulement |

Panorama complet des sources évaluées, prix compris : [`docs/sources/panorama-api.md`](../sources/panorama-api.md) et [compte rendu de la réunion données](../sources/compte-rendu-reunion-donnees.md).

**Exclu par principe** : aucun scraping. Les conditions d'iDealwine interdisent la réutilisation de leur base. Les sources de ventes conclues (Liv-ex, Wine-Searcher, maisons de ventes, eBay) disposent d'un connecteur, mais restent inactives sans clé ni contrat. Détail : [`docs/pipeline-donnees.md`](../pipeline-donnees.md).

## 2. Schéma canonique de bouteille

Toute source est convertie en un enregistrement unique avant ingestion (`backend/src/market-data/canonical.ts`) :

| Champ | Règle |
| --- | --- |
| Producteur, appellation, cuvée | Libellés publiés conservés pour l'audit ; appellation absente = inconnue, jamais devinée. |
| Millésime | 4 chiffres, `NV`, ou inconnu. |
| Format | Contenance en ml et format déduit (75 cl, magnum…) ; contenance inconnue = refus. |
| État | Niveau, étiquette, capsule, ou « non renseigné ». Jamais « parfait » par défaut. |
| Provenance | Texte de la source, ou absent. |
| Date | Date de l'observation (vente, relevé). |
| Nature | Vente conclue, prix de détail, offre, ou annonce. |
| **Prix net comparable** | **€ TTC pour 75 cl, hors transport.** Converti au taux BCE de la date d'observation. Une adjudication est majorée des frais acheteur quand ils sont connus, et signalée sinon. |

## 3. Pipeline journalisé

`import → nettoyage → normalisation → rapprochement → dédoublonnage → stockage → journalisation`. Chaque exécution enregistre, pour chaque étape, les volumes en entrée et en sortie, les refus par motif et la durée (`sync_runs.steps`, migration `20261019000300_journal_pipeline.sql`).

Résultat mesuré sur l'instantané Open Prices du 19/10/2026 à 08:47 UTC (103 prix, catégories vin, requête `price__gte=20`) :

| Étape | Entrée → sortie | Refus |
| --- | --- | --- |
| Import | 103 → 12 | 79 sous 50 € / 75 cl, 7 sans contenance, 4 spiritueux, 1 ligne invalide |
| Nettoyage | 12 → 12 | — |
| Normalisation | 12 → 12 | — |
| Rapprochement | 12 → 11 | 1 vin non apparié |
| Dédoublonnage | 11 → 11 | — |
| Stockage | 11 → 11 | — |

- **Rejeu immédiat** du même lot : 0 insertion, 11 mises à jour. Aucun doublon créé.
- **Temps de traitement** : environ 15 ms pour l'ensemble du passage. Le détail par étape varie d'une exécution à l'autre et figure dans `rapport-pipeline-durees.md`. En mode `--live`, l'import réseau prend quelques secondes.

## 4. Estimation simple et explicable

`backend/src/market/explainable-estimate.ts`. La méthode :
- **Fourchette** : P25, médiane et P75 pondérés. Le poids vaut 0,5^(âge en jours / 365), multiplié par 0,7 pour un format autre que 75 cl.
- **Contexte affiché** : nombre d'observations, sources, période, date de mise à jour.
- **Confiance** : score de 0 à 100 avec ses raisons, et l'explication pas à pas du calcul.
- **Règle produit** : une **cote** exige au moins 3 ventes conclues. À défaut, et avec au moins 2 prix relevés, l'outil affiche un **repère « prix de détail »**, jamais présenté comme une valeur de revente.

Résultat sur l'instantané :

| Cuvée | Base | Fourchette | n | Confiance |
| --- | --- | --- | ---: | --- |
| Deutz Rosé Brut NV | Prix de détail | 65,42 € | 3 (1 magasin) | 25/100, faible |
| Ruinart Brut Rosé NV | Prix de détail | 90,00 € – 99,90 € | 2 (2 magasins) | 20/100, faible |

L'estimation est exposée dans l'API (`GET /api/market/wines/:id`, champ `explainableEstimate`) et affichée sur la fiche bouteille.

## 5. Limites observées (calculées par la démo)

| Limite | Mesure | Conséquence |
| --- | --- | --- |
| Couverture du segment ≥ 50 € | 13 prix de vin sur 720 en euros dans Open Prices (1,8 %) atteignent 50 € | Les données ouvertes ne suffisent pas à coter le segment visé |
| Ventes conclues | 0 dans les API ouvertes ; 539 faits publics relevés à la main (voir § 6) | 29 couples vin × millésime seulement atteignent 3 ventes sur 36 mois : la couverture reste étroite |
| Millésime | 10 observations sur 11 « NV » (90,9 %) | Un prix NV ne vaut pas pour une bouteille millésimée |
| Appellation | 8 cuvées sur 8 sans appellation connue | Rapprochement fin impossible sans référentiel enrichi (LWIN) |
| Contenance | 7 prix sur 103 refusés faute de contenance | Perte de données à la source |
| Concentration | 9 observations sur 11 à Lyon, dans une seule enseigne | Échantillon non représentatif |
| Ancienneté | 6 observations sur 11 ont plus d'un an | Poids réduit de moitié ou plus |
| Rapprochement | 0 observation sur 11 rattachée à une cuvée du référentiel initial ; 8 cuvées créées depuis leur code-barres | Le référentiel cible les cuvées de prestige, les rayons vendent les cuvées courantes |

## 6. Ventes conclues publiques : les premières cotes

Aucune API ouverte ne publie de vente conclue. Le jeu **« faits publics »** (`backend/src/market-data/faits-publics.data.ts`, règles dans [`docs/donnees-faits-publics.md`](../donnees-faits-publics.md)) reprend, un par un et avec l'URL de leur page, des résultats publiés par les maisons de ventes, la presse spécialisée, Liv-ex et les monopoles d'État. Ils sont relevés à la main, sans robot ni texte copié.

| Mesure (version du 19/10/2026) | Valeur |
| --- | --- |
| Faits | 539, dont 464 sur les 36 derniers mois |
| Sources | 20 maisons de ventes, bourses et monopoles ; 329 pages sur 24 sites |
| Cotes publiables (au moins 3 ventes conclues sur 36 mois) | **29 couples vin × millésime**, sur 366 couples observés |
| Contrôle indépendant | 45 lignes tirées au hasard : 44 confirmées, 1 invérifiable (retirée) |

Ces faits suivent le même pipeline que les autres sources (gabarit d'import, taux BCE du jour de la vente, référentiel exact). Les tests vérifient que les cotes publiées correspondent exactement aux millésimes ayant au moins 3 ventes conclues.

**Conclusion technique.** La chaîne est complète, traçable et reproductible, et elle publie déjà ses premières cotes. Le verrou n'est plus technique : c'est **la couverture**. 29 cotes ne suffisent pas pour un pilote ; il faut des ventes sous licence (maisons de ventes, eBay, Liv-ex) pour élargir.

## Autres preuves dans le dépôt

| Sujet | Où vérifier |
| --- | --- |
| Base de données (9 migrations, sécurité par ligne, temps réel sans données privées) | `supabase/migrations/`, `docs/database.md`. Collées deux fois de suite dans PostgreSQL embarqué (PGlite), sans erreur. |
| Revue Copilot de la PR #179 (7 constats) | Corrigée au commit `399d8eb4`, chaque correctif avec son test. |
| Scan d'étiquette | Code-barres décodé puis identifié par Open Food Facts ; lecture de l'étiquette en plusieurs passes (`backend/src/ocr/`) |
| CI | Build, lint, tests, audit des dépendances verts sur la PR #179 |
