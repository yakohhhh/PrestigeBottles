# Dépendances mobiles et Expo SDK 58

Les versions de React, React Native et des modules natifs sont coordonnées par
le SDK Expo. Un export JavaScript peut réussir avec un module natif incompatible ;
la CI vérifie donc aussi `npm run check:dependencies` dans `mobile`.

Les PR #93 et #94 mélangaient React Native 0.87 / React 19.3 ou expo-font 57 avec
Expo 54. Elles sont réalignées sur Expo 54.0.37, React 19.1, React Native 0.81.5
et expo-font 14.0.12. Les mises à jour automatiques mineures/majeures des modules
pilotés par le SDK sont suspendues dans Dependabot ; leurs patchs restent suivis,
sauf React, React DOM et React Native dont les versions sont exactement celles
du SDK (leurs patchs se mettent aussi à jour lors de la migration coordonnée).

Pour changer de SDK, suivre la procédure officielle, SDK par SDK : mettre à jour
Expo, exécuter `npx expo install --fix`, revoir les changements natifs et ajuster
les contraintes. Vérifier `npx expo-doctor`, TypeScript et les exports Android/iOS,
puis construire et tester les applications sur appareils. L’export Metro en CI
ne constitue pas une compilation native ni un test sur appareil.

Source : https://docs.expo.dev/workflow/upgrading-expo-sdk-walkthrough/

AsyncStorage est également fourni en version exacte par le SDK Expo : il reste en 2.2.0 pour le SDK 54. La migration vers sa v3 doit être coordonnée avec un SDK compatible et validée sur Android/iOS. Dependabot ne propose pas de mise à jour isolée pour ce module natif.

Le SDK 54 recommande TypeScript ~5.9.2 : garder le compilateur dans cette version mineure jusqu’à la migration coordonnée du SDK. Le contrôle Expo est requis même lorsque le typage seul réussit.

## Passage au SDK 58 (novembre 2026)

Expo Go ne s'installe qu'en dernière version sur iPhone : la version 58 refusait
le projet en SDK 54 (« Project is incompatible with this version of Expo Go »).
Le projet est passé à Expo 58.1, React 19.3, React Native 0.88.1 et
TypeScript 6.0 (`npx expo install --fix`), avec :

- les surcharges `metro*` alignées sur 0.87.1, la version exigée par
  `@expo/metro` 58 (elles imposaient 0.83.8) ;
- `react-test-renderer` 19.3.0, à la version de React ;
- `newArchEnabled` retiré de `app.json` : la nouvelle architecture est
  obligatoire depuis le SDK 55 ;
- l'écran de démarrage déplacé de `splash` vers le plugin `expo-splash-screen` ;
- `"types": ["jest", "node"]` dans `tsconfig.json` : TypeScript 6 ne charge plus
  tous les `@types` d'office ;
- un lockfile régénéré, sans quoi `expo-modules-core` restait imbriqué sous
  `expo/` et introuvable pour `jest-expo`.

`npx expo-doctor` passe ses 20 contrôles. Les paragraphes précédents restent
valables : remplacer 54 par 58 dans les consignes.

