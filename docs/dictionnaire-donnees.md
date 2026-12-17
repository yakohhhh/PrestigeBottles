# Dictionnaire des données

<!-- FICHIER GÉNÉRÉ depuis les commentaires SQL des migrations : node scripts/generer-dictionnaire.mjs (ne pas éditer à la main). -->

Tables principales du référentiel et des données de marché, telles que les décrivent les
commentaires `comment on table` / `comment on column` des migrations
(`supabase/migrations/20261123000200_dictionnaire_colonnes.sql` pour l’essentiel).
Pour modifier une description : changer le commentaire dans une nouvelle migration, puis
relancer le script ; `backend/src/market-data/dictionnaire-donnees.spec.ts` échoue si une
colonne n’est pas commentée ou si cette page diffère des commentaires.

Tables couvertes (10) : [`producers`](#producers), [`appellations`](#appellations), [`wines`](#wines), [`wine_vintages`](#wine_vintages), [`market_sources`](#market_sources), [`sync_runs`](#sync_runs), [`fx_rates`](#fx_rates), [`market_observations`](#market_observations), [`wine_market_summary`](#wine_market_summary), [`wine_valuations`](#wine_valuations).

## producers

Producteurs (châteaux, domaines, maisons de champagne) du référentiel ; aucun prix.

| Colonne | Type | Description |
| --- | --- | --- |
| `id` | `uuid` | Identifiant interne (UUID). |
| `name` | `text` | Nom du producteur tel qu'il est publié (1 à 200 caractères). |
| `slug` | `text` | Forme normalisée et unique du nom (public.slugify), clé de rattachement du seed. |
| `kind` | `public.producer_kind` | Nature du producteur : chateau, domaine, maison_champagne, negociant, cooperative, autre. |
| `region` | `public.wine_region` | Région viticole (enum wine_region, backend/src/shared/regions.ts) ; « Autre » hors des régions françaises et espagnoles suivies (#197). |
| `country` | `text` | Pays, code ISO 3166-1 alpha-2. |
| `wikidata_id` | `text` | Identifiant Wikidata (Q…), renseigné par le connecteur Wikidata ; null si inconnu. |
| `website` | `text` | Site officiel (https), null si inconnu. |
| `created_at` | `timestamptz` | Date de création de la ligne. |
| `updated_at` | `timestamptz` | Date de dernière modification (déclencheur touch_updated_at). |

## appellations

Appellations et dénominations d'origine (AOC, DO, DOCa, DOCG, AVA…) du référentiel.

| Colonne | Type | Description |
| --- | --- | --- |
| `id` | `uuid` | Identifiant interne (UUID). |
| `name` | `text` | Nom de l'appellation, unique (« Ribera del Duero », « Pomerol »). |
| `slug` | `text` | Forme normalisée et unique du nom (public.slugify). |
| `region` | `public.wine_region` | Région viticole (enum wine_region, backend/src/shared/regions.ts) ; « Autre » hors de France et d'Espagne (#197). |
| `country` | `text` | Pays, code ISO 3166-1 alpha-2. |
| `designation` | `text` | Désignation officielle en texte libre (AOC, AOC Grand Cru, DO, DOCa, DOQ, Vino de la Tierra…), null si aucune. |
| `created_at` | `timestamptz` | Date de création de la ligne. |

## wines

Vins (cuvée d'un producteur) du référentiel ; source unique : backend/src/market-data/referentiel.data.ts.

| Colonne | Type | Description |
| --- | --- | --- |
| `id` | `uuid` | Identifiant interne (UUID). |
| `producer_id` | `uuid` | Producteur de la cuvée (producers.id). |
| `appellation_id` | `uuid` | Appellation de la cuvée (appellations.id), null si aucune. |
| `name` | `text` | Nom affiché complet de la cuvée (« Château Margaux », « Vega Sicilia Único »). |
| `slug` | `text` | Forme normalisée et unique du nom (public.slugify). |
| `lwin7` | `text` | Code LWIN-7 (Liv-ex, licence CC BY 4.0), renseigné par l'import LWIN ; null si inconnu. |
| `wine_type` | `public.wine_type` | Type de vin : vin_rouge, vin_blanc, vin_rose, vin_liquoreux, vin_effervescent, champagne, vin_mute (vin muté : jerez, porto, madère). |
| `region` | `public.wine_region` | Région viticole (enum wine_region) ; un champagne est toujours en Champagne. |
| `country` | `text` | Pays, code ISO 3166-1 alpha-2. |
| `classification` | `text` | Classement officiel quand il existe (« 1er Grand Cru Classé »), sinon null. |
| `is_tracked` | `boolean` | Faux : la référence est conservée mais n'est plus synchronisée. |
| `metadata` | `jsonb` | Métadonnées JSON : aliases (libellés usuels des catalogues, appariement exact), agingMention (mention de vieillissement espagnole : joven, roble, crianza, reserva, gran_reserva ; absente si l'étiquette n'en porte pas), nv_allowed (cuvée vendue sans millésime), source. |
| `created_at` | `timestamptz` | Date de création de la ligne. |
| `updated_at` | `timestamptz` | Date de dernière modification (déclencheur touch_updated_at). |

## wine_vintages

Millésimes d'un vin : unité de cotation (une cote par vin × millésime).

| Colonne | Type | Description |
| --- | --- | --- |
| `id` | `uuid` | Identifiant interne (UUID). |
| `wine_id` | `uuid` | Vin du millésime (wines.id). |
| `vintage` | `public.millesime` | Millésime sur 4 chiffres ou « NV » (domaine public.millesime). |
| `lwin11` | `text` | Code LWIN-11 (LWIN-7 + millésime, « 1000 » pour un non millésimé) ; null si inconnu. |
| `drink_from` | `smallint` | Début de la fenêtre de dégustation (année), null si inconnu. |
| `drink_to` | `smallint` | Fin de la fenêtre de dégustation (année), null si inconnu. |
| `critic_score` | `numeric(5, 2)` | Note critique agrégée sur 100, null si aucune source sous licence. |
| `critic_score_source` | `text` | Source de la note critique (identifiant de source). |
| `critic_score_updated_at` | `timestamptz` | Date de la dernière mise à jour de la note critique. |
| `created_at` | `timestamptz` | Date de création de la ligne. |
| `updated_at` | `timestamptz` | Date de dernière modification (déclencheur touch_updated_at). |

## market_sources

Sources de données de marché (miroir de backend/src/market-data/registry.ts) et état de leur synchronisation.

| Colonne | Type | Description |
| --- | --- | --- |
| `id` | `text` | Identifiant stable de la source (« faits-publics », « ebay »…). |
| `name` | `text` | Nom affiché de la source. |
| `kind` | `public.source_kind` | Nature : maison_encheres, bourse, agregateur_prix, marketplace, referentiel, notes_critiques, change, interne. |
| `access` | `public.source_access` | Mode d'accès : cle_api, oauth, licence, public, import. |
| `homepage` | `text` | Page d'accueil ou de documentation de la source (https). |
| `required_env` | `text[]` | Variables d'environnement requises côté serveur (noms seulement, jamais les valeurs). |
| `produces` | `public.observation_kind[]` | Natures d'observation produites par le connecteur (enum observation_kind). |
| `license_note` | `text` | Droits d'usage résumés (licence, conditions, exclusion des cotes) ; détail dans la fiche de légalité. |
| `enabled` | `boolean` | Activée par l'administrateur ; elle ne synchronise que si elle est aussi configurée côté serveur. |
| `sync_interval_minutes` | `integer` | Intervalle minimal entre deux synchronisations, en minutes (5 à 43 200). |
| `last_sync_at` | `timestamptz` | Date de fin de la dernière synchronisation. |
| `last_status` | `public.sync_status` | Statut de la dernière synchronisation (enum sync_status). |
| `last_error` | `text` | Message d'erreur de la dernière synchronisation, sans secret. |
| `observations_count` | `bigint` | Nombre d'observations actives (non exclues) écrites par la source. |
| `created_at` | `timestamptz` | Date de création de la ligne. |
| `updated_at` | `timestamptz` | Date de dernière modification (déclencheur touch_updated_at). |

## sync_runs

Journal des synchronisations et imports : volumes, refus par motif, étapes du pipeline.

| Colonne | Type | Description |
| --- | --- | --- |
| `id` | `uuid` | Identifiant du passage (UUID). |
| `source_id` | `text` | Source synchronisée (market_sources.id). |
| `status` | `public.sync_status` | Statut du passage : en_cours, succes, partiel, echec, ignore. |
| `triggered_by` | `text` | Déclencheur : cron, admin, import ou webhook. |
| `started_at` | `timestamptz` | Début du passage. |
| `finished_at` | `timestamptz` | Fin du passage, null tant qu'il est en cours. |
| `items_fetched` | `integer` | Éléments reçus de la source. |
| `items_inserted` | `integer` | Observations nouvelles écrites. |
| `items_updated` | `integer` | Observations existantes mises à jour. |
| `items_rejected` | `integer` | Éléments refusés par le pipeline. |
| `rejection_reasons` | `jsonb` | Refus par motif : { "prix_inferieur_seuil": 12, "vin_non_apparie": 5, … }. |
| `error` | `text` | Message d'erreur du passage, sans secret. |
| `steps` | `jsonb` | Journal par étape du pipeline : [{ name, inCount, outCount, rejected, durationMs, details? }] (docs/pipeline-donnees.md). |

## fx_rates

Taux de change de référence de la BCE (1 EUR = rate_per_eur unités de la devise).

| Colonne | Type | Description |
| --- | --- | --- |
| `currency` | `char(3)` | Devise, code ISO 4217. |
| `rate_date` | `date` | Jour du taux de référence. |
| `rate_per_eur` | `numeric(18, 8)` | Unités de la devise pour 1 EUR. |
| `source` | `text` | Origine du taux (« BCE via Frankfurter »). |

## market_observations

Observations de prix traçables : une ligne par vente, transaction, prix affiché ou annonce, avec sa source.

| Colonne | Type | Description |
| --- | --- | --- |
| `id` | `uuid` | Identifiant de l'observation (UUID). |
| `source_id` | `text` | Source de l'observation (market_sources.id). |
| `sync_run_id` | `uuid` | Passage de synchronisation qui l'a écrite (sync_runs.id), null après purge du journal. |
| `wine_vintage_id` | `uuid` | Millésime apparié (wine_vintages.id). |
| `kind` | `public.observation_kind` | Nature du prix (enum observation_kind) : vente conclue (enchère, bourse, plateforme) ou contexte (prix marchand, annonce, offre). |
| `raw_name` | `text` | Libellé tel que publié par la source (audit de l'appariement). |
| `match_confidence` | `numeric(4, 3)` | Confiance de l'appariement au référentiel, de 0 à 1 (1 : appariement exact). |
| `price` | `numeric(14, 2)` | Prix d'UNE bouteille du format indiqué, dans la devise de la source. |
| `currency` | `char(3)` | Devise du prix publié, code ISO 4217. |
| `fx_rate_per_eur` | `numeric(18, 8)` | Taux BCE appliqué (1 EUR = x devise) au jour de l'observation. |
| `price_eur` | `numeric(14, 2)` | Prix d'une bouteille du format, converti en euros. |
| `price_eur_75cl` | `public.prix_eligible` | Équivalent bouteille 75 cl en euros ; porte le seuil d'éligibilité de 50 € (domaine prix_eligible). |
| `includes_buyer_premium` | `boolean` | Enchères : le prix publié inclut-il la commission acheteur ? null hors enchères. |
| `buyer_premium_pct` | `numeric(5, 2)` | Enchères : taux de commission acheteur TTC (0 à 60 %), ajouté à un prix marteau pour la cote ; un taux publié HT est majoré à l'import de la TVA sur la commission (20 % HT + IVA 21 % → 24,2 %). |
| `includes_vat` | `boolean` | Le prix inclut-il la TVA ? (prix de monopole : oui ; bourse in bond : non ; null : non publié). |
| `format` | `public.bottle_format` | Format de bouteille (enum bottle_format). |
| `volume_ml` | `integer` | Contenance de la bouteille, en millilitres. |
| `lot_quantity` | `integer` | Bouteilles du lot ou de la caisse dont le prix a été ramené à l'unité. |
| `observed_at` | `timestamptz` | Date de la vente, de la transaction ou du relevé du prix. |
| `country` | `char(2)` | Pays du lieu de vente, code ISO 3166-1 alpha-2, null si non publié. |
| `venue` | `text` | Maison de ventes, marchand, bourse ou plateforme ayant publié le prix. |
| `sale_name` | `text` | Nom de la vacation ou de la vente, quand il est publié. |
| `lot_number` | `text` | Numéro du lot, quand il est publié. |
| `external_ref` | `text` | Référence stable chez la source (faits publics : maison:date:lot:vin:millésime:format). |
| `url` | `text` | Page publique lue (https), pour rapprocher le chiffre de sa publication. |
| `condition` | `jsonb` | État de la bouteille publié (niveau, étiquette, caisse), JSON ; null si non publié. |
| `provenance` | `text` | Provenance publiée (cave d'origine, stockage), texte libre. |
| `license` | `text` | Référence du droit d'usage (contrat, licence, conditions de l'API, fait public cité avec sa source). |
| `raw` | `jsonb` | Données brutes utiles à l'audit (titre et date de la page source, origine des frais acheteur…), JSON. |
| `dedup_key` | `text` | Clé unique anti-doublon : source + référence externe, ou empreinte de la vente. |
| `excluded` | `boolean` | Hors des cotes : exclusion manuelle (doublon inter-sources, lot mixte) ou automatique, ligne retirée du jeu complet de sa source (faits-publics : légalité, ayant droit ; dataset-withdrawal.ts). |
| `exclusion_reason` | `text` | Motif de l'exclusion, obligatoire si excluded ; « retirée du jeu de données de la source (version …) » : levée si la ligne revient dans le jeu. |
| `ingested_at` | `timestamptz` | Date d'écriture de l'observation. |
| `tax_country` | `char(2)` | Pays dont la fiscalité s'applique au prix (lieu de vente, ISO 3166-1 alpha-2) ; null : inconnu. |
| `price_tax_basis` | `text` | Base fiscale du prix : ttc, ht, in_bond ou inconnu. Seuls les prix TTC entrent dans la cote (#199). |
| `includes_excise` | `boolean` | Accises comprises dans le prix ? (prix de détail TTC : oui ; in bond : non ; null : non publié). |

## wine_market_summary

Synthèse de marché par millésime (cote, contexte marchand, liquidité), recalculée par le moteur TypeScript.

| Colonne | Type | Description |
| --- | --- | --- |
| `wine_vintage_id` | `uuid` | Millésime synthétisé (wine_vintages.id). |
| `basis` | `public.valuation_basis` | Fondement : ventes-comparables (au moins 3 ventes conclues sur 36 mois) ou donnees-insuffisantes. |
| `estimate_low` | `numeric(12, 2)` | Bas de la fourchette : 25e centile des ventes conclues, € pour 75 cl. |
| `estimate_mid` | `numeric(12, 2)` | Cote : médiane pondérée (récence, format) des ventes conclues, € pour 75 cl. |
| `estimate_high` | `numeric(12, 2)` | Haut de la fourchette : 75e centile des ventes conclues, € pour 75 cl. |
| `comparables_count` | `integer` | Ventes conclues retenues sur 36 mois. |
| `sources_count` | `integer` | Sources distinctes des ventes retenues. |
| `dispersion_ratio` | `numeric(8, 4)` | Dispersion : (P75 − P25) / médiane ; null sans cote. |
| `median_age_days` | `integer` | Âge médian des ventes retenues, en jours. |
| `insufficient_reason` | `text` | Raison de l'absence de cote (nombre de ventes conclues sous le minimum). |
| `last_sale_eur` | `numeric(12, 2)` | Dernière vente conclue connue, € pour 75 cl (frais acheteur inclus). |
| `last_sale_at` | `timestamptz` | Date de la dernière vente conclue connue. |
| `last_sale_venue` | `text` | Lieu (ou source) de la dernière vente conclue. |
| `auction_results_12m` | `integer` | Résultats d'enchères des 12 derniers mois. |
| `retail_min_eur` | `numeric(12, 2)` | Prix marchand minimal sur 90 jours (365 pour Open Prices), € pour 75 cl : contexte, jamais une vente. |
| `retail_avg_eur` | `numeric(12, 2)` | Prix marchand moyen sur la même fenêtre, € pour 75 cl : contexte, jamais une vente. |
| `retail_max_eur` | `numeric(12, 2)` | Prix marchand maximal sur la même fenêtre, € pour 75 cl : contexte, jamais une vente. |
| `retail_offers_count` | `integer` | Prix marchands retenus sur la fenêtre. |
| `listings_count` | `integer` | Annonces actives vues sur d'autres plateformes dans les 14 derniers jours. |
| `listings_min_eur` | `numeric(12, 2)` | Annonce la moins chère de ces 14 jours, € pour 75 cl. |
| `exchange_bid_eur` | `numeric(12, 2)` | Dernière meilleure demande d'achat en bourse (30 jours), € pour 75 cl. |
| `exchange_offer_eur` | `numeric(12, 2)` | Dernière meilleure offre de vente en bourse (30 jours), € pour 75 cl. |
| `trend_12m_pct` | `numeric(8, 2)` | Tendance : médiane des 12 derniers mois vs les 12 précédents, en % ; null sans 2 ventes par période. |
| `liquidity_score` | `smallint` | Liquidité 0-100 sur les ventes conclues des 36 derniers mois : ventes distinctes (50), maisons (20), délai moyen entre deux ventes (30) ; null sous 3 ventes distinctes (inconnue, comme la cote). |
| `is_eligible` | `boolean` | Visible sur le site : valeur de référence (cote, sinon prix marchand moyen, annonce minimale ou dernière vente) d'au moins 50 € (colonne calculée). |
| `method_version` | `text` | Version de la méthode de calcul. |
| `computed_at` | `timestamptz` | Date du calcul. |

## wine_valuations

Historique des cotes par millésime : une ligne quand les ventes retenues ou la méthode changent.

| Colonne | Type | Description |
| --- | --- | --- |
| `id` | `uuid` | Identifiant de l'estimation (UUID). |
| `wine_vintage_id` | `uuid` | Millésime estimé (wine_vintages.id). |
| `as_of` | `timestamptz` | Date de l'estimation. |
| `basis` | `public.valuation_basis` | Fondement : ventes-comparables ou donnees-insuffisantes. |
| `estimate_low` | `numeric(12, 2)` | Bas de la fourchette (P25), € pour 75 cl. |
| `estimate_mid` | `numeric(12, 2)` | Cote (médiane pondérée), € pour 75 cl. |
| `estimate_high` | `numeric(12, 2)` | Haut de la fourchette (P75), € pour 75 cl. |
| `comparables_count` | `integer` | Ventes conclues retenues. |
| `sources` | `text[]` | Sources des ventes retenues (identifiants triés). |
| `comparables` | `jsonb` | Détail des comparables : source, nature, prix, date, format, pondération, référence (50 au plus). Lisible par le serveur seul (ni anon ni authenticated) ; les lignes citant une vente retirée du jeu de sa source sont supprimées. |
| `evidence_hash` | `text` | Empreinte SHA-256 de la méthode et des ventes retenues : une même preuve ne crée pas deux lignes. |
| `method_version` | `text` | Version de la méthode de calcul. |
