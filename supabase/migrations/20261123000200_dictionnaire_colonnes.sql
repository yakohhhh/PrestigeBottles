-- ════════════════════════════════════════════════════════════════════════════
-- Prestige Bottles — dictionnaire des données (#200)
--
-- Commentaires de table et de colonne des tables principales du référentiel et
-- des données de marché. docs/dictionnaire-donnees.md est GÉNÉRÉ depuis ces
-- commentaires (`node scripts/generer-dictionnaire.mjs`) ; le test
-- `backend/src/market-data/dictionnaire-donnees.spec.ts` échoue si une colonne
-- d'une table couverte n'est pas commentée ou si la doc diffère.
--
-- Fin de fichier : notes de licence des sources alignées sur le registre
-- (`backend/src/market-data/registry.ts`, fiches de légalité de #69).
--
-- Idempotent : rejouable sans effet de bord.
-- ════════════════════════════════════════════════════════════════════════════

-- ─── producers ──────────────────────────────────────────────────────────────

comment on table public.producers is 'Producteurs (châteaux, domaines, maisons de champagne) du référentiel ; aucun prix.';
comment on column public.producers.id is 'Identifiant interne (UUID).';
comment on column public.producers.name is 'Nom du producteur tel qu''il est publié (1 à 200 caractères).';
comment on column public.producers.slug is 'Forme normalisée et unique du nom (public.slugify), clé de rattachement du seed.';
comment on column public.producers.kind is 'Nature du producteur : chateau, domaine, maison_champagne, negociant, cooperative, autre.';
comment on column public.producers.region is 'Région viticole (enum wine_region, backend/src/shared/regions.ts) ; « Autre » hors des régions françaises et espagnoles suivies (#197).';
comment on column public.producers.country is 'Pays, code ISO 3166-1 alpha-2.';
comment on column public.producers.wikidata_id is 'Identifiant Wikidata (Q…), renseigné par le connecteur Wikidata ; null si inconnu.';
comment on column public.producers.website is 'Site officiel (https), null si inconnu.';
comment on column public.producers.created_at is 'Date de création de la ligne.';
comment on column public.producers.updated_at is 'Date de dernière modification (déclencheur touch_updated_at).';

-- ─── appellations ───────────────────────────────────────────────────────────

comment on table public.appellations is 'Appellations et dénominations d''origine (AOC, DO, DOCa, DOCG, AVA…) du référentiel.';
comment on column public.appellations.id is 'Identifiant interne (UUID).';
comment on column public.appellations.name is 'Nom de l''appellation, unique (« Ribera del Duero », « Pomerol »).';
comment on column public.appellations.slug is 'Forme normalisée et unique du nom (public.slugify).';
comment on column public.appellations.region is 'Région viticole (enum wine_region, backend/src/shared/regions.ts) ; « Autre » hors de France et d''Espagne (#197).';
comment on column public.appellations.country is 'Pays, code ISO 3166-1 alpha-2.';
comment on column public.appellations.designation is 'Désignation officielle en texte libre (AOC, AOC Grand Cru, DO, DOCa, DOQ, Vino de la Tierra…), null si aucune.';
comment on column public.appellations.created_at is 'Date de création de la ligne.';

-- ─── wines ──────────────────────────────────────────────────────────────────

comment on table public.wines is 'Vins (cuvée d''un producteur) du référentiel ; source unique : backend/src/market-data/referentiel.data.ts.';
comment on column public.wines.id is 'Identifiant interne (UUID).';
comment on column public.wines.producer_id is 'Producteur de la cuvée (producers.id).';
comment on column public.wines.appellation_id is 'Appellation de la cuvée (appellations.id), null si aucune.';
comment on column public.wines.name is 'Nom affiché complet de la cuvée (« Château Margaux », « Vega Sicilia Único »).';
comment on column public.wines.slug is 'Forme normalisée et unique du nom (public.slugify).';
comment on column public.wines.lwin7 is 'Code LWIN-7 (Liv-ex, licence CC BY 4.0), renseigné par l''import LWIN ; null si inconnu.';
comment on column public.wines.wine_type is 'Type de vin : vin_rouge, vin_blanc, vin_rose, vin_liquoreux, vin_effervescent, champagne.';
comment on column public.wines.region is 'Région viticole (enum wine_region) ; un champagne est toujours en Champagne.';
comment on column public.wines.country is 'Pays, code ISO 3166-1 alpha-2.';
comment on column public.wines.classification is 'Classement officiel quand il existe (« 1er Grand Cru Classé »), sinon null.';
comment on column public.wines.is_tracked is 'Faux : la référence est conservée mais n''est plus synchronisée.';
comment on column public.wines.metadata is 'Métadonnées JSON : aliases (libellés usuels des catalogues, appariement exact), nv_allowed (cuvée vendue sans millésime), source.';
comment on column public.wines.created_at is 'Date de création de la ligne.';
comment on column public.wines.updated_at is 'Date de dernière modification (déclencheur touch_updated_at).';

-- ─── wine_vintages ──────────────────────────────────────────────────────────

comment on table public.wine_vintages is 'Millésimes d''un vin : unité de cotation (une cote par vin × millésime).';
comment on column public.wine_vintages.id is 'Identifiant interne (UUID).';
comment on column public.wine_vintages.wine_id is 'Vin du millésime (wines.id).';
comment on column public.wine_vintages.vintage is 'Millésime sur 4 chiffres ou « NV » (domaine public.millesime).';
comment on column public.wine_vintages.lwin11 is 'Code LWIN-11 (LWIN-7 + millésime, « 1000 » pour un non millésimé) ; null si inconnu.';
comment on column public.wine_vintages.drink_from is 'Début de la fenêtre de dégustation (année), null si inconnu.';
comment on column public.wine_vintages.drink_to is 'Fin de la fenêtre de dégustation (année), null si inconnu.';
comment on column public.wine_vintages.critic_score is 'Note critique agrégée sur 100, null si aucune source sous licence.';
comment on column public.wine_vintages.critic_score_source is 'Source de la note critique (identifiant de source).';
comment on column public.wine_vintages.critic_score_updated_at is 'Date de la dernière mise à jour de la note critique.';
comment on column public.wine_vintages.created_at is 'Date de création de la ligne.';
comment on column public.wine_vintages.updated_at is 'Date de dernière modification (déclencheur touch_updated_at).';

-- ─── market_sources ─────────────────────────────────────────────────────────

comment on table public.market_sources is 'Sources de données de marché (miroir de backend/src/market-data/registry.ts) et état de leur synchronisation.';
comment on column public.market_sources.id is 'Identifiant stable de la source (« faits-publics », « ebay »…).';
comment on column public.market_sources.name is 'Nom affiché de la source.';
comment on column public.market_sources.kind is 'Nature : maison_encheres, bourse, agregateur_prix, marketplace, referentiel, notes_critiques, change, interne.';
comment on column public.market_sources.access is 'Mode d''accès : cle_api, oauth, licence, public, import.';
comment on column public.market_sources.homepage is 'Page d''accueil ou de documentation de la source (https).';
comment on column public.market_sources.required_env is 'Variables d''environnement requises côté serveur (noms seulement, jamais les valeurs).';
comment on column public.market_sources.produces is 'Natures d''observation produites par le connecteur (enum observation_kind).';
comment on column public.market_sources.license_note is 'Droits d''usage résumés (licence, conditions, exclusion des cotes) ; détail dans la fiche de légalité.';
comment on column public.market_sources.enabled is 'Activée par l''administrateur ; elle ne synchronise que si elle est aussi configurée côté serveur.';
comment on column public.market_sources.sync_interval_minutes is 'Intervalle minimal entre deux synchronisations, en minutes (5 à 43 200).';
comment on column public.market_sources.last_sync_at is 'Date de fin de la dernière synchronisation.';
comment on column public.market_sources.last_status is 'Statut de la dernière synchronisation (enum sync_status).';
comment on column public.market_sources.last_error is 'Message d''erreur de la dernière synchronisation, sans secret.';
comment on column public.market_sources.observations_count is 'Nombre d''observations écrites par la source.';
comment on column public.market_sources.created_at is 'Date de création de la ligne.';
comment on column public.market_sources.updated_at is 'Date de dernière modification (déclencheur touch_updated_at).';

-- ─── sync_runs ──────────────────────────────────────────────────────────────

comment on table public.sync_runs is 'Journal des synchronisations et imports : volumes, refus par motif, étapes du pipeline.';
comment on column public.sync_runs.id is 'Identifiant du passage (UUID).';
comment on column public.sync_runs.source_id is 'Source synchronisée (market_sources.id).';
comment on column public.sync_runs.status is 'Statut du passage : en_cours, succes, partiel, echec, ignore.';
comment on column public.sync_runs.triggered_by is 'Déclencheur : cron, admin, import ou webhook.';
comment on column public.sync_runs.started_at is 'Début du passage.';
comment on column public.sync_runs.finished_at is 'Fin du passage, null tant qu''il est en cours.';
comment on column public.sync_runs.items_fetched is 'Éléments reçus de la source.';
comment on column public.sync_runs.items_inserted is 'Observations nouvelles écrites.';
comment on column public.sync_runs.items_updated is 'Observations existantes mises à jour.';
comment on column public.sync_runs.items_rejected is 'Éléments refusés par le pipeline.';
comment on column public.sync_runs.rejection_reasons is 'Refus par motif : { "prix_inferieur_seuil": 12, "vin_non_apparie": 5, … }.';
comment on column public.sync_runs.error is 'Message d''erreur du passage, sans secret.';
comment on column public.sync_runs.steps is
  'Journal par étape du pipeline : [{ name, inCount, outCount, rejected, durationMs, details? }] (docs/pipeline-donnees.md).';

-- ─── fx_rates ───────────────────────────────────────────────────────────────

comment on table public.fx_rates is 'Taux de change de référence de la BCE (1 EUR = rate_per_eur unités de la devise).';
comment on column public.fx_rates.currency is 'Devise, code ISO 4217.';
comment on column public.fx_rates.rate_date is 'Jour du taux de référence.';
comment on column public.fx_rates.rate_per_eur is 'Unités de la devise pour 1 EUR.';
comment on column public.fx_rates.source is 'Origine du taux (« BCE via Frankfurter »).';

-- ─── market_observations ────────────────────────────────────────────────────

comment on table public.market_observations is 'Observations de prix traçables : une ligne par vente, transaction, prix affiché ou annonce, avec sa source.';
comment on column public.market_observations.id is 'Identifiant de l''observation (UUID).';
comment on column public.market_observations.source_id is 'Source de l''observation (market_sources.id).';
comment on column public.market_observations.sync_run_id is 'Passage de synchronisation qui l''a écrite (sync_runs.id), null après purge du journal.';
comment on column public.market_observations.wine_vintage_id is 'Millésime apparié (wine_vintages.id).';
comment on column public.market_observations.kind is 'Nature du prix (enum observation_kind) : vente conclue (enchère, bourse, plateforme) ou contexte (prix marchand, annonce, offre).';
comment on column public.market_observations.raw_name is 'Libellé tel que publié par la source (audit de l''appariement).';
comment on column public.market_observations.match_confidence is 'Confiance de l''appariement au référentiel, de 0 à 1 (1 : appariement exact).';
comment on column public.market_observations.price is 'Prix d''UNE bouteille du format indiqué, dans la devise de la source.';
comment on column public.market_observations.currency is 'Devise du prix publié, code ISO 4217.';
comment on column public.market_observations.fx_rate_per_eur is 'Taux BCE appliqué (1 EUR = x devise) au jour de l''observation.';
comment on column public.market_observations.price_eur is 'Prix d''une bouteille du format, converti en euros.';
comment on column public.market_observations.price_eur_75cl is 'Équivalent bouteille 75 cl en euros ; porte le seuil d''éligibilité de 50 € (domaine prix_eligible).';
comment on column public.market_observations.includes_buyer_premium is 'Enchères : le prix publié inclut-il la commission acheteur ? null hors enchères.';
comment on column public.market_observations.buyer_premium_pct is 'Enchères : taux de commission acheteur publié (0 à 60 %), ajouté à un prix marteau pour la cote.';
comment on column public.market_observations.includes_vat is 'Le prix inclut-il la TVA ? (prix de monopole : oui ; bourse in bond : non ; null : non publié).';
comment on column public.market_observations.format is 'Format de bouteille (enum bottle_format).';
comment on column public.market_observations.volume_ml is 'Contenance de la bouteille, en millilitres.';
comment on column public.market_observations.lot_quantity is 'Bouteilles du lot ou de la caisse dont le prix a été ramené à l''unité.';
comment on column public.market_observations.observed_at is 'Date de la vente, de la transaction ou du relevé du prix.';
comment on column public.market_observations.country is 'Pays du lieu de vente, code ISO 3166-1 alpha-2, null si non publié.';
comment on column public.market_observations.venue is 'Maison de ventes, marchand, bourse ou plateforme ayant publié le prix.';
comment on column public.market_observations.sale_name is 'Nom de la vacation ou de la vente, quand il est publié.';
comment on column public.market_observations.lot_number is 'Numéro du lot, quand il est publié.';
comment on column public.market_observations.external_ref is 'Référence stable chez la source (faits publics : maison:date:lot:vin:millésime:format).';
comment on column public.market_observations.url is 'Page publique lue (https), pour rapprocher le chiffre de sa publication.';
comment on column public.market_observations.condition is 'État de la bouteille publié (niveau, étiquette, caisse), JSON ; null si non publié.';
comment on column public.market_observations.provenance is 'Provenance publiée (cave d''origine, stockage), texte libre.';
comment on column public.market_observations.license is 'Référence du droit d''usage (contrat, licence, conditions de l''API, fait public cité avec sa source).';
comment on column public.market_observations.raw is 'Données brutes utiles à l''audit (titre et date de la page source, origine des frais acheteur…), JSON.';
comment on column public.market_observations.dedup_key is 'Clé unique anti-doublon : source + référence externe, ou empreinte de la vente.';
comment on column public.market_observations.excluded is 'Hors des cotes : exclusion manuelle (doublon inter-sources, lot mixte) ou automatique, ligne retirée du jeu complet de sa source (faits-publics : légalité, ayant droit ; dataset-withdrawal.ts).';
comment on column public.market_observations.exclusion_reason is 'Motif de l''exclusion, obligatoire si excluded ; « retirée du jeu de données de la source (version …) » : levée si la ligne revient dans le jeu.';
comment on column public.market_observations.ingested_at is 'Date d''écriture de l''observation.';

-- ─── wine_market_summary ────────────────────────────────────────────────────

comment on table public.wine_market_summary is 'Synthèse de marché par millésime (cote, contexte marchand, liquidité), recalculée par le moteur TypeScript.';
comment on column public.wine_market_summary.wine_vintage_id is 'Millésime synthétisé (wine_vintages.id).';
comment on column public.wine_market_summary.basis is 'Fondement : ventes-comparables (au moins 3 ventes conclues sur 36 mois) ou donnees-insuffisantes.';
comment on column public.wine_market_summary.estimate_low is 'Bas de la fourchette : 25e centile des ventes conclues, € pour 75 cl.';
comment on column public.wine_market_summary.estimate_mid is 'Cote : médiane pondérée (récence, format) des ventes conclues, € pour 75 cl.';
comment on column public.wine_market_summary.estimate_high is 'Haut de la fourchette : 75e centile des ventes conclues, € pour 75 cl.';
comment on column public.wine_market_summary.comparables_count is 'Ventes conclues retenues sur 36 mois.';
comment on column public.wine_market_summary.sources_count is 'Sources distinctes des ventes retenues.';
comment on column public.wine_market_summary.dispersion_ratio is 'Dispersion : (P75 − P25) / médiane ; null sans cote.';
comment on column public.wine_market_summary.median_age_days is 'Âge médian des ventes retenues, en jours.';
comment on column public.wine_market_summary.insufficient_reason is 'Raison de l''absence de cote (nombre de ventes conclues sous le minimum).';
comment on column public.wine_market_summary.last_sale_eur is 'Dernière vente conclue connue, € pour 75 cl (frais acheteur inclus).';
comment on column public.wine_market_summary.last_sale_at is 'Date de la dernière vente conclue connue.';
comment on column public.wine_market_summary.last_sale_venue is 'Lieu (ou source) de la dernière vente conclue.';
comment on column public.wine_market_summary.auction_results_12m is 'Résultats d''enchères des 12 derniers mois.';
comment on column public.wine_market_summary.retail_min_eur is 'Prix marchand minimal sur 90 jours (365 pour Open Prices), € pour 75 cl : contexte, jamais une vente.';
comment on column public.wine_market_summary.retail_avg_eur is 'Prix marchand moyen sur la même fenêtre, € pour 75 cl : contexte, jamais une vente.';
comment on column public.wine_market_summary.retail_max_eur is 'Prix marchand maximal sur la même fenêtre, € pour 75 cl : contexte, jamais une vente.';
comment on column public.wine_market_summary.retail_offers_count is 'Prix marchands retenus sur la fenêtre.';
comment on column public.wine_market_summary.listings_count is 'Annonces actives vues sur d''autres plateformes dans les 14 derniers jours.';
comment on column public.wine_market_summary.listings_min_eur is 'Annonce la moins chère de ces 14 jours, € pour 75 cl.';
comment on column public.wine_market_summary.exchange_bid_eur is 'Dernière meilleure demande d''achat en bourse (30 jours), € pour 75 cl.';
comment on column public.wine_market_summary.exchange_offer_eur is 'Dernière meilleure offre de vente en bourse (30 jours), € pour 75 cl.';
comment on column public.wine_market_summary.trend_12m_pct is 'Tendance : médiane des 12 derniers mois vs les 12 précédents, en % ; null sans 2 ventes par période.';
comment on column public.wine_market_summary.liquidity_score is 'Liquidité 0-100 : volume et régularité des ventes des 12 derniers mois ; null sans vente connue.';
comment on column public.wine_market_summary.is_eligible is 'Visible sur le site : valeur de référence (cote, sinon prix marchand moyen, annonce minimale ou dernière vente) d''au moins 50 € (colonne calculée).';
comment on column public.wine_market_summary.method_version is 'Version de la méthode de calcul.';
comment on column public.wine_market_summary.computed_at is 'Date du calcul.';

-- ─── wine_valuations ────────────────────────────────────────────────────────

comment on table public.wine_valuations is 'Historique des cotes par millésime : une ligne quand les ventes retenues ou la méthode changent.';
comment on column public.wine_valuations.id is 'Identifiant de l''estimation (UUID).';
comment on column public.wine_valuations.wine_vintage_id is 'Millésime estimé (wine_vintages.id).';
comment on column public.wine_valuations.as_of is 'Date de l''estimation.';
comment on column public.wine_valuations.basis is 'Fondement : ventes-comparables ou donnees-insuffisantes.';
comment on column public.wine_valuations.estimate_low is 'Bas de la fourchette (P25), € pour 75 cl.';
comment on column public.wine_valuations.estimate_mid is 'Cote (médiane pondérée), € pour 75 cl.';
comment on column public.wine_valuations.estimate_high is 'Haut de la fourchette (P75), € pour 75 cl.';
comment on column public.wine_valuations.comparables_count is 'Ventes conclues retenues.';
comment on column public.wine_valuations.sources is 'Sources des ventes retenues (identifiants triés).';
comment on column public.wine_valuations.comparables is 'Détail des comparables : source, nature, prix, date, format, pondération, référence (50 au plus).';
comment on column public.wine_valuations.evidence_hash is 'Empreinte SHA-256 de la méthode et des ventes retenues : une même preuve ne crée pas deux lignes.';
comment on column public.wine_valuations.method_version is 'Version de la méthode de calcul.';

-- ─── Notes de licence alignées sur le registre (#69) ────────────────────────

update public.market_sources
   set license_note = 'Base LWIN sous licence CC BY 4.0 (page de licence Liv-ex, lien vers creativecommons.org/licenses/by/4.0, lue le 2026-11-12) ; import du fichier CSV officiel, attribution à Liv-ex.'
 where id = 'lwin';

update public.market_sources
   set license_note = 'Browse API (annonces actives) ; Marketplace Insights (ventes conclues) sur accès accordé par eBay. Exclu des cotes : la licence API interdit d''« use eBay Content, either alone or in combination with third-party information, to suggest or model prices for items listed on eBay Site » (API License Agreement, section 9, lue le 2026-11-12).'
 where id = 'ebay';

update public.market_sources
   set license_note = 'Aucune API publique ; flux uniquement sur accord écrit (CGU, art. XVI bis : base de prix ou outil de valorisation interdits sans accord ; réserve TDM).'
 where id = 'idealwine';

update public.market_sources
   set license_note = 'Faits publiés relevés par des agents de recherche puis relus, chacun avec sa page source : résultats annoncés par les maisons de ventes ou la presse, prix publics des monopoles d''État. Le jeu ne garde que les lignes des sites dont la fiche de légalité est « autorisé » et valide le jour de la synchronisation (legalite/fiches.data.ts ; fiche relue par un agent seul : provisoire, jusqu''au 2026-12-31) ; une ligne qui en sort reste en base, exclue des cotes à la synchronisation suivante (excluded, motif « retirée du jeu de données de la source »). Aucun texte ni image reproduits, quelques lots par vente ; retrait sur demande d''un ayant droit.'
 where id = 'faits-publics';

-- Base fiscale des observations (#199, migration 20261123000100).
comment on column public.market_observations.tax_country is 'Pays dont la fiscalité s''applique au prix (lieu de vente, ISO 3166-1 alpha-2) ; null : inconnu.';
comment on column public.market_observations.price_tax_basis is 'Base fiscale du prix : ttc, ht, in_bond ou inconnu. Seuls les prix TTC entrent dans la cote (#199).';
comment on column public.market_observations.includes_excise is 'Accises comprises dans le prix ? (prix de détail TTC : oui ; in bond : non ; null : non publié).';
