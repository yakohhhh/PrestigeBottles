# Faits publics sourcés (`faits-publics`)

Sans contrat avec Liv-ex, Wine-Searcher ou une maison de ventes, aucune source
ouverte ne publie de **vente conclue** de grand vin (voir
[pipeline-donnees.md](pipeline-donnees.md)) : la cote resterait vide. Les
acteurs établis ont bâti leurs bases sur des ventes réelles, qu'ils opèrent
(Liv-ex est une bourse, iDealwine et Acker vendent aux enchères), qu'ils
agrègent (Wine-Searcher indexe les tarifs de dizaines de milliers de
marchands, qui ont intérêt à y figurer) ou qu'ils compilent sous licence.
Une partie de ces ventes est **publiée** par ceux qui les réalisent :
communiqués et pages de résultats des maisons de ventes, articles de presse
spécialisée, transactions commentées par Liv-ex sur son blog. Ce jeu de
données reprend ces faits publiés, un par un, avec leur source.

Code : `backend/src/market-data/faits-publics.data.ts` (le jeu),
`backend/src/market-data/connectors/faits-publics.connector.ts` (la source),
`backend/src/market-data/connectors/faits-publics.spec.ts` (les contrôles),
migration `supabase/migrations/20261019000500_source_faits_publics.sql`.

## Couverture (version 2026-11-23)

<!-- couverture:debut (généré depuis faits-publics.data.ts) -->

| Nature | Lignes | Dont 36 derniers mois |
| --- | ---: | ---: |
| Enchère, frais acheteur inclus (`enchere_frais_inclus`) | 1068 | 1020 |
| Enchère, prix marteau (+ taux de frais publié) (`enchere_marteau`) | 76 | 76 |
| Prix public de monopole (TTC) (`prix_marchand`) | 46 | 46 |
| **Total** | **1190** | **1142** |

Répartition par année : 2020 (12), 2021 (34), 2023 (50), 2024 (272), 2025 (372), 2026 (450).

Maisons de ventes, bourse et monopoles (10) : Bonhams (985), Hôtel des ventes d'Avignon (48), Vinmonopolet (46), Acker (45), Baghera/wines (26), Hôtel des Ventes de Lyon (16), Munich Wine Company (12), Christie's (10), Finarte (1), Langton's (1).

Pages sources par site (8 sites, 1060 pages) : bonhams.com (985), wineindustryadvisor.com (81), avignon-encheres.com (48), vinmonopolet.no (46), lyon-encheres.fr (16), munichwinecompany.com (12), endeavourgroup.com.au (1), winenews.it (1).

124 vins du référentiel, 797 couples vin × millésime.

Couples vin × millésime avec au moins 3 ventes conclues sur 36 mois (donc une cote publiée) : Château Lafite Rothschild 1982 (6), Vega Sicilia Único Reserva Especial NV (5), Château Lafite Rothschild 2000 (5), Domaine de la Romanée-Conti Romanée-Conti 2005 (5), La Rioja Alta Gran Reserva 904 2011 (5), Vega Sicilia Único 2010 (5), Château Lafite Rothschild 2010 (4), Château Lafite Rothschild 1990 (4), Dom Pérignon Rosé 2008 (4), Vega Sicilia Único 1994 (4), Château Lafite Rothschild 2001 (4), Château Latour 1982 (4), Château Latour 1999 (4), Domaine de la Romanée-Conti La Tâche 2006 (4), La Rioja Alta Gran Reserva 890 2004 (4), Vega Sicilia Único 1990 (4), Vega Sicilia Único 2004 (4), Dom Pérignon Rosé 2006 (3), Krug Grande Cuvée NV (3), Château Lafite Rothschild 2003 (3), Dom Pérignon 2008 (3), Krug Vintage 1985 (3), Château Lafite Rothschild 2009 (3), Château Latour 1983 (3), Clos de Tart 2018 (3), Dom Pérignon 1995 (3), Dom Pérignon 2000 (3), Vega Sicilia Único 1998 (3), Vega Sicilia Único 2000 (3), Vega Sicilia Único 2002 (3), Vega Sicilia Único 2005 (3), Château Lafite Rothschild 1986 (3), Château Lafite Rothschild 2008 (3), Château Lafite Rothschild 2011 (3), Château Latour 1990 (3), Château Margaux 1986 (3), Château Mouton Rothschild 1985 (3), Château Mouton Rothschild 2009 (3), Domaine de la Romanée-Conti Échezeaux 2018 (3), Domaine de la Romanée-Conti La Tâche 1971 (3), Domaine de la Romanée-Conti La Tâche 2009 (3), Domaine de la Romanée-Conti Richebourg 1998 (3), Domaine de la Romanée-Conti Romanée-Conti 2002 (3), Krug Vintage 1996 (3), Marqués de Murrieta Castillo Ygay Gran Reserva Especial 2010 (3), Petrus 1982 (3), Salon Blanc de Blancs Le Mesnil 1996 (3), Vega Sicilia Único 2009 (3).

Vins d'Espagne (155 cuvées au référentiel, 176 ventes conclues sur 36 mois) avec au moins 3 ventes distinctes (maison + date + vacation) sur 36 mois : 15 cuvées (Vega Sicilia Único (30), La Rioja Alta Gran Reserva 904 (10), Vega Sicilia Valbuena 5º (8), Artadi Viña El Pisón (5), Flor de Pingus (5), Marqués de Murrieta Castillo Ygay Gran Reserva Especial (5), Pingus (5), Vega Sicilia Único Reserva Especial (5), Alión (4), Clos Erasmus (4), La Rioja Alta Gran Reserva 890 (4), Álvaro Palacios L'Ermita (3), Contador (3), CVNE Imperial Gran Reserva (3), López de Heredia Viña Tondonia Gran Reserva (3)) ; 13 couples vin × millésime (La Rioja Alta Gran Reserva 904 2011 (5), Vega Sicilia Único 2010 (5), Vega Sicilia Único Reserva Especial NV (5), La Rioja Alta Gran Reserva 890 2004 (4), Vega Sicilia Único 1990 (4), Vega Sicilia Único 1994 (4), Vega Sicilia Único 2004 (4), Marqués de Murrieta Castillo Ygay Gran Reserva Especial 2010 (3), Vega Sicilia Único 1998 (3), Vega Sicilia Único 2000 (3), Vega Sicilia Único 2002 (3), Vega Sicilia Único 2005 (3), Vega Sicilia Único 2009 (3)).

<!-- couverture:fin -->

Ces chiffres décrivent la version du jeu ; à chaque modification, les tests
(`faits-publics.spec.ts`) vérifient que chaque ligne traverse le pipeline sans
refus et que les cotes publiées correspondent exactement aux millésimes ayant
au moins 3 lots vendus issus d'au moins 3 **ventes distinctes** sur 36 mois
(#194) ; le nombre entre parenthèses est celui des ventes distinctes, pas des
lots.

**Compter des ventes, pas des lots** (#194). Une vente distincte est une
enchère d'une maison un jour donné dans une vacation (maison + date + nom de
la vente), une journée de cotation d'une bourse (place + jour) ou une annonce
vendue sur une plateforme. Le libellé du lieu est ramené à la maison par une
table (`HOUSE_TABLE` de `backend/src/market/cote.ts` : « Millon – Salle VV… »
et « Millon – Les Salons du Trocadéro… » sont Millon) ; le nom de la vacation
est comparé sans ses parenthèses (dates, modalités) ni ponctuation ; des lots
sans nom de vacation rejoignent la vacation nommée de la même maison le même
jour. Le même calcul (`computeCote`) sert la cave, la page Marché, la fiche
marché et le décompte de ce jeu (`quotedVintages` de
`scripts/faits-publics/regles.mjs` importe `cote.ts`) ; un test de parité
(`backend/src/market/cote-parity.spec.ts`) le vérifie sur chaque millésime du
jeu (complété, dans ce test, de ventes fictives : le jeu réel n'a plus de
cote). Mesuré sur la version 2026-11-01 (3 lots / 2 ventes distinctes /
3 ventes distinctes, règle retenue) : 29 / 24 / 19 cotes avant les retraits
de légalité, 16 / 14 / 12 après le registre de #69, **0 / 0 / 0** depuis le
retrait de Waddington's (2026-11-23). La liste générée, vérifiée par le test,
est [demo/cotes-retirees-194.md](demo/cotes-retirees-194.md).

Les contrôles ci-dessous portent sur le jeu **avant** les retraits de
légalité du 2026-11-12 (« Sources et légalité ») : une partie des lignes
contrôlées a depuis été retirée avec leur site.

**Contrôle indépendant** (2026-10-19) : 45 lignes tirées au hasard, réparties
par source et par nature, ont été relues sur leur page par un vérificateur qui
n'avait pas constitué le jeu : 44 confirmées (vin, millésime, prix ramené à la
bouteille, devise, format, date, vente conclue), 1 non vérifiable (fourchette
hebdomadaire Liv-ex sans date ni taille de caisse, retirée avec sa jumelle).
Les compléments collectés ensuite (pages de lots) ont été contrôlés de même
sur 16 lignes : 16 confirmées ; pour 8 d'entre elles, la date ou la quantité
vient de la page de la vente ou de l'adresse de la page plutôt que du texte du
lot. Pour les ventes françaises (12 lignes) : 12 prix marteau exacts ; le taux
de frais acheteur figure sur la page citée chez Millon, sur la page de la
vente chez Bordeaux Quinconces (19 septembre 2024) et Avignon (24 mai 2024),
sur les pages des lots chez Lyon Enchères ; la vente Bordeaux Quinconces du
22 mai 2025, dont le taux n'a pu être vérifié, a été retirée. Vins d'Espagne
(21 lignes) : 14 confirmées, aucun prix faux ; les 7 autres, toutes des prix
de monopoles dont la disponibilité était incertaine ou nulle (produit
introuvable en magasin et non commandable, rupture), ont été retirées, et la
règle des produits épuisés a été étendue en conséquence.
Ce contrôle a aussi fait corriger les jéroboams de 3 L (traités à tort comme
4,5 L) et attribuer l'origine des frais acheteur (`publie` / `deduit`), dont
la règle concorde avec le vérificateur sur les 32 enchères de l'échantillon.

Relevé du 2026-11-01 (vins d'Espagne, prix de monopoles) : les 10 nouvelles
lignes ont été relues sur leur fiche par un vérificateur qui n'avait pas
collecté, sans connaître le prix attendu : 9 confirmées (prix identique au
centime), 1 non vérifiable (SAQ, Clos Mogador 2022, vendu par loterie avec
une disponibilité contradictoire), retirée. En revue, 2 des lignes confirmées
ont aussi été retirées : Pingus 2022 (Systembolaget, 9038501) et Valbuena 5º
2021 (Vinmonopolet, 4348701) reprenaient la fiche et le prix du relevé du
2026-10-19 sous une autre forme d'URL. Comme les 12 autres prix inchangés, un
prix de monopole déjà relevé sur la même fiche n'est pas une nouvelle ligne.

## Ce qui entre, ce qui n'entre pas

Entre, une ligne par fait, avec l'URL de la page lue :

1. **Résultats d'enchères** annoncés par la maison de ventes elle-même
   (communiqué, page de résultats) ou rapportés par un média identifié
   (articles de presse, communiqués relayés) : prix réellement payé pour un lot
   identifié, ramené à une bouteille du format (prix du lot ÷ nombre de
   bouteilles). Nature `enchere_frais_inclus` quand le prix inclut la
   commission acheteur, sinon `enchere_marteau`. L'origine de cette
   information est notée (`buyer_premium_basis`, gardée dans
   `raw.frais_acheteur`) : `publie` quand la page le dit, `deduit` quand le
   montant est exactement un prix marteau rond majoré du taux publié par la
   maison (× 1,25 chez Sotheby's et Christie's, par exemple), raisonnement
   dans `notes`. Les communiqués le disent rarement pour chaque lot.
2. **Transactions de bourse** explicitement publiées (« a traité à … ») par
   Liv-ex dans ses articles publics ou par la presse : prix de la caisse
   ramené à la bouteille, `transaction_bourse`.
3. **Prix publics des monopoles d'État** relevés sur la fiche produit,
   millésime affiché : `prix_marchand`, contexte de marché, jamais une vente.

Dans tous les cas, **seulement depuis un site dont la fiche de légalité est
« autorisé »** et revue depuis moins de 12 mois (« Sources et légalité ») ;
l'outil de collecte refuse les autres lignes. Au 2026-11-12, aucun média
spécialisé (Decanter, Wine Spectator, The Drinks Business) ni aucune bourse
(Liv-ex) n'est autorisé, et parmi les monopoles seul Vinmonopolet l'est.

N'entrent pas : estimations avant-vente, lots invendus, lots mixtes (plusieurs
vins ou millésimes) sans prix unitaire publié, prix « autour de » ou en
fourchette, cotes, moyennes et indices, offres et demandes de bourse, ventes
de charité (prix sans rapport avec le marché), prix des barriques des Hospices
de Beaune, et toute donnée venant de Vivino, CellarTracker, des pages de prix
de Wine-Searcher, d'une page derrière connexion ou abonnement, ou d'une page
que l'éditeur réserve à ses membres (« Premium content » de Liv-ex, même
servie sans connexion).

**Collecte** : depuis les relevés de 2026-10, les pages sont lues par des
agents de recherche (logiciels), une lecture par page, sans balayage de
catalogue ; un vérificateur humain relit ensuite un échantillon. Ce n'est pas
une lecture « comme le ferait une personne » : les fiches de légalité tiennent
compte des clauses qui visent les robots, la collecte automatisée et la fouille
de textes et de données.

Règles de tri appliquées à la collecte (version 2026-10-19) :

- **iDealwine** : aucune ligne tirée de ses pages ou de ses rapports mensuels
  (ses conditions interdisent la réutilisation sans accord écrit ; la source
  `idealwine` du registre attend un flux licencié). Une vente iDealwine
  rapportée par la presse resterait admissible.
- **Format et date publiés** : un prix dont le format n'est que présumé, ou
  dont la vente n'est datée qu'à l'année ou au semestre, est écarté. Une vente
  sur plusieurs jours est datée du premier ou du dernier jour (noté).
- **Jéroboam** : 3 L en Bourgogne et en Champagne, 4,5 L (ancien) ou 5 L en
  Bordeaux, alors que le format `jeroboam` du pipeline vaut 4,5 L. Un jéroboam
  de 3 L est classé `double-magnum` (même contenance, noté) ; un jéroboam de
  5 L ou de contenance non publiée est écarté.
- **Une vente n'est pas un échantillon** : au plus 12 lots par vente, et les
  lots identiques adjugés au même prix le même jour forment une seule
  observation (quantités additionnées). Une seule vacation ne fournit jamais
  à elle seule les 3 ventes d'une cote : la règle compte des ventes
  distinctes (maison + date + vacation), et les lots d'une même vente se
  partagent son poids dans la médiane (#194).
- **Prix marteau** (ventes françaises, « adjugé ») : retenus seulement avec
  le taux de frais acheteur publié pour la vente, que le pipeline ajoute
  (`buyer_premium_pct`) ; sans taux, un prix marteau serait d'environ 25 %
  inférieur aux prix frais inclus et fausserait la cote. Les lots vendus
  « TVA récupérable » (TVA en sus du marteau) sont écartés.
- **Millésimes** : antérieurs à 1800, ils sont refusés par le pipeline et ne
  sont pas relevés. Sans millésime (`NV`), seuls sont gardés les champagnes,
  les effervescents, les vins mutés (`vin_mute` : Jerez, porto) et les
  éditions de Reserva Especial.
- **Seuil de 50 € / 75 cl** : appliqué exactement à un prix en euros (une
  ligne à 55 € est gardée) ; hors euro, le contrôle se fait au taux
  approximatif avec une marge (60 €), le taux BCE du jour de la vente pouvant
  s'en écarter.
- **Frais acheteur HT** (Espagne : commission + IVA 21 %) : le taux
  `buyer_premium_pct` est TTC par défaut ; un taux publié HT se ramène TTC
  avant l'import (20 % HT + IVA 21 % → 24,2 %, voir `buyer_premium_vat_pct`
  dans [templates/README.md](templates/README.md)).
- **Prix publics** : seulement des prix TTC d'un jour connu (la liste
  mensuelle de BC Liquor, hors taxes, est écartée).

## Sources et légalité (#69)

Chaque site d'où vient une ligne a une **fiche de légalité**
(`backend/src/market-data/legalite/fiches.data.ts`, contrôles dans
`legalite.ts`) : éditeur, pays, conditions d'utilisation (URL, date de
lecture, clause citée dans sa langue), robots.txt, réserve de fouille de
textes et de données (`/.well-known/tdmrep.json`, en-tête et balise
`tdm-reservation`, clause des conditions), volume, mode de collecte, données
personnelles, réaffichage, décision, relecteur (et son type) et date de revue.
Lectures du 2026-11-12 par un agent (texte des pages extrait puis recherché mot
pour mot ; eAmbrosia et MAPA le 2026-11-23, #196 ; 30 sources de plus le
2026-11-23 par l'agent de collecte, #264, voir « Sources évaluées le
2026-11-23 »). **Relecture humaine le 2026-11-27** (#263) : les 15 fiches
alors `autorisé` ont été relues sur leurs pages sources (conditions,
robots.txt, réserve TDM) par Paul Bast (`typeRelecteur: 'humain'`, `cgu.lu`
et `revue` à cette date) ; Baghera/wines est passée `exclu` à cette
occasion. Les autres fiches (`à demander`, `refusé`, `exclu`) restent relues
par un agent seul (#69). Toutes les décisions restent **à valider par un
juriste** (#207).

**Fiches provisoires** (revue de #225). Une fiche relue par un agent seul
(`typeRelecteur: 'agent'`) ne vaut pas 12 mois : elle est **provisoire** et
ne vaut que jusqu'au **2026-12-31** inclus (`FIN_PROVISOIRE`,
`finDeValiditeFiche` dans `legalite.ts`). `verifierSource` la refuse ensuite
(« fiche … provisoire (relue par un agent seul) ») dans l'outil
(`mettre-a-jour.mjs`) comme à chaque synchronisation : le connecteur
`faits-publics` contrôle chaque ligne à la date du jour, refuse celles dont la
fiche n'est plus valide (`source_sans_fiche_valide`) et les retire du jeu
déclaré, ce qui exclut leurs observations en base (« Lignes retirées du
jeu »). Une fiche ne vaut 12 mois qu'une fois relue par une personne nommée
dans `relecteur` (`typeRelecteur: 'humain'`, refusé par `problemesFiche` si le
relecteur est un agent ou « à faire »), idéalement avec l'avis d'un juriste
(#207). Depuis la relecture du 2026-11-27, **aucune fiche `autorisé` n'est
provisoire** : elles valent jusqu'au 2027-11-26 inclus, et les lignes du jeu
restent dans les cotes après le 2026-12-31. La règle vaut pour toute
nouvelle fiche `autorisé` relue par un agent seul.

Règle de décision (`legalite.ts`) : `autorisé` si les conditions ont été lues
(ou leur absence constatée) sans clause interdisant la collecte automatisée,
l'extraction ou l'usage commercial des données, si robots.txt n'interdit pas
les pages lues et s'il n'y a pas de réserve TDM ; `à demander` si les
conditions sont illisibles, si ces usages sont soumis à autorisation, ou en
cas de réserve TDM ; `refusé` si une clause les interdit sans voie
d'autorisation ; `exclu` par choix du projet. Une fiche `autorisé` vaut
12 mois (provisoire : jusqu'au 2026-12-31) ; ensuite, `mettre-a-jour.mjs` et
le connecteur refusent le site jusqu'à une nouvelle revue. Le test
`legalite.spec.ts` échoue si une ligne du jeu vient d'un site sans fiche
`autorisé` valide **à la date du jeu** (`FAITS_PUBLICS_VERSION`) : la CI ne
dépend pas de l'horloge ; l'échéance des fiches est testée à dates fixes.

Les 24 sites du relevé du 2026-11-01 (546 lignes) :

| Décision | Sites (lignes au 2026-11-01) |
| --- | --- |
| `autorisé` (7 sites, 167 lignes) | wineindustryadvisor.com (81), vinmonopolet.no (46), lyon-encheres.fr (16), bonhams.com (12), avignon-encheres.com (10), endeavourgroup.com.au (1), winenews.it (1) |
| `à demander` (13 sites, 272 lignes) | waddingtons.ca et wine.waddingtons.ca (90 ; « no material […] may be […] commercially exploited », décision du 2026-11-23), millon.com (45 ; conditions en 403, autorisation requise), decanter.com (42 ; réserve TDM art. 4, par. 3, scraping interdit), auction.zachys.com (17), wineinvestment.com (17), liv-ex.com (16 ; données non communicables à des tiers sans autorisation, art. 11.4), thedrinksbusiness.com (16 ; conditions en 403), hdv-quinconces.com (12 ; droit des bases revendiqué, liens profonds interdits), macaubusiness.com (12 ; réserve TDM dans robots.txt), sothebys.com (2), winespectator.com (2), businesswire.com (1 ; 403) |
| `refusé` (4 sites, 107 lignes) | systembolaget.se (61 ; agents interdits pour informer sur l'alcool, art. 1.7), straussart.co.za (30 ; collecte même manuelle interdite, art. 7.6.1.3), lcbo.com (11 ; extraction même manuelle interdite), saq.com (5 ; usage commercial des données interdit) |

**Waddington's** (revue de #225, 2026-11-23) : la fiche citait la clause
« no material from this Website […] may be […] commercially exploited » et
concluait pourtant `autorisé`, contre la règle du registre (aucune clause
citée ne doit interdire l'usage commercial). Elle passe `à demander`
(accord écrit à demander, #195, ou avis d'un juriste, #207) ; l'outil retire
ses 90 lignes (`donnees/collectes/2026-11/retrait-waddingtons/`, rejets
compris) : **257 → 167 lignes, 12 → 0 cotes** (N = 1 : 16 → 0), toutes
fondées sur des ventes de Waddington's (Sassicaia 2014 à 2020, Antinori
Tignanello 2016, Dominus 2013, Château Margaux 2005, Louis Roederer Cristal
2009 et Cristal Rosé 2012). Le jeu ne publie plus aucune cote.

**Impact du registre du 2026-11-12** (lignes retirées par l'outil, `--ecrire`) : 546 → 257 lignes ;
29 → 16 couples vin × millésime cotés (perdus : Château Lafite Rothschild 1869
et 1870, Château Latour 1900 et 1961, DRC La Tâche 1971, 1990 et 1999, DRC
Romanée-Conti 1999, Dom Pérignon 1996, Louis Roederer Cristal 2008, Petrus
1990, Salon 1996, La Rioja Alta Gran Reserva 904 2010). Vins d'Espagne :
67 → 23 lignes (24 → 6 ventes conclues, 43 → 17 prix de détail) ; la seule
cote espagnole (La Rioja Alta 904 2010) disparaît. Avec la règle « maison +
date + vacation » (#194), elle ne comptait pas 3 ventes distinctes : aucune
cuvée espagnole n'en avait 3, avant comme après les retraits.

### Sources espagnoles

Aucune source espagnole de ventes conclues n'est à la fois ouverte,
autorisée et active : Subarna (`autorisé` le 2026-11-23, relue le 2026-11-27)
n'avait aucun lot de vin, et les résultats de Balclis passent par la
plateforme Auctionet (`autorisé`, tableau suivant). Les demandes d'accès sont
suivies dans #195 (et #264 pour la collecte du 2026-11-23). Le 2026-11-30,
Paul Bast a envoyé par mail les demandes d'iDealwine (modèle 2), de Setdart
(modèle 10), de Lavinia (modèle 11), de Decántalo (modèle 12) et de
Vinissimus (modèle 13), et celle de Wine-Searcher (modèle 3) par formulaire :
réponses attendues, relance le 2026-12-15 si besoin (registre de
[`sources/demandes-acces.md`](sources/demandes-acces.md)). Les douze
dernières lignes du tableau viennent de la collecte du 2026-11-23 (lecture
par l'agent de collecte, clauses de 15 mots au plus) ; les brouillons
d'e-mail de Balclis, Subastas Segre et Todocoleccion (modèles 4 à 6) sont
dans le même fichier, pas encore envoyés.

| Source | Ce qu'elle publie | Décision | Prochaine étape |
| --- | --- | --- | --- |
| Setdart (Barcelone) | lots adjugés publics, vins | `à demander` : autorisation écrite préalable pour tout usage (aviso legal, relu le 2026-11-30) | licence des adjudications sur 36 mois demandée le 2026-11-30, réponse attendue (#195, modèle 10) |
| iDealwine (FR, España) | enchères, cotations | `refusé` : base de prix et outil de valorisation interdits sans accord (CGU XVI bis, version du 2026-11-16), réserve TDM (tdmrep.json, en-tête) | accord écrit demandé le 2026-11-30, réponse attendue (#195, modèle 2) |
| Catawiki | enchères | `à demander` : conditions en fichier à télécharger, non lues | lecture du fichier par une personne (#195) |
| Ansorena (Madrid) | enchères (vin non vérifié) | `à demander` : aucun droit d'exploitation cédé | vérifier les ventes de vin, puis demander |
| Subastas Durán (Madrid) | enchères | `à demander` : usage commercial sur autorisation expresse | vérifier les ventes de vin, puis demander |
| Lavinia | prix d'offre | `refusé` : extraction, réutilisation et usage commercial interdits (aviso legal, 3), sans voie d'autorisation ; réserve TDM dans robots.txt ; Awin limite le flux à la promotion (clause 10), conditions du programme non lues | accord écrit demandé par mail au marchand le 2026-11-30, réponse attendue ; Awin seulement si nécessaire (#195, modèle 11) |
| Decántalo | prix d'offre | `refusé` : tout usage autre que personnel interdit (conditions, 11), sans voie d'autorisation ; Daisycon limite le flux à la campagne (v15, 2.6 et 2.7), conditions de la campagne non lues | accord écrit demandé par mail au marchand le 2026-11-30, réponse attendue ; Daisycon seulement si nécessaire (#195, modèle 12) |
| Vinissimus (Barcelone) | prix d'offre | `refusé` : usage commercial des contenus interdit (section 3, version 3.0 du 2026-09-22), sans voie d'autorisation | accord écrit demandé le 2026-11-30, réponse attendue (#195, modèle 13) |
| Bodeboca | non vérifié | `à demander` : 403 | lecture dans un navigateur |
| Uvinum | plus une source de vin | `exclu` | aucune |
| INE | statistiques | `autorisé` : CC BY 4.0, source citée | contexte de marché seulement |
| eAmbrosia (UE) | registre des AOP / IGP | `autorisé` : pas d'avis propre, son lien « Legal notice » mène à l'avis de la Commission (CC BY 4.0 ; décisions 2011/833/UE et C(2019) 1655, usage commercial compris), source citée | référentiel des DO (#196) ; relue le 2026-11-27 (#263), avis du juriste (#207) |
| MAPA (Espagne) | liste des DOP / IGP de vins | `autorisé` : aviso legal, utilisation sans autorisation expresse en citant la source (Ley 37/2007, fins commerciales comprises) | terme traditionnel et communauté du référentiel des DO (#196) ; relue le 2026-11-27 (#263), avis du juriste (#207) |
| Subarna (Barcelone) | enchères d'art et d'objets (états « vendido » avec prix), aucun lot de vin le 2026-11-23 | `autorisé` : conditions de vente sans clause sur l'usage du site (« más el 21% I.V.A. sobre la comisión de la sala »), robots.txt vide, pas de réserve TDM ; périmètre `faits-publics`, 0 ligne | surveiller l'apparition de ventes de vin ; relue le 2026-11-27 (#263), avis du juriste (#207) |
| Balclis (Barcelone) | enchères ; résultats publiés sur Auctionet, pas sur le site propre | `à demander` : « uso, explotación, distribución y comercialización, requiere en todo caso de la autorización escrita previa » (aviso legal, même modèle que Setdart) | lire les résultats sur Auctionet ; autorisation écrite pour le site propre (#195, #264 ; brouillon) |
| Subastas Segre (Madrid) | enchères d'art et bijoux (« Lotes vendidos »), aucun vin constaté | `à demander` : « queda prohibida la reproducción, retransmisión, copia, cesión o redifusión […] sin autorización previa » | vérifier qu'une vente de vin existe, puis autorisation écrite (#195, #264 ; brouillon) |
| Todocoleccion | place de marché de collection, lots vendus avec prix ; vendeurs particuliers | `à demander` : « comunicación pública o transformación de la Plataforma […] sin nuestro expreso consentimiento por escrito » ; recherche interdite aux robots | accès aux ventes conclues de la catégorie vins (#195, #264 ; brouillon) |
| Abalarte (Madrid) | enchères d'art, aucun vin constaté | `à demander` : robots.txt « User-agent: * / Disallow: / », conditions non lues | lecture humaine de l'aviso legal ; demande si des ventes de vin existent (#195, #264) |
| OeMv / OIVE | statistiques de marché (prix au litre), aucun prix de bouteille | `à demander` : « no está autorizado para proceder a la reproducción, distribución, modificación, cesión o comunicación pública » ; hors périmètre | rien pour les cotes ; autorisation si un usage de contexte est voulu (#195, #264) |
| Templum Fine Art (Barcelone) | enchères d'art, aucun vin connu | `à demander` : tout en 403 | lecture dans un navigateur si une vente de vin est repérée (#195, #264) |
| Alcalá Subastas (Madrid) | enchères d'art, aucun vin constaté | `refusé` : « Los contenidos que alberga este sitio web no podrán ser objeto de explotación, reproducción, distribución », sans voie d'autorisation | aucune collecte ; accord écrit seulement si une vente de vin apparaissait |
| La Suite Subastas (Barcelone) | enchères d'art, aucun vin constaté ; site en HTTP seul | `refusé` : même clause qu'Alcalá (aviso legal), sans voie d'autorisation | aucune collecte ; accord écrit seulement si une vente de vin apparaissait |
| Subastas Darley (Valencia) | enchères d'art, aucun vin constaté | `exclu` : pas une source de vin (les conditions lues n'interdiraient pas la collecte) | revoir si une vente de vin apparaît |
| Soler y Llach (Barcelone) | philatélie, numismatique, livres | `exclu` : pas une source de vin | aucune |
| Goya Subastas (Madrid) | domaine détourné (blog), maison inactive depuis 2020 | `exclu` : plus une source | aucune |

eAmbrosia et MAPA ont le périmètre `referentiel` (données de référence, aucun
prix) : leur fiche n'admet jamais une ligne du jeu, même `autorisé` ; une page
de prix de `ec.europa.eu` ou de `mapa.gob.es` serait refusée par `verifierSource`.

### Sources évaluées le 2026-11-23 (collecte)

Trente sites lus le 2026-11-23 par l'agent de collecte (#264 ; conditions,
robots.txt et `tdmrep.json`, au plus une requête toutes les 2 s, User-Agent
explicite), transcrits dans le groupe `SOURCES_COLLECTE_2026_11_23` de
`fiches.data.ts` (les douze espagnols dans `SOURCES_ESPAGNOLES`, tableau
ci-dessus). Fiches relues par un agent seul, sauf les quatre `autorisé` de
cette lecture (Baghera/wines, Munich Wine Company, Auctionet, Subarna),
relues par une personne le 2026-11-27 (#263) ; décisions à valider par un
juriste. Baghera/wines est passée `exclu` à cette relecture (5 lignes fausses
sur 7 à la vérification de la collecte) ; restent `autorisé` Munich Wine
Company, Auctionet et Subarna (aucun lot de vin). Des lignes relevées le
2026-11-23 (875 + 64 + 35), 12 de Munich Wine Company sont dans le jeu depuis
l'écriture du 2026-11-24 (plafond de 12 lots par vente) ; celles de
Baghera/wines ont été retirées, et les 35 d'Auctionet attendent la
validation de son taux de frais.
Brouillons d'e-mail des `à demander` les plus utiles (Dorotheum, Artcurial,
Alko, et les trois espagnols) dans [`sources/demandes-acces.md`](sources/demandes-acces.md),
pas encore envoyés au 2026-12-01 ; six autres demandes (iDealwine,
Wine-Searcher, Setdart, Lavinia, Decántalo, Vinissimus) sont parties le
2026-11-30 et sont suivies dans son registre.

| Source | Ce qu'elle publie | Décision | Clause clé (langue d'origine) | Prochaine étape |
| --- | --- | --- | --- | --- |
| Baghera/wines (Genève) : bagherawines.com, bagherawines.auction | PDF publics « sale results » des ventes en salle (CHF frais inclus, marteau × 1,22) + xlsx du catalogue ; 875 lignes, 179 pages | `exclu` le 2026-11-27 (`autorisé` à la lecture du 2026-11-23) | « Terms of use » sans clause de reproduction ni d'extraction (identification de l'éditeur seulement) ; robots.txt vide ; pas de réserve TDM | aucune : ne pas réintégrer sans une vérification ligne à ligne (prix ÷ quantité) concluante |
| Munich Wine Company : munichwinecompany.com, cms.munichwinecompany.eu | liste des lots de la dernière vente en ligne (prix marteau, frais 15 % + 5 €/lot, TVA 19 % sur les frais) ; 64 lignes, 21 pages | `autorisé` | mentions légales et AGB sans clause restrictive ; robots.txt « Disallow: /account/ » et llms.txt (« Always retrieve current auction information directly from the linked pages. ») | relever la vente 342 après le 7 décembre 2026 |
| Auctionet (plateforme, Stockholm) | archive publique des objets terminés (JSON embarqué : état « sold », enchères, maison) ; 35 lignes (EUR seulement), 515 pages | `autorisé` | Terms of Use (relation client) et Impressum sans clause sur l'extraction ; robots.txt n'interdit pas les pages d'objets | valider le taux de frais retenu (25 %, maximum publié) avant d'intégrer les lignes |
| Ader (Paris) | résultats de ventes de vins | `à demander` | « de recourir à un procédé automatisé de collecte, d'extraction ou d'indexation des Contenus » (interdit) ; exploitation commerciale sur autorisation | autorisation écrite (#264) |
| Artcurial (Paris) | résultats Vins & Spiritueux | `à demander` | « reproduction de tout ou partie […] formellement interdite sauf autorisation expresse de Artcurial » | autorisation écrite (#264 ; brouillon) |
| Osenat (Fontainebleau) | résultats de ventes de vins | `à demander` | « Une utilisation des Contenus à des fins commerciales est strictement interdite. » ; extraction sur autorisation écrite | autorisation écrite (#264) |
| Interencheres (agrégateur) | résultats des commissaires-priseurs | `à demander` | tout en 403 (conditions illisibles) | lecture dans un navigateur, licence (#264 ; déjà au registre des demandes) |
| Tajan (Paris) | vins occasionnels | `à demander` | tout en 403 | lecture dans un navigateur, demande si des ventes de vins existent (#264) |
| Dorotheum (Vienne) | ventes de vins régulières | `à demander` | robots.txt : « ANY RESTRICTIONS EXPRESSED VIA CONTENT SIGNALS ARE EXPRESS RESERVATIONS OF RIGHTS UNDER ARTICLE 4 » (réserve TDM) ; pages en 403 | accès ou licence des résultats (#264 ; brouillon) |
| Koller Auktionen (Zurich) | département vins non vérifié | `à demander` | défi JavaScript anti-robot à la place des pages et du robots.txt | lecture dans un navigateur, demande si des résultats de vins existent (#264) |
| Alko (monopole finlandais) | prix publics TTC ; liste de prix xlsx disparue | `à demander` | tout en 403 | accès à la liste de prix ou API (#264 ; brouillon) |
| Vínbúðin / ÁTVR (monopole islandais) | prix publics TTC en ISK (JavaScript) | `à demander` | « All distribution of website material is prohibited without the consent of ÁTVR » (pied de page) | consentement d'ÁTVR (#264) |
| Wine Owners (Londres) | logiciel de cave et place de marché, aucune transaction publique | `à demander` | « may not be used by you except as expressly provided in this User Agreement » | demander un accès sous licence (#264) |
| Besch Cannes Auction : cannes-encheres.com, besch.fr | automobiles, art ; aucun vin | `exclu` | « reproduction […] seulement autorisée aux fins exclusives d'information pour un usage personnel et privé » | aucune |
| Kunsthaus Lempertz (Cologne) | art ; aucun département vins | `exclu` | Impressum et Kaufbedingungen sans clause sur l'extraction | aucune |
| Van Ham (Cologne) | art ; aucun département vins | `exclu` | « VG Bild-Kunst erklärt den Vorbehalt gegen Nutzungen für Text und Data Mining nach § 44b » ; tdmrep.json réserve 1 | aucune |
| Steinfels Weinauktionen (Zurich) | site remplacé par une « Firmenübergabe » (voyages linguistiques) | `exclu` | aucune : source introuvable | aucune, sauf nouveau site trouvé |
| Cavex (bourse, Royaume-Uni) | domaine vendu (« This domain was sold by Seo.Domains ») | `exclu` | aucune : domaine parqué | aucune |

Autres fiches : **eBay** `exclu` des cotes (licence API, section 9 :
« Use eBay Content, either alone or in combination with third-party
information, to suggest or model prices for items listed on eBay Site » ;
`exclueDesCotes` dans le registre, l'exclusion dans le moteur est traitée à
part) ; **LWIN** `autorisé`, CC BY 4.0 (la page de licence de Liv-ex renvoie
au texte creativecommons.org/licenses/by/4.0).

Chaque collecte publie dans son rapport, et dans le bloc de couverture
ci-dessus, le nombre de cuvées et de couples vin × millésime espagnols avec
au moins 3 ventes distinctes sur 36 mois
(`scripts/faits-publics/ventes-distinctes.mjs`, règle « maison + date +
vacation » reprise de #194, à aligner sur le moteur si sa définition change).

## Fondement (à valider par un juriste)

Ce n'est pas un avis juridique : c'est le raisonnement retenu, **à faire
valider par un juriste** avant la mise en production. Les textes espagnols
ont été lus sur le BOE le 2026-11-12 ; les directives n'ont pas pu être
relues sur EUR-Lex (requêtes automatisées refusées) et sont citées par leur
numéro.

- **Faits et droit d'auteur.** Un prix, une date, un numéro de lot ou le nom
  d'une maison ne sont pas des œuvres. Le jeu ne reproduit ni texte, ni image,
  ni description de lot ; il garde le titre et l'URL de la page comme
  référence.
- **Droit « sui generis » des bases de données** (directive 96/9/CE, art. 7
  et 8 ; en Espagne, texte refondu de la loi sur la propriété intellectuelle,
  TRLPI, art. 133 et 134, BOE-A-1996-8930). Le fabricant d'une base qui a
  consenti un investissement substantiel « puede prohibir la extracción y/o
  reutilización de la totalidad o de una parte sustancial del contenido »
  (art. 133.1) ; ne sont pas permises non plus « la extracción y/o
  reutilización repetidas o sistemáticas de partes no sustanciales » contraires
  à une exploitation normale (art. 133.2). L'utilisateur légitime peut extraire
  des parties non substantielles (art. 134.1). Le jeu reprend au plus 12 lots
  par vente ; que ce soit une partie non substantielle de chaque base, et que
  des relevés mensuels ne forment pas une extraction « répétée et
  systématique », reste **à apprécier par un juriste**, base par base.
- **Fouille de textes et de données** (directive 2019/790, art. 4 ; en
  Espagne, Real Decreto-ley 24/2021, art. 67, BOE-A-2021-17910). Les
  reproductions et extractions à des fins de fouille sont permises sans
  autorisation, sauf si les titulaires « hayan reservado expresamente el uso
  de las obras a medios de lectura mecánica u otros medios que resulten
  adecuados » (art. 67.3). La collecte passant par des agents, une réserve
  lisible par machine (tdmrep.json, en-tête, robots.txt, conditions) mène à
  `à demander`. Que la reprise de quelques prix relève de cette exception est
  **à valider par un juriste**.
- **Conditions d'utilisation.** Elles peuvent restreindre par contrat l'usage
  d'un site, y compris de données qu'aucun droit exclusif ne protège ; leur
  opposabilité (simple navigation, acceptation) dépend du droit applicable,
  **à valider**. Le projet s'y conforme sans trancher : une clause contraire
  écarte le site (fiche `à demander` ou `refusé`).
- **Traçabilité et retrait.** Chaque observation garde son URL, sa licence
  (`license`) et, dans `raw`, le titre et la date de la page source ; un
  ayant droit peut demander le retrait (procédure en fin de page).

## Conventions de prix

Le pipeline commun s'applique (voir [pipeline-donnees.md](pipeline-donnees.md),
« Convention de prix ») ; spécificités de ce jeu :

- devise **telle que publiée** (HKD, USD, GBP, CHF, EUR, SEK…), convertie au
  taux BCE du jour de la vente ;
- un prix de lot (« 12 bouteilles adjugées 120 000 HKD ») devient 10 000 HKD
  par bouteille, `lot_quantity: 12` ; un lot de magnums reste en `magnum` et
  le pipeline le ramène à 75 cl ;
- transactions Liv-ex : prix **in bond** (hors droits et TVA, `includes_vat:
  false`, `price_tax_basis: in_bond`). Ce sont des ventes conclues, affichées
  comme telles, mais elles n'entrent plus dans la cote (#199) : un prix hors
  droits et TVA n'est pas comparable aux prix TTC payés aux enchères. Sur la
  version 2026-11-01, cela ne retire aucune cote (19 avant et après) ;
- prix des monopoles : TTC (`includes_vat: true`), prix du jour du relevé,
  avec le pays du monopole (`tax_country` : SE, NO, CA) ; ce sont des repères
  **étrangers**, signalés comme tels (fiscalité, accises et marges de ce
  pays). Au-delà de 90 jours ils sortent du contexte « prix de détail »,
  dans la synthèse comme dans l'estimation explicable. Une fiche de monopole
  est identifiée par son lieu et son numéro d'article (`retailSheetKey`,
  `backend/src/market/cote.ts`) : deux relevés ou deux adresses de la même
  fiche ne font qu'un repère, le plus récent. Le jeu n'en contient aucune en
  double (123 prix de monopoles = 123 fiches, vérifié par
  `backend/src/market/base-fiscale.spec.ts`) ; les deux doublons du relevé du
  2026-11-01 avaient été retirés à la relecture.

## Limites

- **Volume** : quelques centaines de faits. La plupart des couples
  vin × millésime ont moins de 3 ventes distinctes sur 36 mois : leur estimation reste
  `donnees-insuffisantes`, avec la dernière vente connue affichée. C'est voulu :
  aucune cote n'est extrapolée.
- **Biais de sélection** : la presse et les communiqués mettent en avant les
  records et les lots phares ; les ventes ordinaires sont sous-représentées.
- **Concentration** : les pages de lots publiques sont rares ; une maison
  (Waddington's, Toronto) fournissait toutes les ventes des cotes publiées
  (Sassicaia, Cristal, Dominus) : depuis son retrait (fiche « à demander »),
  le jeu ne publie plus aucune cote.
- **Éditions et TVA** : le référentiel ne distingue pas les éditions d'un
  champagne non millésimé (Krug Grande Cuvée 168e, 169e… sont toutes `NV`) ;
  les prix de Strauss & Co incluent la TVA sud-africaine sur la commission
  (prix payé par l'acheteur, conforme à la convention).
- **Précision** : un article arrondit parfois un prix ; le texte de la page
  précise rarement l'état des bouteilles (toujours `non-renseigne`).
- **Fraîcheur** : le jeu ne se met à jour qu'en revue de code. Il amorce la
  base ; il ne remplace ni un flux licencié ni les ventes de la plateforme.

## Contrôle de cohérence : fausses alertes mesurées

Le contrôle d'authenticité (`backend/src/market/authenticity.ts`, #73) suspend
la valorisation d'une bouteille incohérente. Chaque règle cite sa source dans
le verdict (`flags[].source` : texte réglementaire avec URL et clause,
référentiel, règle interne dite comme telle, contrôle logique) :

- **NV** : autorisé pour les champagnes et effervescents, et pour les cuvées
  multi-millésimes marquées `nvAllowed` dans le référentiel (Vega Sicilia
  Único Reserva Especial, « un vino sin añada », fiche du producteur) ; un NV
  portant une mention de vieillissement espagnole est signalé (RD 1363/2011,
  art. 23 : année de récolte obligatoire avec « crianza », « reserva »,
  « gran reserva ») ;
- **domaine / DO** : région et appellation comparées à celles du référentiel
  (la table interne `KNOWN_DOMAINS` ne sert plus qu'aux vins absents du
  référentiel) ;
- **millésime trop récent pour la mention** : durées minimales des cahiers
  des charges lus le 2026-11-12, comptées au plus tôt du 1er octobre de
  l'année de vendange — Rioja (pliego DOCa Rioja, § 3 c : Gran Reserva tinto
  60 mois dont 24 en barrique et 24 en bouteille ; Reserva 36 ; Crianza 24)
  et Ribera del Duero (pliego DOP, b.2 : Gran Reserva 60 mois dont 24 en
  barrique ; cómputo jamais avant le 1er octobre de la vendange). Pour Rioja,
  le pliego renvoie le début du cómputo aux accords du Consejo Regulador :
  le 1er octobre est une hypothèse prudente, **à vérifier**. Priorat, Toro et
  Castilla y León ne sont pas couverts (aucun cahier des charges lu) ;
- aucune liste de « faux connus » : le signal « millésime réputé faible
  vendu au-dessus du marché » reste un signal de prix (liste interne non
  sourcée).

Faute de corpus de bouteilles réelles (#86), le taux de fausses alertes est
mesuré sur des vins dont l'authenticité n'est pas en cause
(`backend/src/market/authenticity-corpus.spec.ts`, qui échoue si ces nombres
ne correspondent plus) :

<!-- fausses-alertes:debut (vérifié par authenticity-corpus.spec.ts) -->

- couples vin × millésime du jeu `faits-publics` (797), lus à la date de leur première observation : 0 incohérence (0,0 %) ; 2 recommandations d'expertise (millésime antérieur à 1900, avertissement `millesime-improbable`), soit 0,3 % de signaux au total ;
- vins du référentiel sous leur nom et chacun de leurs alias, en 2015 et en NV quand il est autorisé (838 cas) : 0 alerte (0,0 %).

<!-- fausses-alertes:fin -->

Sur le jeu du 2026-11-01, avant les retraits de légalité (546 lignes,
370 couples), les nouvelles règles donnaient aussi 0 incohérence (8
recommandations d'expertise) ; les anciennes, 1 incohérence (Vega Sicilia
Único Reserva Especial NV, « NV hors Champagne ») et 3 alertes sur 327 cas
du référentiel (la Reserva Especial NV sous ses trois libellés). Ce taux ne dit rien des saisies réelles des membres (appellation
libre, fautes de frappe) : il sera remesuré sur le corpus de #86.

## Veille mensuelle automatique

Le jeu ne se met pas à jour tout seul : chaque nouveau fait est relevé,
contrôlé puis relu, comme la première fois. Depuis la veille automatique
(#200, #263), le relevé et le tri sont faits par un robot ; la relecture,
la signature et l'approbation restent humaines. Le workflow
`.github/workflows/veille-bouteilles.yml` ne fusionne rien et ne touche pas à
`main` : **rien n'entre en base avant l'approbation d'un responsable des
données** (`.github/CODEOWNERS` : `donnees/`, jeu, référentiel, fiches de
légalité, scripts, workflow). Pour que cette approbation bloque réellement la
fusion, la protection de la branche `main` doit exiger la revue des code
owners (« Require review from Code Owners ») ; pour que le robot puisse ouvrir
la PR, le dépôt doit autoriser les Actions à créer des pull requests
(Settings → Actions → « Allow GitHub Actions to create and approve pull
requests »). Ces deux réglages sont **à activer par un administrateur**, hors
du code. Priorité actuelle : **vins d'Espagne** (26 cuvées du référentiel :
Vega Sicilia, Pingus, Alión, Priorat, Rioja, Toro…), les autres régions ensuite.

### Étapes du robot (job `collecter`, le 1er du mois à 02:30 UTC, créneau « Visit-time » de Vinmonopolet, ou à la demande)

> **CI de la PR de veille.** Les commits et la PR sont poussés avec le jeton de
> la GitHub App de l'équipe, qui déclenche la CI (#276 ; installation :
> `docs/ci-cd.md`, « GitHub App de la veille »). Le client HTTP applique le
> `Visit-time` de robots.txt (UTC) avant chaque requête : hors créneau, ou si
> le créneau se ferme en cours de collecte, la source est ignorée avec son
> motif, sans garder de ligne. Une valeur illisible ferme aussi la source. Seul
> robots.txt est lu hors créneau, pour connaître cette règle.

1. **Collecte** : `node scripts/faits-publics/collecter.mjs --mois AAAA-MM --sortie <dossier>`
   lance chaque collecteur de `scripts/faits-publics/collecteurs/<id>.mjs`
   (contrat : `collecteurs/CONTRAT.md`) dont **tous les hôtes** ont une fiche
   `autorisé` valide au jour du relevé (`verifierSource`, usage « prix ») ;
   les autres sont ignorés et listés. Fenêtre : 36 mois avant la fin du mois →
   dernier jour du mois, borné à aujourd'hui. Chaque collecteur passe par le
   client `collecteurs/http.mjs` : robots.txt lu une fois par hôte et
   respecté (`Disallow`, `Crawl-delay`, `Visit-time`), cadence ≥ 2 s par hôte, User-Agent
   `PrestigeBottles-veille/1.0`, deux nouvelles tentatives sur 429/5xx, au
   plus 400 requêtes par source (`--max-requetes`), aucun cookie, redirections
   contrôlées hôte par hôte, journal `requests.log` (date, hôte, chemin,
   statut, ms : ni paramètre d'URL ni donnée personnelle). Le rapprochement au
   référentiel est **exact** (nom ou alias normalisé, `commun.mjs`) : un
   collecteur refuse plutôt que de deviner (pas de prix sans « vendu »
   explicite, pas de ligne sans page publique lue). Une clé du référentiel
   qui ouvre un libellé plus long n'est retenue que si chaque mot en plus est
   expliqué par ce vin (`motsExpliques` : mots génériques et mots vides,
   sigles d'appellation « AC », « DO », « DOCa », producteur, appellation
   — « St. » pour « Saint » —, classement, millésime, sa couleur, sa mention de
   vieillissement) ; un qualificatif d'un autre vin (`QUALIFICATIFS` : blanc,
   rosé, riserva, « Reserva Especial », « Gran Reserva » d'un vin sans cette
   mention au référentiel, second vin…) ou un nom de cuvée inconnu fait
   refuser le rapprochement. La veille du 2026-12-01 (PR #291) avait ainsi
   rattaché 25 prix de Vinmonopolet au mauvais vin (« Ch. Latour à Pomerol »
   → Château Latour, « Haut-Brion Blanc » et « Le Clarence » → Haut-Brion,
   « Brunello di Montalcino Riserva » → le Brunello, « La Grande Dame Rosé »,
   « Clos de l'Obac Miserere », « Hacienda Monasterio Reserva Especial »…) ;
   ces cas réels sont des tests (`vinmonopolet.node-test.mjs`). Un produit
   ainsi refusé va dans `<id>/hors-referentiel.json` avec
   `rapprochement_refuse` (vin le plus proche et mots en plus), même hors
   d'Espagne (Vinmonopolet, Munich Wine Company) : jamais vers un autre vin.
   Munich Wine Company publie chaque lot en deux champs (producteur, vin) :
   un lot rapproché sur son seul producteur n'est retenu que si ce vin
   explique aussi chaque mot du champ « vin » (`rapprocherLot` :
   « Ch. Haut-Brion » + « Blanc », « Ch. Mouton Rothschild » + « Aile
   d'Argent », « Pingus » + « PSI » sont refusés ; « Ch. Lafite Rothschild »
   + « Pauillac 1er Cru Classe » est retenu).
   Un libellé courant qui désigne bien un vin (« Unico Gran Reserva » de Munich
   Wine Company, « Penfolds Grange Bin 95 ») devient un alias du référentiel
   après relecture. Sortie : `<id>-<n>.json`
   (400 lignes au plus par fichier, format de collecte), `<id>/README.md`,
   `<id>/hors-referentiel.json` (vins vus mais absents du référentiel, sans
   citation), `collecte.json` (résumé par source : lignes, hors référentiel,
   requêtes, durée, erreurs). Une source qui échoue n'arrête pas les autres.
2. **Tri** : `node scripts/faits-publics/mettre-a-jour.mjs --collecte <dossier> --version <relevé> --jour <aujourd'hui> --sortie donnees/collectes/AAAA-MM`
   (sans `--ecrire`) applique les règles (`scripts/faits-publics/regles.mjs`)
   et les fiches de légalité, écarte les doublons du jeu existant (au plus
   12 lots par vente ; dans ce plafond, les vins espagnols du référentiel
   passent devant les autres : « Espagne d'abord ») et écrit, dans
   `donnees/collectes/AAAA-MM/` (versionné), les artefacts ci-dessous.
   Doublons de monopole : un prix dont la fiche (lieu + numéro d'article,
   `retailSheetKey`, même clé que `base-fiscale.spec.ts`) est déjà dans le jeu
   n'est jamais une nouvelle ligne, quels que soient son `lot_number` (vide
   dans les relevés d'avant la veille) et la forme de son URL : motif « déjà
   dans le jeu » au même prix, « fiche de monopole déjà dans le jeu » si le prix
   a changé (la ligne existante reste telle quelle ; 24 doublons dans la veille
   du 2026-12-01). Taux de frais à valider : une ligne marquée `a_valider` par
   son collecteur, ou dont la note dit `buyer_premium_basis: maximum_publie`
   (Auctionet : taux maximal de la plateforme, pas celui de la maison), est
   écartée avec le motif « taux de frais à valider » : la fiche de légalité
   exige de valider ce taux avant d'intégrer ces lignes, et le pipeline
   l'appliquerait au prix marteau comme un taux exact, sans le frais fixe de
   8 € par lot. Le collecteur retire le drapeau quand le taux est validé.
   - `rapport.json` : volumes (lues, ajoutées, existantes, retirées pour
     légalité), ventes conclues et prix de détail **comptés à part**, motifs
     de rejet, `compteurs` (lignes lues et ajoutées vendues en Espagne `ES`
     ou en euros `EUR`, lignes écartées sous le seuil de 50 € / 75 cl), cotes,
     couverture espagnole (cuvées et couples à 3 ventes
     distinctes sur 36 mois), état de la vérification ;
   - `rejets.json` : chaque ligne écartée ou retirée, avec son motif ;
   - `echantillon.json` : 20 lignes environ, tirées par source (hôte de la
     page) et par nature avec une graine fixe, sans citation : le même
     ensemble de lignes donne le même tirage, lu dans les fichiers bruts de la
     collecte ou dans `collecte/retenues.json` (#291 : tiré par fichier, le
     rejeu ne retrouvait que 9 des 23 lignes publiées et s'arrêtait en code 3
     après une vérification parfaite) ;
   - `verification.json` : gabarit « à signer » (jamais remplacé une fois
     signé ; les verdicts, le vérificateur et la date d'un gabarit précédent
     sont repris). Un passage qui remplacerait une vérification signée par un
     autre contenu, ferait disparaître une ligne déjà renseignée (verdict ou
     note) ou effacerait une signature saisie mais non valide (par exemple
     statut « signé » daté du 2026-11-31) s'arrête (code 4) **avant**
     d'écrire quoi que ce soit dans le dossier (#261) ; un gabarit sans aucune
     saisie est régénéré ;
   - `durees.json` : durée de chaque étape de l'outil et, à compléter à la
     main, les minutes de vérification.
3. **Artefacts versionnés** (`veille.mjs publier`) : `collecte.json`, par
   source `README.md`, `hors-referentiel.json` et `requests.log` (ignoré par
   `.gitignore`, `*.log` : le workflow l'ajoute avec `git add -f` après
   `veille.mjs journaux`, qui vérifie chaque ligne — date, hôte, chemin sans
   paramètre, statut, ms — et n'y admet rien qui ressemble à un secret ; le
   client n'envoie ni cookie ni identifiant, robots.txt et cadence restent
   ainsi vérifiables), et les
   **lignes retenues sans citation** (`collecte/retenues.json`) pour que
   l'écriture rejoue exactement le même tri après la signature (vérifié :
   0 champ différent sur 1 088 lignes). La collecte brute avec `evidence` et
   `audit.json` (citations ≤ 15 mots) ne sont **jamais** versionnés.
4. **Branche et PR** : commit sur `donnees/veille-AAAA-MM` (créée depuis
   `main`, ou mise à jour tant que la vérification n'est pas signée), puis
   PR « [DONNÉES] Veille bouteilles AAAA-MM : validez-vous ces N ventes (dont
   E espagnoles) ? » (`veille.mjs titre-pr` / `corps-pr`, labels
   `type: chore` et `epic: data`, relecteurs = responsables des données du
   CODEOWNERS) : résumé, sources et requêtes, tableau de l'échantillon à
   vérifier, checklist de validation, rappel des règles. Une collecte sans
   aucune source réussie fait échouer le job (pas de PR).

### Étapes humaines

5. **Vérification signée** : une personne relit chaque ligne de l'échantillon
   sur sa page et remplit `verification.json` (`confirmé`, `infirmé`,
   `non vérifiable`), puis le signe (`statut: "signé"`, nom, date) et pousse
   sur la branche de veille. **Seuil d'arrêt** : si plus de 25 % de
   l'échantillon n'est pas confirmé (ligne absente ou sans verdict comprise),
   l'outil s'arrête (code 3) et n'écrit rien : la collecte est à reprendre.
   En dessous, les lignes infirmées ou non vérifiables sont retirées.
6. **Écriture (job `ecrire`, automatique à la poussée d'une
   `verification.json`)** : si elle est signée (lue avec node), le workflow
   rejoue `mettre-a-jour.mjs --collecte donnees/collectes/AAAA-MM/collecte … --ecrire`
   avec la date du jour pour les fiches de légalité ; les verdicts
   s'appliquent à l'échantillon publié (`echantillon.json`), jamais à un
   nouveau tirage (`rapport.json`, `verification` : `tirage`,
   `tirageIdentique`, `lignesAbsentes`). Il supprime l'`audit.json` produit,
   régénère les blocs de la doc qui dépendent du jeu (couverture ; fausses
   alertes et `docs/demo/cotes-retirees-194.md` par
   `MAJ_RAPPORTS=1 npx vitest run backend/src/market/authenticity-corpus.spec.ts backend/src/market/cote-parity.spec.ts`),
   lance `npm test -- faits-publics base-fiscale authenticity-corpus cote-parity`
   et `npm run test:automation`, vérifie le backtest (`docs/demo/backtest-cotes.{md,json}` :
   s'il ne correspond plus, faute des taux BCE des nouvelles ventes dans
   l'instantané, le commentaire de la PR demande `npm run backtest:cotes -- --capturer`
   puis `npm run backtest:cotes` sur la branche avant la fusion), commit
   « chore(données): jeu AAAA-MM écrit après vérification signée
   (veille) », pousse et commente la PR. Non signée : commentaire
   « vérification non signée : rien d'écrit ». Un échec du tri (code 3 ou
   autre) est commenté et fait échouer le job.
7. **Référentiel et fiches** : parcourir `<source>/hors-referentiel.json`
   (vins espagnols à ajouter), revoir toute fiche de légalité de plus de
   11 mois et toute fiche provisoire (relue par un agent seul, valable
   jusqu'au 2026-12-31, #263) : une fiche non valide fait ignorer sa source
   à la collecte suivante et retire ses lignes à l'écriture.
8. **Approbation et fusion** : un responsable des données approuve la PR,
   puis fusion ; la base est synchronisée depuis `main`.

À la main, hors workflow : les mêmes commandes fonctionnent localement
(`collecter.mjs` vers un dossier temporaire, puis `mettre-a-jour.mjs`), par
exemple pour rejouer une source (`--sources bonhams`) ou tester un collecteur
sur ses fixtures (`npm run test:automation`).

Garde-fous de `mettre-a-jour.mjs` (#261) :

- lancé sans `--collecte` ni `--sortie` (simple bilan du jeu), il écrit dans un
  dossier temporaire neuf dont il affiche le chemin, jamais dans
  `donnees/collectes/` ; avec `--collecte` seul, dans `donnees/collectes/AAAA-MM/`
  (mois de `--version`) ;
- `--ecrire` sans `--collecte` (retrait de légalité) exige `--sortie` : les
  artefacts d'une écriture se versionnent ;
- `--version` et `--jour` (comme `--jour` de `collecter.mjs`, `--date`
  d'`export-cotes.mjs` et la date de `veille.mjs releve`) doivent être des
  jours AAAA-MM-JJ qui existent : « 2026-02-30 », lu jusque-là comme le
  2 mars, arrête le script (code 1).

Les prix de monopoles relevés une fois sortent du contexte « prix de détail »
après 90 jours. Une fiche déjà dans le jeu n'y entre pas une seconde fois
(voir le tri, étape 2) : la veille mensuelle la relit, mais ni son prix ni sa
date ne sont rafraîchis, et elle sort du contexte 90 jours après son premier
relevé (les 24 fiches relues le 2026-12-01 datent du 2026-10-19 ou du
2026-11-01). Remplacer la ligne existante par le relevé le plus récent, une
ligne par fiche, reste à décider par les responsables des données (#187, #199).

**2026-12, veille du 1er décembre (PR #291)** : relue avant signature, elle
portait quatre défauts du pipeline, corrigés depuis (échantillon tiré par
fichier, rapprochement qui avalait les qualificatifs, doublons de fiches de
monopole, drapeau `a_valider` perdu au tri). Le commit du robot reprenant
l'arbre de la branche par défaut, la collecte du mois est à **relancer**
(workflow à la demande, mois `2026-12`) une fois ces corrections fusionnées :
les lignes déjà publiées sur la branche portent les mauvais rattachements.
Rejeu simulé hors du dépôt sur les lignes de la PR, collecteurs corrigés :
27 produits refusés au rapprochement (les 25 mal rattachés, plus « Baron de
Chirel Reserva » et « Penfolds Grange Bin 95 »), 8 lignes Auctionet hors
référentiel (titre traduit « VALBUENA 5th YEAR »), 24 doublons de fiches
écartés, 338 lignes ajoutées (jeu 1 190 → 1 528) ; échantillon de 21 lignes
identique à la publication et au rejeu ; tests du jeu passés après
régénération des blocs, backtest à régénérer (taux BCE du 2026-12-01).

**2026-11** : `donnees/collectes/2026-11/` a été régénéré le 2026-11-12 par
l'outil à partir du relevé du 2026-11-01 (#187 : 7 prix de monopoles, rejoués
sur le jeu qui le précédait) avec les règles et les fiches du 2026-11-12 :
6 lignes retenues (Vinmonopolet), 1 refusée (Systembolaget), 288 lignes
existantes retirées pour légalité, 257 au total. La vérification de ce relevé,
d'abord faite par un agent, a été relue et **signée** le 2026-11-27 par
Paul Bast (paullz57, #263) : les 6 lignes sont confirmées sur leur page
(`verification.json`) ; les durées humaines restent inconnues (`null`).
`rapport.json` et `durees.json`, produits avant la signature, indiquent
encore une vérification non signée (`signee: false`, 0 ligne confirmée) :
ils n'ont pas été régénérés, faute du relevé source (`releve-2026-11-01.json`,
non versionné), et ses 6 lignes sont déjà dans le jeu.

**2026-11-23, retrait de Waddington's** (fiche passée `à demander`, revue de
#225) : passage de l'outil sans collecte,
`node scripts/faits-publics/mettre-a-jour.mjs --version 2026-11-01 --jour 2026-11-23 --sortie donnees/collectes/2026-11/retrait-waddingtons --ecrire`.
Artefacts dans `donnees/collectes/2026-11/retrait-waddingtons/` : 90 lignes
retirées pour légalité (`rejets.json`), aucune ajoutée (échantillon vide),
167 au total, 0 cote. La version du jeu reste 2026-11-01 (aucun nouveau
relevé). En base, les observations de ces lignes sont exclues à la
synchronisation suivante (« Lignes retirées du jeu »).

**2026-11-23, collecte « Espagne d'abord »** (branche `donnees/collecte-2026-11-23`) :
relevé par agents sur quatre sites autorisés (Bonhams 6 849 lignes lues,
Baghera/wines 875 — vente « Dear pebbles » en EUR d'après l'en-tête du PDF, corrigée
le jour même —, Munich Wine Company 64, Hôtel des ventes d'Avignon 176),
trié par l'outil avec le plafond de 12 lots par vente où les vins espagnols
passent devant : **1 088 lignes ajoutées** (jeu 167 → 1 255), 50 cotes dont 13
espagnoles (Vega Sicilia Único 1990 à 2010, Reserva Especial, La Rioja Alta 904
et 890, Castillo Ygay 2010), 6 876 lignes écartées (`rejets.json`, surtout le
plafond par vente). Artefacts dans `donnees/collectes/2026-11/collecte-2026-11-23/`
(`collecte/retenues.json` : les 1 088 lignes retenues sans citation, pour rejouer
`--ecrire`). Les 35 lignes Auctionet attendent le taux de frais exact des maisons.
**Écrit le 2026-11-24** après vérification signée (`verification.json`) :
82 lignes relues sur leur page par des vérificateurs indépendants des
collecteurs (deux tirages : 56 lignes, puis 46 après le retrait de Baghera) ;
5 lignes infirmées et 2 invérifiables, toutes de **Baghera/wines**, dont les
PDF de résultats confondent les cuvées du DRC (Montrachet, Richebourg,
Romanée-Saint-Vivant, marc) sous « Romanée-Conti » et groupent des lots sans
quantité ni format : la source entière est retirée de ce lot (`retirer.txt`,
65 lignes), le collecteur automatique la reprendra. Tirage final 46/46
confirmé. Résultat : **1 023 lignes ajoutées**, jeu à 1 190 lignes, 48 cotes dont
13 espagnoles ; premier backtest mesurable (24 ventes estimées, erreur médiane
≈ 8 %, `docs/demo/backtest-cotes.md`). Relecture humaine de la signature à
faire (#263).

**Export** : `npm run export:cotes` produit, de façon déterministe (même jeu,
même date : même fichier), les cotes et les ventes qui les fondent, avec les
prix de détail à part (`--csv <dossier>` : `cotes-ventes.csv` et
`prix-detail.csv`). Description des colonnes de la base :
[dictionnaire-donnees.md](dictionnaire-donnees.md).

### Format de collecte

Un fichier = un tableau JSON ; un élément = un prix pour **une** bouteille du
format, avec la page effectivement lue. `wine_name` et `producer` sont copiés
du référentiel ; l'outil reprend le type, la référence et la licence.

```json
{
  "wine_name": "Vega Sicilia Único",
  "producer": "Vega Sicilia",
  "vintage": "2010",
  "kind": "enchere_frais_inclus",
  "price": 1250,
  "currency": "USD",
  "format": "bouteille",
  "lot_quantity": 6,
  "buyer_premium_pct": 25,
  "observed_at": "2026-03-28",
  "country": "US",
  "venue": "Acker, New York",
  "sale_name": "Nom de la vacation",
  "lot_number": "1234",
  "url": "https://… (page publique lue)",
  "license": "Fait public publié par Acker (communiqué), cité avec sa source",
  "source_title": "Titre de la page",
  "source_published_at": "2026-03-30",
  "evidence": "phrase de la page contenant le prix, 15 mots au plus",
  "notes": "Prix du lot 7 500 USD ÷ 6 ; frais inclus selon la page."
}
```

`a_valider` (facultatif, jamais écrit dans le jeu) : posé par un collecteur
quand un élément du prix reste à valider (Auctionet : taux de frais maximal
de la plateforme) ; le tri écarte la ligne (« taux de frais à valider »).

`kind` : `enchere_frais_inclus` (la page dit que le prix inclut la commission
acheteur, ou le montant est un marteau rond majoré du taux publié — à dire
dans `notes`), `enchere_marteau` (prix « adjugé » avec le taux de frais publié
pour la vente dans `buyer_premium_pct`), `transaction_bourse` (Liv-ex, caisse
÷ 12, in bond), `prix_marchand` (prix public d'un monopole d'État, TTC).
Les exemples des valeurs illustrent le format, ce ne sont pas des faits.

## Ajouter ou corriger des lignes

1. Lire la page, vérifier que le fait entre dans les règles ci-dessus et que
   le site a une fiche de légalité `autorisé` de moins de 12 mois (sinon,
   d'abord créer ou revoir la fiche, « Sources et légalité »).
2. Ajouter un objet au tableau `FAITS_PUBLICS` : nom exact du vin et du
   producteur dans `referentiel.data.ts` (sinon ajouter d'abord le vin au
   référentiel), prix d'une bouteille du format, date de la vente, URL de la
   page lue, `external_ref` unique et stable
   (`maison:date:lot:vin:millésime:format`), pour une enchère l'origine de
   l'information sur les frais (`buyer_premium_basis`), note de conversion et
   de déduction dans `notes`.
3. Mettre à jour `FAITS_PUBLICS_VERSION` (date du relevé le plus récent).
4. `npm test -- faits-publics` : champs, URL, référentiel exact, gabarit
   d'import, puis synchronisation complète en mémoire (aucun refus, rejeu sans
   doublon).

Après déploiement, la synchronisation quotidienne écrit les nouvelles lignes ;
un administrateur peut la lancer tout de suite
(`POST /api/market/sync` avec `{ "sourceId": "faits-publics" }`).

## Lignes retirées du jeu (légalité, ayant droit)

Le connecteur rend le jeu **complet** à chaque synchronisation
(`ConnectorOutput.dataset` : toutes les `external_ref`). Une observation
`faits-publics` déjà écrite dont la référence n'y figure plus est exclue des
cotes (`excluded = true`, `exclusion_reason` = « retirée du jeu de données de
la source (version …) ») et la synthèse de son millésime est recalculée
(`backend/src/market-data/dataset-withdrawal.ts`, Supabase et mémoire, tests
`dataset-withdrawal.spec.ts`). L'historique des cotes (`wine_valuations`)
recopie source, prix, date, maison et référence des ventes retenues : les
lignes qui citent une observation sortie du jeu sont supprimées à chaque
synchronisation (une suppression interrompue est reprise à la suivante) et
le recalcul réécrit le point courant sans elles ; le détail `comparables`
n'est de toute façon lisible que par le serveur (migration
`20261123000400_historique_cotes_comparables_prive.sql`). Le mécanisme est
idempotent, ne lit aucune autre source et ne lève jamais une exclusion
manuelle ; une ligne revenue dans le jeu (fiche de nouveau « autorisé ») est
réintégrée. Une collecte partielle n'exclut rien, pas plus qu'un passage
coupé par le budget du cron (observations reportées au passage suivant,
`docs/market-data.md`, « Synchronisation »).

Retrait sur demande d'un ayant droit :

1. Supprimer les lignes concernées de `faits-publics.data.ts` (filtrer par
   `venue` ou par domaine d'`url`), ou passer la fiche du site à
   `à demander` / `refusé` et relancer
   `mettre-a-jour.mjs --sortie donnees/collectes/AAAA-MM/retrait-<source> --ecrire`
   (`--sortie` exigé sans `--collecte`, #261).
2. Après déploiement, lancer la synchronisation de la source
   (`POST /api/market/sync` avec `{ "sourceId": "faits-publics" }`) ou
   attendre la synchronisation quotidienne : les observations retirées sont
   exclues, les lignes d'historique des cotes qui les citent supprimées et
   les synthèses recalculées. Aucune requête SQL à écrire.
3. Contrôle : `select exclusion_reason, count(*) from public.market_observations
   where source_id = 'faits-publics' group by 1;`, et la requête sur
   `wine_valuations` de [l'ordre de déploiement](deployment.md#ordre-de-déploiement--migrations-avant-le-code-225)
   (étape 4, 0 ligne attendue).
