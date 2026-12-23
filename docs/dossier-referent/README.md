# Dossier pour le référent technique — 19 octobre 2026

Réponse aux trois priorités fixées après le mentorat. Chaque document distingue ce qui est **prouvé** (source publique, commande à rejouer, test, commit) de ce qui reste **à valider**.

| Priorité | Document | Statut |
| --- | --- | --- |
| 1 — Profondeur technique | [01-profondeur-technique.md](01-profondeur-technique.md), [pipeline de données](../pipeline-donnees.md), [rapport de démo](../demo/rapport-pipeline.md) | **Fait et rejouable** : `npm run demo:pipeline` |
| 2 — Preuves de marché | [02-guide-entretien.md](02-guide-entretien.md), [03-grille-notes-entretien.md](03-grille-notes-entretien.md), [04-hypotheses-a-verifier.md](04-hypotheses-a-verifier.md), [08-recrutement-et-planning.md](08-recrutement-et-planning.md), [09-note-espagne-dabord.md](09-note-espagne-dabord.md), [10-guia-entrevista-es.md](10-guia-entrevista-es.md), [fiches et synthèse](entretiens/README.md) | **Outillé ; entretiens à réaliser.** 11 fiches prêtes, synthèse automatique (`npm run entretiens:synthese`). Preuves documentaires sourcées. |
| 3 — Alignement technique | [05-architecture-et-lots.md](05-architecture-et-lots.md), [06-fonctionnalites-justifiees.md](06-fonctionnalites-justifiees.md), [07-support-referent-technique.md](07-support-referent-technique.md) (+ version PowerPoint `support-referent-technique.pptx`) | **Prêt** ; responsables pressentis à confirmer |
| Sources de données | [panorama des API](../sources/panorama-api.md), [compte rendu réunion données](../sources/compte-rendu-reunion-donnees.md), [demandes d'accès](../sources/demandes-acces.md) | Prix et conditions vérifiés le 19/10/2026 |

## Les preuves en une page

| Affirmation | Preuve |
| --- | --- |
| Le pipeline va de l'import au journal et se rejoue à l'identique | `npm run demo:pipeline` ; `docs/demo/rapport-pipeline.md` ; test de déterminisme |
| L'estimation est explicable et ne s'invente pas de prix | `backend/src/market/explainable-estimate.ts` et ses tests ; règle « ≥ 3 ventes conclues » |
| Les sources utilisées sont légalement exploitables | Licences et conditions citées dans `docs/pipeline-donnees.md` ; aucun scraping |
| Les données ouvertes ne couvrent pas le segment ≥ 50 € | 13 prix sur 720 (1,8 %) dans Open Prices, commande dans `04-hypotheses-a-verifier.md` |
| Un marché secondaire actif existe en France | [Baromètre iDealwine 2026](https://www.idealwine.info/?p=21242) : 309 924 bouteilles (éq. 75 cl) adjugées en 2025 |
| La France est un grand marché du vin | [OIV 2025](https://www.oiv.int/sites/default/files/2026-05/OIV_State_of_the_World_Wine_Sector_in_2025_PPT.pdf) : 22,0 Mhl, 2ᵉ marché mondial |
| La base est sûre | Sécurité par ligne sur les données personnelles ; aucune ligne privée diffusée en temps réel (`supabase/migrations/20261019000400_signaux_temps_reel.sql`) |
| Des cotes réelles existent déjà | 539 faits publics sourcés (contrôle indépendant : 44 sur 45 confirmés) donnent 29 cotes publiables (`docs/donnees-faits-publics.md`) |
| Le code est testé | 910 tests verts (`npx vitest run`) ; CI verte sur la PR #179 |

## Ce qui n'est pas encore prouvé

- **Aucun entretien réalisé**, donc aucune preuve de demande.
- **Aucune vente conclue sous licence** : les 29 cotes reposent uniquement sur des faits publiés, la couverture reste étroite et la précision n'est pas mesurée.
- **Responsables des lots** : proposés à partir de l'historique Git, à confirmer en équipe.

Le dossier de mentorat du 29 septembre (`docs/mentorat-2026-10-02/`, sur la branche locale non poussée `wip/kolkata-landing-et-mentorat-2026-10-18`) reste la référence pour le protocole de validation de la cotation et l'étude des territoires.
