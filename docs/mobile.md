# Application mobile (Expo)

L'application mobile (`mobile/`) reprend le site : mêmes routes de l'API, mêmes
données réelles, mêmes règles. Plus aucune donnée fictive n'y est embarquée.

| Écran | Données (API) | Équivalent site |
| --- | --- | --- |
| Connexion, inscription | `POST /auth/login`, `/auth/register`, `/auth/refresh`, `GET /auth/me` | `/login`, `/register` |
| Accueil | `GET /bottles`, `/analytics/portfolio`, `/alerts` | `/dashboard` |
| Cave | `GET /bottles` (toutes les pages) | `/dashboard/cave` |
| Fiche bouteille | `GET /insights/bottles/:id`, `…/valuations`, `/market/wines/:id`, `PUT`/`DELETE /bottles/:id` | `/dashboard/bottle/:id` |
| Scanner | `POST /ocr/scan`, `GET /ocr/cote`, `POST /bottles` | dialogue « Scanner une étiquette » |
| Marché | `GET /market/overview`, `/market/wines`, `/market/wines/:id` | `/dashboard/marche` |
| Actions recommandées | `GET /insights/recommendations` | `/dashboard/recommandations` |
| Rapports | `GET`/`POST /reports` | `/dashboard/reports` |
| Profil | `PATCH /auth/profile`, `POST /auth/change-password` | `/dashboard/profil` |

La marketplace reste gelée (#210) : elle n'apparaît pas dans l'application.

## Lancer l'application

Depuis `mobile/` :

```bash
npm run dev
```

(ou `npm run mobile` à la racine) lance le site (port 3000) et le backend
(port 3001) en arrière-plan, et Expo au premier plan, qui affiche le QR code et
ses raccourcis. Les journaux du site et du backend vont dans
`mobile/.expo/serveurs.log` (leurs dernières lignes s'affichent s'ils
s'arrêtent) ; Ctrl+C arrête tout. Expo n'est pas lancé derrière `concurrently` :
sa sortie n'y est pas un terminal, et il n'affiche alors aucun QR code. Il faut Expo Go pour le
SDK 58 (la version actuelle des stores). `npx expo start` seul ne lance que
l'application, sans backend. L'application joint
l'API par Metro lui-même (`http://<IP de la machine>:8081/backend-api`),
qui la relaie vers le site local (`metro.config.js`) : un seul port à joindre.
Si Expo Go affiche « offline » (Wi-Fi qui isole les appareils, pare-feu, VPN),
passer par le tunnel d'Expo, qui sert aussi l'API, en HTTPS :

```bash
npm run dev -- --tunnel
```

L'émulateur Android passe par `10.0.2.2`. Pour viser un autre serveur (production,
préproduction), définir l'adresse au build :

```bash
EXPO_PUBLIC_API_BASE_URL=https://<domaine-du-site>/backend-api npx expo start
```

Voir `mobile/.env.example`. Une adresse HTTP hors réseau local est signalée à
l'écran de connexion : en production, toujours HTTPS.

## Session

Le navigateur garde sa session dans un cookie HttpOnly ; l'application, elle,
envoie un jeton `Authorization: Bearer`, accepté par le backend
(`jwt-auth.guard.ts`) et relayé tel quel par le proxy `/backend-api`.

- Le jeton est rangé dans le trousseau du téléphone (`expo-secure-store` :
  Keychain iOS, Keystore Android), jamais dans AsyncStorage, jamais affiché.
- Avec Supabase, le jeton d'accès dure 1 h : l'application le renouvelle par
  `POST /api/auth/refresh` (jeton de rafraîchissement), au démarrage s'il a
  expiré et après un refus 401, une seule fois à la fois. Un jeton révoqué
  ramène à la connexion avec « Votre session a expiré ». Hors ligne, la
  session est gardée.
- Sans Supabase (mode local), le JWT dure 7 jours et ne se rafraîchit pas.

## Scan

Même chaîne que le site ([scan](scan.md)) :

1. photo prise par la caméra (prise automatique dès qu'un code EAN/UPC est vu)
   ou choisie dans la galerie ;
2. réduite sur le téléphone à 2 000 px, JPEG qualité 0,8, sans métadonnées
   (`prepare-image.ts`, #255) : la plateforme refuse les requêtes de plus de 4,5 Mo ;
3. envoyée à `POST /ocr/scan` ; le serveur lit étiquette et code-barres ;
4. fiche à vérifier : décision (vin identifié, à vérifier, non identifié),
   cuvées candidates, millésime obligatoire pour Crianza/Reserva/Gran Reserva,
   spiritueux refusés ;
5. cote uniquement issue des ventes comparables conclues, demandée par
   `GET /ocr/cote` après le choix de la cuvée et du millésime (#209) ; sinon
   « données insuffisantes », jamais un chiffre inventé ;
6. valeur en cave = valeur déclarée par le propriétaire (prix d'achat), jamais la cote.

Les règles sont dans `mobile/src/features/scan/logic.ts`, portées à
l'identique du dialogue du site.

## Tests

```bash
cd mobile
npm test            # 135 tests : logique, client API, session, écrans (CI)
npm run typecheck
npm run build:check # bundles iOS et Android
```

Les tests d'écrans rendent les vrais composants (Testing Library) avec une
API simulée. Le test de bout en bout `npm run test:e2e` joue le parcours
complet contre un **vrai backend** : inscription, scan d'étiquettes par le
vrai OCR (Tesseract), référentiel réel, prix publics réels (connecteur
`faits-publics`), cote par ventes comparables, ajout en cave, analyses,
rapport, modification et suppression. Il ne tourne pas en CI (il demande un
backend et le téléchargement des modèles OCR) :

```bash
# à la racine
AUTH_SECRET=$(openssl rand -hex 32) PB_DISABLE_DATABASE=1 \
  TESSDATA_PATH=https://tessdata.projectnaptha.com/4.0.0 npm run dev:backend
# dans mobile/
E2E_API_BASE=http://127.0.0.1:3001/api npm run test:e2e
```

`E2E_API_BASE` peut aussi viser le site (`http://127.0.0.1:3000/backend-api`,
chemin de l'application) ou le backend embarqué (`EMBEDDED_BACKEND=1 npx next dev`).
Les trois modes ont été vérifiés. La limite de 5 connexions par minute
s'applique : attendre une minute entre deux exécutions.

Ce qui n'est pas couvert ici : la compilation native et l'essai sur un vrai
téléphone (caméra, trousseau), à faire avec Expo Go ou un build EAS.
