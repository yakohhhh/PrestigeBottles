# Authentification locale et configuration de production

Le backend est actuellement exécuté en local. Les comptes de démonstration sont
créés uniquement hors production. Les comptes, sessions et bouteilles utilisent
encore un stockage en mémoire ; ils ne constituent pas un déploiement persistant.

En production, fournir un `AUTH_SECRET` aléatoire d’au moins 32 octets, identique
au serveur Next.js et à NestJS. Le backend refuse de démarrer avec un secret
absent, trop court ou égal au secret de développement ; Next refuse ces sessions.
Un administrateur initial n’est créé que si `ADMIN_EMAIL` et `ADMIN_PASSWORD`
sont explicitement fournis (mot de passe d’au moins 12 caractères).
`BACKEND_INTERNAL_URL` définit l’URL de l’API pour les appels serveur de Next.
Aucun secret ne doit être placé dans une variable `NEXT_PUBLIC_*`.

Les tests smoke/Chromium génèrent leurs propres secrets et inscrivent leurs
utilisateurs temporaires. Ils ne réactivent pas les comptes de démonstration
lorsqu’ils exécutent les serveurs en mode production.
