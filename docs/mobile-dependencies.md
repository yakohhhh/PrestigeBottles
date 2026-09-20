# Dépendances mobiles et Expo SDK 54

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
