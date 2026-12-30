# Fonctionnalités : à quel besoin ou à quel risque répondent-elles ?

Chaque fonctionnalité est rattachée à un besoin ou à un risque identifié. Sans justification, elle est **gelée** : elle reste dans le code mais n'est pas présentée comme un argument du produit. Un « besoin à confirmer » renvoie à une question du [guide d'entretien](02-guide-entretien.md) ; aucun entretien n'a encore eu lieu.

| Fonctionnalité | Besoin ou risque traité | Preuve aujourd'hui | Statut |
| --- | --- | --- | --- |
| Estimation explicable (fourchette, n, sources, date, confiance) | **Risque de prix trompeur** : une valeur sans preuve induit en erreur. | Règle « ≥ 3 ventes conclues », testée (`backend/src/market/*.spec.ts`). Méthode décrite dans `docs/pipeline-donnees.md`. | Cœur du produit |
| « Données insuffisantes » au lieu d'un chiffre | Même risque. Les sources ouvertes ne couvrent que 1,8 % des prix ≥ 50 € ([04](04-hypotheses-a-verifier.md)). | Barème heuristique supprimé (commit `c7f74f76`). | Cœur du produit |
| Pipeline journalisé (import → stockage) | **Risque de traçabilité** : pouvoir expliquer d'où vient chaque prix. | `sync_runs.steps`, démo reproductible (`npm run demo:pipeline`). | Cœur du produit |
| Scan d'étiquette + code-barres | **Risque de mauvaise identification** : un prix juste pour la mauvaise bouteille est inutile. | Contre-étiquette réelle reconnue par code-barres ; champs corrigeables avant ajout. | Garder ; précision OCR à mesurer sur un jeu de photos |
| Recherche des ventes par bouteille, avec les sources consultées | **Besoin à confirmer** : savoir pourquoi aucune valeur n'apparaît (questions 6 et 9). | Implémentée, testée en direct. | Garder |
| Page Marché (prix datés et sourcés) | Distinguer prix affiché et vente conclue (questions 2 et 7). | Chaque prix indique sa nature, son magasin, sa date et son lien source. | Garder |
| Temps réel (tables publiques) | Données de marché à jour sans recharger la page. | Supabase Realtime limité aux tables publiques ; cave privée rafraîchie sans exposer de jeton. | Garder (coût faible) |
| Seuil de 50 € | Concentrer l'effort sur les bouteilles où l'estimation a de l'enjeu (H1). | Prix moyen adjugé chez iDealwine : 137 € en 2025. | À confirmer (H1) |
| Annonces entre membres (marketplace) | Hypothèse « offre ferme » (H3). | Aucune demande observée. Des annonces publiques feraient entrer le service dans le champ du DSA. | **Gelé** jusqu'au résultat de H3 ; **désactivé en production** (#210) |
| Catalogue, panier, paiement | Vente directe. | Aucune licence de vente ni cadre logistique. Stripe retiré de la CSP et de Permissions-Policy (#210). | **Gelé** (Conformité) ; panier et checkout **désactivés en production** (#210), le catalogue reste consultable |
| Rapports avec contre-signature « expert » | Assurance, succession. | Le sceau HMAC ne prouve ni la qualification de l'expert ni une valeur juridique (`docs/valuation.md`). | **Gelé**, hors pilote ; **désactivé en production** (#189) : routes 404, page redirigée, entrées masquées |
| Garde en entrepôt, stockage sous douane | Revente sans déplacer la bouteille. | Aucun contrat avec un entrepôt. | **Gelé** ; **désactivé en production** (#210) |
| Requêtes en langage naturel | Confort d'usage. | Aucun besoin exprimé. | **Gelé** ; `ai/query` **désactivé en production** (#210) |
| Récit de succession | Confort d'usage. | Aucun besoin exprimé. | **Gelé** ; **désactivé en production** avec les rapports (#189) |
| Recommandations boire / garder / vendre | Aide à la décision. | Indicatives et justifiées ; « boire » et « garder » exigent une fenêtre de dégustation sourcée (#79), aucune n'est branchée tant que la licence grapeminds n'est pas confirmée (#221). | Garder en indicatif ; à confirmer (question 12) |
| Application mobile | Scanner en cave. | Démonstration seulement. | Après le pilote web |
| Monitoring (Prometheus, Grafana) | Détecter une source en échec. | Statut et erreur de chaque synchronisation visibles. | Garder |

**Lecture pour le référent technique.** La profondeur technique sert trois risques mesurables : un prix trompeur, une bouteille mal identifiée, une donnée sans traçabilité. Les autres écrans existent mais sont gelés tant qu'aucun entretien n'a établi le besoin.

**Désactivation en production (#210).** Les drapeaux de `lib/features.ts` (marketplace, panier, entrepôts, requêtes IA, puis rapports et récit de succession avec #189) coupent ces modules quand `NODE_ENV=production` : leurs routes d'API répondent 404 (backend embarqué et Nest, qui ne monte plus ces modules), leurs entrées de menu sont masquées et leurs pages redirigées. Le code et les tests restent en place ; `NEXT_PUBLIC_ENABLE_FROZEN_FEATURES=1` les réactive (tests e2e, démonstration).
