# Registre des activités de traitement (RGPD art. 30)

> **Statut : BROUILLON NON VALIDÉ.** Relevé dans le code le 2026-12-07 (commit
> `5fb40a00`) pour la ligne R7 du [registre de conformité Espagne](espagne.md).
> Ce n'est pas un avis juridique et aucun juriste ne l'a relu. Il décrit ce que
> fait le code ; ce qui manque est listé dans « À décider ».

## Pourquoi ce registre

- RGPD art. 30.1 : chaque responsable tient un registre de ses traitements,
  qui donne pour chacun les points a) à g) repris dans les fiches ci-dessous.
  Art. 30.3 : par écrit, « inclusive en formato electrónico ». Art. 30.4 : il
  est remis à l'autorité de contrôle qui le demande.
- Art. 30.5 : l'exemption des structures de moins de 250 personnes ne joue pas
  quand le traitement « no sea ocasional ». Comptes et caves sont traités en
  continu.
- LOPDGDD art. 31.1 : même obligation en droit espagnol ; le registre
  « podrá organizarse en torno a conjuntos estructurados de datos ».
  L'inventaire public de l'art. 31.2 ne vise que les organismes publics de
  l'art. 77.1.

Sources, lues le 2026-12-07 : RGPD
([DOUE-L-2016-80807](https://www.boe.es/buscar/doc.php?id=DOUE-L-2016-80807)),
LOPDGDD ([BOE-A-2018-16673, art. 31](https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673#a3-3)).

**Mise à jour.** Toute PR qui ajoute une table ou une colonne personnelle, un
sous-traitant, un cookie ou un envoi d'e-mail met ce fichier à jour.

## Responsable du traitement (art. 30.1 a)

| Rubrique | Contenu |
| --- | --- |
| Responsable | À désigner. Il n'existe pas de personne morale : le projet est mené par une équipe d'étudiants d'Epitech ([registre Espagne](espagne.md), section 1, Q1). |
| Coresponsable | Epitech, si l'école détermine les finalités du projet (Q7). Non tranché. |
| Représentant (art. 27) | Sans objet si le responsable est établi dans l'UE. |
| Délégué à la protection des données | Aucun (R8). |
| Contact | Aucune adresse publiée (R1, #37). |

## Vue d'ensemble

| # | Traitement | En production | Base légale (RGPD art. 6.1) | Durée |
| --- | --- | --- | --- | --- |
| T1 | Comptes et authentification | oui | b) contrat | jusqu'à la suppression du compte |
| T2 | Cave et valorisation | oui | b) contrat | jusqu'à la suppression de la bouteille ou du compte |
| T3 | Scan d'étiquettes | oui | b) contrat | photo : le temps de la requête |
| T4 | Prospection par e-mail | consentement recueilli, aucun envoi | a) consentement | non définie |
| T5 | Sécurité et journaux techniques | oui | f) intérêt légitime | 1 heure à 30 jours ; journal d'authentification sans limite |
| T6 | Cookies et stockage du navigateur | oui | exemptés de consentement (LSSI art. 22.2, R3) | 7 à 182 jours |
| T7 | Entretiens de découverte | aucun entretien mené | a) consentement | jusqu'à la fin du projet |
| G1 | Rapports de valorisation | gelé (#189) | b) contrat | jusqu'à la suppression du compte |
| G2 | Annonces, panier, garde en entrepôt | gelé (#210) | b) contrat | jusqu'à la suppression du compte |

Les **données de marché** (cotes, ventes publiques, référentiel des vins) ne
contiennent pas de donnée personnelle : ni vendeur ni acheteur
(`docs/dictionnaire-donnees.md`). La seule exception, la copie d'une vente
conclue entre membres, est décrite en G2. L'**application mobile** n'appelle
aucune API : elle n'affiche que des données fictives (`mobile/src/data/mock.ts`).

## Fiches

### T1. Comptes et authentification

| Rubrique | Contenu |
| --- | --- |
| Finalités | Créer le compte, confirmer l'e-mail, connecter, réinitialiser le mot de passe, tenir la session, exporter ou supprimer le compte. |
| Base légale | Exécution des conditions d'utilisation (art. 6.1 b). La déclaration de majorité est une condition d'accès (#206). |
| Personnes concernées | Membres inscrits, déclarés majeurs ; administrateurs. |
| Données | E-mail ; mot de passe, haché par Supabase Auth ; nom saisi à l'inscription, date de la déclaration de majorité et date du consentement marketing (`user_metadata`) ; rôle (`app_metadata`) ; dates de création et de connexion ; `profiles` (nom affiché, préférences). Connexion Google (désactivée à ce jour) : identité transmise par Google. |
| Destinataires | Supabase (base, Auth, e-mails d'authentification) et Vercel (exécution), sous-traitants ; membres de l'équipe qui ont accès au tableau de bord Supabase. |
| Transferts | Données en Irlande. Supabase et Vercel sont des sociétés américaines : la base du transfert serait la décision d'adéquation 2023/1795, si elles sont certifiées (non vérifié, R9). |
| Durées | Jusqu'à la suppression du compte, immédiate et en cascade (`on delete cascade`). Aucune purge des comptes inactifs. À la suppression, le déclencheur `on_auth_user_deleted` efface les lignes du journal d'authentification qui nomment le compte ; `account_audit_log` ne garde que le type d'événement et la date. |
| Sécurité | Cookies `pb_auth` HttpOnly, Secure, SameSite=Lax ; jeton vérifié auprès de Supabase à chaque requête ; RLS sur toutes les tables personnelles ; clé secrète côté serveur seulement ; confirmation par e-mail ; limites de débit et verrouillage (T5). |
| Code | `lib/supabase/auth-routes.ts`, `backend/src/auth/consent.ts`, `backend/src/account/`, `supabase/migrations/20261201000100_journal_suppression_comptes.sql`, [`docs/auth-configuration.md`](../auth-configuration.md) |

### T2. Cave et valorisation

| Rubrique | Contenu |
| --- | --- |
| Finalités | Inventaire privé de la cave ; cote, historique de valorisation, liquidité, recommandations ; vins suivis et alertes de prix. |
| Base légale | Contrat (art. 6.1 b). |
| Personnes concernées | Membres. |
| Données | Bouteilles (`cellar_bottles` : vin, millésime, quantité, valeur, état, format, emplacement, code-barres, résultat du scan) ; historique des cotes (`bottle_valuation_versions`) ; `watchlist` ; `price_alerts`. Aucune adresse postale. La valeur d'une cave renseigne sur un patrimoine gardé chez soi : à protéger comme une donnée à risque, même hors des catégories de l'art. 9. |
| Destinataires | Supabase, Vercel. Les administrateurs voient les totaux de toutes les caves et la liste des bouteilles en faible quantité, sans propriétaire (`backend/src/admin/admin.service.ts`). |
| Transferts | Comme T1. |
| Durées | Jusqu'à la suppression de la bouteille ou du compte. |
| Sécurité | Filtre `owner_id` explicite dans chaque requête des dépôts (`backend/src/bottles/supabase-bottles.repository.ts`, `backend/src/cart/cart.repository.ts`) ; RLS `owner_id = auth.uid()` ; aucune ligne privée diffusée en temps réel (`supabase/migrations/20261019000400_signaux_temps_reel.sql`). |
| Code | [`docs/database.md`](../database.md), `supabase/migrations/20261018000300_catalogue_et_utilisateurs.sql` |

### T3. Scan d'étiquettes

| Rubrique | Contenu |
| --- | --- |
| Finalités | Reconnaître un vin à partir d'une photo d'étiquette ou d'un code-barres. |
| Base légale | Contrat (art. 6.1 b). |
| Personnes concernées | Membres ; une personne qui apparaîtrait par hasard sur la photo. |
| Données | Photo envoyée par le membre, qui peut montrer une personne ou l'intérieur d'un logement. Dès réception, elle est réencodée sans métadonnées (EXIF dont GPS), lue en mémoire, jamais enregistrée. Seul le résultat est gardé (`scan_*` dans `cellar_bottles`, T2). |
| Destinataires | Texte lu par Tesseract dans la fonction, sans tiers. Le code-barres seul est envoyé à Open Food Facts, sans identifiant du membre (`OCR_BARCODE_LOOKUP=0` le désactive). Ollama n'est appelé que si `OLLAMA_SCAN_MODEL` ou `OLLAMA_MODEL` est défini : un serveur Ollama distant recevrait la photo et deviendrait un sous-traitant. |
| Transferts | Aucun tant qu'Ollama n'est pas configuré. |
| Durées | Photo : le temps de la requête. Le journal `FeatureEvent` ne contient aucune donnée personnelle. |
| Sécurité | Taille et type d'image contrôlés ; métadonnées retirées avant toute lecture. |
| Code | `backend/src/ocr/`, [`docs/scan.md`](../scan.md) |

### T4. Prospection par e-mail

| Rubrique | Contenu |
| --- | --- |
| Finalités | Envoyer des e-mails promotionnels. |
| Base légale | Consentement (art. 6.1 a) ; LSSI art. 21 (R4). |
| Personnes concernées | Membres qui ont coché la case. |
| Données | E-mail ; date du consentement (`marketingConsentAt`). |
| Destinataires | Aucun : rien n'est envoyé. |
| Durées | Non définie. |
| État | Case décochée par défaut à l'inscription (`app/(auth)/register/register-form.tsx`). Aucun envoi n'est codé : `canReceivePromotionalEmails` n'est appelée nulle part. Le profil ne permet pas de retirer ce consentement, alors que la LSSI art. 22.1 impose « procedimientos sencillos y gratuitos » pour le révoquer ([#a22](https://www.boe.es/buscar/act.php?id=BOE-A-2002-13758#a22), lu le 2026-12-07). |
| Code | `backend/src/auth/consent.ts` |

### T5. Sécurité et journaux techniques

| Rubrique | Contenu |
| --- | --- |
| Finalités | Freiner les attaques sur les comptes (force brute, envois en masse vers une boîte) ; diagnostiquer les pannes. |
| Base légale | Intérêt légitime : sécurité du service (art. 6.1 f). |
| Personnes concernées | Visiteurs qui tentent de se connecter, de s'inscrire ou de réinitialiser un mot de passe ; membres. |
| Données | Adresse IP (ou préfixe /64), e-mail visé, compteurs d'échecs, adresses IP depuis lesquelles un compte s'est connecté. Journaux d'exécution de Vercel et journaux API et base de Supabase : requêtes reçues, contenu exact non relevé. Journal d'authentification de Supabase (`auth.audit_log_entries` : inscriptions, connexions, changements de mot de passe ; présence d'une colonne d'adresse IP à vérifier). Les logs applicatifs et les métriques `/metrics` ne contiennent aucune donnée personnelle (`docs/monitoring.md`). |
| Destinataires | Vercel, Supabase. |
| Transferts | Comme T1. |
| Durées | Compteurs en mémoire du processus : 15 minutes pour les échecs, 30 jours pour les adresses reconnues, et au plus jusqu'au redémarrage (`backend/src/auth/login-lockout.ts`). Compteurs de débit en base (`rate_limit_hits`) : effacés à la première requête qui suit d'une heure leur expiration (`supabase/migrations/20261207000200_limites_debit_partagees.sql`). Journaux d'exécution Vercel : 1 heure sur l'offre Hobby ([limites Vercel](https://vercel.com/docs/limits), lu le 2026-12-07). Journaux Supabase : 1 jour sur l'offre gratuite ([tarifs Supabase](https://supabase.com/pricing), lu le 2026-12-07). Journal d'authentification : effacé avec le compte (T1), sans purge tant que le compte existe. Offres en usage d'après [`docs/deployment.md`](../deployment.md). |
| Sécurité | Verrous et reconnaissance d'adresse IP en mémoire du processus. Compteurs de connexion, de scan et d'IA aussi tenus en base (`rate_limit_hits`, #211) sous empreinte HMAC, sans IP ni identifiant en clair, effacés une heure après expiration. |

### T6. Cookies et stockage du navigateur

| Nom | Rôle | Durée |
| --- | --- | --- |
| `pb_auth` (découpé en plusieurs cookies) | Session Supabase | 7 jours sans activité |
| `pb_session` | Session du mode démonstration, sans Supabase | 7 jours |
| `age_verified` | Majorité déclarée à l'entrée du site | 30 jours |
| `pb_cookie_consent` | Choix sur les cookies | 182 jours |
| Panier (`localStorage`) | Panier, module gelé (G2) | jusqu'à effacement par le navigateur |

Aucun outil de mesure d'audience ni cookie publicitaire. Exemption de
consentement et bandeau : R3 et #66 du [registre Espagne](espagne.md). Code :
`lib/supabase/server.ts`, `lib/auth/session.ts`, `lib/age-verification.ts`,
`lib/cookie-consent.ts`, `lib/cart/store.ts`.

### T7. Entretiens de découverte

| Rubrique | Contenu |
| --- | --- |
| Finalités | Tester l'idée auprès de cavistes, collectionneurs, vendeurs et acheteurs ([dossier référent](../dossier-referent/02-guide-entretien.md)). |
| Base légale | Consentement, demandé à l'oral et noté dans la fiche (`consentement_notes`, `consentement_audio`). |
| Personnes concernées | Personnes interrogées. |
| Données | Fiches de `docs/dossier-referent/entretiens/` : profil, pays, verbatims, faits. Coordonnées utilisées pour le recrutement, hors du dépôt. Enregistrement audio facultatif, sans lieu de stockage défini. |
| Destinataires | Équipe ; GitHub, qui héberge le dépôt, **public**. |
| Durées | « conservées par l'équipe jusqu'à la fin du projet, puis supprimées » (texte lu aux personnes, [`08-recrutement-et-planning.md`](../dossier-referent/08-recrutement-et-planning.md)). |
| État | Aucun entretien mené : les 11 fiches sont vides (`statut: a-contacter`). |

### G1. Rapports de valorisation (gelés, #189)

| Rubrique | Contenu |
| --- | --- |
| Données | `valuation_reports` : e-mail du demandeur (`requested_by_email`), lignes de la cave, revue de l'expert (nom et e-mail). |
| Durées | Jusqu'à la suppression du compte du demandeur. Le nom et l'e-mail de l'expert restent dans les rapports qu'il a signés après la suppression de son propre compte : les retirer invaliderait le sceau. |
| État | Routes en 404 en production ; les rapports existants restent exportables et sont effacés avec le compte. |

### G2. Annonces, panier et garde en entrepôt (gelés, #210)

| Rubrique | Contenu |
| --- | --- |
| Données | `marketplace_listings` : vendeur (`seller_id`), titre, description, photos (adresses), prix ; `carts` ; garde de la bouteille (`custody` : domicile ou entrepôt). Vente conclue : prix et titre copiés dans `market_observations`, sans identifiant du vendeur, gardés après la suppression de son compte. |
| État | Routes en 404 en production. Avant d'ouvrir la marketplace, le DSA (M1) et DAC7 (M2) imposent d'identifier les vendeurs : nouvelles fiches à écrire (#217). |

## Sous-traitants (art. 28)

| Sous-traitant | Traitements | Lieu des données | Contrat de sous-traitance |
| --- | --- | --- | --- |
| Supabase | T1, T2, T4, T5, G1, G2 : base, Auth, e-mails d'authentification | `eu-west-1`, Irlande | Non lu, acceptation non vérifiée |
| Vercel | Tous : exécution, réseau de diffusion | Fonctions à Dublin (`dub1`) ; requêtes reçues par le point de présence le plus proche | Non lu, acceptation non vérifiée |
| GitHub | T7 : dépôt de code | Non relevé | Non lu |

À ajouter ici avant activation : un serveur Ollama distant (T3), le fournisseur
SMTP dédié exigé avant l'ouverture des inscriptions (`docs/auth-configuration.md`)
et Google si la connexion Google est activée (son rôle, sous-traitant ou
responsable distinct, n'est pas vérifié).

## À décider

1. **Responsable du traitement et contact** : sans eux, l'en-tête du registre
   reste vide (Q1, Q7, R1).
2. **Comptes inactifs** : aucune durée de conservation. Fixer une règle, par
   exemple une suppression après une période d'inactivité, avec un e-mail de
   préavis.
3. **Journal d'authentification Supabase** : aucune purge tant que le compte
   existe. Vérifier ses colonnes (`\d auth.audit_log_entries` dans l'éditeur
   SQL) et fixer une durée.
4. **Prospection (T4)** : avant le premier envoi, permettre de retirer le
   consentement depuis le profil et dans chaque e-mail, et fixer une durée.
5. **Contrats de sous-traitance** de Supabase et Vercel : les lire, les
   accepter, et vérifier leur certification au cadre UE–États-Unis (R9).
6. **Fiches d'entretien (T7)** : le dépôt est public. Une fiche remplie y serait
   publiée, et un verbatim peut suffire à reconnaître un caviste. Décider avant
   le premier entretien où ranger les fiches, ou les relire avant chaque commit.
7. **Sauvegardes** : la page tarifs de Supabase ne prévoit pas de sauvegarde
   automatique sur l'offre gratuite. C'est un point de disponibilité (art. 32),
   à reprendre avec la décision sur les offres de `docs/deployment.md`.

## Validation

| Date | Relu par | Résultat |
| --- | --- | --- |
| — | — | Non validé |
