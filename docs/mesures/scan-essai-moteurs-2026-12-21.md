# Scan : essai exploratoire sur photos réelles (21/12/2026)

Premier passage du scan sur de vraies photos de bouteilles, pour répondre à
une question : qu'est-ce qui limite le scan aujourd'hui, et que faut-il
changer en premier ? Deux corrections en sont sorties (même PR) ; le choix
du moteur de lecture reste à décider par l'équipe (voir
[Suite proposée](#suite-proposée)).

**Ce n'est pas la mesure de référence #86.** Le
[protocole](../protocole-mesure-scan.md) exige des photos prises par nous
chez les partenaires, sans image d'un site tiers. Ici : 15 photos de
Wikimedia Commons, 10 bouteilles seulement, toutes françaises, vérité lue
sur l'image par la personne qui a fait l'essai. Les chiffres donnent un
ordre de grandeur et un sens de variation, rien de plus. Les images ne sont
pas versionnées.

## Photos

Téléchargées depuis Wikimedia Commons (largeur 2 000 px), nom du fichier
Commons entre parenthèses.

Dix bouteilles dont le vin est au référentiel :

| Photo | Bouteille (lue sur l'image) |
| --- | --- |
| petrus-1973 (`Petrus 1973 J1.jpg`) | Petrus 1973, étiquette « PETRVS » |
| drc-romanee-conti (`Bouteille de Romanée Conti.JPG`) | Domaine de la Romanée-Conti, Romanée-Conti 1975 |
| drc-grands-echezeaux (`Grands-échezeaux.JPG`) | Domaine de la Romanée-Conti, Grands Échezeaux 2007 |
| lafite-1983 (`Chateau Lafite Rothschild 1983 -Bild 001.jpg`) | Château Lafite Rothschild 1983 |
| lafite-1985 (`Lafite85 1.jpg`) | Château Lafite Rothschild 1985 |
| lafite-2002 (`Bouteille de château Lafite Rothschild 2002..jpg`) | Château Lafite Rothschild 2002 |
| lafite-blanc-1935 (`Vin blanc de Château Lafite 1935.jpg`) | « Vin de Château-Lafite » blanc 1935 : un vin du château, pas le grand vin du référentiel |
| yquem-1945 (`Aged 1945 Château d’Yquem, Sauternes with color change.jpg`) | Château d'Yquem 1945 |
| yquem-1986-a (`Chateau YQUEM (1986) - Bild 001.jpg`) | Château d'Yquem 1986 |
| yquem-1986-b (`Chateau YQUEM (1986) - Bild 006.jpg`) | Château d'Yquem 1986 |

Cinq photos sans bouteille à identifier : une grappe (`Chateau Margaux 1987
(PIVF2328).jpg`), trois vues du château Mouton Rothschild (`Mouton01.JPG`,
`Mouton03.JPG`, `Château Mouton Rothschild x.jpg`) et des caisses en bois de
plusieurs crus (`French cult wines.jpg`).

Chaque bouteille est passée deux fois : la photo entière, puis un recadrage
serré sur l'étiquette (fait à la main), pour séparer l'effet du cadrage de
celui du moteur de lecture.

## Moteurs comparés

| Moteur | Où il tourne | Comment il a été essayé |
| --- | --- | --- |
| Tesseract.js 7, modèles 4.0.0 `spa+fra+eng` | Serveur (moteur de production) | Chaîne complète de l'application (`OcrService.scanLabel`), hors ligne |
| Apple Vision (`VNRecognizeTextRequest`, niveau précis, fr/es/en) | Sur l'iPhone ou le Mac, sans réseau | Texte lu par Vision, puis analyse et décision de l'application |
| PP-OCRv4 (`@gutenye/ocr-node`, ONNX, modèle chinois/anglais) | Serveur | Texte lu par PP-OCR, puis analyse et décision de l'application |

Dans les trois cas, la décision (confirmer, corriger, s'abstenir) est celle
de l'application (`identifyWine`) : seul le texte lu change. Aucun serveur
Ollama n'était disponible : la lecture par modèle de vision n'a pas été
essayée.

## Résultats

« Confirmé » : l'application confirme le bon vin. « Proposé » : elle demande
de corriger et le bon vin est parmi les cuvées proposées. Millésime :
lu juste / lu faux / non lu.

### Étiquette cadrée (10 bouteilles)

| Bouteille | Tesseract | Apple Vision | PP-OCRv4 |
| --- | --- | --- | --- |
| Romanée-Conti 1975 | rien | confirmé, 1975 | confirmé, 1975 |
| Grands Échezeaux 2007 | autre cuvée du domaine proposée | proposé (7 cuvées du domaine), 2007 | rien |
| Lafite 1983 | rien | confirmé, 1983 | confirmé, 1983 |
| Lafite 1985 | confirmé, millésime non lu | confirmé, 1985 | confirmé, 1985 |
| Lafite 2002 | confirmé, millésime non lu | confirmé, 2002 | confirmé, 2002 |
| Lafite blanc 1935 | rien | Lafite proposé, 1935 | Lafite proposé, **1955 (faux)** |
| Petrus 1973 | rien | proposé, 1973 | proposé, 1973 |
| Yquem 1945 | rien | nom non lu, 1945 | rien |
| Yquem 1986 (a) | rien | nom non lu, 1986 | nom non lu, 1986 |
| Yquem 1986 (b) | rien | nom non lu, 1986 | nom non lu, 1986 |
| **Bon vin confirmé** | **2 / 10** | **4 / 10** | **4 / 10** |
| **Millésime lu juste** | **0 / 10** | **10 / 10** | **7 / 10** (1 faux) |
| **Mauvais vin confirmé** | **0** | **0** | **0** |

### Photo entière (10 bouteilles, 5 photos sans bouteille)

| | Tesseract | Apple Vision |
| --- | --- | --- |
| Bon vin confirmé | 1 / 10 (Lafite 1985) | 2 / 10 (Lafite 1985 et 2002) |
| Bon vin proposé en plus | 0 | 5 (Romanée-Conti, Lafite 1983, Petrus, Yquem 1986 ×2) |
| Millésime lu juste | 1 / 10 | 8 / 10 |
| Mauvais vin confirmé | 0 | 0 |
| Photos sans bouteille | voir ci-dessous | 4 abstentions ; les caisses : 4 crus proposés, lus sur les caisses |

PP-OCRv4 n'a pas été passé sur les photos entières.

Durée par photo sur un Mac de développement : Tesseract de 1,7 à 13,7 s
(six passes), PP-OCRv4 de 0,07 à 1,65 s. Non mesurée pour Vision.

### Ce que l'essai montre

1. **Le moteur de lecture est le facteur limitant, pas le cadrage.** Bien
   cadrer fait passer Tesseract de 1 à 2 vins sur 10. Changer de moteur à
   cadrage égal fait passer de 2 à 4 vins confirmés et de 0 à 10 millésimes.
   Une étiquette Petrus nette et de face n'est pas lue par Tesseract.
2. **La décision de l'application tient.** Aucun mauvais vin confirmé, quel
   que soit le moteur. Le millésime faux de PP-OCR (1955 pour 1935) est
   resté une proposition à corriger.
3. **Défaut corrigé : des noms inventés.** Sur une lecture ratée, la version
   précédente rendait « corriger » avec un producteur tiré du bruit
   (« Crs Ea Y », « Eee Anne Caro Tnt », « D Rel Pe @ À Uy »), y compris
   pour la grappe et les bâtiments : 8 photos entières sur 15 et 6 étiquettes
   cadrées sur 10. Voir [Corrections](#corrections-faites).
4. **Limites du référentiel visibles** : « PETRVS » n'est reconnu
   qu'approximativement (pas d'alias) ; le nom calligraphié d'Yquem n'est lu
   par aucun moteur, seul « Lur-Saluces » l'est, et ce nom figure aussi sur
   Château de Fargues : en faire un alias d'Yquem créerait des confusions.
   Un moteur meilleur lit encore des fragments faux sur ces étiquettes
   (« Pciteau Delppe ») : la proposition reste à valider par l'utilisateur.

## Corrections faites

### Seuil de lisibilité (`photo-peu-lisible`)

`legibleShare` (`backend/src/ocr/scan-decision.ts`) mesure la part des
caractères lus qui appartiennent à un mot de 4 lettres ou plus, ou à une
année. Valeurs relevées :

| Texte | Part lisible |
| --- | --- |
| Lectures Tesseract sans aucun vin reconnu (19 lectures, photos entières et cadrées) | 0,00 à 0,31 |
| Lectures Vision et PP-OCR des bouteilles | 0,60 à 1,00 |
| Corpus synthétique, textes de 8 mots ou plus (2 056 textes, minimum) | 0,45 |

Règle : un texte d'au moins 8 mots dont la part lisible est sous 0,38
(milieu entre 0,31 et 0,45), sans vin du référentiel reconnu ni
code-barres, donne « s'abstenir », code `photo-peu-lisible`, avec un
conseil de prise de vue (se rapprocher, de face, bien éclairé). Seuils
versionnés : `synthetique-2026-12-21`. La règle ne s'applique qu'après la
recherche dans le référentiel : une lecture bruitée où un vin est reconnu
(Lafite 1985, part lisible 0,21) reste confirmée.

Effet mesuré, moteur Tesseract :

| | Avant | Après |
| --- | --- | --- |
| Photos entières (15) : « corriger » avec un nom inventé | 8 | 0 |
| Étiquettes cadrées (10) : « corriger » avec un nom inventé | 6 | 0 |
| Bons vins confirmés (entières / cadrées) | 1 / 2 | 1 / 2 |
| Bonnes propositions perdues | — | 0 |
| Corpus synthétique (2 056 textes) | — | décisions identiques dans les 12 familles ; aucun texte jugé peu lisible |

### Empreinte des modèles Tesseract

En production, les modèles sont téléchargés depuis un hôte tiers
(`tessdata.projectnaptha.com`). Ils étaient chargés sans contrôle : un
fichier altéré ou tronqué sur cet hôte aurait été utilisé tel quel. Chaque
modèle est maintenant comparé à l'empreinte SHA-256 du modèle officiel
avant usage (`backend/src/ocr/tessdata-integrity.ts`) ; détail dans
[scan.md](../scan.md#moteurs-de-lecture).

Vérifié le 21/12/2026 : les trois fichiers servis par
`tessdata.projectnaptha.com/4.0.0` (spa, fra, eng) ont la même empreinte
que ceux du dépôt officiel `tesseract-ocr/tessdata`, étiquette `4.0.0`.
Essai réel avec la configuration de production, dossier temporaire vide :
premier scan 15,9 s (téléchargement et contrôle), deuxième 4,8 s (cache),
vin confirmé dans les deux cas.

## Suite proposée

Décisions à prendre par l'équipe ; rien de ceci n'est fait.

1. **Lecture sur le téléphone** (application mobile) : Apple Vision sur
   iOS, ML Kit sur Android. C'est le moteur qui lit le mieux dans cet essai,
   et le plus protecteur : la photo ne quitte pas le téléphone, seul le texte
   lu part au serveur, qui garde l'analyse et la décision. À faire avec
   l'application mobile, encore en démonstration sur `main`. ML Kit n'a pas
   été essayé.
2. **Web et serveur** : remplacer ou doubler Tesseract. Trois pistes, non
   départagées : un modèle de vision auto-hébergé par le chemin Ollama déjà
   prévu (non essayé) ; PP-OCR en ONNX (essayé : bon sur les noms, 1
   millésime faux, `onnxruntime-node` pèse 298 Mo installé, lourd pour une
   fonction Vercel) ; un service de lecture hébergé dans l'UE, sous contrat
   de sous-traitance (non essayé ; la photo sortirait alors de notre
   infrastructure).
3. **Référentiel** : alias « Petrvs » pour Petrus (donnée, à relire par un
   propriétaire des données).
4. **Mesure de référence** : constituer le corpus #86 et refaire cette
   comparaison selon le protocole, étiquettes espagnoles comprises.

## PP-OCR branché dans l'application

Fait le même jour, après l'essai ci-dessus : PP-OCRv4 est branché dans la
chaîne du scan, activable par `OCR_ENGINE=ppocr` (désactivé par défaut,
Tesseract en repli ; [docs/scan.md](../scan.md#pp-ocr-ocr_engineppocr)).
Cette fois la photo passe par `OcrService.scanLabel`, le point d'entrée de
l'application, avec les six alias ajoutés au référentiel (dont « Petrvs »).
Tesseract est repassé sur la même branche pour comparer à données égales.

### Photos réelles (mêmes 15 photos)

| | Tesseract | PP-OCRv4 |
| --- | --- | --- |
| Étiquette cadrée : bon vin confirmé | 2 / 10 | 5 / 10 (Romanée-Conti, Lafite 1983, 1985, 2002, Petrus) |
| Étiquette cadrée : millésime lu juste | 0 / 10 | 7 / 10 (1 faux : 1955 pour 1935) |
| Photo entière : bon vin confirmé | 1 / 10 (Lafite 1985) | 3 / 10 (Romanée-Conti, Lafite 2002, Petrus) |
| Photo entière : bon vin proposé en plus | 0 | 2 (Lafite 1985, Yquem 1986 b) |
| Photo entière : millésime lu juste | 1 / 10 | 8 / 10 (1 faux : 1955 pour 1935) |
| Mauvais vin confirmé | 0 | 0 |
| Photos sans bouteille | 4 abstentions ; les caisses : une cuvée proposée | 4 abstentions ; les caisses : 2 crus proposés, lus sur les caisses |
| Durée du scan complet par photo (Mac de développement) | 1,8 à 13,6 s | 0,5 à 1,9 s |

Petrus passe de « proposé » à « confirmé » grâce à l'alias « Petrvs », pas
grâce au moteur. Les trois Yquem restent non confirmés : l'écriture cursive
de l'étiquette n'est lue par aucun des deux moteurs.

### Étiquettes synthétiques (`testing/synthetic-labels.ts`)

Six étiquettes propres, cinq espagnoles et une française, trois champs
chacune :

| Moteur | Champs justes | Détail |
| --- | --- | --- |
| Tesseract `spa+fra+eng` (mesure du 12/11/2026) | 18 / 18 | |
| PP-OCRv4 | 12 / 18 | appellation 6 / 6, millésime 6 / 6, **producteur 0 / 6** |

Les six producteurs faux viennent du modèle livré par le paquet (chinois et
anglais) : pas de « ñ » ni d'accents (« SEÑORÍO » lu « SENORIO »,
« Denominación » lu « Denominaci6n »), et des mots en capitales collés
(« BODEGASYVINEDOS », « FINCALAPRUEBA »). Sur un vin du référentiel, le
rapprochement ignore les accents ; sur un vin hors référentiel, le nom du
producteur proposé à l'utilisateur sort abîmé.

### Ce que cela change

PP-OCR lit mieux les photos réelles de l'essai et plus vite, Tesseract lit
mieux les étiquettes propres en espagnol. L'essai ne porte que sur dix
bouteilles françaises : il ne suffit pas à basculer la production. D'où le
choix fait : moteur disponible et testé, activation par une variable,
Tesseract par défaut jusqu'à la mesure sur le corpus #86. Piste pour lever
la limite espagnole : un modèle de reconnaissance PP-OCR à alphabet latin
(non livré par le paquet, non essayé).

Déploiement : la prévisualisation Vercel de la branche se construit et se
déploie. Un premier essai a échoué, la fonction du backend pesant 402 Mo
pour une limite de 250 Mo : sur Linux, l'installation d'`onnxruntime-node`
télécharge des bibliothèques GPU (environ 280 Mo) à côté du binaire. Le
traçage de Next (`next.config.ts`) ne nomme plus que les quatre fichiers de
modèle, le binaire et la bibliothèque du calcul sur processeur ; trace
locale après `next build` : 122 Mo.

Non vérifié : aucun scan PP-OCR n'a encore tourné sur un déploiement
(variable non définie sur Vercel), donc ni le chargement du binaire Linux
ni le temps de démarrage à froid ne sont mesurés. En cas d'échec, le scan
se replie sur Tesseract.

## Limites

- 10 bouteilles, toutes françaises, 6 domaines : aucun pourcentage n'est
  généralisable, et rien n'est mesuré sur les étiquettes espagnoles.
- Photos de Wikimedia Commons, pas des photos d'utilisateurs : conditions
  de prise de vue non maîtrisées, non représentatives d'un usage en cave.
- Vérité lue sur l'image par une seule personne, sans seconde lecture.
- Recadrage fait à la main, non reproductible à l'identique.
- Le seuil de lisibilité est réglé sur ces mêmes photos : il devra être
  revérifié sur le corpus #86, où il n'aura pas été ajusté.
- Apple Vision a été essayé sur macOS ; le résultat sur iPhone, photo prise
  par l'appareil, n'est pas mesuré.
