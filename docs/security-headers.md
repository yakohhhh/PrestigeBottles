# En-têtes de sécurité HTTP — ticket #62

Les réponses Next.js portent une CSP appliquée, X-Frame-Options: DENY,
X-Content-Type-Options: nosniff, Referrer-Policy: strict-origin-when-cross-origin
et une Permissions-Policy. En production, HSTS vaut
`max-age=63072000; includeSubDomains; preload`. L'en-tête X-Powered-By est désactivé.
Le paramètre preload ne constitue pas une inscription automatique dans la liste
des navigateurs ; ne demander cette inscription qu'après validation HTTPS de
tous les sous-domaines.

## CSP et rendu

`next.config.ts` fournit les en-têtes sur toutes les routes, assets et proxy API
inclus. NestJS applique aussi une politique restrictive sur ses réponses JSON
pour que les réponses réécrites et l'accès direct à l'API soient protégés ;
sa Permissions-Policy couvre les mêmes fonctionnalités que celle des pages,
toutes refusées, caméra comprise (`backend/src/common/api-security-headers.ts`,
#265). Express ne publie plus X-Powered-By. `proxy.ts` remplace la CSP des pages par une politique avec un nonce
aléatoire de 128 bits généré à chaque requête. Le nonce et la CSP entrants sont
écrasés ; Next.js reçoit la même politique que le navigateur pour apposer le
nonce aux scripts d'hydratation. Les scripts inline sans nonce et les attributs
de script sont bloqués. `unsafe-eval` est absent en production.

Le layout racine attend `connection()` pour produire du HTML dynamique : une
page HTML pré-générée ne peut pas porter un nonce frais. Les pages HTML ne sont
donc plus servies en SSG/ISR ou mises en cache par le CDN ; les assets Next.js
restent statiques et cachables. Ce choix augmente le travail du serveur et doit
être pris en compte lors des mesures de performance.

### Conséquence sur le catalogue (#28)

La fiche produit `/products/[slug]` demandait un rendu SSG/ISR. Ce n'est pas
réalisable tant que la CSP à nonce est en place : la documentation Next.js le
formule sans ambiguïté — « to use a nonce, your page must be dynamically
rendered ». La page conserve malgré tout `generateStaticParams` et
`dynamicParams = false`, qui servent à refuser les slugs hors catalogue par un
404 ; le jour où la contrainte CSP est levée, le pré-rendu s'active sans
modification de code.

Le surcoût a été mesuré sur un build de production, 25 requêtes par route :

| Route | Médiane | p95 |
| --- | --- | --- |
| `/products/[slug]` | 9,4 ms | 14,5 ms |
| `/products` | 12,7 ms | 19,3 ms |
| `/` (référence) | 16,5 ms | 27,3 ms |

Les données du catalogue étant en mémoire et synchrones, le rendu à la demande
coûte moins cher que la page d'accueil. Passer ces routes en pré-rendu
imposerait `'unsafe-inline'` sur `script-src` — la page sert deux scripts
inline exécutables, dont le contenu varie d'une fiche à l'autre, ce qui exclut
aussi les hash. Le gain resterait par ailleurs théorique : la mise en cache CDN
est de toute façon interdite par `Cache-Control: private, no-store`.

Les styles inline restent autorisés pour Radix, Framer Motion et Recharts.
Cette exception concerne les styles, pas les scripts. `object-src 'none'`,
`base-uri 'none'` et `frame-ancestors 'none'` bloquent plugins, changement de
base et intégration de l'application dans une iframe.

## Intégrations autorisées

- Images : même origine, data/blob pour les scans, Unsplash, Aceternity,
  GitHub/avatars pour la page Design System.
- API : même origine via `/backend-api`. Si
  `NEXT_PUBLIC_API_BASE_URL` est défini, seule son origine est ajoutée :
  HTTPS sans identifiants en production, chemin relatif accepté. Le réglage
  étant public et intégré au bundle, le modifier demande un nouveau build.
- Aucun service tiers de paiement : Stripe a été retiré avec le gel du paiement
  (#210), aucune origine Stripe n'est autorisée et `frame-src 'none'` interdit
  tout cadre. Un futur prestataire demandera d'ajouter et de revoir ses
  domaines (scripts, API, cadres 3D Secure). Les intégrations utilisant
  `next/script` doivent lire `x-nonce` via `headers()` et fournir `nonce={nonce}`.
- Caméra : autorisée uniquement pour le site (`camera=(self)`), car le scan
  d'étiquettes l'utilise. Microphone et géolocalisation sont désactivés.
- Développement : API locale sur 3001, WebSocket HMR et `unsafe-eval` autorisés ;
  aucun HSTS ni upgrade HTTPS imposé. En production, même sur localhost, le
  client utilise le proxy API au lieu d'accéder directement à 3001.

## Vérification

```bash
npm test
npm run typecheck
npm run build:backend
npm run build
npx playwright install chromium
npm run test:security
```

Les tests Chromium inspectent les en-têtes des pages, d'une 404, d'une image et
du proxy API et de l’API directe ; ils contrôlent l'unicité des nonces et leur présence sur les
scripts du HTML. Ils vérifient la navigation après hydratation, une caméra
simulée, l'accès API et le refus d'un script inline injecté sans nonce.
Les images Unsplash sont exercées avec des réponses simulées pour vérifier que
le navigateur les autorise ; les origines Stripe (API, cadre 3D Secure) le sont
pour vérifier que la CSP les **bloque** (#210), sans clé ni transaction réelle. Les ports 3000/3001 doivent être libres ; Playwright
lance et arrête les serveurs.

Le job Build exécute ces contrôles avant Lighthouse et conserve les traces
navigateur en cas d'échec. Une preview Vercel protégée ne permet pas à un
scanner externe d'auditer les en-têtes applicatifs : il mesure la page
d'authentification Vercel. Ne pas annoncer un score SecurityHeaders A/A+ sans
mesure sur une URL applicative accessible. Ces tests fournissent une vérification
locale/CI des en-têtes et de l'application effective de la CSP.

Sources :
[Next.js — CSP](https://nextjs.org/docs/app/guides/content-security-policy),
[Next.js — headers](https://nextjs.org/docs/app/api-reference/config/next-config-js/headers).
