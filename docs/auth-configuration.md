# Authentification Supabase — ticket #23

Les comptes, mots de passe, confirmations email et sessions sont conservés dans
Supabase Auth. Le web utilise les routes `/api/auth/*` et des cookies `pb_auth`
HttpOnly, Secure en production, SameSite=Lax. Aucun jeton n'est placé dans le
localStorage ni renvoyé au JavaScript du navigateur. `@supabase/ssr` gère PKCE,
le découpage des cookies et la rotation du refresh token dans `proxy.ts`.

## Configuration de l'application

Copier `.env.example` dans `.env.local`, puis renseigner :

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://drsnnhkvjbulywfvmhmd.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<clé publishable du projet>
AUTH_SECRET=<secret aléatoire généré avec openssl rand -hex 32>
```

`npm run dev` charge la même configuration pour Next et Nest (Nest lit
`.env.local` au démarrage, sans écraser les variables déjà définies). Un backend distant
doit recevoir les mêmes variables. `AUTH_SECRET` reste nécessaire pour les
signatures internes (rapports et identité IP du proxy) ; les JWT Supabase sont
vérifiés auprès de Supabase, jamais avec ce secret.

La clé **publishable** peut être publique. Ne jamais utiliser une clé `secret`
ou `service_role` dans une variable `NEXT_PUBLIC_*`. Aucune clé d'administration
n'est nécessaire à l'application. `.env.local` est ignoré par Git.

## Confirmation email et adresses de retour

Dans [Authentication → URL Configuration](https://supabase.com/dashboard/project/drsnnhkvjbulywfvmhmd/auth/url-configuration) :

1. En local, définir Site URL sur `http://localhost:3000`.
2. Ajouter `http://localhost:3000/api/auth/callback**` aux Redirect URLs.
3. Si utilisé, ajouter aussi `http://127.0.0.1:3000/api/auth/callback**`.
4. Pour le déploiement, remplacer Site URL par l'origine HTTPS du site et ajouter
   `https://<domaine-du-site>/api/auth/callback**`. Éviter les domaines génériques
   et les jokers couvrant des sites tiers.

Garder **Confirm email** activé. Le template de confirmation standard utilisant
`{{ .ConfirmationURL }}` convient au flux PKCE. Après inscription, l'interface
demande de consulter la messagerie ; elle ne prétend pas que la session existe.
Le lien doit être ouvert dans le navigateur qui a commencé l'inscription.
Le callback échange le code à usage unique, pose les cookies et revient à la
page demandée. Un lien expiré ou ouvert dans un autre navigateur renvoie une
erreur explicite, sans exposer de code ni de détail du fournisseur.

Le service email intégré de Supabase est restreint et limité : configurer un
[SMTP dédié](https://supabase.com/docs/guides/auth/auth-smtp) avant d'ouvrir
l'inscription à tous les utilisateurs.

## Mot de passe oublié (#24)

`/forgot-password` envoie un lien de réinitialisation (`resetPasswordForEmail`,
flux PKCE). La réponse est la même que le compte existe ou non, y compris quand
Supabase limite les envois d'un compte existant. Seule une panne de connexion
rapide à Supabase est signalée (503) : un appel qui dépasse le délai a pu être
ralenti par l'envoi de l'e-mail, donc seulement pour un compte existant, et
reçoit la réponse habituelle.

Les demandes sont limitées :

- à 3 par minute et par IP ;
- à 3 par heure pour une adresse depuis un même client (IP, ou /64 en IPv6) ;
- à 10 par heure par adresse pour l'ensemble des clients inconnus, pour qu'on
  ne puisse pas inonder une boîte. En contrepartie, un tiers qui dispose de
  plusieurs IP peut épuiser ce plafond pendant une heure. Un client qui s'est
  déjà connecté au compte (verrou de connexion, #63) n'y est pas soumis : le
  titulaire garde l'accès depuis ses appareils habituels.

Le lien passe par `/api/auth/callback`, qui ouvre une session de récupération
puis redirige vers `/reset-password`. Comme pour la confirmation
d'inscription, il doit être ouvert dans le navigateur qui a fait la demande.
Un lien expiré, déjà utilisé ou ouvert ailleurs ramène sur `/forgot-password`,
avec un message qui invite à en demander un nouveau ; `/reset-password` sans
session aussi. Une connexion ordinaire ne mène jamais à cette page.

`/api/auth/reset-password` n'accepte un nouveau mot de passe sans l'actuel que
d'une session ouverte par ce lien depuis moins de 15 minutes (méthode `recovery`
du jeton). Au-delà, la page propose un nouveau lien, après fermeture de la
session de récupération. Toute autre session passe par le changement de mot de
passe du profil, qui exige le mot de passe actuel. Le modèle d'e-mail standard
« Reset Password » de Supabase, qui utilise `{{ .ConfirmationURL }}`, convient.
En mode démo, sans Supabase, la page indique que la fonctionnalité n'est pas
disponible.

Limites connues :

- Supabase n'envoie l'e-mail que si le compte existe, et avant de répondre : le
  temps de réponse peut donc révéler l'existence d'un compte. Un
  [Send Email Hook](https://supabase.com/docs/guides/auth/auth-hooks/send-email-hook)
  qui met l'envoi en file d'attente supprime cet écart.
- La règle des 15 minutes est appliquée par nos routes. Un jeton d'accès volé
  permettrait d'appeler directement l'API Supabase (`PUT /auth/v1/user`) ; les
  jetons restent dans des cookies HttpOnly et ne sont jamais renvoyés aux
  scripts de la page. L'option **Secure password change** de Supabase exigerait
  une réauthentification pour les sessions de plus de 24 heures, que le
  changement de mot de passe du profil ne gère pas encore.

## Export et suppression du compte (#262)

Depuis `/dashboard/profil`, carte « Mes données » :

- **Export** (`GET /api/account/export`) : un fichier JSON avec le compte, les
  bouteilles (décisions de scan comprises), l'historique des cotes, les rapports,
  le panier et les annonces. Avec la base Supabase s'ajoutent les préférences du
  profil, les vins suivis et les alertes de prix. Un administrateur n'exporte
  que ses propres rapports.
- **Suppression** (`POST /api/account/delete`, ou `/api/auth/delete-account`
  pour le site, qui ferme aussi la session) : mot de passe exigé, 5 essais par
  minute. Elle est immédiate et définitive. Le délai de rétractation, facultatif
  dans le ticket, n'est pas mis en place.

Avec Supabase, la suppression exige `SUPABASE_SECRET_KEY` côté serveur. Sans
elle, la réponse est 503 et rien n'est effacé. Les tables personnelles
référencent `auth.users` avec `on delete cascade` : le compte et ses données
disparaissent dans la même transaction. Un test vérifie cette règle et la liste
des tables à exporter. Aucune photo n'est stockée sur le serveur. En mode démo,
les mêmes données sont effacées de la mémoire.

Le déclencheur `on_auth_user_deleted` ajoute une ligne à `account_audit_log`
(type d'événement et date seulement), y compris pour une suppression faite
depuis le tableau de bord Supabase. Il efface aussi les lignes du journal
d'authentification de Supabase (`auth.audit_log_entries`) qui nomment le compte
(identifiant ou e-mail) : GoTrue y écrit inscriptions, connexions et la ligne
`user_deleted` elle-même, sans clé étrangère vers `auth.users`. Si le rôle
propriétaire de la fonction perd le droit d'effacer dans cette table, la
suppression du compte se fait quand même et un avertissement est écrit dans
les journaux Postgres. Le serveur écrit aussi une ligne de log sans
donnée personnelle.

Limites connues, à reprendre dans le registre de conformité (#207) et les pages
légales (#37) :

- Un compte Google sans mot de passe doit d'abord en créer un avec « Mot de
  passe oublié » (à revoir avec #168).
- Le prix d'une vente conclue reste dans `market_observations`, sans
  identifiant du vendeur. Le titre de l'annonce, saisi librement, y est copié.
- Si un expert supprime son compte, son nom et son e-mail restent dans les
  rapports qu'il a signés pour d'autres membres : les retirer invaliderait le
  sceau.
- Les sauvegardes et les journaux internes de Supabase suivent leur propre durée
  de conservation, à vérifier selon l'offre. Les compteurs anti-tentatives
  gardent l'e-mail et l'adresse IP en mémoire, au plus tard jusqu'au redémarrage
  du processus.
- En mode démo, un jeton copié avant la suppression reste accepté jusqu'à
  7 jours : il ne redonne pas accès aux données effacées, mais permet d'en créer
  de nouvelles en mémoire.

## Activer Google

Le bouton s'active automatiquement lorsque le fournisseur Google est activé
dans Supabase. Au contrôle initial du projet, Google était désactivé et aucun
client OAuth Google n'avait encore été créé.

1. Dans [Google Cloud](https://console.cloud.google.com/auth/overview), créer ou
   sélectionner un projet, configurer l'écran de consentement et créer un client
   OAuth de type **Application Web**. En mode test, ajouter les membres de
   l'équipe comme utilisateurs de test.
2. Ajouter l'origine autorisée `http://localhost:3000`, puis l'origine HTTPS du
   site quand elle est disponible. L'URI de redirection Google exacte est :
   `https://drsnnhkvjbulywfvmhmd.supabase.co/auth/v1/callback`.
3. Dans [Supabase → Authentication → Sign In / Providers](https://supabase.com/dashboard/project/drsnnhkvjbulywfvmhmd/auth/providers),
   ouvrir Google, saisir le Client ID et le Client Secret **dans Supabase**,
   activer le fournisseur et enregistrer. Ne pas mettre ce secret dans Git,
   dans le navigateur ou dans une conversation.
4. Vérifier les Redirect URLs de l'application ci-dessus, puis tester Google
   depuis `/login`. Le code et le vérificateur PKCE relient le retour au navigateur
   qui a lancé la connexion ; seules les destinations internes sont acceptées.

Référence : [guide officiel Google/Supabase](https://supabase.com/docs/guides/auth/social-login/auth-google).

## Contrôles d'accès et limites

Next, les routes embarquées et Nest vérifient le jeton auprès de l'instance
Supabase configurée (`auth.getUser`). Ils ne font pas confiance à l'objet user
contenu dans les cookies. Le rôle d'administration vient uniquement de
`app_metadata.role`, modifiable par un administrateur Supabase. Un champ
`user_metadata.role` envoyé à l'inscription ou modifié par l'utilisateur ne
donne aucun privilège. Le JWT standard porte le rôle Supabase `authenticated`,
qui n'est pas un rôle d'administration de PrestigeBottles.

Créer les administrateurs dans Supabase avec `app_metadata: { "role": "admin" }`
via un outil d'administration de confiance. Les identifiants de démonstration
et `ADMIN_EMAIL`/`ADMIN_PASSWORD` ne créent aucun compte lorsque Supabase est
configuré. Le compteur global d'utilisateurs affiche `—`, car la clé publique
ne doit pas donner accès à la liste des comptes.

La déconnexion révoque le refresh token de la session courante et supprime les
cookies. Si Supabase est injoignable, les cookies sont tout de même supprimés et
la réponse indique `revoked: false` : le refresh token reste valide jusqu'à son
expiration côté Supabase. Comme avec les JWT Supabase, un access token déjà
copié peut rester valide jusqu'à son expiration ; ne pas annoncer une révocation
instantanée de tous les access tokens. Les erreurs ne divulguent pas les
réponses internes du fournisseur.

Les cookies `pb_auth` sont renouvelés à chaque rafraîchissement de session et
expirent après 7 jours sans activité, comme les sessions locales
(`@supabase/ssr` les conserverait sinon 400 jours). `proxy.ts` ne résout la
session que pour les pages protégées, `/login`, `/register` et les API : les
pages publiques n'appellent pas Supabase.

Les routes `/backend-api/auth/login` et `/backend-api/auth/register` renvoient
les jetons en JSON pour les clients API (mobile, scripts) ; l'interface web
utilise uniquement `/api/auth/*` et les cookies HttpOnly. Aucune route
authentifiée par cookie ne renvoie de jeton.

### Limites de débit

Les routes Next et le backend embarqué limitent les tentatives par IP (5
connexions/min, 3 inscriptions/min) et verrouillent un couple IP + compte
pendant 15 minutes après 5 échecs. Un compte visé depuis de nombreuses IP
n'accepte pas plus de 20 échecs par fenêtre glissante de 15 minutes, tentatives
simultanées comprises. Les IP depuis lesquelles le compte s'est déjà connecté
avec succès (30 jours) ne sont pas concernées : le propriétaire garde l'accès
depuis ses appareils habituels pendant une attaque. Ces verrous sont propres à
chaque processus : `/api/auth/login` (Next) et Nest en mode backend distant
tiennent des compteurs séparés. Les adresses IPv6 d'un même préfixe /64 (et les
IPv4 encapsulées, dont NAT64) comptent comme un seul client, y compris pour la
limitation globale de Nest.
Toute réponse 429 porte un en-tête `Retry-After` et un `code` (`trop-de-requetes`,
`compte-verrouille`…, voir [erreurs-api.md](erreurs-api.md)). Hors Vercel, définir
`TRUST_PROXY_HEADERS=1` derrière un proxy qui pose `x-real-ip` : sinon tous les
visiteurs partagent la même identité, et un avertissement est journalisé en
production. Les appels à Supabase partent du serveur :
Supabase applique donc ses propres limites (par exemple 30 inscriptions et 150
appels au point d'accès `token`, connexions et rafraîchissements compris, par
tranche de 5 minutes) à **l'IP du serveur**, pour tous les utilisateurs à la
fois. Avant l'ouverture publique :

1. relever ces limites dans [Authentication → Rate Limits](https://supabase.com/dashboard/project/drsnnhkvjbulywfvmhmd/auth/rate-limits) ;
2. ou transmettre l'IP réelle du visiteur à Supabase (en-tête `Sb-Forwarded-For`,
   qui exige une clé secrète côté serveur et l'activation de la transmission
   d'IP dans le projet), puis vérifier le comportement avec la CI.

Sans variables Supabase, l'ancien mode démo en mémoire reste disponible pour
les tests et le développement hors ligne. Une configuration partielle échoue
explicitement : elle ne bascule pas silencieusement vers des comptes locaux.
Les caves, rapports et données métier restent en mémoire ; ce ticket rend
persistante l'authentification, pas toutes les données de l'application.

### Limites connues du mode démo

Comme avec Supabase, la déconnexion refuse une demande venue d'un autre site
(403) et le message d'inscription ne confirme pas qu'un compte existe. Si le
serveur Nest est arrêté, les routes `/api/auth/*` qui en dépendent (connexion,
inscription, profil, mot de passe) répondent 503 avec un message. Le mode démo
ne doit pas accueillir de vrais comptes (#267) :

- **Sessions non révoquées** : la déconnexion supprime le cookie, mais un jeton
  déjà copié reste valable jusqu'à 7 jours, même après un changement de mot de
  passe.
- **Énumération à l'inscription** : une adresse déjà utilisée renvoie 409, une
  nouvelle adresse 201 avec connexion immédiate. Le message est neutre, mais le
  statut révèle l'existence du compte. Seule une confirmation par e-mail
  supprimerait cet écart.
- **`/reset-password`** : la page s'ouvre avec n'importe quelle session, mais
  ne permet aucun changement : le formulaire n'est pas affiché et la route
  répond 503.
- **Blocage du titulaire** : 5 échecs depuis une même adresse IP bloquent le
  compte pour cette adresse pendant 15 minutes, même avec le bon mot de passe et
  même si elle a servi à créer le compte. L'inscription ne rend pas non plus
  l'adresse « connue » : seule une connexion réussie le fait. Les compteurs ne
  sont pas partagés entre processus (#211).

## Vérifications reproductibles

```bash
npm ci
npm test
npm run typecheck
npm run build:backend
npm run build
npx --yes supabase@2.118.0 start
npm run test:supabase
npx --yes supabase@2.118.0 stop
```

Docker et Node 22 sont nécessaires. Les ports 3000, 3001, 54331, 54332 et 54334
doivent être disponibles. `supabase/config.toml` est exclusivement local : **ne
pas lancer `supabase config push` avec ce fichier sur le projet de production**.
Les emails de test restent dans Mailpit local ; aucun mail n'est envoyé à un tiers.

Le test réel couvre confirmation email et PKCE, persistance après redémarrage
de Next/Nest, cookies, protection des API, isolation des rôles, renouvellement,
profil, changement de mot de passe et révocation à la déconnexion, dans les deux
modes backend. Il supprime ses comptes temporaires même en cas d'échec. Les tests
unitaires couvrent aussi les erreurs OAuth et les redirections malveillantes.
Google réel reste à vérifier après création du client OAuth dans le compte Google.
La CI lance ces vérifications sans accès au projet Supabase cloud.
