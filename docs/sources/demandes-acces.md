# Demandes d'accès aux données de ventes — modèles prêts à envoyer

Les résultats d'enchères ne sont disponibles par aucune API ouverte. Le seul chemin propre est de **demander l'accord écrit** de la maison de ventes ou de la plateforme. Ces modèles sont à envoyer par un membre de l'équipe ; les envois faits sont datés dans le registre en bas de page.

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

## Modèle 2 — iDealwine (France et España) : accord écrit exigé (CGU XVI bis.8), envoyé le 2026-11-30

Conditions relues le 2026-11-30 (version modifiée le 2026-11-16). Le site ES
appartient à la même société : une seule demande suffit. Les conditions
interdisent d'alimenter un « outil de valorisation » sans accord écrit : le
message le dit clairement et reprend chaque point que l'accord doit préciser.

> **À :** info@idealwine.com (adresse publiée dans les conditions)
> **Objet :** Demande d'accord écrit : réutilisation limitée de résultats d'adjudication (projet étudiant, France et Espagne)
>
> Madame, Monsieur,
>
> Nous sommes Prestige Bottles, un projet étudiant (Epitech) qui estime la valeur de revente des vins à partir de ventes conclues et sourcées, en priorité les vins d'Espagne. Il s'agit donc d'un outil de valorisation au sens de vos conditions (section XVI bis) : nous n'avons repris aucun de vos résultats ni aucune de vos cotes, et ne le ferons pas sans votre accord.
>
> Conformément à la section XVI bis.8, voici ce que nous vous proposons d'examiner :
>
> - **Données :** pour des adjudications passées de vins espagnols, le vin, le millésime, le format, la date, le prix d'adjudication et les frais acheteur ; ni vos cotes, ni textes, ni images, ni données personnelles.
> - **Finalité :** d'abord un test interne et non publié de l'exactitude de nos estimations ; un affichage public ne serait possible qu'avec un second accord. Aucun entraînement de modèle d'IA.
> - **Volume et durée :** une trentaine de références sur 36 mois, pour un test de 3 mois.
> - **Accès :** un fichier que vous nous transmettriez, sans aucune collecte sur votre site.
> - **Attribution :** selon vos consignes, avec un lien vers votre site.
> - **Sécurité et tiers :** accès réservé à l'équipe, aucune transmission à un tiers.
> - **Fin de l'accord :** suppression du fichier et des données qui en sont tirées, confirmée par écrit.
> - **Conditions financières :** pourriez-vous nous indiquer les vôtres ?
>
> Si cet usage est exclu, pourriez-vous nous le confirmer par écrit ? Nous en prendrons acte et n'utiliserons aucune de vos données.
>
> Bien cordialement,
> Paul Bast, pour l'équipe Prestige Bottles (projet étudiant Epitech)

## Modèle 3 — Bourse ou agrégateur (Wine-Searcher, Liv-ex) : demande de devis (Wine-Searcher : envoyé le 2026-11-30)

Wine-Searcher : pas d'adresse mail publiée. Utilisez le
[formulaire de contact](https://www.wine-searcher.com/contact-general?subject_F=Use%20Our%20Data),
sujet « Use Our Data » (il n'y a pas de champ objet). Ses prix marchands ne
sont jamais une cote.

- **Tarifs donnés par Wine-Searcher dans son mail du 2026-12-02 :** à partir de 335 $ par mois (Wine Check : prix minimum, maximum et moyen, cépage, région, note critique agrégée) ou de 350 $ par mois (Market Price : les 24 premiers marchands sponsorisés, filtrables par pays). Minimum 500 appels par jour, sans offre étudiante ni moins chère.
- **Conditions générales du 2026-11-16 :** elles couvrent aussi l'API. Tout accès automatisé non autorisé est interdit, quel qu'en soit le but. **N'utilisez aucun agent sur ce site**, même pour lire une page.
- **Non lu :** les « Trade Terms of Use ». Une personne doit les lire avant de demander un essai ou une clé, car utiliser le service vaut acceptation des conditions.

> **Subject:** Quote request — price data for a limited student pilot (Spanish wines first)
>
> Hello,
>
> We are Prestige Bottles, a student project (Epitech) that estimates the resale value of wines, starting with Spanish wines (about 50 references). We would like to ask for a quote and the licence that would apply to your price data.
>
> Could you please tell us:
>
> - which product and format would suit this need, and whether there is a smaller plan or a student rate;
> - whether we may store the data, for how long, and what must be deleted when the contract ends;
> - whether we may use it as an internal plausibility check, and whether we may display a derived range with attribution (these are two separate uses);
> - the cost for 50, 500 and 5,000 references, and the conditions of any trial;
> - whether a student project without a company can sign the contract.
>
> This is only a request for information. We are not ordering a plan or requesting a trial or an API key at this stage. We will not use any of your price data without a written agreement.
>
> Kind regards,
> [Prénom Nom] — Prestige Bottles (student project, Epitech) — [e-mail]

**Précisions envoyées à Wine-Searcher le 2026-12-01 (résumé) :** leur première
réponse demandait de présenter le projet. Ce n'est ni un accord ni un devis.

- **Deux usages séparés :** un contrôle interne de vraisemblance (premier besoin) ; plus tard, si la licence le permet, l'affichage des prix moyen, minimum et maximum comme contexte, hors du calcul des fourchettes.
- **Engagements :** ni revente, ni transmission à des tiers, ni entraînement d'IA ; respect de leurs règles de mise à jour, de conservation et de suppression. Début avec une cinquantaine de vins.
- **Situation signalée :** pas de paiement en ligne, mais des offres payantes présentées sur le site.
- **Demandé :** licence et prix pour chaque usage (pilote gratuit et offres payantes), tarif étudiant, signature sans société, durée de conservation, conditions à relire avant tout essai.

**Deuxième réponse, signalée le 2026-12-02 :** les tarifs ci-dessus, sans
réponse sur la licence. Le même jour, Paul Bast leur a redemandé leurs
conditions (conservation et suppression, usage interne ou affichage, signature
sans société), en précisant que l'équipe doit d'abord décider du budget.
Budget et suite à décider en équipe : environ 4 000 $ par an au minimum.

**Troisième réponse, du 2026-12-07 :** elle répond à ces questions sans valoir
accord (voir le registre). Le 2026-12-30, Paul Bast a précisé les données qui
seraient affichées (prix moyen, minimum et maximum, en contexte, crédités,
derrière une connexion, hors du calcul des fourchettes), demandé si l'usage
interne est couvert et si la suppression de fin d'abonnement vise aussi les
fourchettes calculées par nous, en répétant qu'il s'agit d'une demande
d'information. Toujours : aucun essai ni clé d'API avant un accord écrit relu et
la lecture des « Trade Terms of Use » par une personne.

Ne demandez pas d'essai et ne configurez pas `WINE_SEARCHER_API_KEY` avant un
accord écrit relu : le connecteur pourrait enregistrer les prix et
l'application les afficher.

## Demandes issues de la collecte du 2026-11-23 (#264)

Brouillons rédigés par l'agent de collecte pour les sources passées « à demander »
dans le registre de légalité (`backend/src/market-data/legalite/fiches.data.ts`,
fiches du 2026-11-23). **Les modèles 4 à 9 ne sont pas encore envoyés**
(registre au 2026-12-01) : à relire et à envoyer par le lead, après
remplacement de la signature. Six autres demandes de #264 (iDealwine,
Wine-Searcher, Setdart, Lavinia, Decántalo, Vinissimus, voir #195) sont parties
le 2026-11-30 et sont suivies dans le registre en bas de page. Les clauses visées sont citées dans la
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

## Demandes espagnoles (#195)

Conditions relues le 2026-11-30 (lecture par un agent, relecture humaine à
faire). Envois et réponses : registre en bas de page. Les citations et les motifs sont dans les
fiches (`backend/src/market-data/legalite/fiches.data.ts`).

| Source | Texte lu | Décision proposée |
| --- | --- | --- |
| Setdart | aviso legal | `à demander` : accord écrit avant tout usage |
| iDealwine | CGU ES, version du 2026-11-16 | `refusé` sauf accord écrit (XVI bis.8) |
| Catawiki | **non lu** : les conditions sont un fichier à télécharger depuis la [page d'aide](https://www.catawiki.com/es/help/terms/general-terms-of-use) (URL de la fiche `catawiki`) | `à demander` : lecture par une personne |
| Lavinia | aviso legal du 2023-12-31 et conditions du réseau Awin AG, série 2026 ; **conditions du programme non lues** (compte requis) | `refusé` sauf accord écrit (extraction et usage commercial interdits) ; être affilié ne suffit pas |
| Decántalo | conditions d'utilisation et conditions du réseau Daisycon, version 15 ; **conditions de la campagne 18645 non lues** (compte requis) | `refusé` sauf accord écrit (usage personnel seulement) ; être affilié ne suffit pas |
| Vinissimus | conditions, version 3.0 du 2026-09-22 | `refusé` sauf accord écrit (usage commercial interdit) |
| Wine-Searcher | conditions générales du 2026-11-16 et tarifs publics ; **« Trade Terms of Use » non lus** | accès automatisé interdit ; devis et accord écrit à demander, aucune donnée |

**Vente Setdart du 16/11/2026 :** aucun accord n'est consigné dans ce registre
avant cette date. Aucun résultat ne doit donc être relevé et le test facultatif
de #70 n'a pas lieu. Le modèle 10 demande à Setdart de fournir elle-même le
fichier de cette vente.

**Tout peut se faire par mail.** Pour Lavinia et Decántalo, écrivez d'abord au
marchand : un fichier fourni directement, avec son accord écrit, évite de
s'inscrire à un réseau. Ne postulez que s'il vous renvoie vers son programme.

**Avant de postuler à Awin ou Daisycon :** l'inscription vaut acceptation du
contrat et doit être faite par une personne majeure, après accord de l'équipe.

- Awin peut demander un dépôt, remboursé avec la première commission (1.2 et 7.1).
- Awin reçoit une licence perpétuelle et irrévocable sur les données de trafic des robots qui visitent notre site (3.12 et clause 10).
- Daisycon peut retenir des frais administratifs sur le premier versement (4.8) et demande de déclarer précisément le site utilisé (1.5).
- Publier des liens d'affiliation vers de l'alcool est un sujet distinct, à voir avec le juriste (#207) : la candidature n'autorise pas à en publier.

Faites lire les conditions du programme par une personne avant de charger le
moindre flux. Si les données passent par le réseau, seul un accord écrit du
marchand **et** du réseau permet le contrôle de vraisemblance.

### Modèle 10 — Setdart (Barcelone) : licence des adjudications (envoyé le 2026-11-30)

Texte envoyé par mail : **un accord oral ne suffit pas**. L'appel
(932 463 241) est facultatif, par exemple pour relancer. L'entretien (#215)
n'est pas dans ce mail : proposez-le dans un second message, quand le guide et
le consentement seront validés.

Pour l'appel facultatif :

> Buenos días, me llamo [Prénom Nom] y llamo de Prestige Bottles, un proyecto de estudiantes de Epitech sobre el valor de reventa del vino. Nos gustaría solicitar por escrito una autorización para utilizar resultados de sus subastas de vino. ¿Con qué persona y a qué dirección de correo debemos dirigirnos?

> **À :** admin@setdart.com (adresse de l'aviso legal) ; **copie :** customercare@setdart.com
> **Asunto :** Solicitud de licencia de resultados de subastas de vino (proyecto de estudiantes)
>
> Estimado equipo de Setdart:
>
> Somos Prestige Bottles, un proyecto de estudiantes de Epitech que estima el valor de reventa de los vinos a partir de ventas concluidas y con fuente citada, con prioridad a los vinos españoles.
>
> Su aviso legal exige una autorización previa y por escrito. Por ello, no hemos recopilado ningún resultado de sus subastas y les solicitamos una licencia con este alcance:
>
> - **Datos:** adjudicaciones de vino de los últimos 36 meses, incluida, si es posible, la subasta del 16 de noviembre de 2026: lote, vino, añada, formato, número de botellas, estado, fecha, precio de remate y comisión del comprador (indicando si incluye el IVA). Sin textos, fotografías ni datos personales de compradores o vendedores.
> - **Acceso:** un fichero facilitado por ustedes (por ejemplo, CSV), sin recopilación automática en su sitio web.
> - **Uso 1, interno:** conservar los datos y comprobar la exactitud de nuestras estimaciones, sin publicarlos.
> - **Uso 2, público:** calcular una cotización agregada y mostrar las ventas en las que se basa, citando a Setdart y con un enlace a su sitio web.
>
> ¿Podrían indicarnos por escrito si autorizan cada uno de estos usos y en qué condiciones (duración, coste, atribución y supresión de los datos al finalizar)? Si solo fuera posible el primero, nos limitaríamos a él. Sin su autorización escrita, no utilizaremos ningún dato.
>
> Atentamente,
> Paul Bast, por el equipo de Prestige Bottles (proyecto de estudiantes de Epitech)

### Modèle 11 — Lavinia (Espagne) : mail direct au marchand (envoyé le 2026-11-30)

> **À :** clientes@lavinia.com (adresse de l'aviso legal, vue le 2026-11-30)
> **Asunto:** Solicitud de autorización para utilizar precios de oferta como control interno
>
> Estimado equipo de Lavinia:
>
> Somos Prestige Bottles, un proyecto de estudiantes de Epitech que estima el valor de reventa de los vinos, con prioridad a los vinos españoles. ¿Podrían remitir este mensaje a la persona responsable de datos o colaboraciones?
>
> El apartado 3 de su aviso legal prohíbe la extracción y la reutilización de sus contenidos, así como su reproducción con fines comerciales. No hemos recopilado sus precios. Por ello, les solicitamos una autorización escrita para utilizar un fichero facilitado directamente por ustedes (vino, añada, formato, precio con IVA y fecha) como control interno de verosimilitud: compararíamos esos precios con nuestras estimaciones para detectar errores.
>
> Serían siempre precios de oferta: no entrarían en el cálculo de ninguna cotización, no se publicarían y no se cederían a terceros. No utilizaríamos textos ni imágenes. ¿Autorizarían este uso y en qué condiciones (duración, coste, conservación y supresión de los datos)?
>
> Si solo facilitan estos datos mediante su programa de afiliación, ¿podrían indicarnos las condiciones aplicables y si autorizarían este uso, que va más allá de la promoción? Sin su autorización escrita, no utilizaremos ningún precio.
>
> Atentamente,
> Paul Bast — Prestige Bottles (proyecto de estudiantes de Epitech)

Si Lavinia renvoie vers Awin : le numéro de programme 128737, donné par un site
tiers, n'a pas pu être confirmé. Vérifiez dans Awin qu'il s'agit bien de Lavinia
en Espagne, puis demandez aussi l'accord écrit d'Awin.

### Modèle 12 — Decántalo : mail direct au marchand (envoyé le 2026-11-30)

> **À :** info@decantalo.com (adresse des mentions légales, vue le 2026-11-30)
> **Asunto:** Solicitud de autorización para utilizar precios de oferta como control interno
>
> Estimado equipo de Decántalo:
>
> Somos Prestige Bottles, un proyecto de estudiantes de Epitech que estima el valor de reventa de los vinos, con prioridad a los vinos españoles. ¿Podrían remitir este mensaje a la persona responsable de datos o colaboraciones?
>
> La sección 11 de sus condiciones de uso limita el uso de sus contenidos al ámbito personal. No hemos recopilado sus precios. Por ello, les solicitamos una autorización escrita para utilizar un fichero facilitado directamente por ustedes (vino, añada, formato, precio con IVA y fecha) como control interno de verosimilitud: compararíamos esos precios con nuestras estimaciones para detectar errores.
>
> Serían siempre precios de oferta: no entrarían en el cálculo de ninguna cotización, no se publicarían y no se cederían a terceros. No utilizaríamos textos ni imágenes. ¿Autorizarían este uso y en qué condiciones (duración, coste, conservación y supresión de los datos)?
>
> Si solo facilitan estos datos mediante su programa de afiliación, ¿podrían indicarnos las condiciones aplicables y si autorizarían este uso, que va más allá de la promoción? Sin su autorización escrita, no utilizaremos ningún precio.
>
> Atentamente,
> Paul Bast — Prestige Bottles (proyecto de estudiantes de Epitech)

Si Decántalo renvoie vers Daisycon : campagne
[Decantalo (INT), 18645](https://daisycon.com/es/campanas/18645-decantalo-int),
active en Espagne, dont la page publique ne dit rien du flux. Demandez aussi
l'accord écrit de Daisycon (articles 2.6 et 2.7).

### Modèle 13 — Vinissimus (Barcelone) : accord écrit (envoyé le 2026-11-30)

> **À :** at_cliente@vinissimus.com (service clients, adresse publiée sur le site)
> **Asunto :** Solicitud de autorización para utilizar precios de oferta como control interno
>
> Estimado equipo de Vinissimus:
>
> Somos Prestige Bottles, un proyecto de estudiantes de Epitech que estima el valor de reventa de los vinos, con prioridad a los vinos españoles. ¿Podrían remitir este mensaje a la persona responsable de datos o colaboraciones?
>
> La sección 3 de sus condiciones prohíbe el uso comercial de sus contenidos. Por ello, no hemos recopilado sus precios y les solicitamos una autorización escrita para utilizar un fichero facilitado por ustedes (vino, añada, formato, precio con IVA y fecha) como control interno de verosimilitud de nuestras estimaciones.
>
> Serían siempre precios de oferta: no entrarían en el cálculo de ninguna cotización, no se publicarían y no se cederían a terceros. No utilizaríamos textos ni imágenes. ¿Autorizarían este uso y en qué condiciones (duración, coste, conservación y supresión de los datos)? Sin su autorización escrita, no utilizaremos ningún precio.
>
> Atentamente,
> Paul Bast — Prestige Bottles (proyecto de estudiantes de Epitech)

## Registre des demandes

Notez la date d'envoi (AAAA-MM-JJ), l'expéditeur, puis la date et le sens de la
réponse. Une absence de réponse **n'est pas un accord** ; relancez une fois après
15 jours et notez la date. Archivez l'accord dans l'espace privé de l'équipe,
hors du dépôt : seule sa référence figure ici. Une personne nommée met ensuite
la fiche à jour **avant** toute collecte.

**Suivi de #264** (au moins 5 demandes envoyées et suivies) : atteint, 6
demandes envoyées le 2026-11-30 par Paul Bast (iDealwine, Wine-Searcher,
Setdart, Lavinia, Decántalo, Vinissimus). Relances envoyées le 2026-12-30 à
iDealwine, Setdart, Lavinia, Decántalo et Vinissimus, sans réponse à cette date ;
Wine-Searcher a répondu le 2026-12-07 (voir sa ligne). Restent à envoyer : Liv-ex, Interencheres / Drouot, les
modèles 4 à 9 et les autres « à demander » de la collecte (dernière ligne du
tableau).

| Fournisseur | Envoyé le | Par | Réponse | Périmètre accordé | Référence de l'accord (champ `license`) |
| --- | --- | --- | --- | --- | --- |
| Dupont & Associés | — | — | — | — | — |
| iDealwine (#195, modèle 2) | 2026-11-30 | Paul Bast | en attente ; relancé le 2026-12-30 (dernière relance prévue) | — | — |
| Interencheres / Drouot | — | — | — | — | — |
| Liv-ex | — | — | — | — | — |
| Wine-Searcher (#195, modèle 3, formulaire) | 2026-11-30 | Paul Bast | précisions demandées (réponse signalée le 2026-12-01), envoyées le 2026-12-01 ; tarifs reçus (signalés le 2026-12-02), sans réponse sur la licence ; conditions redemandées le 2026-12-02 ; **réponse du 2026-12-07** de leur responsable Data & API : stockage permis pour éviter de redemander la même donnée (suppression de tout à la fin de l'abonnement), affichage possible de certaines données si elles sont créditées et derrière une connexion (à préciser selon les données montrées), inscription à l'API possible à titre individuel ; **ni accord écrit ni devis**, usage interne non traité ; précisions envoyées le 2026-12-30 | — | — |
| Setdart (#195, modèle 10) | 2026-11-30 | Paul Bast | en attente ; relancé le 2026-12-30 (dernière relance prévue) | — | — |
| Lavinia (#195, modèle 11 ; Awin si nécessaire) | 2026-11-30 | Paul Bast | en attente ; relancé le 2026-12-30 (dernière relance prévue) | — | — |
| Decántalo (#195, modèle 12 ; Daisycon si nécessaire) | 2026-11-30 | Paul Bast | en attente ; relancé le 2026-12-30 (dernière relance prévue) | — | — |
| Vinissimus (#195, modèle 13) | 2026-11-30 | Paul Bast | en attente ; relancé le 2026-12-30 (dernière relance prévue) | — | — |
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
