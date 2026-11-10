# Demandes d'accès aux données de ventes — modèles prêts à envoyer

Les résultats d'enchères ne sont disponibles par aucune API ouverte. Le seul chemin propre est de **demander l'accord écrit** de la maison de ventes ou de la plateforme. Ces modèles sont à envoyer par un membre de l'équipe ; aucun envoi n'a encore été fait.

Rangez chaque réponse dans le registre en bas de page : l'accord doit être archivé avant toute ingestion.

## Questions à poser à chaque fournisseur

1. Quelles données pouvez-vous partager : lots adjugés, prix marteau, frais acheteur, date, état, provenance, format ?
2. Sous quelle forme : export CSV par vente, flux, API ?
3. Avec quel historique (12 ou 24 mois ?) et à quelle fréquence de mise à jour ?
4. Avons-nous le droit de **stocker** ces données, de **calculer** une estimation et d'**afficher** une fourchette avec la référence de la vente et le nom de votre maison ?
5. Pour quelle durée, et que devient la donnée après résiliation ?
6. Quel coût ? Existe-t-il un essai sur une vente ou un échantillon d'une trentaine de références ?

## Modèle 1 — Maison de ventes régionale (ex. Dupont & Associés)

> **À :** contact@dupontassocies.com
> **Objet :** Résultats de vos ventes de grands vins — demande de partenariat de données (projet étudiant)
>
> Madame, Monsieur,
>
> Nous sommes une équipe d'étudiants (Epitech) qui développe Prestige Bottles, un outil d'estimation de la valeur de revente des vins et champagnes, fondé uniquement sur des ventes réellement conclues et sourcées.
>
> Vos ventes de grands vins et spiritueux, avec des catalogues détaillant l'état et la provenance, sont exactement le type de références dont une estimation honnête a besoin. Accepteriez-vous de nous transmettre les résultats de vos dernières ventes de vins, par exemple sous forme de fichier (lot, désignation, millésime, format, nombre de bouteilles, prix d'adjudication, frais acheteur, date) ?
>
> En retour, chaque estimation qui s'appuie sur vos résultats citerait votre maison et la vente concernée, avec un lien vers votre site. Nous respecterons strictement le périmètre que vous fixerez (durée, affichage, usage).
>
> Nous pouvons vous présenter le prototype en visioconférence.
>
> Bien cordialement,
> [Prénom Nom], pour l'équipe Prestige Bottles — [e-mail], [téléphone]

## Modèle 2 — Plateforme d'enchères en ligne (ex. iDealwine)

> **Objet :** Demande d'autorisation de réutilisation de résultats d'adjudication (projet étudiant)
>
> Madame, Monsieur,
>
> Vos conditions générales (section XVI) réservent à iDealwine la reproduction et la réutilisation de votre base, y compris les cotes et l'historique des prix. Nous ne collectons donc aucune de vos données sans votre accord.
>
> Notre équipe d'étudiants développe un outil qui aide les collectionneurs à comprendre la valeur de revente d'une bouteille et à voir les preuves derrière une estimation. Serait-il envisageable d'obtenir, pour un test limité (une trentaine de références, sur 12 mois), un accès à des résultats d'adjudication, sous la forme et aux conditions que vous jugerez appropriées ? Nous pouvons aussi étudier un partenariat où l'utilisateur est orienté vers votre service d'estimation ou de vente.
>
> Bien cordialement,
> [Prénom Nom] — [e-mail]

## Modèle 3 — Bourse ou agrégateur (Liv-ex, Wine-Searcher)

> **Objet :** Demande de devis — accès aux données de prix pour un pilote limité
>
> Bonjour,
>
> Nous préparons un pilote d'estimation de valeur de revente de vins (France, bouteilles à partir de 50 €, environ 50 références). Pourriez-vous nous indiquer les conditions d'un accès à vos données de prix et de transactions : périmètre, format (API ou export), droits de stockage et d'affichage d'une fourchette dérivée, coût d'un essai et d'une licence à 50, 500 et 5 000 références ?
>
> Merci,
> [Prénom Nom] — [e-mail]

## Registre des demandes

| Fournisseur | Envoyé le | Par | Réponse | Périmètre accordé | Référence de l'accord (champ `license`) |
| --- | --- | --- | --- | --- | --- |
| Dupont & Associés | — | — | — | — | — |
| iDealwine | — | — | — | — | — |
| Interencheres / Drouot | — | — | — | — | — |
| Liv-ex | — | — | — | — | — |
| Wine-Searcher | — | — | — | — | — |

## En attendant une réponse

- Les estimations restent en « données insuffisantes » : aucun prix n'est recopié depuis ces sites.
- Un **résultat que vous possédez vous-même**, par exemple le bordereau d'une vente où vous avez acheté ou vendu, peut être importé via la page admin « Sources de données ». Le champ `license` indique alors son origine, par exemple « bordereau personnel ».
