# Protocole de mesure de la reconnaissance d'étiquettes

Ticket #86 (action 5 du mentor, séance 03). On mesure avant d'améliorer :
la ligne de base est prise sur `main`, puis la même mesure est rejouée après
#208 et #209. Le seul essai réel à ce jour (une Gran Reserva 904, une
contre-étiquette de Saint-Joseph dans `label-parsing.spec.ts`) est une
anecdote : n = 1, il ne permet aucune conclusion sur le taux de
reconnaissance.

Tout est prêt pour que l'équipe n'ait qu'à **photographier, remplir le CSV et
lancer `npm run eval:scan`**.

| Élément | Emplacement |
| --- | --- |
| Modèle de vérité de référence | `docs/templates/corpus-scan.csv` |
| Corpus (hors git, sauf la vérité) | `corpus-scan/verite.csv`, `corpus-scan/images/` |
| Outil de mesure | `scripts/mesure-scan.mjs` (`npm run eval:scan`) |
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
| `format_cl` | Contenance en centilitres (`75`, `150`). |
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
npm run eval:scan -- --nom ligne-de-base               # nom du rapport
npm run eval:scan -- --nom apres-208 --comparer docs/mesures/scan-ligne-de-base.json
npm run eval:scan -- --seuils 85,60                    # seuils confirmer,corriger appliqués
npm run eval:scan -- --retirer-exif                    # nettoie les images ; sans empreinte, affiche les SHA-256 à recopier et s'arrête
```

L'outil appelle `OcrService.scanLabel`, le point d'entrée réel de
l'application (compilé dans `backend/dist`, recompilé si les sources sont
plus récentes), **sans réseau** :

- moteur `tesseract` par défaut : Ollama coupé (mode serverless existant),
  passes Tesseract de l'application inchangées (`eng+fra`) ; les modèles
  doivent être présents localement (préchargement décrit dans
  [repository.md](repository.md#modèles-ocr), ou `TESSDATA_PATH`) ;
- code-barres décodé sur l'image, sans recherche Open Food Facts
  (`OCR_BARCODE_LOOKUP=0`) ;
- cote calculée sans source de ventes (aucune base, aucun appel).

`--moteur ollama` mesure le moteur Ollama avec une instance locale
(`OLLAMA_URL` obligatoire) ; ses résultats ne sont pas déterministes et sont
rapportés séparément.

Sorties : `docs/mesures/scan-<nom>.md` et `.json` (déterministes : deux
passages sur le même corpus donnent le même fichier) et
`scan-<nom>-durees.json` (durées p50 / p95 par photo, variables d'une machine
à l'autre). Un corpus vide ou sans image produit un message explicite et un
code de sortie 0.

## 4. Indicateurs

Chaque taux est publié avec son effectif (`k/n`) et son **intervalle de
confiance à 95 % (Wilson)**, globalement puis **par condition, par pays et par
face**.

| Indicateur | Définition |
| --- | --- |
| Identification vin + millésime | **Indicateur principal.** Le vin rapproché est le `vin_id` attendu et le millésime est exact (`NV` : aucun millésime lu). |
| Exactitude par champ | `vin`, `producteur`, `cuvee`, `millesime`, `appellation`, `code_barres` : égalité exacte après normalisation (casse, accents, ponctuation). `format` : non extrait par le pipeline aujourd'hui, publié « n/a » et non compté faux. |
| Décision | `confirmer` (confiance ≥ seuil haut), `corriger` (entre les seuils : proposé à valider), `abstention` (sous le seuil bas : saisie manuelle). |
| Taux d'abstention | Part des photos en abstention, échecs du pipeline compris. |
| Erreurs graves | Part des photos **confirmées** alors que le vin ou le millésime est faux : c'est l'erreur qui coûte (un faux vin, donc un faux prix, présenté comme sûr). |
| Justesse des confirmés | Part des confirmations exactes. |
| Décodage code-barres | Sur les photos où un code est visible : code lu exact. Aussi publiés : code lu faux, code lu alors qu'aucun n'est attendu. |
| Erreur de prix | Écart relatif médian entre la cote affichée et `prix_reference_eur`, quand les deux existent. Hors ligne, la cote reste « données insuffisantes » : l'indicateur est « n/a » et le risque prix se lit dans les erreurs graves. |
| Durées | p50 / p95 par photo, dans le fichier `-durees.json`. |

Rapprochement du vin : le pipeline ne renvoie pas d'identifiant du
référentiel, seulement le nom affiché à l'utilisateur (`detectedDomain`, ou
le nom du produit lu par code-barres). La mesure le rapproche d'un nom ou
alias du référentiel **à l'identique après normalisation** ; un nom de
producteur ne désigne un vin que si ce producteur n'en a qu'un. Aucun
rapprochement approché : la mesure n'est pas plus indulgente que
l'application.

Gestion des échecs :

| Cas | Traitement |
| --- | --- |
| Exception du pipeline | Comptée en abstention (jamais en réussite), listée dans le rapport. |
| Image absente ou format non mesuré | Photo écartée, listée dans le rapport. |
| Image avec EXIF | Mesure arrêtée (sauf `--retirer-exif`). |
| Empreinte différente de la vérité | Mesure arrêtée. |
| Ligne de vérité invalide | Mesure arrêtée, ligne et motif affichés. |

## 5. Calibration des seuils de confiance

La confiance actuelle est un score additif (20 à 98, `calculateConfidence`) et
non une probabilité : les seuils se calibrent sur le corpus, pas au jugé.
Seuils provisoires tant que la calibration n'est pas faite : confirmer ≥ 80,
corriger ≥ 50.

1. Le corpus est coupé **par bouteille** (jamais par photo : les trois
   conditions d'une bouteille restent ensemble) : une bouteille sur deux dans
   l'ordre des identifiants sert à calibrer, l'autre à mesurer.
2. Sur la moitié de calibrage : `confirmer` est le plus bas seuil tel que les
   photos retenues ont **au plus 2 % de vin ou millésime faux** (au moins 5
   photos retenues) ; `corriger` le plus bas seuil tel que la proposition
   entre les deux seuils désigne le bon vin au moins une fois sur deux ;
   en dessous, abstention. Sans seuil satisfaisant, rien n'est confirmé
   d'office (seuil 101).
3. Les seuils obtenus sont appliqués à la moitié test : ce sont ces chiffres
   qui sont publiés. Le rapport donne aussi la courbe seuil → couverture →
   taux faux.
4. Les seuils sont **fixés et versionnés avant** les mesures après #208 et
   #209 (`--seuils`), sans réajustement sur la moitié test. Le recours à la
   vision par image (Ollama) ne se déclenche que sous un seuil fixé de la même
   façon, à l'avance.

Ordre de grandeur : avec environ 90 photos de calibrage et zéro erreur, la
borne haute de l'intervalle à 95 % reste vers 4 % ; le corpus ne peut donc
pas démontrer un taux d'erreurs graves inférieur à 2 %, seulement ne pas le
contredire.

## 6. Rapport et comparaison avant / après

1. Ligne de base sur `main` : `npm run eval:scan -- --nom ligne-de-base`,
   commit de `docs/mesures/scan-ligne-de-base.{md,json}` avec le SHA de `main`
   mesuré dans le message.
2. Après #208, puis après #209 : même corpus, même vérité, mêmes seuils,
   `--nom apres-208 --comparer docs/mesures/scan-ligne-de-base.json`.

Le rapport contient : indicateurs globaux, découpages par condition, pays et
face, calibration, **les 10 pires erreurs** (confirmées à tort d'abord) et,
avec `--comparer`, le tableau :

| Indicateur | Avant | Après | Écart |
| --- | --- | --- | --- |
| Identification vin + millésime | … | … | … pts |
| Exactitude par champ | … | … | … pts |
| Abstention | … | … | … pts |
| Erreurs graves (confirmé à tort) | … | … | … pts |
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
- **Rapprochement du vin** : la règle exacte décrite au §4 sous-estime un
  pipeline qui lirait un nom légèrement différent du référentiel ; c'est
  voulu (l'utilisateur voit ce nom-là).
- **Format et prix** non mesurés aujourd'hui (champ non extrait, cote hors
  ligne vide).
- **Ollama** non mesuré par défaut (réseau, non déterministe) ; sa mesure
  éventuelle est publiée à part.
- Les images restant hors git, la reproduction exige l'accès au dossier
  partagé ; les empreintes `sha256` garantissent qu'il s'agit des mêmes.
