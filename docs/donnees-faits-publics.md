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

## Couverture (version 2026-11-01)

<!-- couverture:debut (généré depuis faits-publics.data.ts) -->

| Nature | Lignes | Dont 36 derniers mois |
| --- | ---: | ---: |
| Enchère, frais acheteur inclus (`enchere_frais_inclus`) | 324 | 249 |
| Prix public de monopole (TTC) (`prix_marchand`) | 123 | 123 |
| Enchère, prix marteau (+ taux de frais publié) (`enchere_marteau`) | 83 | 83 |
| Transaction de bourse (in bond) (`transaction_bourse`) | 16 | 16 |
| **Total** | **546** | **471** |

Répartition par année : 2010 (1), 2020 (14), 2021 (36), 2022 (9), 2023 (40), 2024 (99), 2025 (119), 2026 (228).

Maisons de ventes, bourse et monopoles (20) : Waddington's (90), Acker (73), Systembolaget (61), Sotheby's (48), Vinmonopolet (46), Millon (45), Strauss & Co (30), Baghera/wines (26), Christie's (22), Zachys (17), Hôtel des Ventes de Lyon (16), Liv-ex (16), Bonhams (14), Hôtel des Ventes Bordeaux Quinconces (12), LCBO (11), Hôtel des ventes d'Avignon (10), SAQ (5), Hart Davis Hart (2), Finarte (1), Langton's (1).

Pages sources par site (24 sites, 336 pages) : wineindustryadvisor.com (81), waddingtons.ca (78), systembolaget.se (61), vinmonopolet.no (46), millon.com (45), decanter.com (42), straussart.co.za (30), auction.zachys.com (17), wineinvestment.com (17), liv-ex.com (16), lyon-encheres.fr (16), thedrinksbusiness.com (16), bonhams.com (12), hdv-quinconces.com (12), macaubusiness.com (12), wine.waddingtons.ca (12), lcbo.com (11), avignon-encheres.com (10), saq.com (5), sothebys.com (2), winespectator.com (2), businesswire.com (1), endeavourgroup.com.au (1), winenews.it (1).

93 vins du référentiel, 370 couples vin × millésime.

Couples vin × millésime avec au moins 3 ventes conclues sur 36 mois (donc une cote publiée) : Antinori Tignanello 2016 (6), Dominus 2013 (6), Louis Roederer Cristal Rosé 2012 (6), Sassicaia 2017 (6), Château Lafite Rothschild 1870 (5), Château Margaux 2005 (5), Krug Grande Cuvée NV (5), Louis Roederer Cristal 2012 (5), Sassicaia 2015 (5), Sassicaia 2016 (5), Domaine de la Romanée-Conti La Tâche 1999 (4), Domaine de la Romanée-Conti Romanée-Conti 1999 (4), Louis Roederer Cristal 2008 (4), Sassicaia 2018 (4), Sassicaia 2019 (4), Château Lafite Rothschild 1869 (3), Château Latour 1900 (3), Château Latour 1961 (3), Dom Pérignon 1996 (3), Dom Pérignon P2 2002 (3), Domaine de la Romanée-Conti La Tâche 1971 (3), Domaine de la Romanée-Conti La Tâche 1990 (3), La Rioja Alta Gran Reserva 904 2010 (3), Louis Roederer Cristal 2009 (3), Petrus 1990 (3), Salon Blanc de Blancs Le Mesnil 1996 (3), Sassicaia 2014 (3), Sassicaia 2020 (3), Sassicaia 2021 (3).

<!-- couverture:fin -->

Ces chiffres décrivent la version du jeu ; à chaque modification, les tests
(`faits-publics.spec.ts`) vérifient que chaque ligne traverse le pipeline sans
refus et que les cotes publiées correspondent exactement aux millésimes ayant
au moins 3 ventes conclues sur 36 mois.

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
   (Decanter, Wine Spectator, The Drinks Business, articles de Wine-Searcher,
   Gazette Drouot, presse économique) : prix réellement payé pour un lot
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
3. **Prix publics des monopoles d'État** (Systembolaget, Vinmonopolet, Alko,
   SAQ, LCBO…) relevés sur la fiche produit, millésime affiché :
   `prix_marchand`, contexte de marché, jamais une vente.

N'entrent pas : estimations avant-vente, lots invendus, lots mixtes (plusieurs
vins ou millésimes) sans prix unitaire publié, prix « autour de » ou en
fourchette, cotes, moyennes et indices, offres et demandes de bourse, ventes
de charité (prix sans rapport avec le marché), prix des barriques des Hospices
de Beaune, et toute donnée venant de Vivino, CellarTracker, des pages de prix
de Wine-Searcher, d'une page derrière connexion ou abonnement, ou d'une page
que l'éditeur réserve à ses membres (« Premium content » de Liv-ex, même
servie sans connexion). Aucun robot : chaque page est lue une fois, comme le
ferait une personne.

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
  observation (quantités additionnées) : une seule vacation ne peut pas, à
  elle seule, fournir les 3 ventes d'une cote.
- **Prix marteau** (ventes françaises, « adjugé ») : retenus seulement avec
  le taux de frais acheteur publié pour la vente, que le pipeline ajoute
  (`buyer_premium_pct`) ; sans taux, un prix marteau serait d'environ 25 %
  inférieur aux prix frais inclus et fausserait la cote. Les lots vendus
  « TVA récupérable » (TVA en sus du marteau) sont écartés.
- **Millésimes** : antérieurs à 1800, ils sont refusés par le pipeline et ne
  sont pas relevés.
- **Prix publics** : seulement des prix TTC d'un jour connu (la liste
  mensuelle de BC Liquor, hors taxes, est écartée).

## Fondement (à faire valider par un juriste avant la mise en production)

Ce n'est pas un avis juridique ; voici le raisonnement retenu.

- **Un prix est un fait.** Le prix d'un lot, sa date, son numéro et le nom de
  la maison ne sont pas des œuvres : le droit d'auteur ne les protège pas. Le
  jeu ne reproduit aucun texte, aucune image, aucune description de lot ;
  seuls le titre de la page et son URL sont gardés, comme référence.
- **Droit des bases de données** (code de la propriété intellectuelle,
  art. L341-1 et L342-1 à L342-3) : le producteur d'une base peut interdire
  l'extraction d'une partie substantielle de son contenu, ou l'extraction
  répétée et systématique de parties qui excède l'usage normal. Ici, quelques
  lots par vente, choisis à la main dans des pages destinées à la diffusion
  (communiqués de presse, articles), sans robot ni balayage d'un catalogue :
  ni partie substantielle, ni extraction systématique.
- **Conditions d'utilisation** : aucune API ni aucun site dont les conditions
  interdisent la réutilisation des prix n'est utilisé (Vivino, cote
  iDealwine…).
- **Traçabilité** : chaque observation garde son URL, sa licence
  (`license`) et, dans `raw`, le titre et la date de la page source. N'importe
  quel chiffre affiché peut être rapproché de sa publication d'origine.

## Conventions de prix

Le pipeline commun s'applique (voir [pipeline-donnees.md](pipeline-donnees.md),
« Convention de prix ») ; spécificités de ce jeu :

- devise **telle que publiée** (HKD, USD, GBP, CHF, EUR, SEK…), convertie au
  taux BCE du jour de la vente ;
- un prix de lot (« 12 bouteilles adjugées 120 000 HKD ») devient 10 000 HKD
  par bouteille, `lot_quantity: 12` ; un lot de magnums reste en `magnum` et
  le pipeline le ramène à 75 cl ;
- transactions Liv-ex : prix **in bond** (hors droits et TVA, `includes_vat:
  false`). Ils restent des ventes conclues, comme pour le connecteur Liv-ex
  sous licence, mais sont plus bas qu'un prix TTC : la cote mêlant enchères et
  bourse est légèrement tirée vers le bas ;
- prix des monopoles : TTC (`includes_vat: true`), prix du jour du relevé ;
  au-delà de 90 jours ils sortent du contexte « prix de détail ».

## Limites

- **Volume** : quelques centaines de faits. La plupart des couples
  vin × millésime ont moins de 3 ventes sur 36 mois : leur estimation reste
  `donnees-insuffisantes`, avec la dernière vente connue affichée. C'est voulu :
  aucune cote n'est extrapolée.
- **Biais de sélection** : la presse et les communiqués mettent en avant les
  records et les lots phares ; les ventes ordinaires sont sous-représentées.
- **Concentration** : les pages de lots publiques sont rares ; une maison
  (Waddington's, Toronto, prix en dollars canadiens) fournit une grande part
  des ventes récentes de Sassicaia, Cristal ou Dominus. Ce sont de vraies
  ventes, mais d'un seul marché.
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

- couples vin × millésime du jeu `faits-publics` (370), lus à la date de leur première observation : 0 incohérence (0,0 %) ; 8 recommandations d'expertise (millésime antérieur à 1900, avertissement `millesime-improbable`), soit 2,2 % de signaux au total ;
- vins du référentiel sous leur nom et chacun de leurs alias, en 2015 et en NV quand il est autorisé (327 cas) : 0 alerte (0,0 %).

<!-- fausses-alertes:fin -->

Avant ces règles, la même mesure donnait 1 incohérence sur les couples du
jeu (Vega Sicilia Único Reserva Especial NV, « NV hors Champagne ») et
3 alertes sur 327 cas du référentiel (la Reserva Especial NV sous ses trois
libellés). Ce taux ne dit rien des saisies réelles des membres (appellation
libre, fautes de frappe) : il sera remesuré sur le corpus de #86.

## Mise à jour mensuelle

Le jeu ne se met pas à jour tout seul : chaque nouveau fait doit être relevé,
contrôlé puis relu, comme la première fois. Une tâche planifiée le fait chaque
mois (début de mois) et ouvre une PR ; rien n'entre en base avant sa fusion.
Priorité actuelle : **vins d'Espagne** (26 cuvées du référentiel : Vega Sicilia,
Pingus, Alión, Priorat, Rioja, Toro…), les autres régions ensuite.

1. **Collecte** : des agents de recherche relèvent les ventes publiées depuis
   la version précédente, avec les règles de cette page, au format de collecte
   (gabarit d'import + `source_title`, `source_published_at`, `evidence`
   — citation de 15 mots au plus, jamais versionnée —, `notes`), dans un
   dossier hors du dépôt.
2. **Tri** : `node scripts/faits-publics/mettre-a-jour.mjs --collecte <dossier> --echantillon 20`
   applique les règles (`scripts/faits-publics/regles.mjs`, testées par
   `npm run test:automation`), écarte les doublons du jeu existant et
   produit `rapport.json` (retenues, écartées avec motif), `audit.json` et un
   échantillon à relire.
3. **Contrôle indépendant** : un vérificateur qui n'a pas collecté relit
   l'échantillon sur les pages sources ; les lignes fausses ou invérifiables
   sont listées dans un fichier (`external_ref` ou URL).
4. **Écriture** : `… --retirer <fichier> --ecrire` réécrit
   `faits-publics.data.ts` (les lignes existantes restent telles quelles) et
   la couverture de cette page ; puis `npm test -- faits-publics`.
5. **PR** sur une branche `donnees/faits-publics-AAAA-MM`, avec le rapport du
   tri et du contrôle ; fusion après relecture, comme le reste du code.

Les prix de monopoles relevés une fois sortent du contexte « prix de détail »
après 90 jours : la collecte mensuelle les relève de nouveau.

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

`kind` : `enchere_frais_inclus` (la page dit que le prix inclut la commission
acheteur, ou le montant est un marteau rond majoré du taux publié — à dire
dans `notes`), `enchere_marteau` (prix « adjugé » avec le taux de frais publié
pour la vente dans `buyer_premium_pct`), `transaction_bourse` (Liv-ex, caisse
÷ 12, in bond), `prix_marchand` (prix public d'un monopole d'État, TTC).
Les exemples des valeurs illustrent le format, ce ne sont pas des faits.

## Ajouter ou corriger des lignes

1. Lire la page, vérifier que le fait entre dans les règles ci-dessus.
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

## Retrait sur demande d'un ayant droit

1. Supprimer les lignes concernées de `faits-publics.data.ts` (filtrer par
   `venue` ou par domaine d'`url`).
2. Exclure les observations déjà écrites (elles ne sont plus réécrites, mais
   restent en base tant qu'on ne les exclut pas) :

   ```sql
   update public.market_observations
      set excluded = true, exclusion_reason = 'retrait à la demande de l''ayant droit'
    where source_id = 'faits-publics' and url like 'https://www.exemple-maison.com/%';
   ```

3. Les synthèses des millésimes touchés se recalculent à la synchronisation
   suivante (ou via la synchronisation forcée de la source).
