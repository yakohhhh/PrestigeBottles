# Audit des dépendances — 22 septembre 2026 (#61)

Résultat historique. Voir la [révision du 23 septembre](dependency-audit-2026-09-23.md) pour l'état après synchronisation avec main et migration NestJS 12.

## Résultat des lockfiles

Commande : `npm audit --package-lock-only --audit-level=high --json`, à la
racine (web et workspace backend), puis dans `mobile/`. Le seuil high est
respecté dans les deux périmètres. Les rapports complets sont archivés à côté
 de ce document ; les exécutions CI publient également les résultats JSON.

| Périmètre | Critical avant → après | High avant → après | Moderate restantes |
| --- | --- | --- | --- |
| Web / backend | 0 → 0 | 10 → 0 | 4 |
| Mobile | 1 → 0 | 14 → 0 | 10 |

Ces nombres comptent les paquets signalés, y compris les dépendants affectés
par transitivité. Ne pas les additionner comme des vulnérabilités uniques.
Le résultat est daté : une nouvelle publication d'advisory peut le modifier.

## Corrections

- Actualisation compatible des lockfiles : brace-expansion, browserslist,
  flatted, js-yaml, minimatch, picomatch, Vite, shell-quote, nanoid, ws et
  path-to-regexp selon les chaînes concernées. Axios était déjà en 1.20.0.
- Multer **2.4.0** appliqué aussi à la copie chargée par
  `@nestjs/platform-express` ; body-parser **1.20.6** pour cet adaptateur et
  qs **6.16.0**. Nest common/core/platform-express restent en **10.4.22**.
- Famille Metro coordonnée en **0.83.8**, qui retire le parseur image-size
  vulnérable, et PostCSS **8.5.23**. Expo **54.0.37**, React **19.1.0** et
  React Native **0.81.5** restent alignés ; aucune migration Expo 57 forcée.
- Les overrides sont temporaires : les retirer uniquement lorsque les
  dépendances parentes déclarent elles-mêmes des versions corrigées et après
  un audit des deux lockfiles. Pour une migration Nest majeure, revoir aussi
  l'override body-parser avec l'adaptateur Express de la version cible.

## Alertes modérées restant à traiter

### Web / backend — 4 paquets signalés

- `file-type` : parseurs ASF/ZIP vulnérables, remontés aussi sur
  `@nestjs/common`. Avis [ASF](https://github.com/advisories/GHSA-5v7r-6r5c-r473)
  et [ZIP](https://github.com/advisories/GHSA-j47w-4g3g-c36v).
- `@nestjs/core` : injection dans des sorties, remontée également sur
  `@nestjs/platform-express`. [Avis](https://github.com/advisories/GHSA-36xv-jgw5-4q75).

Les résolutions automatiques proposées migrent Nest vers 12. Cette migration
concerne common/core/adapter et leurs consommateurs ; elle doit être testée
ensemble. Pas d'override majeur de file-type ni de Nest isolé pour masquer
ces alertes. Les limites d'upload, validation d'image, en-têtes et filtres
existants restent actifs, sans prétendre éliminer tous les cas des avis.

### Mobile — 10 paquets signalés par transitivité

`uuid` 7 utilisé par `xcode` entraîne les alertes sur les outils Expo de
configuration/prébuild et leurs dépendants. [Avis de contrôle des buffers](https://github.com/advisories/GHSA-w5hq-g745-h8pq).
La résolution proposée migre Expo vers 57. Un remplacement global de uuid 7
par une majeure plus récente n'est pas appliqué sans validation du prébuild
natif ; planifier cette correction dans une migration coordonnée du SDK.

## Contrôles

Installation propre `npm ci` des deux périmètres, tests unitaires,
compilations web/backend, lint, parcours smoke Nest et embarqué, tests
navigateur sécurité/âge, compatibilité Expo, typecheck mobile et exports
Metro Android/iOS. Un test multipart vérifie également la version de Multer
réellement résolue par Nest, l'acceptation d'un upload et le rejet au-delà de
la limite configurée. Les exports Metro ne remplacent pas un test sur appareil.

## Prévention des régressions

Les jobs Test et Mobile de la CI exécutent désormais un audit au seuil high.
Leur échec fait échouer `CI gate`, déjà obligatoire avant fusion. Le workflow
Dependency audit est également bloquant et conserve ses rapports JSON ; il
n'est plus conditionné à une variable permettant d'ignorer les résultats.
