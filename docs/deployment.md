# Déploiement

## Vue d'ensemble

Le site est un frontend Next.js + un backend NestJS. Toutes les requêtes API du
navigateur passent par le proxy same-origin `/backend-api/*` (obligatoire : la
session est un cookie HttpOnly). Trois modes de résolution de ce proxy :

| Mode | Condition | Destination |
| --- | --- | --- |
| **Dev / CI local** | défaut | `http://127.0.0.1:3001/api` (NestJS local, `npm run dev`) |
| **Backend embarqué** (Vercel) | `VERCEL` présent (ou `EMBEDDED_BACKEND=1`), sans `BACKEND_ORIGIN` | `app/api/embedded/*` — les services métier NestJS instanciés dans le runtime serverless de Next |
| **Backend externe** | `BACKEND_ORIGIN` défini | `${BACKEND_ORIGIN}/api` (NestJS déployé sur Render/Railway/Fly…) |

Le mode est fixé **au build** (rewrites Next) : changer une variable exige un
redéploiement.

## Vercel — backend embarqué (zéro service supplémentaire)

Rien à démarrer sur le port 3001 : `app/api/embedded/[...path]/route.ts` sert
la même API (auth, bouteilles, insights, analytics, alertes, stockage, IA,
rapports, OCR) avec les mêmes services métier.

Variables d'environnement à configurer dans Vercel (**Settings → Environment
Variables**) :

| Variable | Obligatoire | Rôle |
| --- | --- | --- |
| `AUTH_SECRET` | **Oui** (prod) | Secret JWT unique, ≥ 32 caractères (`openssl rand -hex 32`). Sans lui, l'API répond 503 avec un message explicite. |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Non | Bootstrap d'un compte admin (mot de passe ≥ 12 caractères). Sans eux, aucun compte par défaut : inscription via /register. |
| `OLLAMA_URL` | Non | URL d'un Ollama accessible pour l'OCR vision ; sinon Tesseract est utilisé (données d'entraînement téléchargées depuis le CDN au premier scan). |
| `REPORT_EXPERT_THRESHOLD` | Non | Seuil (EUR) de revue expert des rapports (défaut 10 000). |

### Limites du mode embarqué

- **État en mémoire par instance de fonction** : comptes, bouteilles et
  rapports vivent le temps de l'instance serverless (perdus au cold start,
  non partagés entre instances). Adapté à la démo/preview — pour de la
  production réelle, utiliser un backend externe ou brancher une base de
  données.
- **Premier scan lent** : Tesseract télécharge ses données (~15 Mo) au
  démarrage à froid (`maxDuration = 60`).

## Backend externe (état durable)

1. Déployer `backend/` (`npm run build && npm start`, port `$PORT`) sur un
   hébergeur de processus longs.
2. Sur Vercel, définir :
   - `BACKEND_ORIGIN=https://mon-backend.example.com` (proxy navigateur),
   - `BACKEND_INTERNAL_URL=https://mon-backend.example.com/api` (appels
     server-side Next),
   - le **même `AUTH_SECRET`** des deux côtés.
3. Redéployer le frontend (les rewrites sont calculés au build).

## Tester le mode embarqué en local

```bash
EMBEDDED_BACKEND=1 AUTH_SECRET=$(openssl rand -hex 32) npm run build
EMBEDDED_BACKEND=1 AUTH_SECRET=<même valeur> npm start
# puis http://localhost:3000 — aucun backend 3001 nécessaire
```

## Chaîne de confiance du rate limiting

L'IP cliente utilisée par le limiteur provient exclusivement de `x-real-ip`
posé par la plateforme (Vercel l'écrase sur toute requête entrante) ; le
`X-Forwarded-For` fourni par le client n'est jamais recopié
(`lib/auth/client-ip.ts`). Le backend NestJS n'accepte ces en-têtes que depuis
loopback (`trust proxy: loopback`).
