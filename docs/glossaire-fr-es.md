# Glossaire FR/ES du parcours pilote (#203)

Référence des traductions espagnoles du parcours pilote : authentification et
e-mails, scan, cave, fiche bouteille, valorisation, marché, liquidité,
recommandations et profil. L'administration, les rapports, la marketplace, le
catalogue et le panier restent en français.

Les textes vivent dans `messages/fr.json` et `messages/es.json` (next-intl). Les
phrases calculées par le serveur (raisons, alertes, décisions de scan) passent
par `say(fr, es)` dans `backend/src/common/lang.ts`. Les e-mails sont dans
`supabase/templates/`. Le test `__tests__/i18n-messages.test.ts` vérifie que les
deux catalogues ont les mêmes clés et les mêmes arguments ICU. Les pages légales
(#37) gardent leurs deux versions côte à côte dans `components/legal/`, plus
lisibles pour une relecture juridique que des clés de catalogue.

## Conventions

| Sujet | Règle |
| --- | --- |
| Registre | Tutoiement (`tú`) partout, comme les applications grand public en Espagne : « Inicia sesión », « tu bodega », « elige ». Jamais `usted`. |
| Langue par défaut | Espagnol. Ordre : cookie `pb_locale` (choix explicite), puis `Accept-Language`, puis espagnol. Le compte garde son choix dans `user_metadata.locale`. |
| Nombres et dates | Formatés par `Intl` (`es-ES` / `fr-FR`) : `1.250,50 €`, `7 dic 2026`. Ne jamais écrire un nombre formaté en dur dans un message. |
| Montants | Symbole après le montant, séparé par une espace : `250 €`. |
| Pluriels | ICU : `{count, plural, one {# botella} other {# botellas}}`. Pas de « botella(s) » dans l'interface (toléré dans les phrases du serveur). |
| Guillemets | Chevrons sans espace en espagnol : «Vega Sicilia». |
| Exemples de saisie | Exemples espagnols : « p. ej. Ribera del Duero », « p. ej. Vega Sicilia Único », « p. ej. Rioja » (au lieu de « ex. Saint-Joseph »). |
| Noms propres | Châteaux, domaines, cuvées et appellations ne se traduisent pas : *Château Margaux*, *Pauillac*, *grand cru classé*, *cuvée*. |
| Marque | `PrestigeBottles` dans l'interface, `Prestige Bottles` dans les phrases du marché, comme en français. |

## Termes

| Français | Español | Note |
| --- | --- | --- |
| cave (la collection de l'utilisateur) | bodega | « Mi bodega ». Voir « domaine » : même mot, le contexte tranche. |
| domaine (producteur) | bodega | Usage espagnol courant (*Bodegas Vega Sicilia*). À confirmer en relecture. |
| cave professionnelle / naturelle | bodega profesional / natural | État de conservation. |
| armoire à vin | armario climatizado | |
| bouteille | botella | |
| millésime | añada | « Sin añada » pour NV. |
| non millésimé (NV) | sin añada (NV) | |
| cuvée | cuvée | Terme du métier, gardé tel quel. |
| appellation | denominación | DO / DOCa pour les appellations espagnoles. |
| région | región | Noms : Burdeos, Borgoña, Champaña (région), Valle del Ródano, Loira, Alsacia, Provenza ; les régions espagnoles gardent leur nom. |
| Champagne (le vin) | Champagne | L'appellation garde son nom ; « champán » est évité. |
| étiquette / contre-étiquette | etiqueta / contraetiqueta | |
| code-barres | código de barras | |
| scanner (une étiquette) | escanear | |
| capsule | cápsula | |
| niveau (de remplissage) | nivel | Dans le goulot : *en el cuello* ; haute épaule : *hombro alto* ; mi-épaule : *medio hombro* ; basse épaule : *hombro bajo*. |
| état et provenance | estado y procedencia | |
| format (75 cl, magnum) | formato (75 cl, mágnum) | |
| valorisation (de la cave) | valoración | |
| estimation | estimación | |
| cote (de marché) | cotización (de mercado) | |
| vente conclue | venta cerrada | Par opposition à une offre. |
| offre / annonce | oferta / anuncio | |
| ventes comparables, comparables | ventas comparables | Toujours avec « ventas », au féminin. |
| fourchette de prix | horquilla de precios | |
| prix relevé en magasin | precio observado en tienda | Open Prices. |
| enchères / maison de ventes | subastas / casa de subastas | |
| bourse (aux vins) | bolsa de vinos | |
| référentiel | catálogo de referencias (court : catálogo) | |
| rapprochement / rapprochée de | correspondencia / vinculada a | « Correspondencia por confirmar ». |
| score de confiance | índice de confianza | |
| score / indice de liquidité | índice de liquidez | |
| liquidité haute / moyenne / basse | liquidez alta / media / baja | |
| tendance 12 mois | tendencia a 12 meses | |
| plus-value latente | plusvalía latente | |
| fenêtre de dégustation | ventana de consumo | |
| apogée | apogeo | |
| (en) garde | (en) guarda | |
| Boire / Garder / Vendre | Beber / Guardar / Vender | Actions des recommandations. |
| Vin identifié / À vérifier / Non identifié | Vino identificado / Por verificar / No identificado | Décisions du scan. |
| signal d'incohérence | señal de incoherencia | Contrôles d'authenticité. |
| e-mail | correo electrónico (court : correo) | |
| mot de passe | contraseña | |
| se connecter / créer un compte | iniciar sesión / crear una cuenta | |

## Hors traduction (connu)

- Les textes enregistrés en base par les synchronisations de marché (motif
  d'absence de cote de `wine_market_summary`, journaux de synchro) restent en
  français : ils sont calculés hors requête. La cote recalculée à la demande
  (fiche bouteille, valorisation) est traduite.
- Les données sources ne se traduisent pas : noms de ventes et de lieux tels que
  publiés (« Bonhams, Hong Kong (vente en ligne) »), noms de vins.
- L'administration n'est pas traduite. Les erreurs de l'API le sont toutes
  (#204) : catalogue `backend/src/common/api-error-catalog.ts`, à relire aussi.
- Les sujets des e-mails sont bilingues (« Confirma tu cuenta · Confirmez votre
  compte ») : le corps suit la langue du compte.

## Mentions de licence

| Français | Español | À vérifier |
| --- | --- | --- |
| Données grapeminds | Datos de grapeminds | Que les conditions grapeminds acceptent une attribution traduite. |
| Identifiants LWIN et données descriptives : base LWIN de Liv-ex Ltd (liv-ex.com/lwin), licence CC BY 4.0 ; données adaptées par Prestige Bottles | Identificadores LWIN y datos descriptivos: base LWIN de Liv-ex Ltd (liv-ex.com/lwin), licencia CC BY 4.0; datos adaptados por Prestige Bottles | CC BY 4.0 n'impose pas de langue ; les liens restent ceux de la source et de la licence. |

## Relecture native

À signer par un relecteur de langue maternelle espagnole avant l'ouverture du
pilote. Points à trancher en priorité : « bodega » pour la cave et pour le
domaine, tutoiement, « cotización » pour la cote, « ventana de consumo ».

| Relecteur | Date | Périmètre relu | Décision |
| --- | --- | --- | --- |
| _à compléter_ | | `messages/es.json`, `supabase/templates/`, phrases `say()` du serveur, `api-error-catalog.ts`, `lib/client-errors.ts` | _en attente_ |
