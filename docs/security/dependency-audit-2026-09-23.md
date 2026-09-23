# Audit des dépendances — 23 septembre 2026 (#61)

Cette révision remplace le résultat courant de l'[audit du 22 septembre](dependency-audit-2026-09-22.md), conservé avec ses rapports comme historique. La branche intègre `main` au commit `933bd85f`, après fusion des PR d'authentification, React Navigation, Framer Motion/Vite, NestJS 12 et TypeScript 7.

Commande exécutée à la racine puis dans `mobile/` :
`npm audit --package-lock-only --audit-level=high --json`.

| Périmètre | Critical | High | Moderate | Low |
| --- | --- | --- | --- | --- |
| Web / backend | 0 | 0 | 0 | 0 |
| Mobile | 0 | 0 | 10 | 0 |

Les rapports complets sont `audit-2026-09-23-web-backend.json` et `audit-2026-09-23-mobile.json`. Ces nombres comptent les paquets affectés, y compris les dépendants par transitivité, et dépendent des avis disponibles à cette date.

## Adaptation au nouveau main

- Les versions NestJS 12 et TypeScript 7 déjà validées dans main sont conservées. L'ancienne surcharge de body-parser 1.20.6 spécifique à NestJS 10 est supprimée : l'adaptateur Express 5 doit utiliser sa propre génération de body-parser.
- Les contraintes temporaires qs 6.16.0 et Multer 2.4.0 sont conservées. Les mises à jour compatibles du lockfile corrigent notamment browserslist, flatted et js-yaml ; aucun `npm audit fix --force` n'est utilisé.
- Les alertes modérées NestJS/file-type de l'audit précédent disparaissent avec la migration déjà fusionnée dans main.
- React Navigation 7.19.2 est conservé dans le mobile, avec Metro 0.83.8 coordonné et PostCSS 8.5.23. Expo 54.0.37, React 19.1.0 et React Native 0.81.5 restent alignés.

## Alertes modérées mobiles

Les 10 paquets signalés appartiennent à la chaîne `uuid` 7 / `xcode` / outils de configuration et de prébuild Expo, décrite dans l'audit précédent. Leur traitement nécessite une migration coordonnée du SDK et une validation native ; aucun remplacement global incompatible de uuid n'est imposé. Les exports Metro de la CI ne remplacent pas des essais sur appareil.

## Validation et prévention

Le lockfile web/backend est vérifié par une installation propre `npm ci`. La CI de la PR vérifie lint, types, tests unitaires, builds web/backend, parcours HTTP avec backend Nest et embarqué, tests navigateur de sécurité, compatibilité Expo, types mobiles et exports Android/iOS.

Les audits au seuil high/critical sont exécutés dans les jobs Test et Mobile, puis pris en compte par le `CI gate` obligatoire. Le workflow Dependency audit est également bloquant. La documentation CI décrit désormais ce fonctionnement effectif, sans variable de dépôt pouvant désactiver le seuil.
