# Scan d'étiquette

Le scan lit une photo de bouteille (étiquette, contre-étiquette, code-barres)
et propose une fiche à vérifier avant l'ajout en cave. Code : `backend/src/ocr/`.

## Chaîne de traitement

1. **Normalisation dès réception** (`scan-image.ts`) : orientation EXIF
   appliquée aux pixels, image bornée à 3 000 px, réencodée en JPEG **sans
   aucune métadonnée** (EXIF dont GPS, XMP, IPTC, profil ICC). Seule cette
   image normalisée est transmise à l'OCR, au lecteur de code-barres et à
   Ollama. Un fichier illisible est refusé (400).
2. **Code-barres** (`barcode.ts`) : EAN-13, EAN-8, UPC, jusqu'à 12 variantes
   (rotations × tailles). Les avertissements « aucun code trouvé » de
   `@zxing/library` 0.23 sont écartés autour du seul décodage (#224) ; les
   autres journaux passent.
3. **Lecture du texte** : un modèle Ollama s'il est explicitement configuré,
   sinon (ou en cas d'échec) Tesseract. Le champ `scanData.engine` indique le
   moteur (`tesseract` ou `ollama:<modèle>`), `null` si aucun n'a pu lire.
4. **Analyse de l'étiquette** (`label-parsing.ts`, `spanish-vocabulary.ts`) :
   producteur, appellation et niveau d'origine, millésime, mention de
   vieillissement, contenance.
5. **Cote** : ventes comparables conclues uniquement (voir
   [valorisation](valuation.md)), ajustée au format lu.

## Moteurs de lecture

| Variable | Rôle |
| --- | --- |
| `OCR_LANGS` | Langues Tesseract, défaut `spa+fra+eng`. Valeur invalide : défaut. |
| `TESSDATA_PATH` | Dossier ou URL des modèles `.traineddata` : choix explicite de la source. |
| `OLLAMA_SCAN_MODEL` / `OLLAMA_MODEL` | Modèle Ollama du scan. **Sans l'une de ces variables, aucun appel Ollama.** Il n'y a plus de modèle par défaut (`kimi-k2.5:cloud`, retiré le 31/07/2026). |
| `OLLAMA_URL` | Adresse Ollama ; obligatoire sur Vercel pour utiliser Ollama. |

Modèles Tesseract : voir [fichiers versionnés](repository.md#modèles-ocr).
En production (`NODE_ENV=production` ou Vercel), sans `TESSDATA_PATH` ni
modèles locaux, **aucun téléchargement silencieux au démarrage à froid** :
Tesseract est déclaré indisponible (journal d'erreur explicite), le scan
revient sans texte et la fiche reste à saisir.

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
  « since »…) sont écartées. Une mention de vieillissement sans millésime
  lisible laisse le millésime **vide, jamais NV** (`vintageRequired`, RD
  1363/2011 art. 23 cité par #208) : aucune cote n'est calculée tant qu'il
  n'est pas saisi, et « NV » est refusé dans le formulaire.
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
