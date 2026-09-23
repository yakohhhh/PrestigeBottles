# TypeScript dans le workspace web et backend

Le compilateur natif TypeScript 7 est installé sous l’alias `@typescript/native`. Il fournit `tsc`, utilisé par `npm run typecheck`, Next.js 16 et `npm run build:backend`.

ESLint et ts-node-dev utilisent encore l’API JavaScript TypeScript. L’alias `typescript` pointe donc vers `@typescript/typescript6` : cette distribution officielle fournit l’API 6 et le binaire distinct `tsc6`, sans remplacer `tsc`.

Cette installation côte à côte suit la [recommandation de Microsoft](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/). Ne pas remplacer l’alias `typescript` par la version 7 tant que les outils consommateurs n’ont pas migré leur API.

Le backend utilise la résolution NodeNext, reste CommonJS (package sans `type: module`) et définit explicitement `rootDir: ./src`. L’option supprimée `baseUrl` n’était pas utilisée pour des alias et a été retirée. Le workspace mobile garde sa version compatible Expo.

Vérification après `npm ci` : `npx --no-install tsc --version` doit afficher 7.x ; `node -p "require('typescript').version"` doit afficher 6.x. Les contrôles de types et les règles ESLint restent activés.
