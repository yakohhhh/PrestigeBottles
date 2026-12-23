# Données France : état et sources — 21 décembre 2026

Ce que la collecte couvre déjà en France, ce qu'on peut y ajouter, et ce
qu'il faut demander. Complète le [panorama général](panorama-api.md) ; les
règles restent les mêmes : pas de scraping hors des sources dont la fiche de
légalité est « autorisé » (`backend/src/market-data/legalite/fiches.data.ts`),
relue par une personne nommée.

Tous les chiffres « mesuré » viennent de `main` au 21/12/2026 (jeu
`faits-publics` version 2026-12-12) ou de requêtes faites ce jour-là sur les
sources ouvertes citées. Les lectures de conditions de la
[section 3](#3-maisons-de-ventes-françaises) ont été faites par un agent :
elles préparent le travail, elles ne valent pas fiche de légalité.

## À retenir

1. **La France est déjà couverte, mais en surface.** 263 ventes françaises
   au jeu, 93 des 111 vins français du référentiel ont au moins un prix.
   Mais seulement 31 cotes sur des vins français, presque toutes fondées
   sur des ventes à l'étranger.
2. **Aucune nouvelle source française ne peut être collectée sans accord
   écrit.** Les 19 maisons et plateformes lues le 21/12/2026 interdisent
   l'extraction ou l'usage commercial, ou n'ont pas pu être lues. Et
   Bonhams, notre première source française, refuse le collecteur (403)
   depuis le 12/12/2026.
3. **Le gain immédiat est chez nous.** Les collecteurs de Lyon et d'Avignon
   écartaient des grands crus mal rapprochés (« Château Mouton Rothschild
   Pauillac ») : correction proposée, jusqu'à 83 lignes françaises de plus
   (+58 % sur ces deux sources). Une dizaine de vins du Rhône et de
   Provence vendus régulièrement manquent au référentiel.
4. **Le volume viendra des demandes.** Sept demandes françaises attendent
   d'être envoyées ; dix maisons partagent la même clause, une seule lettre
   type suffit. C'est là que le contact français peut aider le plus.
5. **Données ouvertes** : le référentiel officiel des appellations (INAO,
   Licence Ouverte) est utilisable tout de suite ; aucune source ouverte ne
   donne de prix de bouteilles de collection.

## 1. Ce que nous avons déjà

La France est déjà le premier pays du jeu par les vins, et le troisième par
les ventes.

| Mesure | Valeur |
| --- | --- |
| Faits publics | 1 208 |
| Ventes conclues en France | 263 (22 %), dans 28 ventes distinctes, du 05/12/2023 au 07/11/2026 |
| Sources de ces ventes | Bonhams Cornette de Saint Cyr, Paris : 179 ; Hôtel des ventes d'Avignon : 48 ; Lyon Enchères : 34 ; Baghera/wines à Saint-Julien (relayé par un média) : 2 |
| Nature des prix | 181 frais acheteur inclus, 82 prix marteau avec le taux publié (24 à 27 %) |
| Vins vendus en France | 77 vins, 222 couples vin × millésime ; 230 lignes sur des vins français, 19 italiens, 14 espagnols |
| Vins français du référentiel | 111 sur 284 : Bourgogne 35, Bordeaux 33, Champagne 22, Rhône 12, Loire 4, Alsace 3, Languedoc 1, Provence 1 |
| Faits sur ces vins français | 967, dont seulement 230 (24 %) vendus en France ; le reste à Londres (241), Hong Kong (237), aux États-Unis (204), en Suisse (24), Norvège (22), Allemagne (9) |
| Vins français sans aucun fait | 18 (liste ci-dessous) |
| Appellations françaises du référentiel | 45 |

**Cotes.** Une cote demande 3 ventes distinctes d'un même vin × millésime
sur 36 mois. Le jeu en donne 44, dont 31 sur des vins français (14 vins :
les quatre premiers crus du Médoc, Petrus, quatre cuvées du Domaine de la
Romanée-Conti, Clos de Tart, Dom Pérignon et son rosé, Krug Grande Cuvée,
Salon). Ces 31 cotes reposent surtout sur des ventes étrangères : 40 aux
États-Unis, 36 à Hong Kong, 23 en France, 21 au Royaume-Uni, 5 ailleurs. Une
seule tiendrait avec les seules ventes françaises.

Autrement dit : un testeur français qui scanne un grand cru a de bonnes
chances de trouver des ventes (93 vins français sur 111 en ont), mais
rarement une cote, et presque jamais une cote fondée sur le marché français.

Les 18 vins français sans aucun fait : Le Petit Mouton, Lynch-Bages, Vieux
Château Certan, Raveneau Chablis Les Clos, Bollinger R.D., Billecart-Salmon
Clos Saint-Hilaire, Guigal Ex-Voto, Chapoutier Le Pavillon, Beaucastel
Hommage à Jacques Perrin, Clape Cornas, Château-Grillet, Dagueneau Silex,
Huet Cuvée Constance, Coulée de Serrant, Trimbach Clos Sainte Hune,
Zind-Humbrecht Rangen Clos Saint Urbain, Weinbach Schlossberg Sainte
Catherine, Château Simone rouge.

Côté produit, rien ne bloque un test en France : l'interface existe en
français, les prix sont en euros, et la France est déjà le marché de
référence des repères de prix de détail (`cote.ts`, drapeau `foreign` pour
un prix relevé hors de France).

## 2. La collecte automatique en France

La veille mensuelle (`.github/workflows/veille-bouteilles.yml`) lance trois
collecteurs qui lisent des ventes françaises. Relevé du 12/12/2026
(`donnees/collectes/2026-12/`) :

| Source | Fiche | Ventes de vins lues | Lots lus | Lignes retenues | Ce qui est écarté |
| --- | --- | --- | --- | --- | --- |
| Lyon Enchères | autorisé (relue le 27/11/2026) | 8 | 2 644 | 23 | 1 129 descriptions tronquées, 472 invendus ou sans résultat, **140 vins identifiés mais absents du référentiel** |
| Hôtel des ventes d'Avignon | autorisé (relue le 27/11/2026) | 6 | 2 338 | 87 | 837 invendus ou sans résultat, 522 lots mixtes, **670 vins identifiés mais absents du référentiel** |
| Bonhams (dont Paris) | autorisé (relue le 27/11/2026) | 0 | 0 | 0 | **HTTP 403** sur `robots.txt` et sur la page des résultats |

Deux constats :

1. **Bonhams ne répond plus au collecteur.** C'est la première source
   française du jeu (179 lignes sur 263). Le 12/12/2026, le site a refusé
   les deux requêtes de la veille (403). Nous ne contournons pas un refus :
   il faut soit écrire à Bonhams, soit relever les prochaines ventes à la
   main (#359). Tant que ce n'est pas réglé, les ventes parisiennes de Bonhams ne
   sont plus mises à jour.
2. **Le frein principal est le référentiel, pas la collecte.** À Lyon et à
   Avignon, les collecteurs lisent près de 5 000 lots et n'en gardent que
   110, parce qu'un lot n'entre que si son vin est au référentiel (111 vins
   français, tous des noms de premier rang). Les vins espagnols absents du
   référentiel sont notés pour être proposés (`hors-referentiel.json`) ;
   les vins français absents sont seulement comptés, puis oubliés.

### Relevé du 21/12/2026 : ce que les collecteurs écartent

Pour savoir quels vins sont ainsi perdus, les deux collecteurs autorisés
ont été relancés par le lanceur habituel (`collecter.mjs`, mêmes pages que
la veille, 168 requêtes, contrôle de la fiche et de `robots.txt`), avec un
compteur local des lots identifiés mais non rattachés. Rien n'en est
versionné : seuls des noms de vins et des comptes figurent ici.

1 019 lots vendus, avec millésime, étaient écartés comme « hors
référentiel » (Lyon 140, Avignon 879), dont 535 à 50 € ou plus la bouteille.
Avignon en compte plus que le 12/12 (879 contre 670) parce que des résultats
ont été publiés entre-temps : 341 lots sans résultat au lieu de 837, et 120
lignes retenues au lieu de 87.
Ils se répartissent en trois cas.

**a. Vins du référentiel mal rapprochés : 83 lots, corrigé par #358.** Le
rapprochement exact ne reconnaissait pas un nom suivi ou précédé de sa
propre appellation et de son classement, sans virgule : « Château Mouton
Rothschild Pauillac », « Saint-Emilion GCC Château Figeac », « Château
Margaux GCC ». La règle ajoutée (`rapprocherFr`) retire l'appellation
seulement si c'est celle du vin au référentiel ; le reste doit toujours
être exactement un nom ou un alias. Mesuré hors ligne sur les 1 019
libellés : 83 lots rattachés à 22 vins. Les 45 libellés distincts ont été
relus un par un, sans faux rapprochement (« Château Latour Martillac »,
« Alter Ego du château Palmer », « Les Hauts de Larivet Haut-Brion »
restent écartés).

| Vin | Lots retrouvés | Ventes |
| --- | --- | --- |
| Château Mouton Rothschild | 16 | 5 |
| Château Haut-Brion | 9 | 4 |
| Château Lafite Rothschild | 8 | 2 |
| Château Cos d'Estournel | 5 | 3 |
| Château Angélus, Château Cheval Blanc | 4 chacun | 3 |
| Petrus | 4 | 2 |
| Château Margaux | 4 | 1 |
| 14 autres vins (Latour, Palmer, Montrose, Léoville Barton, Figeac, Carruades de Lafite, Yquem…) | 29 | — |

Ces lignes entreront à la prochaine veille, par le circuit habituel (tri,
vérification signée, approbation d'un responsable des données). Le compte
est un plafond : une ligne sans taux de frais publié reste écartée.

**b. Vins du référentiel écrits autrement : alias à ajouter.**

| Vin du référentiel | Écrit dans les catalogues | Lots | Ventes | Prix médian |
| --- | --- | --- | --- | --- |
| Château Rayas Châteauneuf-du-Pape | « Château Rayas » (seul l'alias « Rayas » existe) | 11 | 3 | 600 € |
| Louis Roederer Cristal | « Cristal Roederer » | 6 | 3 | 200 € |
| Didier Dagueneau Pouilly-Fumé Silex | « Silex de Dagueneau » | 4 | 2 | 172 € |
| Domaine Jean-Louis Chave Hermitage | « Hermitage Jean-Louis Chave » | 4 | 2 | 180 € |
| Dom Pérignon | « Don Perignon » (faute du catalogue) | 3 | 1 | 170 € |

**c. Vins absents du référentiel, vendus régulièrement en France.**
Candidats à l'ajout, par nombre de ventes distinctes :

| Vin | Lots | Ventes | Millésimes | Prix médian |
| --- | --- | --- | --- | --- |
| Domaine du Vieux Télégraphe (Châteauneuf-du-Pape) | 35 | 5 | 14 | 65 € |
| Domaine de la Mordorée, La Reine des Bois | 17 | 5 | 9 | 50 € |
| Château des Tours et Domaine des Tours (Reynaud) | 56 | 4 | 12 | 80 € |
| Domaine de Trévallon | 11 | 4 | 10 | 100 € |
| Domaine Gangloff (Côte-Rôtie) | 35 | 3 | 9 | 130 € |
| Château de Fonsalette (Reynaud) | 11 | 3 | 8 | 220 € |
| Pignan (Reynaud) | 8 | 3 | 5 | 295 € |
| Clos des Papes | 3 | 3 | 3 | 77 € |

Ces deux maisons sont rhodaniennes : la liste dit ce qui se vend à Lyon et
à Avignon, pas dans toute la France.

Autre perte, non étudiée : à Lyon, 1 129 lots sont écartés pour une
description tronquée et 839 parce que la quantité n'est pas en tête de
description, soit les trois quarts des lots lus.

## 3. Maisons de ventes françaises

### Déjà au registre de légalité

| Maison | Décision | Motif | Prochaine étape |
| --- | --- | --- | --- |
| Lyon Enchères | autorisé | Seuls des prix adjugés sont repris | Collecteur en place |
| Hôtel des ventes d'Avignon | autorisé | Aucune restriction publiée | Collecteur en place |
| Bonhams (Paris) | autorisé | — | Collecteur en place, bloqué (403) depuis le 12/12/2026 |
| Millon | à demander | Conditions illisibles en direct (403) ; reproduction soumise à autorisation | Demande écrite à envoyer |
| Hôtel des Ventes Bordeaux Quinconces | à demander | Droit des producteurs de bases de données revendiqué, liens profonds interdits | Demande écrite à envoyer |
| Ader | à demander | Collecte automatisée et usage commercial soumis à autorisation écrite | Demande écrite à envoyer |
| Artcurial | à demander | Reproduction soumise à autorisation expresse | Demande écrite à envoyer |
| Osenat | à demander | Extraction soumise à autorisation écrite, usage commercial interdit | Demande écrite à envoyer |
| Tajan | à demander | Conditions illisibles (403) | Lire dans un navigateur, puis demander |
| Interencheres | à demander | Conditions illisibles (403) | Lire dans un navigateur, demander une licence |
| iDealwine | refusé | Conditions et réserve de fouille excluent un outil de valorisation | Accord demandé le 30/11/2026, sans réponse |
| Besch Cannes Auction | exclu | Pas une source de vin | — |

Les fiches « à demander » et « refusé » ont été relues par un agent seul
(provisoires jusqu'au 31/12/2026). Pour Dupont & Associés, un modèle de
demande existe ([demandes-acces.md](demandes-acces.md), modèle 1) mais
aucune fiche.

**Aucune demande n'a encore été envoyée à une maison française**, hors
iDealwine : le registre des demandes ne compte que les six envois du
30/11/2026, cinq espagnols ou internationaux et iDealwine. Sept demandes
françaises restent à envoyer (Millon, Bordeaux Quinconces, Ader, Artcurial,
Osenat, Interencheres / Drouot, Dupont & Associés) ; les modèles 1 (maison
régionale) et 8 (Artcurial) de [demandes-acces.md](demandes-acces.md)
servent de base.

### Maisons lues le 21/12/2026, pas encore au registre

Lecture faite par un agent (client générique, sans connexion, dix requêtes
au plus par site) : `robots.txt`, `/.well-known/tdmrep.json`, mentions
légales ou CGU, et une page de vente pour voir si les prix sont publics.
Aucun prix n'a été relevé. **Ces constats sont à relire par une personne
avant toute fiche.**

Dix de ces sites portent la même clause (article 7 de leurs CGU) ; la
plupart sont réalisés par Drouot, sur le même gabarit :

> « L'Utilisateur s'interdit de reproduire, représenter, extraire, ou
> utiliser de quelque manière que ce soit tout ou partie du Site ou de son
> Contenu et notamment les Catalogues sans avoir obtenu une autorisation
> préalable et écrite de l'Opérateur de Ventes […] Une utilisation des
> Contenus à des fins commerciales est strictement interdite. »

Aucun site ne publie de fichier `tdmrep.json`.

| Maison | Ventes de vin | Prix adjugés publics | Conditions lues | Suite |
| --- | --- | --- | --- | --- |
| Vasari Auction (Bordeaux) | 9 en 2026 | oui, prix marteau, frais 26 % | clause type | à demander |
| Alexandre Landre (Beaune) | 7 de juillet à décembre 2026 | oui, frais inclus (30 %) | clause type | à demander |
| Tessier & Sarrou (Paris) | 6 en 2026 | non affichés sur les pages lues | clause type | à demander |
| Briscadieu (Bordeaux) | 5 vacations en 2026 | oui, frais inclus (25 %) | clause type | à demander |
| Aguttes (Neuilly) | 4 à 5 par an | oui, frais inclus | clause type ; `robots.txt` : réserve de fouille (directive 2019/790, art. 4) et robots d'IA exclus, dont ceux d'Anthropic | à demander ; aucune relecture par agent |
| Rossini (Paris) | 4 en 2026 | oui, prix marteau, frais 30,6 % | clause type | à demander |
| De Baecque (Lyon, Paris) | 3 d'août à décembre 2026 | oui, prix marteau, frais 25 % | clause type | à demander |
| Varenne Enchères (ex-Lombrail-Teucquam) | 3 en 2026 | non affichés sur la page lue | clause type | à demander |
| Daguerre (Paris) | 2 ventes de cave en 2026, plus des ventes mixtes | oui, prix marteau, frais 30 % | CGU et mentions légales introuvables (404) | à lire, puis demander |
| Dupont & Associés (Morlaix) | 1 à 3 par an | oui (« Adjugé ») | « usage personnel et non commercial » ; reproduction interdite sans autorisation expresse | à demander (modèle 1) |
| Oger-Blanchet (Paris) | 1 en 2026 | non affichés sur les pages lues | clause type | à demander, faible priorité |
| Rouillac (Tours, Vendôme) | environ 1 par an | oui, prix marteau, frais 24 % | usage commercial exclu, liens profonds exclus | à demander, faible priorité |
| Sadde (Dijon) | non visible | renvoie vers Interencheres (403) | reproduction interdite sans autorisation écrite | à demander |
| Chativesle (Reims) | « vins et champagne » chaque mois, d'après sa page Drouot | non vérifié | site en maintenance, aucune condition lisible | à relire |
| Carvajal (Antibes) | aucune repérée en 2026 | — | clause type | à écarter |
| Christie's (Paris) | non lu | non vérifié | non lu (site inaccessible à l'outil) | à lire par une personne |
| Hôtel des Ventes de Monte-Carlo | non lu | non vérifié (403) | non lu (403) | à lire par une personne |
| Drouot et Gazette Drouot (plateforme) | — | résultats renvoyés vers la Gazette, dont `robots.txt` interdit les pages de résultats | CGU, art. 22 : « droits sui generis sur les bases de données », extraction interdite sans autorisation écrite | partenariat à demander |
| Hospices de Beaune (vente annuelle) | 1 par an, prix à la pièce et non à la bouteille | totaux et prix moyens dans le communiqué de presse ; prix par lot derrière connexion chez Sotheby's | reproduction interdite sans accord écrit ; Sotheby's interdit toute collecte automatisée | hors du calcul des cotes ; repère de millésime, sur accord |

Deux réserves sur cette lecture, à connaître :

- **Aguttes** exclut les robots d'IA dans son `robots.txt`. L'agent a lu
  cinq pages avec un client générique, admis par le groupe `*` du même
  fichier. Nous ne referons pas cette lecture par agent : la suite passe par
  une personne et par une demande écrite.
- **Dupont & Associés** affiche ses résultats par JavaScript. Pour voir
  s'ils étaient publics, l'agent a interrogé le point de données que la
  page charge elle-même et n'a gardé que des comptes (345 lots, 166 vendus
  pour la vente du 19/10/2026). Les mentions légales du site interdisent de
  « tenter de trouver le code source » : à ne pas refaire sans accord.

## 4. Données ouvertes françaises

Sources publiques sous licence ouverte : pas d'accord à demander, la source
doit être citée. Aucune ne donne de prix de bouteilles de collection.

| Source | Contenu | Licence | Mesuré le 21/12/2026 | Usage possible |
| --- | --- | --- | --- | --- |
| **INAO, référentiel des produits sous signe de qualité** ([data.gouv.fr](https://www.data.gouv.fr/datasets/referentiel-des-produits-sous-signe-officiel-didentification-de-la-qualite-et-de-lorigine-siqo)) | Toutes les AOC/AOP et IGP publiées au Journal officiel, avec catégorie, dénomination et code du casier viticole des douanes | Licence Ouverte 2.0 | 4 513 lignes de vin, 500 appellations (388 AOC/AOP, 78 IGP), 1 573 dénominations. Fichier daté du 31/12/2025, pourtant annoncé hebdomadaire | **Référentiel des appellations françaises**, pendant du registre espagnol (#196). 42 de nos 45 appellations françaises s'y retrouvent telles quelles ; les 3 autres n'y diffèrent que par le libellé officiel (« Hermitage ou Ermitage… », « Pouilly-Fumé ou Blanc Fumé de Pouilly », un nom par grand cru d'Alsace) |
| **INAO, aires et délimitations** ([jeux de l'INAO](https://www.data.gouv.fr/organizations/institut-national-de-lorigine-et-de-la-qualite)) | Communes de chaque aire AOC/AOP et IGP (CSV), aires géographiques et parcelles viticoles (cartes) | Licence Ouverte 1.0 ou 2.0 selon le jeu | 7 jeux ; délimitation parcellaire mise à jour le 30/11/2026 (267 Mo) | Rattacher une commune ou un domaine à une appellation ; carte des appellations |
| **eAmbrosia** (Commission européenne) | Registre européen des AOP / IGP | CC BY 4.0 | Fiche de légalité « autorisé », limitée aujourd'hui aux indications espagnoles | Même usage que pour l'Espagne, en élargissant la fiche à la France |
| **Douanes, statistiques viticoles** ([douane.gouv.fr](https://www.douane.gouv.fr/la-douane/opendata/categories/viticulture/production-de-vins)) | Production par département et par produit, stocks, mises à la consommation | Licence Ouverte 2.0 (mention générale du site) | Production 2025 par département publiée le 22/06/2026 ; fichiers XLSX | Contexte d'un millésime (volume récolté par appellation). Pas de prix |
| **FranceAgriMer** ([data.gouv.fr](https://www.data.gouv.fr/datasets/historique-de-la-campagne-viticulture-au-format-tableur)) | Prix moyens hebdomadaires du vin en vrac, vins sans IG et IGP | Licence Ouverte 2.0 | Jeu présent | Hors sujet pour des bouteilles de collection |
| **Open Prices** (déjà intégré) | Prix relevés en magasin, avec preuve | ODbL | 1 006 prix de vin dans le monde, dont **759 en France** et 4 en Espagne ; 138 prix de champagne en France. Seulement 16 prix de vin français à 50 € ou plus | Repères de détail pour des vins courants ; presque rien sur les bouteilles de prestige |
| **Open Food Facts** (déjà intégré) | Produits par code-barres | ODbL | 10 641 vins vendus en France, 679 champagnes | Identification au scan par le code-barres, bien mieux couverte en France qu'ailleurs |
| **Wikidata** (déjà intégré) | Domaines viticoles | CC0 | 426 domaines en France, 244 en Espagne | Identité des producteurs |

Non vérifié, à regarder ensuite : les statistiques du commerce extérieur
des douanes (exportations de vin par pays), les classements officiels
(1855, Saint-Émilion, crus bourgeois : textes publics à lire sur
Légifrance), et les données interactives de FranceAgriMer (ventes de vin en
grande distribution : source Circana, téléchargement non confirmé).

Repère de marché, non vérifié à la source : le Conseil des maisons de vente
chiffrerait à 99 M€ les enchères de vins et alcools en France en 2025, et
iDealwine dit en réaliser environ 37 % (communiqué d'iDealwine de juillet
2026 ; rapport du Conseil non lu). Si c'est exact, la première source
française de prix est aussi celle qui nous a refusé l'accès.

## 5. Ce qu'aucune source ouverte ne donne

- **Les résultats d'enchères français en volume** : ils sont chez
  iDealwine (refusé), Interencheres / Drouot et les maisons de la section 3.
  Tout passe par un accord écrit.
- **Les prix de détail des grands vins en France** : la France n'a pas de
  monopole d'État publiant ses prix (nos 46 prix de détail viennent du
  monopole norvégien). Aucun caviste français n'a été lu ; les trois
  cavistes espagnols lus sont « refusé ». Là aussi, il faudra un accord.
- **L'état et la provenance des bouteilles** : nulle part en données
  ouvertes.

## 6. Ce qu'on peut demander au contact français

Nous ne savons pas encore qui est ce contact : les questions dépendent de
son métier. Dans tous les cas, lui montrer l'application et noter ses
réponses telles quelles (guide : `docs/dossier-referent/02-guide-entretien.md`).

| Si le contact est… | Lui demander |
| --- | --- |
| Commissaire-priseur ou salarié d'une maison de ventes | Un accord écrit pour reprendre les prix adjugés de ses ventes de vin (modèle 1 de [demandes-acces.md](demandes-acces.md)) ; un export de ses résultats passés ; une introduction auprès d'Interencheres ou de Drouot |
| Caviste ou négociant | Ses prix de vente sur une liste de vins du référentiel (repères de détail français, avec son accord écrit) ; comment il estime une bouteille qu'on lui propose |
| Collectionneur ou amateur | Tester le scan sur sa cave, avec son accord pour garder les photos : c'est le corpus de photos réelles qui nous manque (#86), version française ; dire quels vins de sa cave l'application ne connaît pas |
| Expert en vins (ventes, assurances) | Relire une dizaine de cotes de vins français et dire lesquelles lui semblent fausses, et pourquoi |

## 7. Avant un test en France : points à vérifier

Non vérifiés ici, à soumettre à un juriste avec le
[registre Espagne](../conformite/espagne.md) pour modèle : il n'existe pas
encore de registre de conformité pour la France.

- La loi Évin encadre la publicité pour l'alcool : une application qui
  affiche des cotes et des fiches de vins entre-t-elle dans son champ, et
  avec quelles mentions ?
- La revente de vin entre particuliers et la mise en relation avec un
  acheteur : quelles obligations pour la plateforme ?
- Les données personnelles des testeurs français : le registre des
  traitements actuel (`docs/conformite/registre-traitements.md`) les
  couvre-t-il tel quel ?

## 8. Suite proposée

Dans l'ordre, du plus rapide au plus long.

1. **Fusionner la correction du rapprochement** (#358, scripts de
   collecte : approbation d'un responsable des données). Effet à la veille
   du 1er janvier 2027.
2. **Référentiel** (#360, responsable des données) : les cinq alias du
   tableau b, l'alias « Petrvs » de Petrus (graphie de l'étiquette, vue à
   l'essai du scan), puis les vins du tableau c.
3. **Bonhams** (#359) : décider entre écrire à Bonhams et relever à la main
   ses ventes parisiennes.
4. **Envoyer les demandes françaises** : les sept en attente, puis une
   lettre commune aux maisons à clause type, en commençant par celles qui
   vendent le plus de vin et publient leurs prix (Vasari, Alexandre Landre,
   Briscadieu, Aguttes, Rossini, De Baecque), et une demande de partenariat
   à Drouot, qui réalise la plupart de ces sites.
5. **Relire les fiches provisoires avant le 31/12/2026** : passé cette
   date, les fiches relues par un agent seul ne valent plus.
6. **Appellations françaises** : fiche de légalité pour le référentiel de
   l'INAO (Licence Ouverte 2.0), relue par une personne, puis import sur le
   modèle espagnol (`ig-espagne.data.ts`, #196).
7. **Contact français** : choisir les questions de la section 6 selon son
   métier ; s'il a une cave, c'est l'occasion de commencer le corpus de
   photos du scan.
8. **Juriste** : les trois points de la section 7.
