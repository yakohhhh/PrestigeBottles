# Registre de conformité Espagne (#207)

> **Statut : NON VALIDÉ.** Ce registre est un relevé de textes, pas un avis
> juridique. Aucun juriste ne l'a relu (voir « Validation »). Le mentor refuse
> l'argument « l'Espagne est moins restrictive » : chaque ligne s'appuie sur
> l'article lu, pas sur une impression.

Textes lus le **2026-12-07**, dans leur version en vigueur à cette date (texte
consolidé du BOE, lu article par article par l'API de données ouvertes du BOE ;
textes de l'Union dans leur version publiée au Journal officiel, copie du BOE,
EUR-Lex refusant la lecture automatique). La date de la version lue est donnée
dans « Sources lues ».

## Lecture du registre

| Colonne | Sens |
| --- | --- |
| Quand | **maintenant** : s'applique au service gratuit de valorisation tel qu'il tourne pour le pilote. **marketplace** : seulement si la vente entre membres rouvre (hypothèse H3, #210, #217). **offre payante** : seulement quand un abonnement est vendu (#217). |
| État du code | Ce que fait le dépôt au 2026-12-07, avec le fichier qui le prouve. |
| Ticket | Ticket qui porte le travail, ou justification quand rien n'est à faire. |
| Responsable | Responsable proposé par le ticket ; « à désigner » sinon. |

Les lignes marquées **(LSSI)** ne s'appliquent en entier que si le prestataire
est établi en Espagne : voir la section 1.

## 1. Qui est le prestataire, et où est-il établi ?

**Faits.** Prestige Bottles est un projet d'étudiants d'Epitech
(`docs/sources/demandes-acces.md`). Il n'existe ni société ni immatriculation :
les mentions légales disent « raison sociale […] à compléter »
(`app/(marketing)/mentions-legales/page.tsx`). Le site et la base tournent en
Irlande (Vercel `dub1`, Supabase `eu-west-1`, `docs/deployment.md`). Le lieu de
résidence de l'équipe et le rôle d'Epitech ne sont pas tranchés.

**Ce que disent les textes.**

- LSSI art. 2 : est établi en Espagne le prestataire dont la résidence ou le
  domicile social est en Espagne, si la gestion effective y est centralisée ;
  l'inscription au Registro Mercantil fait présumer l'établissement. « La
  utilización de medios tecnológicos situados en España » ne suffit pas à elle
  seule ; nos serveurs, en Irlande, ne jouent donc aucun rôle.
- LSSI art. 3 : un prestataire établi dans un autre État de l'UE n'est soumis à
  la loi espagnole, pour un destinataire en Espagne, que dans six matières, dont
  « d) obligaciones nacidas de los contratos celebrados por personas físicas que
  tengan la condición de consumidores » et « f) licitud de las comunicaciones
  comerciales por correo electrónico […] no solicitadas ». La directive
  2000/31/CE (art. 3 et annexe) pose la même règle du pays d'origine, avec les
  mêmes exceptions.
- LSSI art. 4 : hors UE, la loi s'applique entière à qui « dirija sus servicios
  específicamente al territorio español ».
- RGPD art. 3.1 : le règlement s'applique dès qu'un responsable est établi dans
  l'Union, où que soient les données. Art. 56.1 : l'autorité de contrôle
  principale est celle de l'établissement principal (AEPD si l'Espagne, CNIL si
  la France).
- Règlement Rome I art. 6 : un contrat avec un consommateur est régi par la loi
  de sa résidence habituelle quand le professionnel « dirija estas actividades a
  ese país » ; un choix de loi ne peut pas le priver de cette protection
  (art. 6.2). Un parcours entier en espagnol pour un pilote espagnol (#203)
  dirige l'activité vers l'Espagne.

**Conséquences, selon le scénario.**

| Scénario | LSSI | Données personnelles | Contrat avec l'utilisateur espagnol |
| --- | --- | --- | --- |
| A. Prestataire établi en Espagne (personne résidant en Espagne, ou société espagnole) | Entière : mentions de l'art. 10, cookies de l'art. 22.2 sous le contrôle de l'AEPD, art. 21, 27 et 28. | RGPD et LOPDGDD ; AEPD autorité principale. | Droit espagnol de la consommation (TRLGDCU). |
| B. Prestataire établi en France (étudiants résidant en France, Epitech, association française) | Seulement les matières de l'art. 3.1 (contrats de consommation, e-mails non sollicités…). Mentions légales et cookies relèvent du droit français (hors de ce registre). | RGPD ; CNIL autorité principale. Application de la LOPDGDD : à confirmer (Q2). | Droit espagnol de la consommation quand même, par Rome I art. 6. |
| C. Personne n'est identifié | Impossible : l'art. 10 (ou son équivalent français) exige un nom et une adresse. | Pas de responsable du traitement à nommer : RGPD art. 13 impossible à respecter. | Pas de cocontractant identifiable. |

**Ce qui en dépend.** Le contenu de l'aviso legal et de la politique de
confidentialité (#37), l'autorité compétente pour les cookies (#66) et le choix
du DPO (ligne R8). Décision à prendre avec Epitech et le juriste (Q1) avant
l'ouverture du pilote ; d'ici là, les pages légales restent « contenu
provisoire » (#37).

## 2. Obligations « maintenant » (service gratuit de valorisation)

| # | Obligation | Texte (article, URL) | Lu le | Quand | État du code | Ticket | Responsable |
| --- | --- | --- | --- | --- | --- | --- | --- |
| R1 | Identifier le prestataire : nom, adresse, e-mail, registre, NIF, prix TTC (LSSI) | LSSI art. 10.1 a) à g) — [BOE-A-2002-13758#a10](https://www.boe.es/buscar/act.php?id=BOE-A-2002-13758#a10) | 2026-12-07 | maintenant | Mentions légales en droit français, « à compléter » ; aucune adresse de contact, `/contact` en 404 (#37). | #37 | @Gvbin |
| R2 | Avant l'inscription : étapes, archivage, correction des erreurs, langues, conditions générales téléchargeables ; après : accusé de l'acceptation (LSSI) | LSSI art. 27 et 28 — [#a27](https://www.boe.es/buscar/act.php?id=BOE-A-2002-13758#a27), [#a28](https://www.boe.es/buscar/act.php?id=BOE-A-2002-13758#a28) | 2026-12-07 | maintenant | L'inscription fait accepter des conditions sans lien (`register-form.tsx`, #37) ; l'e-mail de confirmation de compte de Supabase ne reprend pas les conditions. | #37 (Términos de uso) | @Gvbin |
| R3 | Cookies : consentement après information claire et complète ; refus au même niveau que l'acceptation ; cookies d'authentification de session et de personnalisation de l'interface exemptés (LSSI) | LSSI art. 22.2 — [#a22](https://www.boe.es/buscar/act.php?id=BOE-A-2002-13758#a22) ; Guía sobre el uso de las cookies, AEPD, mai 2024, § 1 et 3.2 — [guia-cookies.pdf](https://www.aepd.es/guias/guia-cookies.pdf) | 2026-12-07 | maintenant | Bannière avec refus en première couche, choix gardé 182 jours (`lib/cookie-consent.ts`) ; aucun traceur chargé ; texte en français et sans politique de cookies (#66). | #66 | @paullz57 |
| R4 | E-mails promotionnels : consentement exprès préalable, désinscription simple et gratuite dans chaque envoi | LSSI art. 21 — [#a21](https://www.boe.es/buscar/act.php?id=BOE-A-2002-13758#a21) | 2026-12-07 | maintenant | Aucun envoi : la newsletter n'est pas branchée (« arrive bientôt »). Consentement marketing séparé, non coché par défaut, horodaté (`backend/src/auth/consent.ts`). | Justification : rien à faire tant qu'aucun e-mail promotionnel ne part ; prévoir le lien de désinscription avant le premier envoi. | à désigner |
| R5 | Informer les personnes : responsable, finalités, base légale, destinataires, transferts, durées, droits ; information de base en première couche (identité, finalité, droits) | RGPD art. 13 — [DOUE-L-2016-80807](https://www.boe.es/buscar/doc.php?id=DOUE-L-2016-80807) ; LOPDGDD art. 11 — [BOE-A-2018-16673#a1-3](https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673#a1-3) | 2026-12-07 | maintenant | Politique de confidentialité provisoire en français : pas de responsable nommé, ni durées, ni sous-traitants, et elle cite encore les rapports gelés (#189). Aucune information de base sous le formulaire d'inscription. | #37 | @Gvbin |
| R6 | Droits d'accès, d'effacement et de portabilité | RGPD art. 15, 17 et 20 — [DOUE-L-2016-80807](https://www.boe.es/buscar/doc.php?id=DOUE-L-2016-80807) | 2026-12-07 | maintenant | Export JSON et suppression immédiate du compte (`backend/src/account/account.controller.ts`, `components/account/account-data-card.tsx`). | Justification : en place ; seule l'adresse de contact pour les autres demandes manque (R1). | — |
| R7 | Tenir le registre des activités de traitement : l'exemption des moins de 250 personnes ne joue pas, le traitement n'étant pas occasionnel | RGPD art. 30.5 — [DOUE-L-2016-80807](https://www.boe.es/buscar/doc.php?id=DOUE-L-2016-80807) ; LOPDGDD art. 31 — [#a3-3](https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673#a3-3) | 2026-12-07 | maintenant | Brouillon non validé : [registre des traitements](registre-traitements.md) (7 traitements, 2 modules gelés, sous-traitants, points à décider). | #207 | à désigner |
| R8 | Délégué à la protection des données : non obligatoire pour ce service (ni suivi à grande échelle, ni profils à grande échelle) ; obligatoire pour les « centros docentes […] Universidades públicas y privadas » | RGPD art. 37.1 — [DOUE-L-2016-80807](https://www.boe.es/buscar/doc.php?id=DOUE-L-2016-80807) ; LOPDGDD art. 34.1 b) et d) — [#a3-6](https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673#a3-6) | 2026-12-07 | maintenant | La politique de confidentialité annonce un « délégué à la protection des données » à compléter. | #37 : remplacer par un contact, sauf si Epitech est responsable (Q7). | @Gvbin |
| R9 | Sous-traitants américains (données hébergées en Irlande, accès possible depuis les États-Unis) : transfert couvert par une décision d'adéquation (cadre UE–États-Unis), à citer dans la politique avec chaque sous-traitant et son pays | RGPD art. 45 — [DOUE-L-2016-80807](https://www.boe.es/buscar/doc.php?id=DOUE-L-2016-80807) ; décision d'exécution (UE) 2023/1795 — [DOUE-L-2023-81301](https://www.boe.es/buscar/doc.php?id=DOUE-L-2023-81301) | 2026-12-07 | maintenant | Vercel et Supabase (sociétés américaines) hébergent en Irlande ; e-mails par le SMTP de Supabase ; OCR local (`backend/src/ocr/ocr.service.ts`, tesseract) ; aucun outil d'analyse d'audience. | #37 (liste des sous-traitants et pays) | @Gvbin |
| R10 | Consentement des mineurs : seul à partir de 14 ans | LOPDGDD art. 7 — [#a7](https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673#a7) | 2026-12-07 | maintenant | Site et inscription réservés aux 18 ans et plus (`lib/age-verification.ts`, `backend/src/auth/consent.ts`). | Justification : plus strict que la loi. | — |
| R11 | Le service gratuit contre des données personnelles est un contrat de consommation : information précontractuelle claire, gratuite et « al menos en castellano » | TRLGDCU art. 59.4 et 60 (60.4) — [BOE-A-2007-20555#a59](https://www.boe.es/buscar/act.php?id=BOE-A-2007-20555#a59), [#a60](https://www.boe.es/buscar/act.php?id=BOE-A-2007-20555#a60) | 2026-12-07 | maintenant | Parcours pilote en espagnol en cours (#203, PR #314 non fusionnée au 2026-12-08 : tout est en français sur main) ; conditions du service et pages légales en français seulement. | #37 (Términos de uso en castellano) | @Gvbin |
| R12 | Pas de pratique trompeuse : information fausse ou présentée de façon à tromper, omission d'une information utile, faux avis ou fausses recommandations | Ley 3/1991 art. 5, 7 et 27.7-27.8 — [BOE-A-1991-628#a5](https://www.boe.es/buscar/act.php?id=BOE-A-1991-628#a5), [#a7](https://www.boe.es/buscar/act.php?id=BOE-A-1991-628#a7), [#a27](https://www.boe.es/buscar/act.php?id=BOE-A-1991-628#a27) | 2026-12-07 | maintenant | Faux témoignages retirés (#309) ; promesses de rapport PDF « pour le notaire » et de « valorisation certifiée » retirées (#189, PR #315 fusionnée le 2026-12-08) ; sans trois ventes comparables, la fiche affiche « données insuffisantes ». | #189 ; Q8 pour la mention « valeur indicative » | @Gvbin |
| R13 | Publicité des boissons alcoolisées : pour les boissons de plus de 20°, communication commerciale audiovisuelle interdite hors de 1 h à 5 h et publicité interdite là où leur vente ou leur consommation l'est (art. 5.5 ; sans objet pour le vin et le champagne) ; publicité dirigée aux mineurs qui les incite à l'achat en exploitant leur inexpérience (art. 3 b) ; campagnes publiques sur le vin : « recomendar el consumo moderado » | Ley 34/1988 art. 3 b) et 5.5 — [BOE-A-1988-26156#a3](https://www.boe.es/buscar/act.php?id=BOE-A-1988-26156#a3), [#a5](https://www.boe.es/buscar/act.php?id=BOE-A-1988-26156#a5) ; Ley 24/2003 art. 4.2 a) — [BOE-A-2003-13864#a4](https://www.boe.es/buscar/act.php?id=BOE-A-2003-13864#a4) | 2026-12-07 | maintenant | Vins et champagnes seulement, aucune publicité de marque, site réservé aux 18 ans et plus ; aucun message de modération. Aucune formule sanitaire obligatoire trouvée dans ces textes d'État. | Justification ; formule sanitaire : Q5 | à désigner |
| R14 | Hébergement au sens du DSA : stocker des données fournies par l'utilisateur et à sa demande (la cave privée) ; point de contact pour les autorités et les utilisateurs, restrictions dans les conditions générales, notification des contenus illicites, motivation des restrictions. Les rapports de transparence ne visent pas les micro et petites entreprises | Règlement (UE) 2022/2065 art. 3 g) iii), 11, 12, 14, 15.2, 16 et 17 — [DOUE-L-2022-81573](https://www.boe.es/buscar/doc.php?id=DOUE-L-2022-81573) | 2026-12-07 | maintenant, si Q3 le confirme | Aucun point de contact ni mécanisme de signalement ; la cave n'est visible que de son propriétaire. | #37 pour le contact et les conditions ; mécanisme de signalement : à ouvrir si Q3 le confirme | à désigner |

## 3. Obligations « marketplace » et « offre payante »

Le détail et les notes de conception sont dans #217 ; ce tableau garde la
référence lue.

| # | Obligation | Texte (article, URL) | Lu le | Quand | État du code | Ticket | Responsable |
| --- | --- | --- | --- | --- | --- | --- | --- |
| M1 | Plateforme en ligne et place de marché : obligations des sections 3 et 4 du DSA, sauf pour les micro et petites entreprises (art. 19 et 29) ; application depuis le 17 février 2024 | Règlement (UE) 2022/2065 art. 3 i), 19, 29 et 93 — [DOUE-L-2022-81573](https://www.boe.es/buscar/doc.php?id=DOUE-L-2022-81573) | 2026-12-07 | marketplace | Annonces gelées et routes en 404 en production (#210). | #217 | à désigner |
| M2 | DAC7 : déclarer les vendeurs, sauf « vendedor excluido » (moins de 30 ventes et au plus 2 000 € sur la période) | Real Decreto 117/2024, annexe, section I, B.4 d) — [BOE eli rd 2024/117](https://www.boe.es/eli/es/rd/2024/01/30/117/con) | 2026-12-07 | marketplace | Aucune donnée fiscale des vendeurs (#217). | #217 | à désigner |
| M3 | IVA : un service fourni par voie électronique à un consommateur résidant en Espagne y est imposé si le prestataire y est établi ; s'il est établi dans un autre État membre, seulement au-delà de 10 000 € de prestations B2C intra-UE (art. 73) ou sur option, sinon TVA de l'État d'établissement | Ley 37/1992 art. 70.Uno.4º — [BOE-A-1992-28740#a70](https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740#a70) | 2026-12-07 | offre payante | Aucune facturation (« souscription en ligne pas encore ouverte », page Paramètres). | #217 | à désigner |
| M4 | Contrat à distance payant : information de l'art. 97.1 au moins en castillan, bouton « pedido con obligación de pago », rétractation de 14 jours, perte de ce droit pour un contenu numérique fourni avec l'accord exprès du consommateur | TRLGDCU art. 97, 98.1-98.2, 102 et 103 m) — [#a97](https://www.boe.es/buscar/act.php?id=BOE-A-2007-20555#a97), [#a98](https://www.boe.es/buscar/act.php?id=BOE-A-2007-20555#a98), [#a102](https://www.boe.es/buscar/act.php?id=BOE-A-2007-20555#a102), [#a103](https://www.boe.es/buscar/act.php?id=BOE-A-2007-20555#a103) | 2026-12-07 | offre payante | Aucun paiement. L'art. 97 change le 25 janvier 2027 (version future publiée au BOE) : à relire avant tout paiement. | #217 | à désigner |
| M5 | Accessibilité des « servicios de comercio electrónico » (depuis le 28 juin 2025), avec déclaration d'accessibilité dans les conditions générales ; exemption des microentreprises qui fournissent des services | Ley 11/2023 art. 2.2 f), 3.3, 13.2 et disposition finale 18ª — [BOE-A-2023-11022#a2](https://www.boe.es/buscar/act.php?id=BOE-A-2023-11022#a2), [#a3](https://www.boe.es/buscar/act.php?id=BOE-A-2023-11022#a3), [#a1-5](https://www.boe.es/buscar/act.php?id=BOE-A-2023-11022#a1-5), [#df-18](https://www.boe.es/buscar/act.php?id=BOE-A-2023-11022#df-18) | 2026-12-07 | offre payante (Q6 : peut-être déjà maintenant) | Mode « accessible » (textes plus grands, contraste) dans Paramètres ; aucune déclaration d'accessibilité. L'ancienne disposition additionnelle 5ª de la LSSI est abrogée par cette loi. | #217 ; Q6 | à désigner |

## 4. Non vérifié

Points lus en partie ou pas du tout : ils ne valent pas conclusion.

- **Établissement** : résidence de l'équipe, rôle d'Epitech, structure à créer
  (association, société) : section 1 et Q1.
- **Catalan** : le Codi de consum de Catalunya, art. 128-1, donne aux
  consommateurs le droit d'être servis dans la langue officielle de leur choix
  et de recevoir en catalan les « invitaciones a comprar, la información de
  carácter fijo, la documentación contractual » et les conditions générales
  ([BOE-A-2010-13115#a1281](https://www.boe.es/buscar/act.php?id=BOE-A-2010-13115#a1281),
  lu le 2026-12-07). Le Tribunal constitutionnel l'a déclaré conforme sous
  réserve d'interprétation (STC 88/2017 ; STC 7/2018,
  [BOE-A-2018-2463](https://www.boe.es/buscar/doc.php?id=BOE-A-2018-2463), non
  lue). Non vérifié : s'il s'applique à un service en ligne non établi en
  Catalogne et ce qu'il exige alors (Q4).
- **Autres communautés autonomes** : codes de consommation et lois sur l'alcool
  et les mineurs non relus. Exemple repéré, non lu : Galice, Ley 6/2025, de 23
  de diciembre, de protección de la salud de las personas menores y prevención
  de las conductas adictivas, en vigueur depuis le 7 mars 2026
  ([BOE-A-2026-3386](https://www.boe.es/buscar/act.php?id=BOE-A-2026-3386)).
- **Loi d'État sur l'alcool et les mineurs** : projet de loi 121/000050 déposé au
  Congreso en mars 2025
  ([BOCG-15-A-50-1](https://www.congreso.es/public_oficiales/L15/CONG/BOCG/A/BOCG-15-A-50-1.PDF)) ;
  aucune publication au BOE trouvée au 2026-12-07. Il prévoit d'interdire toute
  publicité d'alcool dirigée aux mineurs : à suivre.
- **Formule sanitaire** : aucune dans la Ley 34/1988 ni la Ley 24/2003 ; règles
  des communautés autonomes et code d'autorégulation du secteur du vin non lus
  (Q5).
- **Exemption des microentreprises** (Ley 11/2023 art. 3.3) : lue, mais la loi
  espagnole ne définit pas la microentreprise (la directive 2019/882 renvoie à
  la recommandation 2003/361/CE, non relue), et rien ne dit si un projet
  étudiant sans société est une « empresa » (Q6).
- **Cadre de protection des données UE–États-Unis** : décision 2023/1795 lue
  dans sa version publiée ; son maintien en vigueur et les recours n'ont pas été
  vérifiés.
- **LOPDGDD pour un responsable établi en France** : non vérifié (Q2).
- **Vente d'alcool** (marketplace) : vente aux mineurs, horaires de livraison en
  Catalogne et à Madrid, accises, ITP, prestataire de paiement agréé : listés
  dans #217, pas relus ici.
- **Mentions légales et cookies en droit français** (scénario B) : hors de ce
  registre ; à reprendre dans le lot Conformité
  (`docs/dossier-referent/05-architecture-et-lots.md`, lot 6).

## 5. Questions au juriste

À transmettre par le mentor ou une clinique juridique. Chaque réponse se
consigne dans « Validation », avec sa date.

1. **Prestataire.** Qui est le « prestador » : chaque étudiant, Epitech, ou une
   structure à créer ? Où est-il établi au sens de la LSSI (art. 2) et du RGPD
   (art. 56) ? Que faut-il avoir créé avant d'ouvrir le pilote ?
2. **Prestataire établi en France.** Dans ce cas, quelles obligations espagnoles
   s'appliquent quand même : LSSI art. 3.1 d) (les art. 27 et 28 sont-ils des
   « obligaciones nacidas de los contratos » ?), LOPDGDD, TRLGDCU par Rome I
   art. 6 ? L'aviso legal suit-il la LCEN française ou la LSSI ?
3. **DSA.** Stocker la cave privée d'un utilisateur, visible de lui seul,
   fait-il de nous un « servicio de alojamiento de datos » (art. 3 g) iii)) tenu
   aux art. 11, 12, 14, 16 et 17 ?
4. **Catalan.** Un service en ligne ouvert à toute l'Espagne doit-il fournir en
   catalan les documents de l'art. 128-1.2 du Codi de consum, tel
   qu'interprété par la STC 88/2017 ?
5. **Formule sanitaire.** Afficher des vins et champagnes et leur valeur, sans
   vente ni publicité de marque, est-ce de la publicité de boissons
   alcoolisées ? Faut-il un message de modération, au niveau de l'État ou des
   communautés autonomes ?
6. **Accessibilité.** Un service gratuit avec compte est-il un « servicio de
   comercio electrónico » (Ley 11/2023 art. 2.2 f) ? Un projet étudiant sans
   société peut-il invoquer l'exemption des microentreprises (art. 3.3) ?
7. **DPO.** Si Epitech est responsable du traitement, l'art. 34.1 b) de la
   LOPDGDD (centres d'enseignement, universités) impose-t-il un délégué à la
   protection des données ?
8. **Valeur indicative.** La mention « estimation indicative, pas une offre
   d'achat », avec la méthode et les sources affichées, suffit-elle au regard
   des art. 5 et 7 de la Ley 3/1991 ?

## Validation

| Juriste ou clinique | Date | Périmètre relu | Décision |
| --- | --- | --- | --- |
| _à obtenir (par le mentor ou une clinique)_ | | Sections 1 à 5 | **Non validé** |

## Sources lues (2026-12-07)

| Texte | URL | Version lue |
| --- | --- | --- |
| Ley 34/2002 (LSSI) | [BOE-A-2002-13758](https://www.boe.es/buscar/act.php?id=BOE-A-2002-13758) | art. 2 (texte initial), art. 3 et 4 (version du 23/01/2025), art. 10, 21 et 22 (version du 11/05/2014), art. 27 et 28 (version du 29/12/2007) ; disposition additionnelle 5ª abrogée par la Ley 11/2023 |
| Ley Orgánica 3/2018 (LOPDGDD) | [BOE-A-2018-16673](https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673) | art. 7, 11, 31 et 34, texte initial en vigueur depuis le 07/12/2018 |
| Real Decreto Legislativo 1/2007 (TRLGDCU) | [BOE-A-2007-20555](https://www.boe.es/buscar/act.php?id=BOE-A-2007-20555) | art. 59 (01/01/2022), 60, 98, 102 et 103 (28/05/2022), 97 (28/12/2025 ; nouvelle version au 25/01/2027) |
| Ley 3/1991, de Competencia Desleal | [BOE-A-1991-628](https://www.boe.es/buscar/act.php?id=BOE-A-1991-628) | art. 5 (28/05/2022), 7 (01/01/2010), 27 (28/12/2025) |
| Ley 34/1988, General de Publicidad | [BOE-A-1988-26156](https://www.boe.es/buscar/act.php?id=BOE-A-1988-26156) | art. 3 (02/03/2023), 5 (09/07/2022) |
| Ley 24/2003, de la Viña y del Vino | [BOE-A-2003-13864](https://www.boe.es/buscar/act.php?id=BOE-A-2003-13864) | texte consolidé entier (recherche de « publicidad », « promoción », « salud ») ; art. 4 |
| Ley 11/2023 (accessibilité, transposition de la directive 2019/882) | [BOE-A-2023-11022](https://www.boe.es/buscar/act.php?id=BOE-A-2023-11022) | art. 1, 2, 3 et 13 (en vigueur depuis le 28/06/2025), disposition finale 18ª |
| Ley 22/2010, Código de consumo de Cataluña | [BOE-A-2010-13115](https://www.boe.es/buscar/act.php?id=BOE-A-2010-13115) | art. 128-1 (version du 19/07/2017) |
| Ley 37/1992 (IVA) | [BOE-A-1992-28740](https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740) | art. 70 et 73 (version consolidée à jour du 25/11/2026, art. 73 lu le 2026-12-08 : seuil de 10 000 €) |
| Real Decreto 117/2024 (DAC7) | [eli/es/rd/2024/01/30/117/con](https://www.boe.es/eli/es/rd/2024/01/30/117/con) | préambule, annexe section I |
| Règlement (UE) 2016/679 (RGPD) | [DOUE-L-2016-80807](https://www.boe.es/buscar/doc.php?id=DOUE-L-2016-80807) | art. 3, 13, 15, 17, 20, 27, 30, 37, 45 et 56, version publiée au JOUE |
| Règlement (UE) 2022/2065 (DSA) | [DOUE-L-2022-81573](https://www.boe.es/buscar/doc.php?id=DOUE-L-2022-81573) | art. 3, 11, 12, 14 à 17, 19, 29 et 93, version publiée au JOUE |
| Règlement (CE) 593/2008 (Rome I) | [DOUE-L-2008-81325](https://www.boe.es/buscar/doc.php?id=DOUE-L-2008-81325) | art. 6 |
| Directive 2000/31/CE (commerce électronique) | [DOUE-L-2000-81295](https://www.boe.es/buscar/doc.php?id=DOUE-L-2000-81295) | art. 3 et annexe |
| Décision d'exécution (UE) 2023/1795 | [DOUE-L-2023-81301](https://www.boe.es/buscar/doc.php?id=DOUE-L-2023-81301) | intitulé et objet |
| AEPD, Guía sobre el uso de las cookies | [guia-cookies.pdf](https://www.aepd.es/guias/guia-cookies.pdf) | version de mai 2024 : § 1 (portée, cookies exemptées), § 3.2 (refus au même niveau) |

Pour relire un article du BOE mot pour mot :
`https://www.boe.es/datosabiertos/api/legislacion-consolidada/id/<BOE-A-…>/texto/bloque/<ancre>`
(l'ancre est celle des liens ci-dessus, par exemple `a10` ou `a1-3`).
