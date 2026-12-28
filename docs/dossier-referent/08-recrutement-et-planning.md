# Recrutement et planning des entretiens (priorité 2)

Objectif : **11 entretiens en 2 semaines**, couvrant les 5 profils, notés dans les fiches `entretiens/E01…E11`, puis synthétisés par `npm run entretiens:synthese`. Au 19 octobre 2026, **aucun contact n'a été pris** : les tableaux ci-dessous sont à remplir.

## Où trouver chaque profil

| Profil | Fiches | Où chercher | Message |
| --- | --- | --- | --- |
| Caviste | E01, E02 | Cavistes indépendants proches de l'équipe ; passer en boutique en heure creuse | A |
| Collectionneur (20 à 200 bouteilles de garde) | E03–E05 | Entourage, clubs de dégustation, clients recommandés par les cavistes, forum La Passion du Vin (demander l'accord des modérateurs avant de publier) | B |
| Vendeur occasionnel (héritage, cave à écouler) | E06, E07 | Entourage ; maisons de ventes qui pourraient orienter des vendeurs volontaires. Ne jamais demander de coordonnées de clients à un tiers. | B |
| Acheteur régulier (enchères, sites en ligne) | E08, E09 | Clubs, forums d'amateurs (avec autorisation), entourage | B |
| Professionnel de la vente | E10, E11 | Dupont & Associés (contact déjà identifié), une autre étude de commissaire-priseur, un courtier | C |

## Messages de prise de contact

**A — Caviste (de vive voix ou par écrit)**

> Bonjour, nous sommes étudiants à Epitech et nous travaillons sur un outil qui aide les particuliers à connaître la valeur de revente de leurs bouteilles. Nous ne vendons rien : nous cherchons à comprendre comment vous estimez et rachetez des bouteilles d'occasion. Accepteriez-vous un échange de 30 minutes, quand cela vous arrange ?

**B — Particulier (collectionneur, vendeur, acheteur)**

> Bonjour [Prénom], avec mon équipe d'étudiants nous étudions comment les amateurs de vin estiment ou revendent leurs bouteilles. Aurais-tu 30 minutes pour me raconter la dernière fois que tu as cherché la valeur d'une bouteille, ou que tu en as acheté ou vendu une ? Ce n'est pas un démarchage, et tes réponses resteront anonymes.

**C — Professionnel de la vente**

> Madame, Monsieur, nous sommes une équipe d'étudiants (Epitech) qui conçoit un outil d'estimation de la valeur de revente des vins, fondé uniquement sur des ventes conclues et sourcées. Votre regard de professionnel nous serait précieux : frais, expertise, lots refusés, données de résultats. Accepteriez-vous un entretien de 30 minutes ?

## Entretiens à Barcelone

Pour les entretiens en Espagne (#216 : au moins 10 personnes, dont 3 professionnels), utiliser [10-guia-entrevista-es.md](10-guia-entrevista-es.md) : messages A, B et C en castillan, information sur la protection des données en deux couches (LOPDGDD art. 11, AEPD), texte de consentement et version courte pour les professionnels. Les messages ci-dessus restent ceux du terrain français.

## Texte à lire au début de chaque entretien

> Merci de nous accorder ce temps. Nous testons une idée, nous ne vendons rien et vos réponses n'engagent à rien. Nous prenons des notes anonymisées, conservées par l'équipe jusqu'à la fin du projet, puis supprimées. Acceptez-vous la prise de notes ? Acceptez-vous un enregistrement audio, qui est facultatif ? Vous pouvez arrêter à tout moment.

Renseigner `consentement_notes` et `consentement_audio` dans la fiche. Sans accord pour les notes, pas de verbatim.

## Planning proposé

| Jour | Action | Livrable |
| --- | --- | --- |
| J1 | Répartir les 11 fiches entre binômes (un qui interroge, un qui note) ; envoyer les messages | Colonne « Contacté le » remplie |
| J2–J3 | Relances ; fixer les rendez-vous | Statut `confirme` |
| J3–J10 | Entretiens (30 à 40 min) ; fiche remplie dans les 24 h | Statut `realise`, faits étiquetés |
| J10 | `npm run entretiens:synthese` ; relecture croisée par une personne qui n'a pas mené l'entretien | `entretiens/synthese.md` |
| J11 | Décisions sur H1, H2 et H3, uniquement si la règle est atteinte, sinon prolonger | Registre des décisions (grille) |

## Répartition proposée (à confirmer)

| Binôme pressenti | Fiches | Raison |
| --- | --- | --- |
| Adrien + Gabin | E03–E05 (collectionneurs) | Connaissance du prototype pour la démonstration (question 9) |
| Ayman + Kelyan | E01, E02, E06, E07 | Contacts en boutique et dans l'entourage |
| Paul + Matteo | E08–E11 | Matteo connaît le catalogue et le panier, utile face aux acheteurs ; Paul la conformité, utile face aux professionnels |

## Suivi

| Fiche | Profil | Binôme | Contacté le | Statut | Date |
| --- | --- | --- | --- | --- | --- |
| E01 | caviste | | | à contacter | |
| E02 | caviste | | | à contacter | |
| E03 | collectionneur | | | à contacter | |
| E04 | collectionneur | | | à contacter | |
| E05 | collectionneur | | | à contacter | |
| E06 | vendeur occasionnel | | | à contacter | |
| E07 | vendeur occasionnel | | | à contacter | |
| E08 | acheteur régulier | | | à contacter | |
| E09 | acheteur régulier | | | à contacter | |
| E10 | professionnel de la vente | | | à contacter | |
| E11 | professionnel de la vente | | | à contacter | |
