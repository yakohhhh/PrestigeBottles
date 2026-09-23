# Garder le dépôt lisible

Le dépôt contient le code source, les tests utiles, les ressources utilisées par l'application, la configuration et la documentation. Les dépendances installées, builds, caches, journaux et résultats de tests sont exclus par les `.gitignore`, y compris dans les workspaces backend et mobile.

Les fichiers `package.json` et `package-lock.json` restent versionnés : ils permettent de reconstruire les installations avec `npm ci`. Le package local `tools/expo-shim` est du code source utilisé par les scripts du workspace.

Les contrôles applicatifs sont décrits dans [le guide de tests](testing.md). Utiliser `npm run test:smoke` pour les parcours HTTP ; les anciens scripts de diagnostic ponctuels et leurs fichiers de sortie ont été retirés.

## Modèles OCR

Les modèles anglais/français Tesseract sont des données téléchargées et mises en cache, pas des sources à ajouter à Git. Les fichiers `*.traineddata` et `*.traineddata.gz` sont donc ignorés à tous les niveaux.

Le service utilise déjà `https://tessdata.projectnaptha.com/4.0.0` lorsque les modèles locaux sont absents. Le premier scan utilisant Tesseract nécessite un accès réseau et peut être plus lent ; les scans suivants réutilisent le cache. Le fonctionnement de `langPath` et du cache est décrit dans la [documentation Tesseract](https://github.com/naptha/tesseract.js/blob/master/docs/api.md).

Pour précharger les modèles après `npm ci`, avant un usage hors ligne :

```bash
cd backend
node -e 'require("tesseract.js").createWorker("eng+fra", 1, { langPath: "https://tessdata.projectnaptha.com/4.0.0" }).then(worker => worker.terminate()).catch(error => { console.error(error); process.exitCode = 1; })'
```

Les deux fichiers de cache apparaissent dans `backend/` et restent ignorés. `TESSDATA_PATH` permet également de configurer une source de modèles propre à un environnement de déploiement.

## Avant un commit

Vérifier `git status --short` et `git diff --cached --stat`. Pour savoir pourquoi un fichier est ignoré, utiliser `git check-ignore -v chemin/du/fichier`. Les modèles `.env.example` et `.env.sample` peuvent être versionnés avec des valeurs fictives.

Le nettoyage retire environ 38 Mo de l'arbre de fichiers courant. Les anciens commits conservent leur contenu : la taille de l'historique d'un clone complet n'est pas réduite par cette suppression.

## Propriétaires du code

Les six collaborateurs disposant d'un accès en écriture sont listés sur la même règle `*` dans [CODEOWNERS](../.github/CODEOWNERS), pour l'ensemble du dépôt. Lors de l'arrivée d'un nouveau membre, actualiser cette liste après lui avoir donné accès au dépôt. La protection de main requiert une approbation indépendante ; elle n'exige pas l'approbation des six propriétaires.
