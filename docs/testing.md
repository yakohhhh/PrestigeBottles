# Tests & couverture

## Lancer les tests

```bash
npm test              # suite complète (frontend + backend) via Vitest
npm run test:watch    # mode watch
npm run test:coverage # suite + rapport de couverture (text, lcov, html dans ./coverage)
```

La suite Vitest couvre à la fois le frontend (`__tests__/`) et le backend NestJS
(`backend/src/**/*.spec.ts`). Elle tourne en CI dans le job `test` (`npm test`).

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
métier, puis fixer un seuil minimal (`coverage.thresholds`) en CI quand le
socle sera stabilisé.

## Notes d'environnement

- `vitest.setup.ts` fournit un polyfill `localStorage`/`sessionStorage`
  (le global expérimental de Node ≥ 22 masque celui de jsdom) et un stub
  `matchMedia`.
- Les tests utilisant `jose` (signature JWT) tournent en environnement `node`
  (`// @vitest-environment node`) à cause d'un conflit de realm avec jsdom.
- Dans les tests backend qui manipulent le temps (lockout), ne faker que
  `Date` (`vi.useFakeTimers({ toFake: ["Date"] })`) : bcryptjs dépend de
  `setImmediate`.
