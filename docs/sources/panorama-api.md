# Panorama des API et sources de données vin — 19 octobre 2026

Pour chaque source : ce qu'elle apporte réellement, son mode d'accès, son coût, ce que ses conditions autorisent, et son état dans le projet. Les informations ont été vérifiées le 19 octobre 2026 (pages citées) ou mesurées par des appels réels (signalés « mesuré »).

État des données et des sources pour la France, au 21 décembre 2026 : [panorama-france.md](panorama-france.md).

## À retenir

- **Aucune API gratuite ne fournit des résultats d'enchères ou des ventes conclues.** Les sources gratuites donnent un référentiel (vins, producteurs, cépages) ou des prix de détail.
- Les **ventes conclues** viennent des maisons de ventes et des bourses : il faut un **accord écrit** ou une licence (voir [demandes-acces.md](demandes-acces.md)).
- Nous ne faisons **pas de scraping**. Les conditions des principaux acteurs l'interdisent ou réservent la réutilisation de leurs données. C'est aussi une condition de la crédibilité du produit devant le référent technique.

## Sources branchées ou prêtes

| Source | Ce qu'elle apporte | Accès / coût | Conditions clés | État |
| --- | --- | --- | --- | --- |
| **grapeminds** ([API](https://grapeminds.eu/developers/wine-api)) | Référentiel de 311 480 vins et 84 227 producteurs, LWIN quand disponible. Cépages, description, notes de dégustation, accords mets-vins, profil gustatif, fenêtre de dégustation. **Pas de prix.** | Clé API ; gratuit à 250 requêtes/mois (mesuré : chaque appel compte, `ping` compris), 60/min, 5/s. Plans payants dès 24,37 €/mois. | [Conditions](https://grapeminds.eu/terms-publicapi) : usage interne de l'intégrateur ; stockage, archivage ou réutilisation hors intégration interdits sans accord écrit ; pas de téléchargement massif. Une « licence de stockage permanent » existe, payante par vin, abonnement requis. | **Intégré** : consultation à la demande sur la fiche bouteille, cache en mémoire seulement, aucune écriture en base. Mesuré le 19/10 : Château Margaux 2015 reconnu (fenêtre 2027–2065) ; Terres de Schistes Saint-Joseph **absent** de la base ; textes parfois renvoyés en anglais malgré `Accept-Language: fr`. |
| **Open Prices** ([API](https://prices.openfoodfacts.org/api/docs)) | Prix relevés en magasin, avec preuve | Gratuit, sans clé | ODbL : attribution et partage à l'identique | **Intégré** (démo, page Marché) |
| **Open Food Facts** | Identification par code-barres | Gratuit, sans clé | ODbL | **Intégré** (scan) |
| **BCE via [Frankfurter](https://frankfurter.dev)** | Taux de change | Gratuit, sans clé | Données publiques | **Intégré** |
| **Wikidata** | Producteurs et maisons | Gratuit (SPARQL) | CC0 | **Intégré** |
| **eBay** ([Browse API](https://developer.ebay.com/api-docs/buy/browse/overview.html)) | Annonces en cours ; ventes conclues via Marketplace Insights, accès accordé par eBay sur demande | Compte développeur gratuit | Conditions eBay ; Insights soumis à approbation | **Connecteur prêt**, clés à créer |
| **LWIN** (Liv-ex) | Identifiants de vins | Fichier CSV | CC BY 4.0 (lue le 2026-11-23) | **Connecteur prêt**, fichier public (`latest/LWINdatabase.csv`) |

## Sources de prix ou de ventes à obtenir

| Source | Ce qu'elle apporte | Accès | Ce qui bloque aujourd'hui |
| --- | --- | --- | --- |
| **iDealwine** | Enchères en cours, résultats d'adjudication, cote (plus de 3 millions de résultats depuis 1992) | **Aucune API publique** trouvée | [Conditions, section XVI](https://www.idealwine.com/fr/corporate/conditions_generales) : la copie des fiches, des cotes et de l'historique des prix doit « toujours faire l'objet d'une autorisation préalable » ; interdiction de « toute reproduction ou réutilisation d'une partie substantielle du contenu de la base » (CPI, art. L. 341-1). ⇒ **demande écrite** |
| **Dupont & Associés** (Morlaix, Paris) | Résultats de leurs 2 à 3 ventes de grands vins par an, frais acheteur compris | Pas d'API ; contact `contact@dupontassocies.com` | Accord à demander : export des résultats par vente (CSV, au format de notre [gabarit](../templates/README.md)) |
| **Interencheres / Drouot** | Résultats de nombreuses études de commissaires-priseurs | Aucune API publique trouvée | Partenariat à demander |
| **Liv-ex** | Transactions de bourse, LWIN | Adhésion professionnelle, API sur contrat | Coût et éligibilité inconnus ; devis à demander |
| **Wine-Searcher** | Prix de détail agrégés, notes | API commerciale ; tarif non public | Devis à demander |
| **Systembolaget** (monopole suédois) | Prix officiels de détail, y compris de grands vins, en SEK | Portail développeur, clé gratuite selon des annuaires tiers | Conditions et schéma non vérifiés sur le portail officiel ; ce sont des prix de détail, pas des ventes |
| **GlobalWineScore** | Notes critiques agrégées | Jeton, plans payants | Pas de prix ; connecteur prêt |

## Écartées

| Source | Raison |
| --- | --- |
| **Vivino** | Pas d'API officielle ; collecter leurs pages serait du scraping |
| **Services de scraping tiers** (Apify, etc.) | Contournent les conditions des sites sources ; incompatibles avec notre règle |
| **Jeux de données Kaggle** (avis Wine Enthusiast, etc.) | Licences non commerciales ou provenance issue de scraping ; données anciennes |

## Comment une nouvelle source entre dans le produit

1. Conditions lues et résumées ici, avec le lien.
2. Pour des prix de ventes : accord écrit archivé (date, périmètre, durée, droit d'affichage).
3. Connecteur, ou import au [format modèle](../templates/README.md) : le champ `license` de chaque observation porte la référence de l'accord.
4. La source apparaît dans la page admin « Sources de données » avec son état.
