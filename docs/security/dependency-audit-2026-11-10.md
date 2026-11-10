# Audit des dépendances — 10 novembre 2026 (#192)

Cette révision remplace le résultat courant de l'[audit du 13 octobre](dependency-audit-2026-10-13.md). Depuis le 26 octobre, l'audit bloquant échouait sur `main` et dans les jobs **Test** et **Mobile** : Next.js 16.4.0 était visé par des avis critiques, de nouveaux avis high touchaient des dépendances transitives et l'exception source-map-js avait expiré le 28 octobre.

Commande : `node scripts/github/audit.mjs` avec `AUDIT_SCOPE=web-backend` à la racine et `AUDIT_SCOPE=mobile` dans `mobile/` (`npm audit --package-lock-only --audit-level=high`).

| Périmètre | Avant (critical / high) | Après (critical / high / moderate / low) |
| --- | --- | --- |
| Web / backend | 1 / 7 | 0 / 0 / 10 / 0 |
| Mobile | 0 / 3 | 0 / 0 / 13 / 1 |

## Avis corrigés

| Paquet | Sévérité | Avis | Correctif |
| --- | --- | --- | --- |
| next 16.4.0 | critical | [GHSA-2464-fhr4-w9xw](https://github.com/advisories/GHSA-2464-fhr4-w9xw) (RCE via l'optimisation d'images SVG), [GHSA-673q-mjm6-r5xr](https://github.com/advisories/GHSA-673q-mjm6-r5xr), [GHSA-p3m5-59mp-jv5r](https://github.com/advisories/GHSA-p3m5-59mp-jv5r) | **16.4.5**, eslint-config-next aligné |
| multer 2.4.0 | high | [GHSA-q7qp-rjg7-q26m](https://github.com/advisories/GHSA-q7qp-rjg7-q26m) | **2.5.0**, fixé aussi par @nestjs/platform-express 12.3.3 |
| body-parser 2.3.0 | high | [GHSA-27r3-jxmh-p828](https://github.com/advisories/GHSA-27r3-jxmh-p828) | **2.4.0** via express 5.3.0 (NestJS 12.3.3) |
| follow-redirects 1.16.0 | high | [GHSA-q3jh-wrc6-jgq8](https://github.com/advisories/GHSA-q3jh-wrc6-jgq8) et 2 autres | **1.16.3** (axios) |
| undici 8.11.2 | high | 8 avis, dont [GHSA-2m5v-pch6-74hx](https://github.com/advisories/GHSA-2m5v-pch6-74hx) | **8.12.4** (jsdom, tests uniquement) |
| vite 8.3.0 | high | 6 avis, dont [GHSA-9jrq-w75r-8gcw](https://github.com/advisories/GHSA-9jrq-w75r-8gcw) | **8.3.7** (Vitest, développement uniquement) |
| source-map-js 1.2.1 | high | [GHSA-68fv-2mgg-jv7q](https://github.com/advisories/GHSA-68fv-2mgg-jv7q) | **1.2.2**, à la racine et dans `mobile/` |
| node-forge 1.4.0 (mobile) | high | [GHSA-86w9-cpqp-85rv](https://github.com/advisories/GHSA-86w9-cpqp-85rv) et 11 autres | **1.4.3** (Expo CLI) |
| undici 6.28.1 (mobile) | high | 5 avis, dont [GHSA-2m5v-pch6-74hx](https://github.com/advisories/GHSA-2m5v-pch6-74hx) | **6.29.1** (Expo CLI) |
| qs 6.16.0 | moderate | [GHSA-6pq8-jhm2-2vcw](https://github.com/advisories/GHSA-6pq8-jhm2-2vcw) | **6.17.1** |
| fast-uri 3.1.8 | moderate | 4 avis, dont [GHSA-w74x-v6f9-j3xg](https://github.com/advisories/GHSA-w74x-v6f9-j3xg) | **3.1.9** (ajv) |

Les dépendances transitives sont mises à jour dans les plages déclarées par leurs parents ; aucun `npm audit fix --force`.

## Exceptions et overrides

La liste [`.github/audit-allowlist.json`](../../.github/audit-allowlist.json) est vide :

- GHSA-vfj7-8cjw-p6xm (braces) : avis retiré par GitHub le 23 octobre, npm audit ne le signale plus ;
- GHSA-86w9-cpqp-85rv (node-forge) : corrigé en 1.4.3 ;
- GHSA-68fv-2mgg-jv7q (source-map-js) : corrigé en 1.2.2.

Les overrides `multer` et `qs` de la racine, posés le 22 septembre, sont retirés comme prévu dès que les parents déclarent des versions corrigées : @nestjs/platform-express 12.3.3 fixe multer 2.5.0, et body-parser 2.4.0 exige qs ^6.16.1, que l'override 6.16.0 contredisait.

## Mises à jour Dependabot reprises

- #191 (production) : toutes les mises à jour sauf **@zxing/library 0.23.0**, laissé en 0.21.3. Cette version exige Node >= 24 alors que le projet tourne en Node 22 (`.nvmrc`, `engines`), et `MultiFormatReader` y journalise un avertissement avec pile pour chaque `NotFoundException` (qui n'hérite pas de `ReaderException`) : jusqu'à 12 par photo sans code-barres dans `backend/src/ocr/barcode.ts`. À reprendre avec la migration vers Node 24.
- #190 (développement), #171, #173 et #174 (React Navigation, mobile) : intégralement.
- #177 : framer-motion 14.3.0. La 14.0.0 ne retire que des API internes ; le dépôt n'utilise que `motion`, `AnimatePresence`, `MotionConfig` et `useReducedMotion`.
- #178 : ESLint 10.13.0, pris en charge par eslint-config-next depuis la 16.4.0. eslint-plugin-react, eslint-plugin-import et eslint-plugin-jsx-a11y ne déclarent pas encore ESLint 10 : npm affiche des avertissements de peer dependency, sans effet sur `npm ci` ni sur le lint. ESLint 10 ajoute deux alertes modérées (minimatch, ci-dessous).

## Alertes modérées restantes

- **Web** (outillage de lint uniquement) : typescript-eslint 8, ESLint 10 et @eslint/config-array dépendent de minimatch ^10, visé par [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249), corrigé seulement en minimatch 11.0.1. npm ne propose que des rétrogradations (eslint-config-next 15.5.29, ESLint 9) : refusées. Les motifs traités sont ceux de la configuration du dépôt.
- **Mobile** : chaîne Expo (glob, minimatch, uuid/xcode, deepmerge), comme dans les audits précédents ; elle nécessite une migration du SDK Expo.

## Validation

Sous Node 22 : `npm ci`, lint, `npm run typecheck`, Vitest (suite complète), `npm run test:automation`, builds backend et web, parcours smoke (backend séparé et embarqué), tests navigateur de sécurité (Playwright) et audits des deux périmètres. Dans `mobile/` : `npm ci`, `expo install --check`, `tsc --noEmit`, export Metro iOS/Android et audit. Le test Supabase local (Docker) et Lighthouse restent vérifiés par la CI.
