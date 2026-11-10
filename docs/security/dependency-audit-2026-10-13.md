# Audit des dépendances — 13 octobre 2026 (#61)

Résultat historique : les exceptions décrites ici ont été retirées le 10 novembre. Voir l'[audit du 10 novembre](dependency-audit-2026-11-10.md) (#192).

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

## Avis restants : exceptions datées (décision du 14 octobre)

| Paquet | Sévérité | Avis | Situation |
| --- | --- | --- | --- |
| braces (toutes versions) | high | [GHSA-vfj7-8cjw-p6xm](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm) | **aucun correctif publié** |
| node-forge (toutes versions, mobile) | high | [GHSA-86w9-cpqp-85rv](https://github.com/advisories/GHSA-86w9-cpqp-85rv) | **aucun correctif publié** |
| source-map-js 1.2.1 | high | [GHSA-68fv-2mgg-jv7q](https://github.com/advisories/GHSA-68fv-2mgg-jv7q) | correctif publié : `npm update source-map-js` à la racine et dans `mobile/` |

Les autres paquets signalés ne sont vulnérables que par ces avis : micromatch, fast-glob, chokidar, eslint-config-next, lint-staged et ts-node-dev côté web ; Metro, Jest, Expo CLI et React Native côté mobile.

- **braces** n'est atteint que par l'outillage de développement et de build (eslint-config-next → fast-glob → micromatch, ts-node-dev → chokidar, lint-staged ; Metro et Jest côté mobile), sur des motifs de fichiers définis dans le dépôt. Aucune donnée utilisateur n'atteint l'expansion d'accolades à l'exécution.
- **node-forge** n'est utilisé que par `@expo/code-signing-certificates` (Expo CLI) pour signer les mises à jour EAS. L'application n'utilise ni `expo-updates` ni la signature de code.

Sans version corrigée, braces et node-forge faisaient échouer l'audit bloquant sur toutes les PR. Options étudiées :

1. Accepter ces avis précisément (identifiant GHSA, justification, ticket, date d'expiration courte), le reste de l'audit restant bloquant.
2. Limiter l'audit bloquant aux dépendances de production (`--omit=dev`) et garder l'audit complet en information. Côté mobile, Metro et Expo CLI sont des dépendances de production, donc cela ne suffit pas.
3. Retirer les chemins concernés : remplacer `ts-node-dev` (chokidar 3) est possible, mais eslint-config-next, Metro et Expo CLI dépendent toujours de braces ou node-forge.

**Décision (14 octobre 2026) : option 1.** Les exceptions sont dans [`.github/audit-allowlist.json`](../../.github/audit-allowlist.json) et appliquées par `scripts/github/audit.mjs` dans les jobs Test et Mobile et dans le workflow *Dependency audit* :

| Avis | Périmètre | Expire le | Action attendue avant l'expiration |
| --- | --- | --- | --- |
| GHSA-vfj7-8cjw-p6xm (braces) | web, mobile | 2026-11-14 | vérifier si un correctif est publié ; sinon renouveler avec justification ou retirer l'outil concerné |
| GHSA-86w9-cpqp-85rv (node-forge) | mobile | 2026-11-14 | idem |
| GHSA-68fv-2mgg-jv7q (source-map-js) | web, mobile | 2026-10-28 | `npm update source-map-js` à la racine et dans `mobile/`, puis supprimer l'entrée |

Un paquet n'est accepté que si tous les avis high/critical qui l'atteignent, directement ou par ses dépendances, sont couverts : tout autre avis reste bloquant. Une exception expirée, mal renseignée ou de plus de 92 jours fait de nouveau échouer l'audit. Les paquets acceptés restent visibles en avertissement dans chaque PR.

## Autres points

- Les alertes Dependabot et les mises à jour de sécurité sont désactivées dans les paramètres du dépôt : seules les mises à jour groupées hebdomadaires sont proposées.
- Côté mobile, les alertes modérées de la chaîne Expo (uuid, xcode, js-yaml…) restent liées à une migration coordonnée du SDK, comme dans l'[audit du 23 septembre](dependency-audit-2026-09-23.md).
