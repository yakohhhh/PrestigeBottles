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

## Demandes issues de la collecte du 2026-11-23 (#264)

Brouillons rédigés par l'agent de collecte pour les sources passées « à demander »
dans le registre de légalité (`backend/src/market-data/legalite/fiches.data.ts`,
fiches du 2026-11-23). **Rien n'a été envoyé** : à relire et à envoyer par le
lead, après remplacement de la signature. Les clauses visées sont citées dans la
fiche de chaque source ; les autres « à demander » de la collecte (Ader, Osenat,
Interencheres, Tajan : modèle français d'Artcurial ; Koller, Wine Owners :
modèle anglais de Dorotheum ; Vínbúðin / ÁTVR : modèle anglais d'Alko ; Abalarte,
Templum, OeMv : modèle espagnol de Balclis) reprennent ces textes en changeant le
nom de la maison.

### Modèle 4 — Balclis (Barcelone), aviso legal : autorisation écrite préalable

> **Asunto :** Solicitud de autorización para reutilizar resultados de subastas de vinos (uso agregado, fuente citada)
>
> Estimados señores de Balclis,
>
> Somos el equipo de Prestige Bottles, un proyecto estudiantil (Epitech) que publica una cotización agregada de vinos de colección, con prioridad a los vinos españoles.
>
> Nos gustaría reutilizar únicamente hechos públicos de sus subastas ya celebradas: lote, vino, añada, formato, fecha y precio de adjudicación (con la comisión publicada), de los últimos 36 meses.
>
> No reproduciríamos textos, fotografías ni descripciones, ni ningún dato personal de compradores o vendedores. Cada dato se mostraría como parte de una mediana agregada, citando siempre a Balclis como fuente, con un enlace a la página de la subasta.
>
> Su aviso legal exige una autorización previa para este uso: ¿podrían concedérnosla por escrito, o indicarnos las condiciones (licencia, fichero de resultados) que estimen oportunas?
>
> Quedamos a su disposición para cualquier precisión y les agradecemos de antemano su atención.
>
> Atentamente,
> [Prénom Nom], responsable des données — Prestige Bottles (projet étudiant Epitech) — [e-mail]

Note : les résultats de Balclis sont aussi publiés sur la plateforme Auctionet
(fiche `auctionet`, `autorisé`) ; la demande ne porte que sur le site propre.

### Modèle 5 — Subastas Segre (Madrid), aviso legal : reproduction et rediffusion sur autorisation

> **Asunto :** Solicitud de autorización para reutilizar resultados de subastas de vinos (uso agregado, fuente citada)
>
> Estimados señores de Subastas Segre,
>
> Somos el equipo de Prestige Bottles, un proyecto estudiantil (Epitech) que publica una cotización agregada de vinos de colección, con prioridad a los vinos españoles.
>
> Nos gustaría reutilizar únicamente hechos públicos de sus subastas ya celebradas: lote, vino, añada, formato, fecha y precio de adjudicación (con la comisión publicada), de los últimos 36 meses.
>
> No reproduciríamos textos, fotografías ni descripciones, ni ningún dato personal de compradores o vendedores. Cada dato se mostraría como parte de una mediana agregada, citando siempre a Subastas Segre como fuente, con un enlace a la página de la subasta.
>
> Su aviso legal exige una autorización previa para este uso: ¿podrían concedérnosla por escrito, o indicarnos las condiciones (licencia, fichero de resultados) que estimen oportunas?
>
> Quedamos a su disposición para cualquier precisión y les agradecemos de antemano su atención.
>
> Atentamente,
> [Prénom Nom], responsable des données — Prestige Bottles (projet étudiant Epitech) — [e-mail]

Note : aucun lot de vin constaté le 2026-11-23 ; vérifier qu'une vente de vin
existe avant d'envoyer.

### Modèle 6 — Todocoleccion (plateforme), condiciones del servicio : consentement écrit exprès

> **Asunto :** Solicitud de autorización para reutilizar resultados de ventas de vinos (uso agregado, fuente citada)
>
> Estimados señores de Todocoleccion,
>
> Somos el equipo de Prestige Bottles, un proyecto estudiantil (Epitech) que publica una cotización agregada de vinos de colección, con prioridad a los vinos españoles.
>
> Nos gustaría reutilizar únicamente hechos públicos de las ventas ya concluidas de su categoría de vinos: vino, añada, formato, fecha y precio de venta, de los últimos 36 meses.
>
> No reproduciríamos textos, fotografías ni descripciones, ni ningún dato personal de compradores o vendedores (ni seudónimo ni localidad). Cada dato se mostraría como parte de una mediana agregada, citando siempre a Todocoleccion como fuente, con un enlace a la página del lote.
>
> Sus condiciones del servicio exigen su consentimiento expreso por escrito para este uso: ¿podrían concedérnoslo, o indicarnos las condiciones (licencia, fichero o API de ventas concluidas) que estimen oportunas?
>
> Quedamos a su disposición para cualquier precisión y les agradecemos de antemano su atención.
>
> Atentamente,
> [Prénom Nom], responsable des données — Prestige Bottles (projet étudiant Epitech) — [e-mail]

### Modèle 7 — Dorotheum (Vienne), réserve TDM dans robots.txt et pages en 403

> **Subject:** Permission request to reuse public wine auction results (aggregated price index, source credited)
>
> Dear Dorotheum team,
>
> We are Prestige Bottles, a student project (Epitech) building an aggregated price index for collectible wines, with a focus on Spanish wines.
>
> We would like to reuse only public facts from your past wine sales: lot number, wine, vintage, format, sale date and the price achieved (with the published buyer's premium), over the last 36 months.
>
> We would not reproduce any text, photograph or description, nor any personal data about buyers or sellers. Each fact would only feed an aggregated median, always crediting Dorotheum as the source with a link to the sale page.
>
> Your robots.txt expresses a reservation of rights under Article 4 of Directive 2019/790 and your website is not readable by our tools, so we have collected nothing. Could you grant this use in writing, or tell us the conditions (licence, results feed) you would prefer?
>
> We remain at your disposal for any question and thank you in advance.
>
> Kind regards,
> [Prénom Nom], responsable des données — Prestige Bottles (projet étudiant Epitech) — [e-mail]

### Modèle 8 — Artcurial (Paris), mentions légales : reproduction sur autorisation expresse

> **Objet :** Demande d'autorisation de réutilisation de résultats de ventes de vins (cote agrégée, source citée)
>
> Madame, Monsieur,
>
> Nous sommes Prestige Bottles, un projet étudiant (Epitech) qui publie une cote agrégée de vins de collection, en priorité les vins d'Espagne.
>
> Nous souhaiterions réutiliser uniquement des faits publics de vos ventes passées du département Vins & Spiritueux : numéro de lot, vin, millésime, format, date et prix adjugé (avec le taux de frais publié), sur les 36 derniers mois.
>
> Aucun texte, photographie ou description ne serait repris, ni aucune donnée personnelle d'acheteur ou de vendeur. Chaque fait n'alimenterait qu'une médiane agrégée, en citant toujours Artcurial comme source avec un lien vers la page de la vente.
>
> Vos mentions légales (article 11) soumettent toute reproduction du site ou du catalogue à votre autorisation expresse : pourriez-vous nous l'accorder par écrit, ou nous indiquer vos conditions (licence, flux de résultats) ?
>
> Nous restons à votre disposition pour toute précision et vous remercions par avance.
>
> Cordialement,
> [Prénom Nom], responsable des données — Prestige Bottles (projet étudiant Epitech) — [e-mail]

### Modèle 9 — Alko (monopole finlandais), liste de prix publique disparue, site en 403

> **Subject:** Request for access to Alko's public price list (aggregated price index, source credited)
>
> Dear Alko team,
>
> We are Prestige Bottles, a student project (Epitech) building an aggregated price index for collectible wines, with a focus on Spanish wines.
>
> We would like to reuse only public retail prices of wines sold by Alko: product, producer, vintage, format and VAT-inclusive price, as published, over the last 36 months. The former downloadable price list (« Alkon hinnasto ») no longer seems to be published, and your website is not readable by our tools, so we have collected nothing.
>
> We would not reproduce any text or image. Each price would be shown as a retail price (never as a sale), always crediting Alko as the source with a link to the product page, without suggesting any endorsement by Alko.
>
> Is there a price list file or an API you could give us access to, and under which conditions (licence, attribution, update frequency)?
>
> We remain at your disposal for any question and thank you in advance.
>
> Kind regards,
> [Prénom Nom], responsable des données — Prestige Bottles (projet étudiant Epitech) — [e-mail]

## Registre des demandes

| Fournisseur | Envoyé le | Par | Réponse | Périmètre accordé | Référence de l'accord (champ `license`) |
| --- | --- | --- | --- | --- | --- |
| Dupont & Associés | — | — | — | — | — |
| iDealwine | — | — | — | — | — |
| Interencheres / Drouot | — | — | — | — | — |
| Liv-ex | — | — | — | — | — |
| Wine-Searcher | — | — | — | — | — |
| Balclis (#264, modèle 4) | — | — | — | — | — |
| Subastas Segre (#264, modèle 5) | — | — | — | — | — |
| Todocoleccion (#264, modèle 6) | — | — | — | — | — |
| Dorotheum (#264, modèle 7) | — | — | — | — | — |
| Artcurial (#264, modèle 8) | — | — | — | — | — |
| Alko (#264, modèle 9) | — | — | — | — | — |
| Ader, Osenat, Tajan, Koller, Wine Owners, Vínbúðin / ÁTVR, Abalarte, Templum, OeMv (#264) | — | — | — | — | — |

## En attendant une réponse

- Les estimations restent en « données insuffisantes » : aucun prix n'est recopié depuis ces sites.
- Un **résultat que vous possédez vous-même**, par exemple le bordereau d'une vente où vous avez acheté ou vendu, peut être importé via la page admin « Sources de données ». Le champ `license` indique alors son origine, par exemple « bordereau personnel ».
