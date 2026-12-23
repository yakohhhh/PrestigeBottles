# Scan d'étiquette

Le scan lit une photo de bouteille (étiquette, contre-étiquette, code-barres)
et propose une fiche à vérifier avant l'ajout en cave. Code : `backend/src/ocr/`.

## Chaîne de traitement

1. **Normalisation dès réception** (`scan-image.ts`) : orientation EXIF
   appliquée aux pixels, image bornée à 3 000 px, réencodée en JPEG **sans
   aucune métadonnée** (EXIF dont GPS, XMP, IPTC, profil ICC). Seule cette
   image normalisée est transmise à l'OCR, au lecteur de code-barres et à
   Ollama. Un fichier illisible est refusé (400). Les photos HEIC sont
   décodées à part (voir [Photos](#photos--heic-et-poids-255)).
2. **Code-barres** (`barcode.ts`) : EAN-13, EAN-8, UPC, jusqu'à 12 variantes
   (rotations × tailles). Les avertissements « aucun code trouvé » de
   `@zxing/library` 0.23 sont écartés autour du seul décodage (#224) ; les
   autres journaux passent.
3. **Lecture du texte** : un modèle Ollama s'il est explicitement configuré,
   sinon PP-OCR si `OCR_ENGINE=ppocr`, sinon (ou en cas d'échec) Tesseract. Le
   champ `scanData.engine` indique le moteur (`tesseract`, `ppocr` ou
   `ollama:<modèle>`), `null` si aucun n'a pu lire.
4. **Analyse de l'étiquette** (`label-parsing.ts`, `spanish-vocabulary.ts`) :
   producteur, appellation et niveau d'origine, millésime, mention de
   vieillissement, contenance.
5. **Cote** : ventes comparables conclues uniquement (voir
   [valorisation](valuation.md)), ajustée au format lu.

## Photos : HEIC et poids (#255)

**Dans le navigateur, avant l'envoi** (`lib/scan/prepare-image.ts`) : une
photo de plus de 2 000 px ou de plus de 1,5 Mo est redessinée en JPEG,
2 000 px au plus sur son plus grand côté, qualité abaissée par paliers
(0,85 → 0,55) jusqu'à passer sous 1,5 Mo. En production, le site tourne sur
des fonctions Vercel, qui refusent toute requête de plus de 4,5 Mo avec un
message en anglais (« Payload Too Large ») avant même d'atteindre le code :
la réduction ne peut se faire que dans le navigateur. Au-delà de 4 Mo après
réduction, la photo est refusée avec un message en français ; un refus 413
du serveur ou de la plateforme est lui aussi traduit (`scanLabel`,
`lib/api.ts`).

**HEIC (photos iPhone « Haute efficacité »)** :

- Safari sait lire le HEIC : la photo est convertie en JPEG dans le
  navigateur, comme les autres.
- Chrome et Firefox ne le savent pas : la photo est envoyée telle quelle
  (type `image/heic` forcé, Chrome n'en donne aucun sous Windows ou Linux),
  à condition de peser 4 Mo au plus ; sinon un message demande de régler
  l'iPhone sur « Le plus compatible » (Réglages > Appareil photo > Formats).
- Côté serveur, le sharp précompilé lit l'en-tête HEIF mais ne décode pas le
  HEVC (« Support for this compression format has not been built in ») :
  `normalizeScanImage` décode alors la photo avec libheif en WebAssembly
  (`heic-decode`), taille vérifiée avant le décodage (40 Mpx au plus), puis
  suit le même chemin. Un HEIC illisible donne le même message « Le plus
  compatible ».
- La conversion n'est pas faite dans le navigateur avec une bibliothèque
  (heic2any, heic-to) : la CSP n'autorise pas le WebAssembly dans les pages
  (`script-src 'self'`), et la bibliothèque pèserait plus de 1 Mo.

Test : `__tests__/scan-heic.test.ts`, sur une étiquette encodée en HEVC
(`__tests__/fixtures/scan/etiquette-rioja.heic`, libheif + x265, le codec
des iPhone).

## Moteurs de lecture

| Variable | Rôle |
| --- | --- |
| `OCR_ENGINE` | `ppocr` : lecture par PP-OCRv4 ([ci-dessous](#pp-ocr-ocr_engineppocr)), Tesseract en repli. Absente ou `tesseract` : Tesseract. Autre valeur : Tesseract, avec un avertissement. |
| `OCR_LANGS` | Langues Tesseract, défaut `spa+fra+eng`. Valeur invalide : défaut. |
| `TESSDATA_PATH` | Dossier ou URL des modèles `.traineddata` : choix explicite de la source. Production : `https://tessdata.projectnaptha.com/4.0.0` (spa, fra, eng) ; depuis une URL, chaque modèle est contrôlé par son empreinte puis mis en cache dans `os.tmpdir()` (`/tmp` sur Vercel). |
| `OLLAMA_SCAN_MODEL` / `OLLAMA_MODEL` | Modèle Ollama du scan. **Sans l'une de ces variables, aucun appel Ollama.** Il n'y a plus de modèle par défaut (`kimi-k2.5:cloud`, retiré le 31/07/2026). |
| `OLLAMA_URL` | Adresse Ollama ; obligatoire sur Vercel pour utiliser Ollama. |

Modèles Tesseract : voir [fichiers versionnés](repository.md#modèles-ocr).
En production (`NODE_ENV=production` ou Vercel), sans `TESSDATA_PATH` ni
modèles locaux, **aucun téléchargement silencieux au démarrage à froid** :
Tesseract est déclaré indisponible (journal d'erreur explicite), le scan
revient sans texte et la fiche reste à saisir. Avec une URL
(`TESSDATA_PATH=https://tessdata.projectnaptha.com/4.0.0`, valeur de
production), chaque modèle est téléchargé une fois par instance puis lu dans
`os.tmpdir()` : le système de fichiers de Vercel n'est inscriptible que dans
`/tmp`, et sans ce cache tesseract.js retéléchargerait les modèles à chaque
scan (`tesseract-config.ts`, tests `tesseract-config.spec.ts` et
`ocr.tesseract.spec.ts`).

### PP-OCR (`OCR_ENGINE=ppocr`)

Second moteur de lecture, désactivé par défaut (`ppocr-engine.ts`) :
PP-OCRv4 (détection des lignes puis reconnaissance), modèles ONNX exécutés
par `onnxruntime-node` dans notre fonction. Comme Tesseract, la photo ne
quitte pas notre infrastructure. Paquets `@gutenye/ocr-node` 1.4.9 et
`@gutenye/ocr-models` 1.4.2 (licence MIT, versions figées) ; les trois
fichiers de modèle sont dans le paquet npm, rien n'est téléchargé à
l'exécution, et leur empreinte SHA-256 est contrôlée au chargement
(`PPOCR_MODELS_SHA256`) : un fichier différent de celui qui a été mesuré
est refusé. Le reste de la chaîne ne change pas : même analyse, même
décision, mêmes seuils.

Repli : moteur absent, modèle refusé ou erreur de lecture, le scan passe par
Tesseract et `scanData.engine` vaut `tesseract`.

Mesuré le 21/12/2026 ([rapport](mesures/scan-essai-moteurs-2026-12-21.md#pp-ocr-branché-dans-lapplication)) :

- photos réelles (10 bouteilles françaises) : plus de vins confirmés que
  Tesseract et des millésimes lus, en une à deux secondes par photo, sans
  mauvais vin confirmé ;
- étiquettes synthétiques propres : appellation et millésime justes sur les
  six, **producteur faux sur les six**. Le modèle livré est le modèle
  chinois et anglais : il ne connaît ni « ñ » ni les accents (« SEÑORÍO »
  lu « SENORIO ») et colle des mots en capitales (« BODEGASYVINEDOS »). Le
  rapprochement avec le référentiel ignore les accents, mais le nom affiché
  d'un producteur hors référentiel sort abîmé.

C'est pourquoi Tesseract reste le moteur par défaut tant que le corpus #86
(étiquettes espagnoles comprises) n'a pas départagé les deux. Mise en
service : [déploiement](deployment.md).

### Intégrité des modèles

Les modèles viennent d'un hôte tiers. Avant usage, chaque modèle téléchargé
est décompressé et comparé à l'empreinte SHA-256 du modèle officiel
(`TESSDATA_SHA256`, `tessdata-integrity.ts` : dépôt `tesseract-ocr/tessdata`,
étiquette `4.0.0`, relevées le 21/12/2026, identiques ce jour-là aux
fichiers de `tessdata.projectnaptha.com/4.0.0`) :

- empreinte différente, fichier tronqué, trop gros (40 Mo compressé, 80 Mo
  décompressé) ou téléchargement de plus de 30 s : le modèle est refusé,
  Tesseract est déclaré indisponible (journal d'erreur avec l'empreinte
  reçue) et le scan s'abstient (`ocr-indisponible`) ;
- les modèles vérifiés sont écrits dans
  `<dossier temporaire>/prestige-bottles-tessdata-4.0.0` (dossier `0700`,
  écriture atomique) et Tesseract ne lit que ce dossier : il ne télécharge
  plus rien lui-même ; un fichier déjà présent n'est repris que si son
  empreinte est la bonne ;
- une langue sans empreinte connue (`OCR_LANGS` hors spa, fra, eng) est
  refusée depuis une URL : la déployer dans un dossier local ou ajouter son
  empreinte ;
- un dossier local (`TESSDATA_PATH` ou `backend/`) est utilisé tel quel :
  c'est un choix explicite du déploiement ; un modèle spa, fra ou eng dont
  l'empreinte diffère y est signalé par un avertissement.

Changer de version de modèles demande donc de changer l'URL **et** les
empreintes. Tests : `tessdata-integrity.spec.ts`.

## Étiquettes espagnoles (#208)

Vocabulaire versionné (`SPANISH_VOCABULARY_VERSION`, renvoyé dans
`scanData.vocabularyVersion`) :

- **Mentions ignorées**, jamais prises pour un producteur : « Contiene
  sulfitos », « Embotellado por / en la propiedad », « Elaborado y
  embotellado por », « Producto de España », « Denominación de Origen »
  comme texte légal, « Consejo Regulador », « Vino tinto », degré, numéro
  d'embouteilleur (R.E.).
- **Producteur** : mots-clés bodegas, bodega, celler, finca, pago, viñedos,
  castillo, señorío, dominio, heredad, marqués, viña ; conjonctions « y » et
  « i » admises (« Bodegas y Viñedos Alión », « Clos i Terrasses »).
- **Origine** (`originLevel`) : DOCa (Rioja, Priorat — DOQ en catalan), DO
  (Ribera del Duero, Toro, Cava…), VP (Vino de Pago), VC, IGP (Vino de la
  Tierra), AOP pour les AOC françaises. Mention explicite d'abord, sinon le
  niveau de l'appellation reconnue.
- **Vieillissement** (`agingMention`) : Joven, Roble, Crianza, Reserva, Gran
  Reserva (« Reserva Especial » est un nom de cuvée, pas une mention).
- **Millésime** ancré sur « Cosecha », « Añada », « Vendimia » (et
  « Collita », « Millésime », « Vintage ») : « FUNDADA EN 1970 … COSECHA
  2015 » → 2015 ; les années de fondation (« fundada en », « desde »,
  « since »…) sont écartées. Une mention Crianza, Reserva ou Gran Reserva
  sans millésime lisible laisse le millésime **vide, jamais NV**
  (`vintageRequired`, RD 1363/2011 art. 23 cité par #208) : aucune cote n'est
  calculée tant qu'il n'est pas saisi, et « NV » est refusé dans le
  formulaire. Joven et Roble n'imposent pas de millésime
  (`mentionRequiresVintage`, `shared/types.ts`) : « NV » reste possible.
- **Format** (`scanData.format`) : « 75 cl », « 750 ml », « 1,5 L »,
  « Magnum », « 37,5 cl », « Media botella »… à défaut la contenance de la
  fiche Open Food Facts. La cote du moteur (équivalent 75 cl) est multipliée
  par le facteur du format (magnum × 2) ; contenance non standard (50 cl) :
  aucune cote ; format non lu : cote d'une 75 cl signalée `formatAssumed`.

### Mesure provisoire sur corpus synthétique

Le corpus de photos réelles n'existe pas encore (#86). La comparaison des
langues est faite sur six étiquettes synthétiques rendues en image
(`testing/synthetic-labels.ts` : cinq espagnoles, une française ; noms
inventés), une passe Tesseract 4.0.0 par étiquette, trois champs par
étiquette (producteur, appellation, millésime). Le test
`ocr-langs.corpus.spec.ts` ne tourne que si `OCR_CORPUS_TESSDATA` désigne un
dossier de modèles (jamais de réseau en test). Mesure du 12/11/2026 :

| Configuration | CER moyen | Champs justes |
| --- | --- | --- |
| Avant (#208) : `eng+fra`, analyse précédente | — | 8/18 |
| `eng+fra`, nouvelle analyse | 0,023 | 15/18 |
| `spa+fra+eng`, nouvelle analyse | 0,006 | 18/18 |

Avant : appellations espagnoles inconnues (Ribera del Duero, Rioja, Priorat,
Cava, Toro), « Ribera del Duero » pris pour le producteur, 1970 (fondation)
pris pour le millésime. Les trois erreurs restantes en `eng+fra` sont des
« ñ » mal lus (« Vinedos », « Senorio »). Ces chiffres valent pour des
images propres : ils ne remplacent pas la comparaison sur photos réelles
(#86).

## Décision : confirmer, corriger ou s'abstenir (#209)

La cuvée est cherchée dans un **index de reconnaissance construit depuis le
référentiel** (`referentielIndex`, `shared/label-recognition.ts`) : noms,
alias et producteurs des vins du référentiel, espagnols compris ; les
anciennes listes françaises codées en dur ont disparu. La correspondance
approchée tolère un nombre d'erreurs proportionnel à la longueur du mot
(« RIO JALON » ne devient plus Salon). Le code-barres est d'abord cherché
dans l'**index local** (`ocr/barcode-index.ts` : codes rattachés aux vins du
référentiel), puis seulement dans Open Food Facts.

Chaque scan rend une décision et sa raison, affichées avant l'ajout
(`ocr/scan-decision.ts`) :

| Issue | Quand | Cote |
| --- | --- | --- |
| **confirmer** | cuvée lue exactement avec une preuve (libellé fort, producteur ou appellation compatible), ou code-barres de l'index local | calculée sur ce vin (id du référentiel) |
| **corriger** | producteur multi-cuvées (« Vega Sicilia » → 3 cuvées proposées), cuvée ambiguë, appellation contraire, nom court sans preuve, code-barres contredit par l'étiquette | aucune avant le choix de l'utilisateur |
| **s'abstenir** | mentions légales seules (« Contiene Sulfitos »), texte illisible, photo peu lisible (lecture réduite à des fragments), OCR indisponible, spiritueux (code-barres ou étiquette) | aucune |

**Spiritueux (#255)** : refusés au code-barres (Open Food Facts) comme à
l'étiquette (`spiritOnLabel`, `shared/eligibility.ts`). Sur le texte lu, deux
indices : un titre alcoométrique d'au moins 23 % vol (« 40 % vol »,
« 43° vol », « Alc. 40 % by vol », « 80 proof » ; les vins mutés plafonnent à
22 %) ou un mot du lexique (cognac, armagnac, whisky, bourbon, rhum, ron, gin,
vodka, brandy, calvados, eau-de-vie, orujo, pacharán…). Un mot du lexique à
côté d'un titre de vin (« porto… brandy… 20 % vol ») ne suffit pas, et rien
n'est refusé quand une cuvée du référentiel est lue exactement. Décision
« s'abstenir », code `hors-perimetre`, motif « Spiritueux : hors périmètre
(… lu sur l'étiquette) » ; `scanData.outOfScope` bloque l'ajout dans la
fenêtre de scan, même après saisie manuelle.

**Photo peu lisible** (`photo-peu-lisible`) : quand la lecture ne rend que
des fragments (« a Y v E 4 y a NS Um »), aucun nom n'en est tiré. Mesure :
`legibleShare`, part des caractères lus qui appartiennent à un mot de 4
lettres ou plus, ou à une année. Un texte d'au moins 8 mots sous 0,38, sans
vin du référentiel reconnu ni code-barres, donne « s'abstenir » avec un
conseil de prise de vue (se rapprocher, de face, bien éclairé). Avant cette
règle, une photo ratée, ou sans bouteille, rendait « corriger » avec un
producteur inventé (« Crs Ea Y »). La règle passe après la recherche dans
le référentiel : un vin reconnu dans une lecture bruitée reste proposé ou
confirmé.

La bouteille n'est enregistrée qu'après validation dans le formulaire ;
l'ajout direct `/scan-and-add` a été retiré. La décision, sa raison, le vin
retenu, le moteur de lecture et le fait que l'utilisateur a corrigé la
proposition sont gardés sur la bouteille (`cellar_bottles.scan_*`,
migration `20261123000300_cave_decision_scan.sql`) pour mesurer les erreurs
sur des scans réels.

### Calibrage provisoire (corpus synthétique)

Seuils `DECISION_THRESHOLDS`, version `synthetique-2026-12-21` (seuil de
lisibilité ajouté ; les autres seuils sont ceux de la version
`synthetique-2026-11-12`). Corpus généré de façon déterministe depuis le
référentiel (`ocr/testing/decision-corpus.ts`, 2 062 textes pour 284 vins),
mesuré par `scan-decision.corpus.spec.ts`. Mesure du 21/12/2026 :

| Famille | Textes | confirmer | corriger | s'abstenir | Mauvais vin confirmé | Bon vin proposé |
| --- | --- | --- | --- | --- | --- | --- |
| propre | 284 | 284 | 0 | 0 | 0 | 284 |
| sans accents | 284 | 284 | 0 | 0 | 0 | 284 |
| alias | 500 | 500 | 0 | 0 | 0 | 500 |
| erreurs OCR ≈ 10 % | 284 | 91 | 182 | 11 | 0 | 250 |
| erreurs OCR ≈ 20 % | 284 | 30 | 217 | 37 | 0 | 180 |
| producteur seul | 181 | 66 | 115 | 0 | 0 | 66 |
| producteur + appellation | 181 | 87 | 94 | 0 | 0 | 87 |
| mentions légales seules | 8 | 0 | 0 | 8 | 0 | — |
| producteurs inventés | 16 | 0 | 16 | 0 | 0 | — |
| noms composés hors référentiel | 16 | 0 | 16 | 0 | 0 | — |
| autre cuvée d'un producteur connu | 8 | 0 | 8 | 0 | 0 | — |
| spiritueux (#255) | 16 | 0 | 0 | 16 | 0 | — |

Les 16 étiquettes de spiritueux donnent toutes « s'abstenir »
(`hors-perimetre`), et aucun des autres textes du corpus n'est pris pour un
spiritueux. Le seuil de lisibilité ne change aucune de ces décisions : les
mêmes chiffres sortent avec et sans lui, et aucun texte du corpus n'est jugé
peu lisible (part lisible minimale 0,45 pour les textes de 8 mots ou plus).

Objectif fixé : au plus 2 % de mauvais vins parmi les « confirmer » ;
mesuré : 0 sur 1 342. Ce corpus est synthétique : les erreurs OCR y sont
simulées et les textes sortent du référentiel lui-même. Le chiffre ne
garantit rien sur des photos réelles ; le calibrage réel attend le corpus
#86, puis les décisions enregistrées sur les bouteilles.

### Essai sur photos réelles (21/12/2026)

Essai exploratoire, hors protocole #86 (15 photos de Wikimedia Commons, 10
bouteilles françaises) : [rapport](mesures/scan-essai-moteurs-2026-12-21.md).
À retenir :

- Tesseract, moteur de production : 1 vin confirmé sur 10 en photo entière,
  2 sur 10 étiquette cadrée, aucun millésime lu sur étiquette cadrée ;
- même étiquette cadrée, même décision, texte lu par Apple Vision : 4 vins
  confirmés sur 10, 10 millésimes sur 10 ;
- aucun mauvais vin confirmé, quel que soit le moteur : la décision est
  prudente, c'est la lecture qui limite ;
- PP-OCR est depuis branché dans l'application, à activer par
  `OCR_ENGINE=ppocr` ([ci-dessus](#pp-ocr-ocr_engineppocr)) ; la lecture sur
  le téléphone et un modèle de vision auto-hébergé restent des pistes,
  décrites dans le rapport.

## Sécurité du scan : état

| Risque | Protection en place |
| --- | --- |
| Appels anonymes ou en rafale | `POST /api/ocr/scan` exige une session (`JwtAuthGuard`) ; limite de débit partagée par utilisateur (`limitShared('ocr/scan')`) |
| Fichier piégé ou démesuré | Type et poids contrôlés à l'envoi, un seul fichier ; image redécodée par sharp, 40 Mpx au plus, bornée à 3 000 px, réencodée en JPEG : seul ce réencodage atteint les moteurs |
| Fuite de données personnelles par la photo | Métadonnées retirées dès réception (EXIF dont GPS, XMP, IPTC, ICC) ; la photo est traitée en mémoire, jamais enregistrée ; seuls la décision, sa raison, le vin retenu, le moteur et le fait que la proposition a été corrigée sont gardés sur la bouteille |
| Envoi de la photo à un tiers | Aucun par défaut : Tesseract et PP-OCR tournent dans notre fonction. Ollama n'est appelé que s'il est explicitement configuré (`OLLAMA_SCAN_MODEL`, `OLLAMA_URL`) ; Open Food Facts ne reçoit qu'un code-barres, jamais l'image |
| Modèle OCR altéré chez l'hébergeur tiers | Empreinte SHA-256 contrôlée avant usage ([Intégrité des modèles](#intégrité-des-modèles)) ; modèles PP-OCR livrés par le paquet npm figé, empreinte contrôlée au chargement |
| Faux vin, donc faux prix, présenté comme sûr | Décision confirmer / corriger / s'abstenir ; rien n'est enregistré sans validation dans le formulaire ; photo peu lisible : abstention plutôt qu'un nom inventé |

Reste ouvert : la qualité de lecture sur photos réelles (essai ci-dessus),
la lecture des « ñ » et des accents par PP-OCR, et la mesure de référence
sur le corpus #86.
