# Tests & couverture

## Lancer les tests

```bash
npm test              # suite complète (frontend + backend) via Vitest
npm run test:watch    # mode watch
npm run test:coverage # suite + rapport (text, lcov, html dans ./coverage), en échec sous le seuil
npm run test:security # parcours navigateur Playwright (builds de production requis)
```

La suite Vitest couvre à la fois le frontend (`__tests__/`) et le backend NestJS
(`backend/src/**/*.spec.ts`). Elle tourne en CI dans le job `test`
(`npm run test:coverage`). `scan-decision.corpus.spec.ts` y est lancé à part,
sans mesure : la mesure le ralentit au-delà de son délai de 60 s.

## Parcours cœur (#212)

| Niveau | Fichier | Ce qui est couvert |
| --- | --- | --- |
| Navigateur, fr et es | `tests/security/parcours-coeur.e2e.ts` | inscription ; vin de 3 ventes → fourchette affichée ; photo à code-barres → cave ; vin sans vente → « données insuffisantes » sans chiffre ; lien d'évitement |
| HTTP, Nest et embarqué | `scripts/smoke.mjs` (`checkQuotes`) | une cote et une abstention sur `/insights` et `/market/lookup` |
| Composant | `__tests__/scan-bottle-dialog.test.tsx` | décision du scan, choix de la cuvée, ajout |

Le vin coté est choisi dans les données au moment du test : une vente sort du
calcul après 36 mois, un vin écrit en dur finirait par perdre sa cote. Le
code-barres est dessiné par le test et n'appartient à aucun produit.

## Périmètre actuel

| Domaine | Fichier(s) | Ce qui est couvert |
| --- | --- | --- |
| Contexte accessibilité | `__tests__/accessibility-context.test.tsx` | persistance localStorage, hydratation, valeurs corrompues, reset de la taille de police |
| Popup accessibilité | `__tests__/accessibility-popup.test.tsx` | délai d'apparition (5 s), conditions d'affichage, choix classique/accessible, fermeture |
| Design system | `__tests__/design-system.test.tsx` | smoke tests des variants Button (dont `wine`) et Badge (`wine`, `sell`, `stable`, `amber`) |
| Sessions / protection des routes | `__tests__/auth-session.test.ts` | vérification JWT (signature, expiration, rôles, payloads malformés) |
| Utilitaires | `__tests__/utils.test.ts` | `cn()` |
| Valorisation | `backend/src/shared/valuation.spec.ts` | fourchettes, déterminisme, bornes de confiance/liquidité, tendances |
| Catalogue | `backend/src/bottles/bottles.service.spec.ts` | CRUD, pagination, filtres (région, prix, recherche), tri |
| Validation API | `backend/src/bottles/dto/create-bottle.dto.spec.ts` | rejet des payloads invalides (create/update/query) |
| Auth & anti brute-force | `backend/src/auth/auth.service.spec.ts` | register/login, verrouillage après 5 échecs, Retry-After, isolation IP+compte |

## Baseline de couverture

Relevé du 2026-12-31 (`npm run test:coverage`, 3 893 tests dont 2 ignorés) :

- **Global : 78,54 % statements**, 71,24 % branches, 75,5 % fonctions,
  79,98 % lignes.
- **Seuil en CI** (`coverage.thresholds` dans `vitest.config.ts`) : 76 %
  statements, 69 % branches, 73 % fonctions, 77 % lignes.

Relevé du 2026-12-12 (`npx vitest run --coverage`, 157 fichiers, 3 658 tests
dont 2 ignorés) :

- **Global : 76,07 % statements**, 68,11 % branches, 72,08 % fonctions,
  77,4 % lignes.

Relevé initial (2026-09-20, `npm run test:coverage`, 72 tests), conservé pour
l'historique :

- **Global : 12,5 % statements** — la masse non couverte était constituée des pages
  dashboard (gros composants UI non testés à ce stade).
- Modules ciblés par cette itération :
  - `context/accessibility-context.tsx` : 100 % statements
  - `backend/src/bottles/dto` : 97 %
  - `backend/src/shared/valuation.ts` : 68 %
  - `backend/src/auth` : 59 %
  - `backend/src/bottles` : 48 %

Objectif : faire progresser la baseline à chaque PR qui touche de la logique
métier, et relever le seuil quand elle progresse. Ne pas le baisser pour faire
passer une PR.

## Notes d'environnement

- `vitest.setup.ts` fournit un polyfill `localStorage`/`sessionStorage`
  (le global expérimental de Node ≥ 22 masque celui de jsdom) et un stub
  `matchMedia`.
- Les tests utilisant `jose` (signature JWT) tournent en environnement `node`
  (`// @vitest-environment node`) à cause d'un conflit de realm avec jsdom.
- Dans les tests backend qui manipulent le temps (lockout), ne faker que
  `Date` (`vi.useFakeTimers({ toFake: ["Date"] })`) : bcryptjs dépend de
  `setImmediate`.
