# Garder le dépôt lisible

Le dépôt contient le code source, les tests utiles, les ressources utilisées par l'application, la configuration et la documentation. Les dépendances installées, builds, caches, journaux et résultats de tests sont exclus par les `.gitignore`, y compris dans les workspaces backend et mobile.

Les fichiers `package.json` et `package-lock.json` restent versionnés : ils permettent de reconstruire les installations avec `npm ci`. Le package local `tools/expo-shim` est du code source utilisé par les scripts du workspace.

Les contrôles applicatifs sont décrits dans [le guide de tests](testing.md). Utiliser `npm run test:smoke` pour les parcours HTTP ; les anciens scripts de diagnostic ponctuels et leurs fichiers de sortie ont été retirés.

## Modèles OCR

Les modèles Tesseract (`spa`, `fra`, `eng` par défaut, voir `OCR_LANGS` dans [le scan](scan.md)) sont des données téléchargées et mises en cache, pas des sources à ajouter à Git : de 6 à 11 Mo chacun compressés, de 14 à 23 Mo décompressés. Les fichiers `*.traineddata` et `*.traineddata.gz` sont donc ignorés à tous les niveaux.

Le service cherche les modèles dans `TESSDATA_PATH` (dossier ou URL, choix explicite), puis dans `backend/` et le répertoire courant. Hors production seulement, il les télécharge depuis `https://tessdata.projectnaptha.com/4.0.0` lors du premier scan (modèles contrôlés puis mis en cache dans le dossier temporaire). **En production, aucun téléchargement silencieux** : sans `TESSDATA_PATH` ni modèles déployés, Tesseract est déclaré indisponible et le scan revient sans texte. Pour accepter le téléchargement distant en production, le déclarer : `TESSDATA_PATH=https://tessdata.projectnaptha.com/4.0.0` (valeur de production sur Vercel) ; les modèles téléchargés sont alors mis en cache dans `os.tmpdir()` (`/tmp` sur Vercel, seul dossier inscriptible), une fois par instance. Le fonctionnement de `langPath` et du cache est décrit dans la [documentation Tesseract](https://github.com/naptha/tesseract.js/blob/master/docs/api.md). Un modèle téléchargé par le service est comparé à l'empreinte SHA-256 du modèle officiel avant usage et refusé si elle diffère ([intégrité des modèles](scan.md#intégrité-des-modèles)).

Pour précharger les modèles après `npm ci`, avant un usage hors ligne ou un déploiement :

```bash
cd backend
node -e 'require("tesseract.js").createWorker("spa+fra+eng", 1, { langPath: "https://tessdata.projectnaptha.com/4.0.0" }).then(worker => worker.terminate()).catch(error => { console.error(error); process.exitCode = 1; })'
```

Les trois fichiers de cache apparaissent dans `backend/` et restent ignorés. Ce préchargement est fait par tesseract.js, sans contrôle d'empreinte ; au premier scan, le service signale par un avertissement un modèle local qui diffère du modèle officiel.

## Avant un commit

Vérifier `git status --short` et `git diff --cached --stat`. Pour savoir pourquoi un fichier est ignoré, utiliser `git check-ignore -v chemin/du/fichier`. Les modèles `.env.example` et `.env.sample` peuvent être versionnés avec des valeurs fictives.

Le nettoyage retire environ 38 Mo de l'arbre de fichiers courant. Les anciens commits conservent leur contenu : la taille de l'historique d'un clone complet n'est pas réduite par cette suppression.

## Propriétaires du code

Les six collaborateurs disposant d'un accès en écriture sont listés sur la même règle `*` dans [CODEOWNERS](../.github/CODEOWNERS), pour l'ensemble du dépôt. Lors de l'arrivée d'un nouveau membre, actualiser cette liste après lui avoir donné accès au dépôt. La protection de main requiert une approbation indépendante ; elle n'exige pas l'approbation des six propriétaires.
