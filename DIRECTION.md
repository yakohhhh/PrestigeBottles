# Direction

Référence de la refonte front (site, espace client, application mobile). Courte : c'est elle qui
garde cohérents les écrans écrits séparément.

## Concept

Prestige Bottles répond à une question : **« Combien vaut votre cave ? »** L'objet qui porte la
marque est **une bouteille dans le noir d'une cave** : sans prix tant qu'on ne l'a pas éclairée,
lisible dès qu'on la scanne.

## Signature (landing)

- Premier écran : la vidéo du vin qui coule (conservée telle quelle), titre ancré en bas.
- Deuxième écran, épinglé : une bouteille en WebGL (three.js, géométrie et étiquette dessinées en
  code). Le pointeur est une lampe qui l'éclaire. Le défilement la fait passer par trois états :
  **problème** (étiquette muette, pénombre), **solution** (un faisceau la balaie et réécrit
  l'étiquette, la fourchette de prix s'affiche), **preuve** (elle tourne, les ventes comparables
  s'alignent à côté).
- Sans WebGL : silhouette SVG. Mouvement réduit : pas d'épinglage, les trois états se lisent à la
  suite, la vidéo n'est pas chargée.

## Palette

| Rôle | Valeur | Jeton |
| --- | --- | --- |
| Cave : hero, récit, barre latérale | `#100c0b` | `night` |
| Panneaux sombres chauds, clôture | `#2b0e13` | `oxblood` |
| Page claire | `#f4efe6` | `paper` (`background`) |
| Cartes, feuilles | `#fbf8f2` | `paper-hi` (`card`) |
| Puits, bandes alternées | `#eae2d3` | `paper-deep` (`muted`) |
| Texte | `#17120f` | `ink` (`foreground`, alias `charcoal`) |
| Texte secondaire | `#6b6257` | `slate` (`muted-foreground`) |
| Filets | `#e0d8c8` | `line` (`border`, alias `surface-border`) |
| **Accent unique** : actions, actif, focus | `#7a1e2c` | `wine` |
| Filets et texte sur fond sombre seulement | `#c2a056` | `gold` (`gold-ink` `#7a5f1e` sur papier) |

États : vendre `#a8323f`, stable `#8c8478`, attention `#b9803a`, favorable `#2f6b4a`. Jamais de
`bg-white`, de gris Tailwind (`gray-*`, `neutral-*`, `stone-*`) ni de vert/rouge/ambre bruts : une
pastille d'état est sa couleur sur une teinte à 10 % d'elle-même (`bg-status-good/10
text-status-good`).

## Typographie : trois voix

- **Fraunces** (`font-display`, classes `.display` et `.figure`) : titres de page, de section, et
  **un** chiffre clé par écran. Graisse 400, interlettrage serré, deuxième ligne en italique.
- **Geist** (`font-sans`) : toute l'interface. Titres de carte 15 px / 600, corps 14 px.
- **Geist Mono** (classe `.label`) : étiquettes en capitales, en-têtes de tableau, dates,
  identifiants, unités. 11 px, interlettrage 0.12em.
- Tous les nombres : `tabular-nums`, alignés à droite dans les colonnes.

## Forme

- Filets 1 px plutôt que des ombres. Rayons : 6 px (boutons, champs, cartes), pilule pour les
  pastilles. Aucune ombre décorative ; une seule ombre portée pour les couches flottantes.
- Boutons : principal = `ink` sur papier (survol `wine`) ; l'action de marque = `wine` ; secondaire
  = filet. Hauteur 40 px.
- Carte : `bg-card border border-line rounded-md`, en-tête = titre + sous-titre `.label` + contrôle
  à droite.
- Densité avec hiérarchie : moins de phrases, plus de chiffres ; les explications passent en
  infobulle ou en note `.label`.

## Easing

- `out` `cubic-bezier(0.16, 1, 0.3, 1)` : arrivées (0.7–1.1 s) et survols (0.35 s).
- `inOut` `cubic-bezier(0.76, 0, 0.24, 1)` : volets, menus.
- Linéaire : tout ce que le défilement pilote.

## Récit de défilement (landing, ≤ 10 écrans)

| # | Section | À l'écran | Passage à la suivante |
| --- | --- | --- | --- |
| 1 | Hero | Vidéo, « Combien vaut votre cave ? », une action | La cave (noir) monte par-dessus la vidéo |
| 2 | Récit épinglé | Bouteille 3D : problème → solution → preuve | Une feuille papier recouvre la cave |
| 3 | Méthode | Trois gestes : scanner, estimer, transmettre | — |
| 4 | Rapport | Le document, présenté comme une pièce | Il se redresse et se dévoile au défilement |
| 5 | Tarifs | Quatre offres, bascule mensuel / annuel | — |
| 6 | FAQ | Six questions | — |
| 7 | Clôture + pied | Dernière action ; le nom de la marque monte du bas | — |

## Règles de texte

- Peu de mots. Une idée par écran, des phrases de moins de douze mots.
- **Aucun chiffre ni avis inventé.** Les valeurs de démonstration portent la mention « Exemple
  illustratif ». Pas de témoignages tant qu'il n'y en a pas de réels.
- Promesses exactes : estimation fondée sur des ventes conclues, fourchette + score de confiance +
  score de liquidité, rapport horodaté et sourcé. Sans trois ventes comparables : « données
  insuffisantes ».
- Français accentué partout.
