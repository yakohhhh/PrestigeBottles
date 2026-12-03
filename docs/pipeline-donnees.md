# Pipeline de données : sources, schéma canonique, étapes, estimation

Ce document décrit comment un prix publié par une source devient une
observation exploitable, puis une estimation explicable. Il complète
[market-data.md](market-data.md) (connecteurs, synchronisation, synthèse de
marché) et [valuation.md](valuation.md) (valorisation des caves).

Code : `backend/src/market-data/canonical.ts` (schéma),
`backend/src/market-data/ingestion.service.ts` (étapes),
`backend/src/market-data/pipeline-journal.ts` (journal),
`backend/src/market/explainable-estimate.ts` (estimation),
`backend/src/market-data/demo/` et `scripts/demo-pipeline.mjs` (démonstration).

## 1. Sources légalement utilisables (jeu restreint)

Cinq sources ouvertes ou publiques, sans contrat. Aucune n'est aspirée : on
n'utilise que leurs API documentées ou leurs fichiers officiels, avec un
User-Agent identifiant l'application et un débit limité.

| Source | Licence / conditions | Accès | Documentation et conditions | Ce que nous utilisons | Ce que nous ne faisons pas |
| --- | --- | --- | --- | --- | --- |
| **Open Prices** (Open Food Facts) | ODbL 1.0 ; attribution « Open Prices — Open Food Facts contributors » ; images de preuve CC BY-SA 4.0 | API REST publique sans clé, 1 requête / s (`open-prices`) | https://prices.openfoodfacts.org/api/docs ; licence : https://huggingface.co/datasets/openfoodfacts/open-prices | Prix relevés en rayon ou sur ticket, catégories vin et champagne, `price__gte=20` | Pas de scraping du site, pas de téléchargement des images de preuve, jamais présenté comme une vente conclue |
| **Open Food Facts** (produits) | ODbL | API v2 produit par code-barres, à la demande (scan) | https://world.openfoodfacts.org/terms-of-use | Nom, marque, contenance, catégories d'un code-barres | Aucun prix, aucune synchronisation de masse |
| **BCE via Frankfurter** | Données publiques BCE : reproduction fidèle, BCE citée comme source | API Frankfurter v1 publique sans clé (`frankfurter-bce`) | https://frankfurter.dev ; https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html ; https://www.ecb.europa.eu/home/disclaimer/html/index.en.html | Taux de référence quotidiens base EUR (9 devises suivies, plus la devise d'une observation à sa date) | Pas de taux de marché en continu ; une devise que la BCE ne publie pas (ex. TWD) n'est pas convertie |
| **Wikidata** | CC0 | Point SPARQL public `https://query.wikidata.org/sparql` (`wikidata`) | https://www.wikidata.org/wiki/Wikidata:Licensing | Producteurs et maisons : identifiant Wikidata, site officiel | Jamais de prix |
| **LWIN** (Liv-ex) | Licence CC BY 4.0 (page de licence Liv-ex lue le 2026-11-23, lien vers creativecommons.org/licenses/by/4.0) ; fichier public `latest/LWINdatabase.csv` | Import du fichier CSV officiel (`LWIN_CSV_URL`) | https://www.liv-ex.com/lwin/ | Identifiants LWIN-7 / LWIN-11, nom, producteur, type, région | Aucun prix Liv-ex (données de marché sous contrat séparé) |

Les autres connecteurs du registre (Liv-ex, Wine-Searcher, eBay, flux des
maisons de ventes, GlobalWineScore) exigent un contrat ou une clé ; sans
identifiants ils restent `ignore` et ne produisent rien (voir market-data.md).

S'y ajoute un jeu de **faits publics sourcés** (`faits-publics`), versionné
dans le code : résultats d'enchères annoncés par les maisons ou la presse,
transactions publiées par Liv-ex, prix publics de monopoles d'État, relevés à
la main avec l'URL de leur page, sans robot ni texte copié. Ce sont les seules
ventes conclues disponibles sans contrat ; elles suivent le même pipeline
(gabarit d'import, taux BCE du jour de la vente, référentiel exact). Règles,
fondement et limites : [donnees-faits-publics.md](donnees-faits-publics.md).

Une source à clé reste hors du pipeline par ses conditions d'utilisation :

| Source | Licence / conditions | Accès | Documentation et conditions | Ce que nous utilisons | Ce que nous ne faisons pas |
| --- | --- | --- | --- | --- | --- |
| **grapeminds** (fiches vins) | Conditions de l'API publique : usage interne à l'intégration ; stockage, archivage permanent et réutilisation hors de cet usage interdits sans accord écrit ; pas d'aspiration, pas d'enrichissement de bases externes ni d'entraînement d'IA ; attribution « Données grapeminds » | API REST à clé (`GRAPEMINDS_API_KEY`), plan gratuit 250 appels / **mois** (60 / min, 5 / s), à la demande seulement (`GET /api/market/wine-profile`, session requise) | https://grapeminds.eu/developers/wine-api ; https://grapeminds.eu/terms-publicapi | Fiche du vin d'une bouteille vue par un membre : cépages, description, accords, profil gustatif, fenêtre de dégustation (années après millésime → années civiles), cache mémoire 24 h | Aucune écriture en base ni dans le référentiel, aucune synchronisation (ni cron ni bouton administrateur), aucune collecte en masse, aucun prix ; jamais une étape du pipeline d'ingestion |

## 2. Schéma canonique

Toute source est ramenée au même enregistrement typé
(`CanonicalObservation`) **avant** les contrôles : `toCanonical()` est pure
(aucun réseau, aucun refus) ; la validation est l'étape suivante.

| Champ (code) | Libellé | Règle | Open Prices (`mapOpenPricesItems`) | Gabarit d'import (`parseTemplateRow`) |
| --- | --- | --- | --- | --- |
| `producer` | Producteur | Texte publié, nettoyé | Première marque `product.brands` | `producer` |
| `appellation` | Appellation | Publiée, sinon `null` (inconnue) | `null` (déduite plus tard des catégories au rapprochement si connue du référentiel) | `appellation` (facultative) |
| `cuvee` | Cuvée | Libellé publié | `product.product_name`, sinon libellé du ticket | `wine_name` |
| `vintage` | Millésime | `« 2015 »`, `NV` (non millésimé) ; `null` = inconnu → refus | Année lue dans le nom, sinon `NV` | `vintage` |
| `wineType`, `region` | Type, région | Publiés, sinon `null` | Type déduit des catégories | `wine_type`, `region` |
| `format`, `volumeMl`, `formatSource` | Format et contenance | Contenance publiée prioritaire ; sinon format ; sinon 75 cl **signalé** `par-defaut` | `product_quantity` (+ unité), sinon `quantity`, sinon libellé (« 75CL ») ; absent → refusé à l'import | `format`, `volume_ml` |
| `lotQuantity` | Bouteilles du lot | 1 à 10 000, informatif | 1 | `lot_quantity` |
| `condition` | État (niveau, étiquette, capsule) | Publié, sinon `non-renseigne` — **jamais « parfait » par défaut** | `non-renseigne` | `condition_ullage`, `condition_label`, `condition_capsule` (facultatives) |
| `provenance` | Provenance | Publiée | `null` | `provenance` |
| `observedAt` | Date d'observation | ISO 8601, pas dans le futur | `date` du prix | `observed_at` |
| `nature`, `kind` | Nature de l'observation | `vente-conclue`, `prix-de-detail`, `offre`, `annonce` (tableau ci-dessous) | `prix-de-detail` (`prix_marchand`) | `kind` |
| `rawPrice`, `currency` | Prix brut et devise | Prix d'UNE bouteille du format, devise ISO 4217 | `price`, `currency` | `price`, `currency` (EUR par défaut) |
| `buyerPremium` | Frais acheteur | `inclus`, `ajoutes`, `inconnus`, `sans-objet` + taux **TTC** | `sans-objet` | `includes_buyer_premium`, `buyer_premium_pct` (TTC ; publié HT : `buyer_premium_vat_pct`, ramené TTC à l'import) |
| `vat` | TVA | `ttc`, `ht`, `inconnue` ; prix de détail = `ttc` | `ttc` | `ttc` si `prix_marchand`, sinon `inconnue` |
| `fx` | Taux BCE appliqué | Taux (1 EUR = x devise) **et date de publication** | Rempli à la normalisation | idem |
| `priceEur`, `priceEur75cl` | Prix converti, et ramené à 75 cl | `prix / taux`, puis `× 750 / volume` | idem | idem |
| `netComparableEur75cl` | **Prix net comparable** | Convention ci-dessous | = `priceEur75cl` | selon la nature |
| `sourceId`, `license`, `externalRef`, `url` | Source, licence, référence externe | Référence stable = clé de dédoublonnage | `open-prices`, licence ODbL, identifiant du prix, `https://prices.openfoodfacts.org/prices/<id>` | source de l'import, `license`, `external_ref`, `url` |
| `venue`, `country` | Lieu et pays d'observation | Pays ISO 3166-1 | Magasin OSM, pays OSM | `venue`, `country` |
| `lwin`, `barcode` | Identifiants | Prioritaires au rapprochement | Code-barres EAN | `lwin` |

Natures :

| `kind` | `nature` | Entre dans une cote ? |
| --- | --- | --- |
| `enchere_marteau`, `enchere_frais_inclus`, `transaction_bourse`, `vente_marketplace`, `vente_plateforme` | `vente-conclue` | Oui |
| `prix_marchand` | `prix-de-detail` | Non (repère « prix de détail » seulement) |
| `offre_bourse`, `demande_bourse` | `offre` | Non |
| `annonce_marketplace` | `annonce` | Non |

## 3. Convention de prix (une seule, appliquée partout)

**Prix net comparable = prix payé par l'acheteur, TTC, hors transport et
livraison, en euros au taux BCE du jour d'observation, pour une bouteille de
75 cl.**

```
prix_eur        = prix_brut / taux_BCE(devise, date d'observation)      (taux publié jusqu'à 7 jours avant)
prix_eur_75cl   = prix_eur × 750 / volume_ml
prix_net_comparable =
  prix_eur_75cl × (1 + frais_acheteur)   si prix marteau ET taux de frais publié      (frais « ajoutes »)
  prix_eur_75cl                          sinon
```

| Cas | Traitement | Signalement |
| --- | --- | --- |
| Enchère « frais inclus » | Prix publié | `buyerPremium.status = inclus` |
| Prix marteau, taux de frais connu | Prix × (1 + taux) | `ajoutes` |
| Prix marteau, taux inconnu | Prix marteau tel quel : **borne basse** | `inconnus` ; −5 points de confiance |
| Prix de détail (rayon, ticket, caviste) | Prix affiché, TTC (directive 98/6/CE : prix de vente final, TVA comprise) | `vat = ttc` |
| Autres natures | Prix publié | TVA `ttc` / `ht` si la source la déclare, sinon `inconnue` |

Le seuil du site (50 € pour 75 cl) s'applique à `prix_eur_75cl`. La
synthèse de marché (`summary.ts`) applique la même règle de frais acheteur
(`realizedPriceEur`). La convention appliquée est conservée dans
`market_observations.raw.canonique` (nature, prix net comparable, frais, TVA,
origine du format, taux et date BCE, état).

## 4. Étapes du pipeline

`MarketIngestionService.ingest()` exécute sept étapes explicites ; chacune
compte ses entrées, ses sorties, ses refus par motif et sa durée.

| Étape | Ce qu'elle fait | Contrôles et motifs de refus | Compteurs (`details`) |
| --- | --- | --- | --- |
| **import** | Collecte par le connecteur (réseau compris, mesurée par `MarketSyncService`) ou lecture du fichier | Refus propres à la source : `prix_sans_produit`, `doublon_source`, `code_barres_invalide`, `spiritueux`, `hors_perimetre`, `contenance_inconnue`, `prix_inferieur_seuil` (pré-filtre au dernier taux connu), `ligne_invalide` (gabarit) | Autres enregistrements reçus : `taux_de_change`, `producteurs`, `vins`, `produits_code_barres`, `notes_critiques` |
| **nettoyage** | `toCanonical()` puis `validateCanonical()` | `ligne_invalide` (cuvée vide, prix illisible), `spiritueux` / `hors_perimetre` (catégories du code-barres, puis libellé), `millesime_invalide`, `date_invalide` (future), `devise_invalide`, `prix_invalide` | — |
| **normalisation** | Taux BCE du jour (`fx_rates`, sinon Frankfurter), format et contenance, € / 75 cl, prix net comparable, seuil de 50 € | `taux_change_indisponible`, `prix_inferieur_seuil` | `format_publie` / `format_deduit-du-volume` / `format_par-defaut`, `frais_acheteur_*` |
| **rapprochement** | Référentiel (producteurs, vins, produits à code-barres, notes) puis appariement : code-barres, LWIN, clé exacte, trigrammes (≥ 0,6, marge 0,05) ; création seulement pour les imports / flux licenciés avec producteur et type | `vin_non_apparie`, motifs des produits refusés (`marque_absente`, `origine_inconnue`, `type_de_vin_inconnu`…), refus du référentiel | `methode_<méthode>`, `vins_crees`, `vins_completes`, `fiches_referentiel`, `notes_critiques` |
| **dedoublonnage** | `dedup_key` = `source:référence`, sinon `source:h:sha256(vin, millésime, nature, prix, devise, jour, lieu, lot, format)` ; même clé dans le lot : la dernière l'emporte ; empreinte du contenu (`raw.empreinte`) comparée à celle déjà en base | — (fusion, pas refus) | `fusionnees_dans_le_lot`, `deja_connues` |
| **stockage** | Upsert `on conflict (dedup_key)` par lots de 250, seulement des observations nouvelles ou modifiées (empreinte différente), échéance vérifiée entre deux lots ; taux (seulement absents ou changés) et notes ; source à jeu complet (`faits-publics`) : exclusion des observations sorties du jeu, suppression des lignes d'historique des cotes (`wine_valuations`) qui les citent, réintégration de celles revenues (`dataset-withdrawal.ts`), sauf passage coupé par le budget | — | `inserees`, `mises_a_jour` (contenu changé), `inchangees` (non réécrites), `reportees` (budget atteint : passage suivant), `taux_de_change`, `taux_de_change_deja_connus`, `notes_mises_a_jour`, `exclues_hors_jeu`, `historique_cotes_supprime`, `reintegrees_au_jeu` |
| **journalisation** | Consolidation : chaque observation reçue a une issue (écrite, fusionnée, refusée avec motif) | — | `motifs_distincts`, `erreurs_de_ligne` |

Invariants (testés dans `pipeline-journal.spec.ts`) :

- de `nettoyage` à `stockage`, pour les observations de prix :
  `entrée = sortie + Σ refus` (+ `fusionnees_dans_le_lot` au dédoublonnage,
  + `reportees` au stockage d'un passage coupé par le budget) ;
- la somme des refus de toutes les étapes est égale à `items_rejected`, et
  leur détail à `rejection_reasons` ;
- `rapprochement` compte aussi les fiches de référentiel et les notes reçues.

## 5. Lire le journal

Chaque passage écrit `sync_runs.steps` (jsonb, migration
`supabase/migrations/20261019000300_journal_pipeline.sql`), aussi en mode
mémoire, exposé par `GET /api/market/sync-runs` (`SyncRunSummary.steps`).
Exemple tiré de la démonstration (la durée varie d'une exécution à l'autre) :

```json
{ "name": "rapprochement", "inCount": 12, "outCount": 11,
  "rejected": { "vin_non_apparie": 1 }, "durationMs": 5.2,
  "details": { "methode_code-barres": 11, "vins_crees": 8 } }
```

- **Administration → Sources** : sous chaque passage, une ligne
  « Import 103 → 12 (−91) · … ms · Nettoyage 12 → 12 · … · Total … ms » (motifs au survol).
- **SQL** :

  ```sql
  select r.started_at, s->>'name' as etape, (s->>'inCount')::int as entree,
         (s->>'outCount')::int as sortie, s->'rejected' as refus, (s->>'durationMs')::numeric as ms
  from public.sync_runs r cross join lateral jsonb_array_elements(r.steps) s
  where r.source_id = 'open-prices' order by r.started_at desc limit 14;
  ```

- Une base antérieure à la migration fonctionne toujours : le passage est
  clos sans journal par étape (`steps: []`).

## 6. Estimation explicable

`computeExplainableEstimate(observations, { now })`, fonction pure, pour UN
vin × millésime ; exposée dans `MarketWineDetail.explainableEstimate`
(`GET /api/market/wines/:id`, stockage Supabase et mémoire) et affichée sur
la fiche d'une bouteille de cave.

1. **Observations exploitables** : prix net comparable connu, datées d'au plus
   3 ans (1 095 jours) et pas dans le futur.
2. **Base** (règle produit) :
   - au moins **3 ventes conclues** → `ventes-conclues` (une cote) ;
   - sinon au moins **2 prix de détail** → `prix-de-detail`, un repère
     clairement libellé, **jamais présenté comme une valeur de revente** ;
   - sinon `donnees-insuffisantes` : aucun chiffre.
   Offres et annonces n'entrent jamais dans le calcul.
3. **Poids** de l'observation *i* d'âge *aᵢ* jours :
   `wᵢ = 0,5^(aᵢ / 365) × fᵢ`, avec `fᵢ = 1` en 75 cl et `0,7` pour un autre
   format (demi-vie de 365 jours, `RECENCY_HALF_LIFE_DAYS`).
4. **Fourchette** : quantiles pondérés. Les prix sont triés par valeur
   croissante ; `Q(q)` est le premier prix pour lequel la somme cumulée des
   poids atteint `q × Σw`. `basse = Q(0,25)`, `médiane = Q(0,5)`,
   `haute = Q(0,75)` (même fonction `weightedQuantile` que le moteur de cote).
5. **Dispersion** : `(haute − basse) / médiane`.
6. **Confiance (0-100)**, uniquement à partir des données :

   | Composante | Barème |
   | --- | --- |
   | Volume (≤ 30) | 1 obs. → 4 ; 2 → 8 ; 3-4 → 16 ; 5-9 → 24 ; ≥ 10 → 30 |
   | Indépendance (≤ 25) | sources distinctes 1 → 4, 2 → 10, ≥ 3 → 15 ; lieux distincts 2 → +3, 3-4 → +6, ≥ 5 → +10 |
   | Fraîcheur (≤ 20) | âge médian ≤ 90 j → 20 ; ≤ 180 → 15 ; ≤ 365 → 10 ; ≤ 730 → 5 ; au-delà 0 |
   | Dispersion (≤ 15) | avec ≥ 3 observations d'au moins 2 lieux : ≤ 10 % → 15 ; ≤ 25 % → 10 ; ≤ 50 % → 5 ; sinon 0 |
   | Nature (≤ 10) | ventes conclues → 10 ; prix de détail → 0 |
   | Pénalité | −5 si des prix marteau n'ont pas de frais acheteur connus |
   | Plafonds | 60 pour `prix-de-detail` (jamais « élevée ») ; 20 pour `donnees-insuffisantes` |

   Niveau : ≥ 70 `eleve`, ≥ 45 `moyen`, sinon `faible`. Chaque composante
   produit une raison lisible (`confidence.reasons`).
7. **Explication** (`explanation`) : les étapes ci-dessus, en clair, avec les
   chiffres (observations reçues et écartées, base, minimum et maximum, poids
   des observations extrêmes, fourchette, dispersion, confiance).

Sortie : `basis`, `low` / `mid` / `high` (€ TTC / 75 cl), `observationsCount`,
`sourcesCount`, `venuesCount`, `dateRange`, `updatedAt` (dernière
observation retenue), `computedAt`, `confidence`, `explanation`,
`methodVersion` (`explicable-v1`).

## 7. Démonstration reproductible

```bash
npm run demo:pipeline                  # instantané figé, aucun appel réseau
npm run demo:pipeline -- --live        # API en direct → docs/demo/rapport-pipeline-direct.*
npm run demo:pipeline -- --capturer    # enregistre un nouvel instantané daté
```

Le script compile le backend si ses sources sont plus récentes que
`backend/dist`, puis exécute les **vraies** synchronisations
`frankfurter-bce` et `open-prices` (et un rejeu immédiat d'`open-prices` pour
prouver le dédoublonnage) sur le stockage en mémoire pré-rempli du
référentiel de départ. En mode instantané, les réponses des API sont
rejouées depuis [demo/donnees/](demo/donnees/README.md) (URL identiques à
celles du connecteur ; toute autre URL reçoit un 404 listé dans le rapport),
la série BCE est préchargée dans `fx_rates`, et la date de référence est
figée à la date de capture.

Sorties :

- [demo/rapport-pipeline.md](demo/rapport-pipeline.md) et
  `demo/rapport-pipeline.json` : déterministes (deux exécutions →
  fichiers identiques ; vérifié par `diff` et par `pipeline-demo.spec.ts`,
  qui compare aussi le rapport versionné au code) ;
- [demo/rapport-pipeline-durees.md](demo/rapport-pipeline-durees.md) : durées
  mesurées par étape, seule partie variable.

Sur l'instantané du 2026-10-19 (chiffres de `npm run demo:pipeline`, lus
dans `docs/demo/rapport-pipeline.json`) : 103 prix reçus en 7 requêtes ;
92 refusés dont 79 sous 50 € / 75 cl, 7 sans contenance, 4 spiritueux,
1 ligne invalide et 1 vin non apparié ; 11 observations écrites, rattachées à
8 cuvées créées depuis leur code-barres (dont 6 chez un producteur déjà au
référentiel) ; rejeu : 0 insertion, 11 mises à jour ; 2 vins × millésimes
ont au moins 2 observations, tous deux en base `prix-de-detail` avec une
confiance faible.

## 8. Limites connues

Mesurées sur l'instantané (voir la section « Limites observées » du rapport) :

- **Peu de données au-dessus du seuil** : la grande majorité des prix de vin
  publiés sur Open Prices sont des vins courants (79 refus sur 103 sous
  50 € / 75 cl).
- **Millésime** : les fiches produit le portent rarement (10 observations sur
  11 en `NV`) ; un repère `NV` ne s'applique pas à une bouteille millésimée.
- **Appellation** : aucune des 8 cuvées créées n'a d'appellation connue (les
  catégories ne citent pas d'appellation du référentiel).
- **Concentration** : 2 villes et 2 enseignes (Lyon / Super U : 9 observations
  sur 11) ; relevés épars, dont 6 sur 11 de plus d'un an.
- **Nature** : aucune vente conclue dans une source ouverte : sans flux
  licencié ou import de ventes, les seules ventes conclues sont celles du jeu
  `faits-publics` (quelques centaines de faits publiés), qui ne suffisent à
  une cote que pour quelques dizaines de millésimes ; les repères « prix de
  détail » restent des prix de rayon.
- **Référentiel** : centré sur les cuvées de prestige ; les cuvées courantes
  vues en rayon sont créées depuis leur code-barres, rattachées au producteur
  existant quand il est connu.
- **Devises** : seules celles publiées par la BCE sont converties.
- **État** : aucune source ouverte ne publie l'état des bouteilles ; il reste
  `non-renseigne` (jamais supposé parfait).
- **Durées** : mesurées sur la machine qui exécute la démonstration ; en mode
  instantané, l'étape « import » n'inclut pas de latence réseau.
