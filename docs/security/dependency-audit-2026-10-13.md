# Audit des dépendances — 13 octobre 2026 (#61)

Depuis le 5 octobre, l'audit npm bloquant échoue sur `main` (workflow *Dependency audit* planifié) et dans les jobs **Test** et **Mobile** de toutes les PR, sans modification du lockfile : de nouveaux avis de sécurité visent des versions déjà installées. Le job Test s'arrête à l'audit, donc les tests unitaires ne tournent plus, et les PR Dependabot ne peuvent pas passer non plus.

Commande : `npm audit --package-lock-only --audit-level=high --json`, à la racine puis dans `mobile/`. Les annotations ajoutées à `scripts/github/audit.mjs` listent désormais chaque paquet vulnérable dans la PR.

## Avis corrigés

| Paquet | Sévérité | Avis | Version corrigée |
| --- | --- | --- | --- |
| next 16.3.5 | critical | [GHSA-vcvr-r3jv-pc5j](https://github.com/advisories/GHSA-vcvr-r3jv-pc5j) (RCE `next/og`, non utilisé ici), [GHSA-cjq9-62q9-8jv4](https://github.com/advisories/GHSA-cjq9-62q9-8jv4) (SSRF Image Optimization), empoisonnement de cache, fuites d'information | **16.4.0** |
| concurrently 10.0.5 → shell-quote 1.9.0 | critical | [GHSA-pqg4-j6r4-53mv](https://github.com/advisories/GHSA-pqg4-j6r4-53mv) | concurrently **10.0.6**, shell-quote **1.12.0** |
| proxy-addr 2.0.7 (Express) | critical | [GHSA-jqcg-44mw-7w3h](https://github.com/advisories/GHSA-jqcg-44mw-7w3h) | **2.0.8** |
| sharp 0.35.4 | high | [GHSA-wq5f-xc86-pv6w](https://github.com/advisories/GHSA-wq5f-xc86-pv6w) (librsvg) | **0.35.5** |
| shell-quote 1.10.0 (mobile) | critical | [GHSA-pqg4-j6r4-53mv](https://github.com/advisories/GHSA-pqg4-j6r4-53mv) | **1.12.0** |

Les entrées de lockfile reprennent exactement la résolution de Dependabot dans #153 (next, sharp, proxy-addr) et #152 (concurrently, shell-quote), sans les autres mises à jour de ces groupes, qui restent dans leurs PR. Chaque dépendance du lockfile modifié a été revérifiée par rapport aux versions demandées.

## Avis restants : décision d'équipe nécessaire

| Paquet | Sévérité | Avis | Situation |
| --- | --- | --- | --- |
| braces (toutes versions) | high | [GHSA-vfj7-8cjw-p6xm](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm) | **aucun correctif publié** |
| node-forge (toutes versions, mobile) | high | [GHSA-86w9-cpqp-85rv](https://github.com/advisories/GHSA-86w9-cpqp-85rv) | **aucun correctif publié** |
| source-map-js 1.2.1 | high | [GHSA-68fv-2mgg-jv7q](https://github.com/advisories/GHSA-68fv-2mgg-jv7q) | correctif publié : `npm update source-map-js` à la racine et dans `mobile/` |

Les autres paquets signalés ne sont vulnérables que par ces avis : micromatch, fast-glob, chokidar, eslint-config-next, lint-staged et ts-node-dev côté web ; Metro, Jest, Expo CLI et React Native côté mobile.

- **braces** n'est atteint que par l'outillage de développement et de build (eslint-config-next → fast-glob → micromatch, ts-node-dev → chokidar, lint-staged ; Metro et Jest côté mobile), sur des motifs de fichiers définis dans le dépôt. Aucune donnée utilisateur n'atteint l'expansion d'accolades à l'exécution.
- **node-forge** n'est utilisé que par `@expo/code-signing-certificates` (Expo CLI) pour signer les mises à jour EAS. L'application n'utilise ni `expo-updates` ni la signature de code.

Tant que braces et node-forge n'ont pas de version corrigée, l'audit bloquant ne peut plus réussir et bloque toutes les fusions. Options possibles, à arbitrer par l'équipe :

1. Accepter ces avis précisément (identifiant GHSA, justification, ticket, date d'expiration courte), le reste de l'audit restant bloquant.
2. Limiter l'audit bloquant aux dépendances de production (`--omit=dev`) et garder l'audit complet en information. Côté mobile, Metro et Expo CLI sont des dépendances de production, donc cela ne suffit pas.
3. Retirer les chemins concernés : remplacer `ts-node-dev` (chokidar 3) est possible, mais eslint-config-next, Metro et Expo CLI dépendent toujours de braces ou node-forge.

## Autres points

- Les alertes Dependabot et les mises à jour de sécurité sont désactivées dans les paramètres du dépôt : seules les mises à jour groupées hebdomadaires sont proposées.
- Côté mobile, les alertes modérées de la chaîne Expo (uuid, xcode, js-yaml…) restent liées à une migration coordonnée du SDK, comme dans l'[audit du 23 septembre](dependency-audit-2026-09-23.md).
