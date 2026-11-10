# Réunion « données » — quelles API, à quel prix, pour quoi faire

État au 19 octobre 2026. Prix relevés sur les pages officielles quand elles existent ; sinon indiqué « sur devis » ou « à confirmer ». Détail des conditions de chaque source : [panorama-api.md](panorama-api.md).

## Le message clé

Il faut **deux types de données** : savoir **quelle bouteille** c'est (référentiel) et savoir **combien elle s'est vendue** (ventes conclues).

- Le **référentiel** est déjà couvert, gratuitement ou presque.
- Les **ventes conclues** n'existent dans **aucune API gratuite**. Un jeu de 539 faits publics relevés à la main donne déjà **29 cotes** (`docs/donnees-faits-publics.md`). Élargir cette couverture est le vrai sujet de la réunion, et il passe par un budget ou des partenariats.

## 1. Déjà branché, gratuit

| Source | Ce que ça apporte | Prix | Limite |
| --- | --- | --- | --- |
| Open Food Facts | Identifier une bouteille par son code-barres | Gratuit | Couverture inégale sur les grands vins |
| Open Prices | Prix relevés en magasin, avec preuve | Gratuit | Très peu de vins ≥ 50 € : 13 prix sur 720 (1,8 %) |
| BCE (Frankfurter) | Taux de change | Gratuit | — |
| Wikidata | Producteurs, maisons de champagne | Gratuit | Pas de prix |
| LWIN (Liv-ex) | Identifiant standard des vins | Gratuit (fichier) | Fichier à télécharger |
| **grapeminds** | 311 000 vins : cépages, description, accords, profil gustatif, fenêtre de dégustation | **Gratuit : 250 appels/mois** | Pas de prix ; texte parfois en anglais ; pas de stockage autorisé |
| **Faits publics** (relevés à la main) | 539 ventes et prix publiés avec leur page source ; **29 cotes** | Gratuit, mais du temps humain | Mise à jour manuelle ; couverture étroite |

## 2. Petit budget : améliorer le référentiel

**grapeminds** ([tarifs](https://grapeminds.eu/wine-api)), prix hors TVA :

| Plan | Prix | Appels/mois | Ce qui change |
| --- | --- | --- | --- |
| Free | 0 € | 250 | Notre usage actuel, suffisant pour une démo |
| Developer | 24,37 €/mois | 10 000 | Plus de volume |
| **Startup** | **83,19 €/mois** | 100 000 | **Seul plan qui mentionne l'« usage commercial »** |
| Enterprise | Sur devis | Illimité | Reconnaissance d'étiquette par photo, SLA |

Option « licence de stockage » à 0,38 € (l'unité, probablement par vin, n'est pas précisée) : permettrait d'enregistrer les fiches en base, ce que le plan gratuit interdit.

**Avis :** rester en gratuit pour le pilote. Passer à **Startup** seulement si le site devient public et commercial.

## 3. Le vrai besoin : des ventes conclues

| Source | Ce que ça apporte | Prix | Avis |
| --- | --- | --- | --- |
| **eBay** ([Browse API](https://developer.ebay.com/api-docs/buy/browse/overview.html)) | Annonces en cours ; **ventes conclues** via « Marketplace Insights », accès accordé par eBay sur demande | **Gratuit** (compte développeur) | **À faire tout de suite.** Seule source gratuite de vraies ventes ; connecteur déjà prêt. Les prix sont ceux de particuliers et de marchands, pas des enchères de maison. |
| **Maisons de ventes** (Dupont & Associés, autres études) | Résultats d'adjudication, frais compris, état, provenance | **Souvent gratuit par partenariat**, à négocier | **Meilleur rapport qualité / prix.** Modèles de courriels prêts dans [demandes-acces.md](demandes-acces.md). |
| **iDealwine** | La plus grosse base française : plus de 3 millions de résultats depuis 1992, environ 309 000 bouteilles adjugées en 2025 | **Pas d'API.** Accord écrit obligatoire (leurs conditions interdisent la réutilisation). | À demander, réponse incertaine. Peut aussi être un partenaire plutôt qu'un fournisseur. |
| **Liv-ex** | Transactions de la bourse professionnelle, prix de marché, LWIN | Adhésion (grille non datée relevée sur leur site) : **Bronze 450 €/mois, Silver 540 €, Gold 1 080 €, plus 2 605 € de droit d'entrée**. Réservé aux professionnels du vin. | Référence du secteur, mais **cher et pas fait pour une startup B2C**. Demander un échantillon ou un tarif pilote. |
| **Wine-Searcher** | Prix des marchands agrégés (offres, pas ventes), notes | API **sur devis**. Leurs rapports de valorisation commencent à 600 $ + 120 $ par 1 000 produits (chiffre relevé fin septembre, à reconfirmer). | Utile pour le contexte, ne remplace pas des ventes. |
| GlobalWineScore | Notes de critiques agrégées | Plans payants, **prix non publiés** | Secondaire : des notes, pas des prix. |

## 4. À écarter

| Source | Pourquoi |
| --- | --- |
| **Vivino** (dont le script GitHub « vivino-api ») | Pas d'API officielle. Leurs [conditions](https://www.vivino.com/terms) interdisent l'accès par robot ou scraping et tout usage commercial des données. |
| Services de scraping (Apify, etc.) | Contournent les conditions des sites ; risque juridique et perte de crédibilité devant le référent technique. |
| Jeux Kaggle | Licences non commerciales ou données issues de scraping ; anciennes. |

## Budget proposé

| Scénario | Coût mensuel | Ce qu'on obtient |
| --- | --- | --- |
| **Pilote (recommandé maintenant)** | **0 €** | Référentiel complet + eBay + 1 ou 2 partenariats avec des maisons de ventes |
| Lancement public | ~85 € HT | + grapeminds Startup (usage commercial, 100 000 appels) |
| Données professionnelles | à partir d'environ 450 €/mois + 2 605 € d'entrée (Liv-ex, à confirmer) ou sur devis (Wine-Searcher) | Couverture large des grands vins, mais coût élevé |

## Décisions à prendre en réunion

1. **Qui crée le compte développeur eBay** et demande l'accès Marketplace Insights ?
2. **Qui envoie les courriels** à Dupont & Associés et à 2 ou 3 autres maisons de ventes, et à iDealwine ?
3. **Demande-t-on un devis** à Liv-ex et Wine-Searcher (gratuit et sans engagement) pour connaître les vrais prix ?
4. **Budget** : accepte-t-on ~85 € HT/mois de grapeminds au lancement public ?

## Ce qu'on peut dire honnêtement aujourd'hui

- Toute la chaîne technique est prête : import, nettoyage, rapprochement, dédoublonnage, stockage, journal, estimation explicable (`npm run demo:pipeline`).
- Il ne manque **que la matière première** : des ventes conclues. Sans elles, le site affiche « données insuffisantes » plutôt qu'un prix inventé.
