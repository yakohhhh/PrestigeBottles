# Architecture de haut niveau et découpage en lots

État décrit : branche `feat/database-supabase-realtime-market-data`. Chaque affirmation sur l'existant renvoie à un fichier du dépôt ; les vérifications sont rejouables avec les commandes de [01-profondeur-technique.md](01-profondeur-technique.md).

## Vue d'ensemble

```mermaid
flowchart LR
  subgraph Sources["Sources légalement exploitables"]
    OP[Open Prices<br/>ODbL, API REST]
    OFF[Open Food Facts<br/>codes-barres, ODbL]
    BCE[Taux BCE<br/>Frankfurter]
    WD[Wikidata<br/>CC0]
    LW[LWIN<br/>Creative Commons]
    LIC[Flux sous licence<br/>enchères, Liv-ex, eBay : clés à obtenir]
    CSV[Import CSV/JSON<br/>gabarit documenté]
  end

  subgraph Pipeline["Pipeline (backend/src/market-data)"]
    I[Import] --> N1[Nettoyage] --> N2[Normalisation<br/>EUR TTC / 75 cl] --> R[Rapprochement<br/>référentiel] --> D[Dédoublonnage] --> S[(Stockage)]
    S --> J[Journal par étape<br/>sync_runs]
  end

  subgraph Calcul["Algorithmes (backend/src/market)"]
    E[Estimation explicable<br/>fourchette, n, date, confiance]
    C[Score de confiance]
    A[Contrôles d'authenticité]
  end

  subgraph App["Application"]
    API[API NestJS<br/>ou backend embarqué Vercel]
    WEB[Next.js 16<br/>cave, marché, fiche bouteille, admin]
    RT[Supabase Realtime<br/>tables publiques]
  end

  Sources --> I
  S --> E --> API
  C --> API
  A --> API
  API --> WEB
  S -. changements .-> RT -.-> WEB
  DB[(Supabase Postgres<br/>RLS par utilisateur)] --- S
```

**Choix structurants :**
- **Mêmes services en deux modes** : NestJS en local, services embarqués dans Next sur Vercel (`lib/server/embedded-backend.ts`).
- **Stockage** : Supabase Postgres avec sécurité par ligne (RLS) (`supabase/migrations/`). Repli en mémoire si la base n'est pas configurée.
- **Règle produit** : aucune donnée inventée. Un prix sans preuve affiche « données insuffisantes ».

## Lots

Responsables **pressentis**, à confirmer en réunion d'équipe. Ils sont proposés à partir de l'historique Git de `main` (`git log --format=%an origin/main -- <chemin>`), pas d'une décision déjà prise.

### Lot 1 — Données

| | |
| --- | --- |
| Périmètre | Sources, schéma canonique, pipeline d'ingestion, référentiel des vins, journal. |
| Existant (preuve) | `backend/src/market-data/` (10 connecteurs + client grapeminds à la demande, schéma canonique, pipeline en 7 étapes journalisées), `supabase/migrations/` (9 migrations), `supabase/seed/referentiel.sql` (131 vins), démo `npm run demo:pipeline`. |
| Difficultés techniques | Rapprocher des libellés hétérogènes (« Ch. Margaux », code-barres, LWIN) sans faux positifs ; millésime absent des données de détail ; conversion des devises datée ; dédoublonnage entre sources qui republient la même vente. |
| Dépendances | Licences des sources de transactions (Lot Conformité) ; Supabase configuré pour la persistance. |
| Risques | **Couverture** : 1,8 % seulement des prix de vin ouverts dépassent 50 € (voir [04](04-hypotheses-a-verifier.md)). **Droits** : aucune réutilisation sans accord écrit. |
| Critères d'acceptation | Chaque observation porte sa source, sa licence, sa date et sa référence externe. Le journal donne volumes et durée par étape. Deux exécutions de la démo sur l'instantané produisent un résultat identique. Aucun scraping. |
| Pressenti | Adrien (@niedraa) — auteur de l'essentiel de `backend/src/market` et `backend/src/market-data`. |

### Lot 2 — Algorithmes

| | |
| --- | --- |
| Périmètre | Estimation explicable, score de confiance, état et provenance, contrôles d'authenticité, recommandations. |
| Existant (preuve) | `backend/src/market/market-valuation.service.ts` (médiane pondérée, P25–P75, demi-vie 365 jours), `confidence.ts`, `condition-factors.ts`, `authenticity.ts`, `explainable-estimate.ts`. |
| Difficultés techniques | Calibrer la demi-vie et les poids sur de vraies ventes ; corriger l'état et le format sans fausse précision ; mesurer l'erreur sans fuite temporelle. |
| Dépendances | Lot Données (≥ 3 ventes conclues par référence). |
| Risques | Afficher une précision non mesurée. Le protocole de validation (erreur médiane, couverture de la fourchette) est décrit dans le dossier de mentorat, mais **non exécuté** faute de ventes sous licence. |
| Critères d'acceptation | Moins de 3 ventes : « données insuffisantes ». Chaque estimation expose fourchette, nombre d'observations, sources, date de mise à jour, niveau de confiance et étapes du calcul. Résultat déterministe (tests). |
| Pressenti | Adrien (@niedraa). |

### Lot 3 — Marketplace

| | |
| --- | --- |
| Périmètre | Catalogue, panier, annonces entre membres, vente conclue, paiement (non commencé). |
| Existant (preuve) | `backend/src/products`, `backend/src/cart`, `backend/src/listings` (statuts brouillon → active → vendue, prix ≥ 50 €), trigger SQL `record_platform_sale` (une vente conclue devient une observation de marché). |
| Difficultés techniques | Cohérence du stock et des statuts en concurrence ; paiement et séquestre ; transport d'alcool. |
| Dépendances | Lot Conformité (licence de vente, majorité, accises) ; H3 (offre ferme) validée en entretien. |
| Risques | Construire une place de marché sans demande prouvée. **Ce lot ne doit pas avancer avant le résultat de H3.** |
| Critères d'acceptation | Aucun passage à « vendue » sans action administrateur ; prix ≥ 50 € imposé en base ; une vente conclue alimente la cote. |
| Pressenti | Matteo (@matteospringmann) — catalogue, panier ; Gabin (@Gvbin). |

### Lot 4 — Sécurité

| | |
| --- | --- |
| Périmètre | Authentification, sessions, RLS, en-têtes HTTP, limitation de débit, secrets. |
| Existant (preuve) | Supabase Auth côté serveur, cookie HttpOnly, aucun jeton exposé au navigateur (`lib/supabase/server.ts`) ; RLS sur toutes les tables personnelles ; CSP stricte (`lib/security-headers.ts`) ; anti-brute-force (`backend/src/auth/login-lockout.ts`) ; route cron protégée par secret à temps constant. |
| Difficultés techniques | Temps réel privé sans exposer de jeton (choix fait : tables publiques en temps réel, cave rafraîchie) ; clé secrète Supabase côté serveur uniquement. |
| Dépendances | Supabase configuré. |
| Risques | Fuite de la clé secrète (contourne la RLS) ; dépendances vulnérables (audits dans `docs/security/`). |
| Critères d'acceptation | Tests de sécurité Playwright verts (`npm run test:security`) ; aucune requête de données personnelles sans filtre propriétaire ; aucun secret dans le dépôt. |
| Pressenti | Ayman (@yakohhhh) — en-têtes de sécurité, authentification ; Paul (@paullz57). |

### Lot 5 — Administration

| | |
| --- | --- |
| Périmètre | Pilotage des sources, imports, journal des synchronisations, revue des rapports, catalogue. |
| Existant (preuve) | `app/admin/sources` (état des sources, synchronisation, import avec erreurs ligne par ligne), routes admin protégées par rôle (`app_metadata.role`, jamais `user_metadata`). |
| Difficultés techniques | Imports volumineux dans le temps d'une fonction serverless ; correction manuelle d'un rapprochement. |
| Dépendances | Lots Données et Sécurité. |
| Risques | Erreur d'import propagée à la cote : chaque ligne refusée est motivée, l'exclusion manuelle est tracée (`market_observations.excluded`, `exclusion_reason`). |
| Critères d'acceptation | Un import invalide est refusé avec le numéro de ligne et le motif ; chaque synchronisation est journalisée. |
| Pressenti | Adrien (@niedraa), Ayman (@yakohhhh). |

### Lot 6 — Conformité

| | |
| --- | --- |
| Périmètre | Vente d'alcool, majorité, RGPD, licences de données, mentions légales, CGV. |
| Existant (preuve) | Vérification d'âge (`lib/age-verification.ts`), bannière de consentement (`components/cookie-consent-banner.tsx`), pages CGV et mentions légales, licence portée par chaque observation, règle « aucun scraping » documentée. |
| Difficultés | Juridiques autant que techniques : qui vend, qui facture, qui transporte, accises. |
| Dépendances | Avis professionnel externe (non obtenu). Obligations espagnoles relevées article par article, non validées : `docs/conformite/espagne.md`, avec le registre des traitements `docs/conformite/registre-traitements.md` (#207). |
| Risques | Lancer une vente réelle sans cadre ; réutiliser une base protégée (CGU iDealwine). |
| Critères d'acceptation | Liste des droits obtenus par source, avec date et preuve écrite ; aucune transaction réelle avant validation juridique. |
| Pressenti | Paul (@paullz57) — vérification d'âge ; Gabin (@Gvbin) — CGV et mentions légales ; Adrien (@niedraa) — consentement cookies. |

### Lot 7 — Observabilité

| | |
| --- | --- |
| Périmètre | Métriques, alertes, journalisation, CI. |
| Existant (preuve) | `backend/src/metrics` (Prometheus, événements par fonctionnalité), `monitoring/` (Grafana, Alertmanager), journal par étape du pipeline (`sync_runs.steps`), CI GitHub (`.github/workflows/ci.yml`). |
| Difficultés | Mesurer un pipeline qui tourne en fonction serverless de courte durée. |
| Dépendances | Hébergement définitif. |
| Risques | Une synchronisation échoue en silence : son statut et son erreur sont visibles dans l'admin. |
| Critères d'acceptation | Chaque exécution a un statut, des volumes, une durée par étape et une erreur lisible ; une alerte se déclenche si une source échoue deux fois de suite (à faire). |
| Pressenti | Paul (@paullz57) — `backend/src/metrics`, `monitoring/`, workflows CI. |

### Lot 8 — Expérience utilisateur

| | |
| --- | --- |
| Périmètre | Scan d'étiquette, cave, fiche bouteille, page marché, application mobile. |
| Existant (preuve) | Scan : OCR en plusieurs passes et code-barres puis Open Food Facts (`backend/src/ocr/`), champs corrigeables avant ajout. Fiche bouteille : recherche des ventes et des prix avec la liste des sources consultées. États « données insuffisantes » sans chiffre inventé. |
| Difficultés | Faire comprendre la différence entre prix affiché et vente conclue ; photos de mauvaise qualité. |
| Dépendances | Lots Données et Algorithmes ; retours des entretiens (question 9 du guide). |
| Risques | Interface qui suggère une certitude absente. |
| Critères d'acceptation | Lors des tests utilisateurs, au moins 8 personnes sur 10 interprètent correctement « données insuffisantes » sans aide (critère du dossier de mentorat). |
| Pressenti | Ayman (@yakohhhh) — landing, mobile ; Gabin (@Gvbin) ; Kelyan (@Kel6044) — mobile ; Adrien (@niedraa) — tableau de bord. |

## Ordre recommandé

1. **Données + Algorithmes** : faits, démontrables. Prochaine étape : obtenir un premier jeu de ventes sous licence.
2. **Entretiens** (priorité 2), en parallèle : ils conditionnent Marketplace et UX.
3. **Conformité**, avant toute transaction réelle.
4. **Marketplace** seulement si H3 est validée.
