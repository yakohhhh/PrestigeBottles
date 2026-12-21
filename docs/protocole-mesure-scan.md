# Protocole de mesure de la reconnaissance d'étiquettes

Ticket #86 (action 5 du mentor, séance 03). On mesure avant d'améliorer.
#208 (OCR espagnol) et #209 (décision confirmer / corriger / s'abstenir) sont
arrivés ensemble sur `main` par #225 (014aae74) : la mesure « avant » se fait
donc sur un build de ac761fbb (parent de #225), la mesure « après » sur
`main`, avec le même outil et la même vérité (§6). Le seul essai réel à ce
jour (une Gran Reserva 904, une contre-étiquette de Saint-Joseph dans
`label-parsing.spec.ts`) est une anecdote : n = 1, il ne permet aucune
conclusion sur le taux de reconnaissance.

Tout est prêt pour que l'équipe n'ait qu'à **photographier, remplir le CSV et
lancer `npm run eval:scan`**.

| Élément | Emplacement |
| --- | --- |
| Modèle de vérité de référence | `docs/templates/corpus-scan.csv` |
| Corpus (hors git, sauf la vérité) | `corpus-scan/verite.csv`, `corpus-scan/images/` |
| Outil de mesure | `scripts/mesure-scan.mjs` (`npm run eval:scan`) |
| Build mesuré | `backend/dist` (recompilé si besoin) ou un autre build (`--backend-dist`) |
| Calcul des indicateurs (fonctions pures, testées) | `scripts/mesure-scan/metriques.mjs` |
| Rapports publiés | `docs/mesures/scan-<nom>.md` et `.json` |

## 1. Corpus

### Composition

- **60 bouteilles physiques**, dont **au moins 30 espagnoles** et parmi elles
  **au moins 15 présentes dans le référentiel** (`backend/src/market-data/referentiel.data.ts`).
- Les 30 autres : vins français du référentiel (contrôle de non-régression) et
  quelques vins **absents du référentiel** (le bon comportement est alors de
  ne rien confirmer).
- Variété voulue : Rioja, Ribera del Duero, Priorat, Cava, Jerez, petites DO ;
  millésimés et non millésimés ; étiquettes calligraphiées, minimalistes,
  chargées ; formats 75 cl et magnum si disponibles.
- La liste des 60 bouteilles est **figée avant la séance photo** (pas de choix
  a posteriori des bouteilles « qui marchent »).

### Trois conditions par bouteille

| `condition` | Prise de vue |
| --- | --- |
| `nette` | Lumière du jour diffuse, de face, étiquette nette occupant au moins 60 % du cadre. |
| `faible_lumiere` | Intérieur sombre ou cave, sans flash, de face. |
| `angle_reflet` | Biais de 30 à 45°, reflet d'une lampe ou d'une vitrine visible sur l'étiquette. |

Pour chaque condition : l'étiquette (`face = etiquette`) et, si elle existe,
la contre-étiquette (`face = contre_etiquette`, code-barres dans le cadre).
Soit 180 photos d'étiquette au minimum, jusqu'à 360 avec les contre-étiquettes.

### Comment photographier

- Chez les partenaires de Barcelone (#215), sur les bouteilles elles-mêmes.
  **Aucune image reprise d'un site tiers** (droits, et photos de catalogue
  trop propres pour être représentatives).
- Smartphone courant, appareil photo natif, résolution par défaut, JPEG ;
  pas de zoom numérique, pas de retouche, pas de recadrage, pas de mode
  « document ». Une photo par (bouteille, condition, face), la première prise
  (pas de tri des meilleures).
- Nommage : `<bouteille_id>-<condition>-<face>.jpg`, par exemple
  `es-rioja-07-faible_lumiere-contre_etiquette.jpg`.
- Le modèle de téléphone et le photographe sont notés dans le carnet de la
  séance, jamais dans l'image.

### Consentement et données personnelles

- Accord écrit du partenaire pour photographier ses bouteilles et ses locaux
  (usage : mesure interne, pas de publication des images).
- Aucune personne, aucun visage, aucun écran, ticket, adresse ou document
  dans le cadre ; recadrer la prise de vue plutôt que l'image.
- **EXIF retiré** (date, appareil, position GPS) avant tout passage :
  `npm run eval:scan` refuse toute image qui en contient et
  `npm run eval:scan -- --retirer-exif` les réécrit sans métadonnées
  (orientation appliquée au préalable).
- Images **hors git** (`corpus-scan/*` est ignoré), partagées dans un espace
  privé de l'équipe, supprimées à la fin du projet.

## 2. Vérité de référence

Copier `docs/templates/corpus-scan.csv` vers `corpus-scan/verite.csv` et
saisir **une ligne par photo**. Les deux lignes du modèle ont
`exemple = oui` : elles sont ignorées par la mesure, les supprimer ou les
laisser.

| Colonne | Contenu |
| --- | --- |
| `photo_id` | Identifiant unique de la photo. |
| `fichier` | Nom du fichier dans `corpus-scan/images/` (JPEG ou PNG). |
| `bouteille_id` | Identifiant de la bouteille, commun à ses photos. |
| `condition` | `nette`, `faible_lumiere` ou `angle_reflet`. |
| `face` | `etiquette` ou `contre_etiquette`. |
| `vin_id` | Slug du nom du vin dans le référentiel (même règle que `public.slugify` : « Vega Sicilia Único » → `vega-sicilia-unico`). Pour un vin hors référentiel, le slug de son nom. |
| `producteur`, `cuvee` | Tels qu'écrits dans le référentiel (sinon tels que sur l'étiquette). |
| `millesime` | Année sur 4 chiffres, ou `NV`. |
| `appellation` | Nom de l'appellation du référentiel (`Rioja`, `Ribera del Duero`), vide s'il n'y en a pas. |
| `pays` | Code ISO (`ES`, `FR`…). |
| `format_cl` | Contenance en centilitres (`75`, `150`, `37,5`). |
| `code_barres` | Chiffres du code-barres **s'il est visible sur cette photo**, vide sinon. |
| `sha256` | Empreinte de l'image une fois l'EXIF retiré (`shasum -a 256 corpus-scan/images/*`). |
| `prix_reference_eur` | Facultatif : prix de référence de la bouteille à la date de la mesure. |
| `saisi_le` | Date de saisie de la ligne (`AAAA-MM-JJ`). |
| `exemple` | `non` (ou vide) ; `oui` pour une ligne d'illustration. |

Règles :

- La vérité est **saisie et datée avant tout passage** de l'outil, par une
  personne et relue par une autre, à partir de la bouteille (pas de la
  photo : une étiquette illisible sur la photo reste vraie dans le CSV).
- L'empreinte `sha256` fige l'image : la mesure s'arrête si une image a
  changé depuis la saisie.
- `corpus-scan/verite.csv` ne contient aucune donnée personnelle : il est
  versionnable et doit être commité **avant** la ligne de base. Il tient
  lieu du manifeste proposé dans le ticket (empreintes et vérité datée).

## 3. Exécution

```bash
npm run eval:scan                                      # rapport docs/mesures/scan-derniere-mesure.*
npm run eval:scan -- --nom apres-225                   # nom du rapport
npm run eval:scan -- --nom apres-225 --comparer docs/mesures/scan-avant-225.json
npm run eval:scan -- --nom avant-225 --backend-dist ../pb-avant-225/backend/dist   # autre build (§6)
npm run eval:scan -- --seuils 85,60                    # seuils de confiance du repli (version sans décision)
npm run eval:scan -- --retirer-exif                    # nettoie les images ; sans empreinte, affiche les SHA-256 à recopier et s'arrête
```

L'outil appelle `OcrService.scanLabel`, le point d'entrée réel de
l'application (compilé dans `backend/dist`, recompilé si les sources sont
plus récentes ; ou le build désigné par `--backend-dist`, jamais recompilé),
**sans réseau** :

- moteur `tesseract` par défaut : Ollama coupé (mode serverless existant,
  `VERCEL=1`), passes Tesseract de l'application inchangées, dans les langues
  de la version mesurée : `ocrLangs()` (`OCR_LANGS`, défaut `spa+fra+eng`)
  depuis #208, `eng+fra` avant. Les modèles de ces langues
  (`<langue>.traineddata` ou `.traineddata.gz`, non vides) doivent être dans
  `TESSDATA_PATH` (dossier local) ou dans `backend/` (préchargement décrit
  dans [repository.md](repository.md#modèles-ocr)). Sinon la mesure s'arrête
  (code 1) **avant** tout passage : en mode production, l'application ne
  télécharge rien et s'abstiendrait sur toutes les photos, ce qui donnerait
  un rapport à 100 % d'abstention. Le script fixe ensuite `TESSDATA_PATH` sur
  ce dossier, pour toutes les versions mesurées ;
- code-barres décodé sur l'image, cherché dans l'index local en mémoire
  (référentiel) : aucune base (`PB_DISABLE_DATABASE=1`, vérifié au démarrage,
  même si des clés Supabase sont dans l'environnement) et aucune recherche
  Open Food Facts (`OCR_BARCODE_LOOKUP=0`) ;
- cote calculée sans source de ventes (aucune base, aucun appel).

`--moteur ollama` mesure le moteur Ollama avec une instance locale
(`OLLAMA_URL` obligatoire) ; ses résultats ne sont pas déterministes et sont
rapportés séparément.

Sorties : `docs/mesures/scan-<nom>.md` et `.json` (déterministes : deux
passages sur le même corpus donnent le même fichier) et
`scan-<nom>-durees.json` (durées p50 / p95 par photo, variables d'une machine
à l'autre). Un corpus vide ou sans image produit un message explicite et un
code de sortie 0. Le rapport dit quelle décision a été mesurée (§4) et quel
build.

## 4. Indicateurs

Chaque taux est publié avec son effectif (`k/n`) et son **intervalle de
confiance à 95 % (Wilson)**, globalement puis **par condition, par pays et par
face**.

| Indicateur | Définition |
| --- | --- |
| Identification vin + millésime | **Indicateur principal.** Le vin désigné est le `vin_id` attendu et le millésime est exact (`NV` : aucun millésime lu). |
| Exactitude par champ | `vin`, `producteur`, `cuvee`, `millesime`, `appellation`, `code_barres` : égalité exacte après normalisation (casse, accents, ponctuation). `format` : contenance lue (`scanData.format.volumeMl` / 10) égale à `format_cl` ; un format non lu compte faux (l'application suppose alors 75 cl et le signale) ; « n/a » pour une version qui n'extrait pas le format (antérieure à #225) ou une ligne sans `format_cl`. |
| Décision | **Celle de l'application** (`scanData.decision.outcome`, #209) : `confirmer`, `corriger` (proposé, à valider ou à choisir), `s'abstenir` (comptée en abstention : saisie manuelle), avec sa règle (`decision.code`). Repli pour une version antérieure à #225, sans `scanData.decision` : confirmer si la confiance atteint le seuil haut, corriger entre les seuils, abstention sous le seuil bas (`--seuils`, défaut 80 / 50). Le rapport dit laquelle des deux a été mesurée. |
| Taux d'abstention | Part des photos en abstention, échecs du pipeline compris. |
| Erreurs graves | Part des photos que l'application **confirme** avec un mauvais vin ou un millésime lu faux : c'est l'erreur qui coûte (un faux vin ou un faux millésime, donc un faux prix, présenté comme sûr). Un millésime non lu n'en est pas une : l'application le demande avant toute cote. Indicateur distinct de l'objectif des seuils de décision (ligne suivante). |
| Mauvais vin confirmé | Parmi les seules photos confirmées, part dont le vin désigné n'est pas le bon (vin hors référentiel compris). C'est l'objectif de `DECISION_THRESHOLDS` : **≤ 2 % de mauvais vins parmi les « confirmer »** ([scan.md](scan.md)). Un millésime lu faux n'y entre pas : la décision ne lit pas le millésime (il vient de `detectVintage`), il reste compté dans les erreurs graves. |
| Justesse des confirmés | Part des confirmations avec vin et millésime exacts. |
| Bon vin proposé | Parmi les photos « corriger » d'un vin du référentiel : le bon vin est désigné ou figure parmi les cuvées proposées. |
| Décodage code-barres | Sur les photos où un code est visible : code lu exact. Aussi publiés : code lu faux, code lu alors qu'aucun n'est attendu. |
| Erreur de prix | Écart relatif médian entre la cote affichée et `prix_reference_eur`, quand les deux existent. Hors ligne, la cote reste « données insuffisantes » : l'indicateur est « n/a » et le risque prix se lit dans les erreurs graves. |
| Durées | p50 / p95 par photo, dans le fichier `-durees.json`. |

Vin désigné : depuis #225, l'application renvoie l'identifiant du vin,
`scanData.wineId` (slug du référentiel, cuvée confirmée), et les cuvées
proposées, `scanData.candidates`. La mesure prend `wineId`, sinon la cuvée
unique proposée ; plusieurs cuvées proposées ne désignent aucun vin
(l'utilisateur choisit), mais comptent dans « bon vin proposé » si la bonne y
figure. Repli pour une version antérieure à #225, qui ne renvoie que le nom
affiché (`detectedDomain`, ou le nom du produit lu par code-barres) : la
mesure le rapproche d'un nom ou alias du référentiel **à l'identique après
normalisation** ; un nom de producteur ne désigne un vin que si ce
producteur n'en a qu'un. Aucun rapprochement approché : la mesure n'est pas
plus indulgente que l'application.

Gestion des échecs :

| Cas | Traitement |
| --- | --- |
| Exception du pipeline | Comptée en abstention (jamais en réussite), listée dans le rapport. |
| Image absente ou format non mesuré | Photo écartée, listée dans le rapport. |
| Image avec EXIF | Mesure arrêtée (sauf `--retirer-exif`). |
| Empreinte différente de la vérité | Mesure arrêtée. |
| Ligne de vérité invalide | Mesure arrêtée, ligne et motif affichés. |
| Modèle Tesseract absent ou vide | Mesure arrêtée avant tout passage (code 1), aucun rapport. |
| Modèle Tesseract présent mais corrompu | Dossier local (cas de la mesure) : **signalé, non bloquant**. Un modèle spa, fra ou eng dont l'empreinte diffère du modèle officiel 4.0.0 donne un avertissement (`tessdata-integrity.ts`), puis Tesseract signale « Failed loading language » et continue avec les autres langues. Les langues demandées sont consignées dans le rapport (`langues`) ; relire la console du passage. Depuis une URL, le modèle est refusé et l'OCR indisponible. |
| `OCR_LANGS` différent des langues de l'application | Avertissement ; langues consignées dans le rapport et dans le tableau avant / après. |
| OCR indisponible pendant le passage (`scanData.engine` nul, règle `ocr-indisponible`), ou aucun texte ni code-barres lu sur toutes les photos | Mesure arrêtée (code 1), aucun rapport. |
| Base de données encore configurée malgré `PB_DISABLE_DATABASE=1` | Mesure arrêtée (code 1). |

## 5. Calibration des seuils de décision

Depuis #209 (fusionné par #225), l'application décide elle-même :
`identifyWine` (`backend/src/ocr/scan-decision.ts`) applique des règles dont
les seuils sont `DECISION_THRESHOLDS` : un libellé « fort » suffit à
confirmer s'il a au moins 2 mots et 8 lettres, 8 cuvées proposées au plus ;
un texte d'au moins 8 mots dont moins de 38 % des caractères forment des
mots lisibles est une photo peu lisible (abstention) ;
version `synthetique-2026-12-21`, calibrée sur un corpus synthétique
([scan.md](scan.md), objectif ≤ 2 % de mauvais vins parmi les
« confirmer »). Le seuil de lisibilité a été réglé sur un essai
exploratoire de 15 photos réelles hors corpus
([rapport](mesures/scan-essai-moteurs-2026-12-21.md)) : à revérifier sur
le corpus. Ces seuils portent sur le texte lu, **pas sur la
confiance** : `calculateConfidence` est un repère d'affichage dérivé de la
décision (0 pour s'abstenir, de 30 à 98 sinon). Fixer des seuils sur la
confiance ne recalibrerait rien. La mesure ne recalcule donc pas la
décision. Elle permet :

1. Le corpus est coupé **par bouteille** (jamais par photo : les trois
   conditions d'une bouteille restent ensemble) : une bouteille sur deux dans
   l'ordre des identifiants sert à calibrer, l'autre à mesurer.
2. Sur la moitié de calibrage, de voir **quelle règle se trompe** : pour
   chaque règle (`decision.code` : `cuvee-exacte`, `code-barres-local`,
   `nom-court`, `producteur-multi-cuvees`, `lecture-approchee`…), les
   mauvais vins confirmés et le bon vin proposé. Exemple : des confirmations
   `cuvee-exacte` d'un mauvais vin sur photo réelle disent qu'un libellé de
   2 mots et 8 lettres est trop court pour confirmer. Le réglage se fait dans
   le code (`DECISION_THRESHOLDS` ou la règle), avec une nouvelle `version`.
   Un millésime lu faux n'est imputé à aucune règle : il se corrige dans la
   lecture du millésime (`detectVintage`), pas dans ces seuils.
3. Sur la moitié test, de vérifier l'**objectif ≤ 2 % de mauvais vins
   parmi les « confirmer »** (celui de [scan.md](scan.md) ; millésime
   exclu), publié avec son intervalle à 95 % et un verdict : tenu (borne
   haute ≤ 2 %), non contredit (taux ≤ 2 %, borne haute au-dessus : effectif
   trop petit pour le démontrer), dépassé. Les erreurs graves de la moitié
   test (mauvais vin ou millésime lu faux) sont publiées à côté, hors
   objectif.
4. Les seuils sont **versionnés avant** chaque mesure (la version est dans
   le rapport, `decision.thresholdsVersion`). Un réglage décidé sur la
   moitié de calibrage est vérifié par une nouvelle mesure, sans
   réajustement sur la moitié test. Un éventuel recours à la vision par
   image (Ollama) se déclencherait sur une règle fixée de la même façon, à
   l'avance.

La mesure ne rejoue pas d'autres valeurs de `DECISION_THRESHOLDS` : elle
mesure la version compilée.

Repli pour une version antérieure à #225 (mesure « avant », §6) : cette
version ne décidait rien ; la confiance y était un score additif (20 à 98).
La décision est approchée par deux seuils de confiance (provisoires :
confirmer ≥ 80, corriger ≥ 50, `--seuils`) et la calibration d'origine reste
calculée pour cette version seulement, avec son propre critère (ce n'est pas
l'objectif de `DECISION_THRESHOLDS`) : `confirmer` est le plus bas seuil tel
que les photos retenues ont **au plus 2 % d'erreurs graves** (au moins 5
photos retenues), `corriger` le plus bas seuil tel que la proposition entre
les deux seuils désigne le bon vin au moins une fois sur deux ; sans seuil
satisfaisant, rien n'est confirmé d'office (seuil 101). Le rapport donne la
courbe seuil → couverture → taux faux.

Ordre de grandeur : avec environ 90 photos confirmées et aucun mauvais vin,
la borne haute de l'intervalle à 95 % reste vers 4 % ; le corpus ne peut
donc pas démontrer un taux de mauvais vins confirmés inférieur à 2 %,
seulement ne pas le contredire.

## 6. Rapport et comparaison avant / après

#208 et #209 sont arrivés ensemble sur `main` par #225 (014aae74) : il n'y a
plus de `main` antérieur à #208 à mesurer, et pas d'état intermédiaire
« après #208, avant #209 ». La comparaison oppose deux builds, mesurés par le
même outil (celui de `main` : vérité, indicateurs et rapport identiques) ;
seul le backend change :

- **avant** : ac761fbb, parent de #225 (OCR `eng+fra`, analyse précédente,
  aucune décision : repli par seuils de confiance) ;
- **après** : `main` (OCR `spa+fra+eng`, décision #209).

```bash
# 1. Build « avant », dans un arbre séparé (hors de ce dépôt de travail)
git worktree add ../pb-avant-225 ac761fbb
(cd ../pb-avant-225 && npm ci && npm run build:backend)

# 2. Mesure « avant » : outil et vérité de main, backend de ac761fbb
npm run eval:scan -- --nom avant-225 --backend-dist ../pb-avant-225/backend/dist

# 3. Mesure « après » sur main, comparée à « avant »
npm run eval:scan -- --nom apres-225 --comparer docs/mesures/scan-avant-225.json

# 4. Nettoyage
git worktree remove ../pb-avant-225
```

Modèles : la version « avant » lit `eng` et `fra`, la version « après » `spa`,
`fra` et `eng` ; précharger les trois une fois
([repository.md](repository.md#modèles-ocr)). Le script fixe `TESSDATA_PATH`
sur le même dossier et s'y place pour les deux builds (la version « avant »
lit aussi le cache du répertoire courant).

Commit de `docs/mesures/scan-avant-225.{md,json}` et
`scan-apres-225.{md,json}` avec les deux SHA mesurés (ac761fbb et celui de
`main`) dans le message. Les mesures suivantes (réglage de
`DECISION_THRESHOLDS`, nouvelle version) reprennent le même corpus et la
même vérité, avec `--comparer docs/mesures/scan-apres-225.json`.

La décision « avant » n'est qu'une approximation par seuils de confiance (le
rapport le signale) : identification, exactitude par champ et décodage du
code-barres se comparent directement ; abstention, erreurs graves et
mauvais vins confirmés comparent la décision réelle de `main` à cette
approximation. Le rapport donne les seuils de repli de chaque côté.

Le rapport contient : indicateurs globaux, découpages par condition, pays et
face, calibration, **les 10 pires erreurs** (confirmées à tort d'abord) et,
avec `--comparer`, le tableau :

| Indicateur | Avant | Après | Écart |
| --- | --- | --- | --- |
| Identification vin + millésime | … | … | … pts |
| Exactitude par champ | … | … | … pts |
| Abstention | … | … | … pts |
| Erreurs graves (confirmé à tort) | … | … | … pts |
| Mauvais vin confirmé (parmi les confirmés) | … | … | … pts |
| Bon vin proposé (corriger) | … | … | … pts |
| Décodage code-barres | … | … | … pts |

Un écart n'est retenu comme une amélioration que si les intervalles de
confiance ne se recouvrent pas, ou s'il est confirmé condition par condition.

## 7. Limites

- **Petits effectifs** : sur 180 photos, un taux de 50 % est connu à ±7 points
  près ; par condition (60 photos), à ±13 points. Aucun chiffre ne se
  généralise au-delà du corpus mesuré, a fortiori pas un essai isolé.
- **Biais de sélection** : bouteilles de partenaires, un ou deux téléphones,
  un ou deux photographes ; ce ne sont pas les caves des utilisateurs.
- **Vérité saisie à la main** : relecture croisée, mais des erreurs restent
  possibles ; une erreur de vérité découverte se corrige par un commit daté,
  et les mesures déjà publiées sont rejouées.
- **Rapprochement du vin (repli « avant »)** : la règle exacte décrite au
  §4 sous-estime un pipeline qui lirait un nom légèrement différent du
  référentiel ; c'est voulu (l'utilisateur voit ce nom-là). « Après », le vin
  est l'identifiant renvoyé par l'application, sans tolérance ajoutée.
- **Décision « avant »** approchée par des seuils de confiance : ce n'est
  pas une décision que l'application rendait.
- **Seuils de décision** : la mesure vérifie une version de
  `DECISION_THRESHOLDS`, elle n'en explore pas d'autres automatiquement.
- **Prix** non mesuré hors ligne (cote vide sans ventes) ; **format** mesuré
  depuis #225 seulement (« n/a » pour la mesure « avant »).
- **Ollama** non mesuré par défaut (réseau, non déterministe) ; sa mesure
  éventuelle est publiée à part.
- Les images restant hors git, la reproduction exige l'accès au dossier
  partagé ; les empreintes `sha256` garantissent qu'il s'agit des mêmes.
