# Guía de entrevista en castellano, consentimiento y reclutamiento en Barcelona (#215)

Document du 23 décembre 2026. **Statut : texte prêt, relecture par un hablante nativo non faite** : c'est un critère d'acceptation de #215, donc le guide n'est pas « validé » tant qu'une personne dont le castillan est la langue maternelle ne l'a pas lue. Aucun entretien n'a eu lieu, aucun rendez-vous n'est pris.

Ce guide **reprend la numérotation du [guide commun](02-guide-entretien.md)** (questions 1 à 15) : la question 10 alimente `seuil_spontane_eur` et la question 12 `preference_vente` dans les fiches. Les deux questions ajoutées portent un « bis » (2 bis et 3 bis) pour ne rien renuméroter. Les fiches se remplissent comme d'habitude ([grille](03-grille-notes-entretien.md), [modèle](entretiens/_modele.md)), avec `pays: ES`.

## Ce qui change par rapport au guide en français

| Point | Guide commun (FR) | Cette version |
| --- | --- | --- |
| Langue | Français | Castillan ; les professionnels peuvent préférer le catalan : laisser la personne choisir, noter la langue dans la fiche |
| Consentement | Texte lu, référence CNIL | Information en deux couches (LOPDGDD art. 11, guide AEPD), consentement notes et audio **séparés** |
| Outils cités | CellarTracker, Vivino, tableur | Y ajoute iDealwine (site espagnol depuis le 1ᵉʳ octobre 2026), Setdart, Wine-Searcher, Wallapop et les groupes de réseaux sociaux |
| Lieu de stockage | Absent | Question 3 bis (où sont les bouteilles, dans quelles conditions) |
| Professionnels | Questions ajoutées en fin de guide | Version courte séparée (partie 5), analysée à part |

## 1. Información básica sobre protección de datos (primera capa)

À **montrer ou envoyer avant** l'entretien (message, e-mail, page imprimée), puis à lire à l'oral. Le guide de l'AEPD recommande une table avec les rubriques *Responsable, Finalidad, Legitimación, Destinatarios, Derechos* et un renvoi vers l'information complète ; la LOPDGDD (art. 11.1-2) exige au minimum l'identité du responsable, la finalité et l'existence des droits des articles 15 à 22 du RGPD.

| Epígrafe | Información |
| --- | --- |
| Responsable | Prestige Bottles, equipo de estudiantes de Epitech, **sin sociedad constituida** (responsable pendiente de designación, como en la [política de privacidad](../../components/legal/privacidad.tsx) del sitio). Contacto: **[correo del equipo, à renseigner avant le premier envoi]** |
| Finalidad | Entender cómo estimas, compras o vendes botellas de vino, para decidir si nuestra herramienta sirve de algo. No vendemos nada. |
| Legitimación | Tu consentimiento (art. 6.1.a RGPD), que puedes retirar en cualquier momento |
| Destinatarios | Solo el equipo del proyecto. No se ceden datos a terceros. |
| Derechos | Puedes acceder a tus datos, rectificarlos, suprimirlos, oponerte, limitar su tratamiento y pedir su portabilidad, y presentar una reclamación ante la Agencia Española de Protección de Datos (aepd.es). Más información abajo. |

## 2. Información adicional (segunda capa)

À donner par écrit sur demande, et à garder prête dans la page ou le message d'invitation.

- **Qué datos recogemos.** Notas de la conversación sin nombre ni apellidos (un código del tipo E03 sustituye a tu identidad), tu perfil (coleccionista, vinoteca, etc.), tu ciudad, la fecha. Si lo aceptas por separado, la grabación de audio. No recogemos dirección, teléfono ni el valor exacto de tu bodega si no quieres darlo.
- **Quién guarda el vínculo entre tu nombre y el código** *(pratique proposée, à confirmer en équipe)*. Solo la persona que hizo la cita (tu nombre y tu forma de contacto se guardan aparte de las notas) y se borran al terminar las entrevistas.
- **Cuánto tiempo** *(durées proposées, à confirmer en équipe)*. Notas anonimizadas: hasta el final del proyecto, después se borran. Audio: se transcribe y se borra en un plazo de **[X] días**, à fixer en équipe avant le premier entretien. Datos de contacto: se borran al terminar la ronda de entrevistas.
- **Tus derechos y cómo ejercerlos.** Escribe a **[correo del equipo]**. Puedes retirar tu consentimiento en cualquier momento, sin explicar el motivo y sin consecuencia ; la retirada no afecta a lo ya hecho. Si retiras el consentimiento, borramos tus notas y tu audio mientras puedan ser asociados a ti ; las notas ya anonimizadas e integradas en la síntesis no se pueden separar.
- **Reclamación.** Puedes reclamar ante la [Agencia Española de Protección de Datos](https://www.aepd.es), o ante la autoridad de tu país de residencia.
- **Menores.** Solo entrevistamos a personas de 18 años o más.
- **Decisiones automatizadas.** No hay ninguna decisión automatizada ni elaboración de perfiles.

## 3. Texto de apertura y consentimiento (a leer en voz alta)

> Gracias por dedicarnos este tiempo. Somos un equipo de estudiantes y estamos probando una idea: una herramienta para conocer el valor de reventa de una botella. **No vendemos nada** y lo que digas no te compromete a nada.
>
> Vamos a tomar notas **sin tu nombre**: las guardaremos con un código, solo el equipo las verá y las borraremos al terminar el proyecto. Puedes parar cuando quieras y saltarte cualquier pregunta. La información completa sobre protección de datos (quién es el responsable, tus derechos, cómo reclamar) está en el documento que te enviamos; ¿quieres que te la lea ahora?
>
> **Primera pregunta:** ¿aceptas que tomemos notas de esta conversación?
>
> **Segunda pregunta, aparte y totalmente opcional:** ¿aceptas que grabemos el audio? Solo servirá para completar las notas, se borrará pasados **[X] días** y no se compartirá con nadie fuera del equipo.

Règles :
- Deux réponses distinctes, **à l'oral et dans la fiche** : `consentement_notes` et `consentement_audio`. Un refus de l'audio ne change rien au reste de l'entretien.
- **Sans accord pour les notes, pas de verbatim** : on remercie et on s'arrête.
- Ne jamais enregistrer avant la réponse. Si la personne hésite, ne pas insister.
- Une personne qui retire son accord après l'entretien : supprimer sa fiche et son audio, et le noter dans le tableau de suivi. Délai de suppression à fixer en équipe (le RGPD demande de répondre sans retard injustifié).
- Un entretien avec un professionnel donne aussi des données personnelles (son nom, son entreprise) : même texte, et le code E10/E11 remplace le nom de l'entreprise dans la synthèse.

## 4. Guía de entrevista (30 a 40 minutos)

Reglas de conducta: hechos antes que opiniones (« la última vez que… »), no mostrar cifras inventadas, **un entrevistador y un anotador**. No citar los 50 € antes de la respuesta a la pregunta 10 ni proponer un precio antes de la respuesta a la pregunta 13.

### 1. Prácticas actuales (10 min)

1. «Cuéntame la última vez que quisiste saber cuánto vale una botella, o venderla. ¿Qué hiciste, paso a paso?» Repreguntar: fecha, botella, herramientas o personas consultadas, tiempo dedicado, resultado.
2. «¿Qué precios encontraste? ¿Eran precios de oferta, ventas cerradas o la estimación de un experto? ¿Sabías si incluían comisiones o impuestos?»
2 bis. «¿Qué herramientas o sitios usas o has probado?» No sugerir una lista al principio ; si la persona no cita nada, proponer: iDealwine, Setdart, Wine-Searcher, CellarTracker, Vivino, Wallapop o grupos de redes sociales, una hoja de cálculo.
3. «¿Cuántas veces en los últimos 12 meses has tenido esta necesidad?»
3 bis. «¿Dónde guardas tus botellas y en qué condiciones? (bodega o vinoteca propia, armario, trastero, casa de un familiar, almacén profesional.) ¿Cuántas, aproximadamente, y desde cuándo?» Noter le lieu et les conditions de conservation : elles pèsent sur la valeur d'une bouteille.

### 2. Problemas (8 min)

4. «¿Qué fue lo más difícil o lo que más tiempo te llevó?»
5. «¿Has tenido alguna vez una gran diferencia entre el precio esperado y el obtenido, o una venta que no salió? ¿Qué pasó?»
6. «¿Qué hiciste cuando no encontraste un precio fiable?»

### 3. Confianza (7 min)

7. «¿Qué te hace creer, o dudar, de una estimación?» Dejar que la persona cite sus criterios antes de proponer: número de ventas, fechas, comisiones, estado, procedencia, reputación de la fuente.
8. «¿Qué pruebas podrías aportar sobre una botella: fotos, factura, condiciones de almacenamiento? ¿Cuáles aceptarías compartir?»
9. Mostrar **dos pantallas reales** del prototipo, sin comentarlas, **en español**: (a) una ficha con «datos insuficientes» y la lista de fuentes consultadas; (b) la página Mercado con los precios registrados, fechados y con su fuente. Preguntar: «¿Qué entiendes? ¿Qué harías después?»

### 4. Precio y umbral (5 min), H1

10. «¿Por debajo de qué precio de botella no te interesa conocer su valor de reventa? ¿Por qué?» **No citar 50 € antes de la respuesta.**
11. «De tus botellas, ¿qué parte vale más que esa cantidad, más o menos?»

### 5. Disposición a usar o pagar (5 min), H3

12. «Para vender, ¿prefieres conocer un rango con sus pruebas, recibir una oferta en firme de un comprador, o confiar la botella a un intermediario? ¿Por qué?»
13. «¿Has pagado alguna vez por una estimación, la gestión de una bodega o una venta? ¿Cuánto y con qué resultado?» **No proponer un precio antes de la respuesta.**
14. «¿Qué te haría rechazar un servicio así, o no confiarle tus datos?»

### Cierre

15. «¿A quién más deberíamos entrevistar?» (presentación facultativa ; jamais de coordonnées données par un tiers sans l'accord de la personne). Agradecer y recordar cómo retirar el consentimiento.

### Preguntas añadidas por perfil

| Perfil | Preguntas |
| --- | --- |
| Coleccionista (20 a 200 botellas de guarda) | ¿Qué herramienta usas para gestionar tu bodega (CellarTracker, Vivino, hoja de cálculo, ninguna)? ¿Cada cuánto actualizas los valores? ¿Para qué usas el valor (seguro, herencia, reventa)? |
| Vendedor ocasional (herencia, bodega que liquidar) | ¿De dónde vienen las botellas? ¿Qué plazo es aceptable? ¿A quién contactaste y qué respondieron? ¿Qué comisiones aceptarías? |
| Comprador habitual | ¿Qué plataformas usas? ¿Qué comisiones de comprador aceptas? ¿Qué te hizo renunciar a una compra (duda, estado, precio)? |

Les profils « vinoteca » et « profesional de la venta » passent par la version courte ci-dessous.

## 5. Versión corta para profesionales (20 a 25 minutos)

Pour les cavistes (*vinotecas*), domaines (*bodegas*), restaurants et maisons de ventes (*casas de subastas*). **Proposition à valider en équipe** : les réponses de ces profils décrivent leur métier et ce qu'ils voient chez leurs clients ; elles servent pour H3 et pour les prix de seconde main, mais **ne comptent pas** pour le seuil H1 des particuliers (test B2B distinct, comme le demande #215). Marquer `profil: caviste` ou `professionnel-vente` dans la fiche ; pour un restaurant, utiliser `professionnel-vente` et préciser dans la fiche.

P1. «¿Qué tipo de negocio tienes y cuántas botellas de segunda mano compras, revendes o valoras al año, más o menos?»
P2. «Cuéntame el último lote que valoraste o compraste: ¿qué fuentes miraste, cuánto tiempo te llevó, qué precio pusiste?» Repreguntar: iDealwine, Setdart, Wine-Searcher, Liv-ex, resultados propios.
P3. «¿Has rechazado algún lote o alguna botella? ¿Por qué? ¿Cómo detectas una falsificación o una botella mal conservada?»
P4. «¿Qué comisiones aplicas o pagas (vendedor y comprador)? ¿Qué parte de los lotes queda sin vender?»
P5. «¿Por debajo de qué precio una botella no merece la pena para ti? ¿Por qué?» (ne pas citer 50 €)
P6. «¿Publicas o compartes tus resultados de venta? ¿En qué condiciones? ¿Quién los usa?» Ne rien demander de confidentiel ; ne pas laisser entendre qu'un accord de données est en discussion (voir [#195](../sources/demandes-acces.md)).
P7. Montrer l'écran (b) Mercado : «¿Qué entiendes? ¿Qué falta para que confiaras en esta cifra delante de un cliente?»
P8. «¿Qué te haría rechazar una herramienta así? ¿Pagarías por ella o la recomendarías a tus clientes?» (ne pas proposer de prix)
Cierre. «¿A quién más deberíamos preguntar?»

Utiliser le **même texte de consentement** (partie 3).

## 6. Mensajes de contacto (castellano)

Reprennent A, B et C du [plan de recrutement](08-recrutement-et-planning.md). À adapter selon la personne ; ajouter le lien vers la partie « información básica » avant d'envoyer.

**A. Vinoteca (en persona o por escrito)**

> Hola, somos estudiantes de Epitech y trabajamos en una herramienta para que los particulares conozcan el valor de reventa de sus botellas. No vendemos nada: queremos entender cómo valoráis y recompráis botellas de segunda mano. ¿Aceptaríais una conversación de 20 a 30 minutos cuando os venga bien? Adjunto la información sobre protección de datos.

**B. Particular (coleccionista, vendedor, comprador)**

> Hola [nombre], con mi equipo de estudiantes estamos estudiando cómo los aficionados al vino valoran o revenden sus botellas. ¿Tendrías 30 minutos para contarme la última vez que buscaste el valor de una botella, o que compraste o vendiste una? No es una venta ni un contacto comercial, y tus respuestas serán anónimas. Aquí tienes la información sobre protección de datos: [enlace].

**C. Profesional de la venta**

> Estimados señores: somos un equipo de estudiantes (Epitech) que diseña una herramienta para estimar el valor de reventa de vinos, basada únicamente en ventas cerradas y con fuente. Vuestra opinión profesional nos sería muy útil: comisiones, peritaje, lotes rechazados, datos de resultados. ¿Podrían dedicarnos una conversación de 20 a 30 minutos? Adjuntamos la información sobre protección de datos.

Règles de recrutement à Barcelone : coordonner les contacts avec [#195](../sources/demandes-acces.md) (même interlocuteur pour une maison de ventes : une seule personne contacte, pour ne pas mélanger demande de données et entretien) ; ne jamais demander de coordonnées de clients à un tiers ; ne pas poster dans un forum ou un groupe sans l'accord de ses modérateurs. Objectif de #216 : au moins 10 entretiens, dont 3 avec des professionnels.

## 7. Ce qui reste à faire (pas fait ici)

| À faire | Qui | Pourquoi |
| --- | --- | --- |
| Faire relire ce texte par un hablante nativo | Quelqu'un de l'équipe ou un contact espagnol | Critère d'acceptation de #215 |
| Renseigner le **correo del equipo** et la durée de conservation de l'audio `[X] días` | Équipe | Le texte ne peut pas être envoyé sans |
| Faire valider le consentement | Juriste, avec [#207](https://github.com/yakohhhh/PrestigeBottles/issues/207) | Cette version cite la loi, elle n'a pas été relue par un juriste |
| Recruter 10 personnes à Barcelone, dont 3 professionnels, et dater les rendez-vous | Équipe, dans [#216](https://github.com/yakohhhh/PrestigeBottles/issues/216) | Rien ne se fait sans personnes réelles |
| Photographier des bouteilles avec accord (#86) | Équipe, sur place | Il faudrait un consentement distinct, non écrit ici |
| Mettre à jour le support PowerPoint (« France d'abord ») | Équipe | Fichier binaire, non modifié ; son équivalent Markdown est à jour depuis #214 |

## Sources

Consultées le 23/12/2026.

- [LOPDGDD (Ley Orgánica 3/2018), art. 11](https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673) : transparencia e información al afectado, información por capas.
- [AEPD, Guía para el cumplimiento del deber de informar](https://www.aepd.es/guias/guia-modelo-clausula-informativa.pdf) : information en deux couches, rubriques de la première couche.
- [RGPD, art. 6.1.a, 7 et 13](https://eur-lex.europa.eu/legal-content/ES/TXT/HTML/?uri=CELEX:32016R0679) : consentement et information à fournir. **Page non relue ce jour-là** (EUR-Lex n'a pas servi le texte) : article 11 de la LOPDGDD, qui renvoie à l'article 13, et guide de l'AEPD lus.
- [Politique de confidentialité du site](../../components/legal/privacidad.tsx) : responsable « pendiente de designación ».
