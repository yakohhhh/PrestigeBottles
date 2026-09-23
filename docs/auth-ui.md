# Interface d’authentification

Les formulaires de la PR #124 utilisent les routes existantes `/api/auth/login`
et `/api/auth/register` et le cookie HttpOnly `pb_session`. Le proxy conserve
les protections de rôles et la CSP de main. Aucun second système de sessions
ni stockage SQLite local n’est ajouté au déploiement Vercel.

Les destinations `callbackUrl` et `redirect` sont acceptées après validation
comme chemins internes. Les erreurs réseau, d’identifiants et de limitation
sont affichées dans le formulaire ; l’état de chargement revient à la normale.

Le bouton Google est présent mais désactivé jusqu’à l’intégration OAuth (#23).
La page de mot de passe oublié indique que l’envoi n’est pas disponible : aucun
succès ni e-mail envoyé n’est simulé. Le changement de mot de passe depuis le
profil connecté reste disponible. L’envoi et les jetons de récupération restent
à implémenter, avec les protections de #63.
