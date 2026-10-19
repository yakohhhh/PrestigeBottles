# Faits publics sourcés (`faits-publics`)

Sans contrat avec Liv-ex, Wine-Searcher ou une maison de ventes, aucune source
ouverte ne publie de **vente conclue** de grand vin (voir
[pipeline-donnees.md](pipeline-donnees.md)) : la cote resterait vide. Les
acteurs établis ont bâti leurs bases sur des ventes réelles, qu'ils opèrent
(Liv-ex est une bourse, iDealwine et Acker vendent aux enchères), qu'ils
agrègent (Wine-Searcher indexe les tarifs de dizaines de milliers de
marchands, qui ont intérêt à y figurer) ou qu'ils compilent sous licence. Une partie de ces ventes est **publiée** par
ceux qui les réalisent : communiqués de résultats des maisons de ventes,
articles de presse spécialisée, transactions commentées par Liv-ex sur son
blog. Ce jeu de données reprend ces faits publiés, un par un, avec leur source.

Code : `backend/src/market-data/faits-publics.data.ts` (le jeu),
`backend/src/market-data/connectors/faits-publics.connector.ts` (la source),
`backend/src/market-data/connectors/faits-publics.spec.ts` (les contrôles),
migration `supabase/migrations/20261019000500_source_faits_publics.sql`.

## Couverture (version 2026-10-19)

<!-- couverture -->

Ces chiffres sont recalculés par les tests à chaque modification du jeu
(`faits-publics.spec.ts`, section « synchronisation complète »).

## Ce qui entre, ce qui n'entre pas

Entre, une ligne par fait, avec l'URL de la page lue :

1. **Résultats d'enchères** annoncés par la maison de ventes elle-même
   (communiqué, page de résultats) ou rapportés par un média identifié
   (Decanter, Wine Spectator, The Drinks Business, articles de Wine-Searcher,
   Gazette Drouot, presse économique) : prix réellement payé pour un lot
   identifié, ramené à une bouteille du format (prix du lot ÷ nombre de
   bouteilles). Nature `enchere_frais_inclus` quand la source précise que le
   prix inclut la commission acheteur, sinon `enchere_marteau`.
2. **Transactions de bourse** explicitement publiées (« a traité à … ») par
   Liv-ex dans ses articles publics ou par la presse : prix de la caisse
   ramené à la bouteille, `transaction_bourse`.
3. **Prix publics des monopoles d'État** (Systembolaget, Vinmonopolet, Alko,
   SAQ, LCBO…) relevés sur la fiche produit, millésime affiché :
   `prix_marchand`, contexte de marché, jamais une vente.

N'entrent pas : estimations avant-vente, lots invendus, lots mixtes (plusieurs
vins ou millésimes) sans prix unitaire publié, cotes, moyennes et indices,
offres et demandes de bourse, ventes de charité (prix sans rapport avec le
marché), prix des barriques des Hospices de Beaune, et toute donnée venant de
Vivino, CellarTracker, des pages de prix de Wine-Searcher, de la cote
iDealwine ou d'une page derrière connexion ou abonnement. Aucun robot : chaque
page est lue par une personne (ou un agent qui la lit comme une personne), une
fois.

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
- **Précision** : un article arrondit parfois un prix ; le texte de la page
  précise rarement l'état des bouteilles (toujours `non-renseigne`).
- **Fraîcheur** : le jeu ne se met à jour qu'en revue de code. Il amorce la
  base ; il ne remplace ni un flux licencié ni les ventes de la plateforme.

## Ajouter ou corriger des lignes

1. Lire la page, vérifier que le fait entre dans les règles ci-dessus.
2. Ajouter un objet au tableau `FAITS_PUBLICS` : nom exact du vin et du
   producteur dans `referentiel.data.ts` (sinon ajouter d'abord le vin au
   référentiel), prix d'une bouteille du format, date de la vente, URL de la
   page lue, `external_ref` unique et stable
   (`maison:date:lot:vin:millésime:format`), note de conversion dans `notes`.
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
