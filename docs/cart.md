# Panier — ticket #29

## Où vit le panier

| Situation | Stockage | Détail |
|---|---|---|
| Visiteur | `localStorage` (`prestige-bottles-cart`) | Store Zustand `lib/cart/store.ts`, middleware `persist`. |
| Connecté | `localStorage` + backend (`/api/cart`) | Le serveur fait foi au chargement ; les modifications locales lui sont envoyées. |

Le contenu de `localStorage` est relu après le montage (`skipHydration`) pour que
le HTML serveur et le premier rendu client coïncident. Il est assaini à la
lecture : lignes mal formées écartées, quantités ramenées entre 0 et le stock de
l'annonce, visuels limités aux URL `https://` et aux chemins du site. Un panier
enregistré par la fiche produit (#28), un simple tableau de lignes sous la même
clé, est repris tel quel.

Les composants passent par `useCart()` (`context/cart-context.tsx`), le contrat
posé par la fiche produit (#28).

## Synchronisation avec le compte

`CartProvider` (layout racine) appelle `syncCart()` (`lib/cart/sync.ts`) au
chargement et à chaque connexion ou déconnexion faite sans rechargement
(`notifyAuthChange()`, `lib/auth/auth-events.ts`).

- **Connexion** : un panier visiteur non vide est fusionné côté serveur
  (`POST /api/cart/merge`). Une référence présente des deux côtés voit ses
  quantités additionnées dans la limite du stock. Le panier est ensuite rattaché
  au compte (`ownerId`) et n'est plus refusionné.
- **Connecté** : chaque modification est appliquée tout de suite à l'écran
  (mise à jour optimiste), puis envoyée par `PUT /api/cart` après 600 ms sans
  autre modification. Une modification non confirmée (`dirty`, persisté) est
  renvoyée au prochain chargement ; sinon le panier du serveur, qui a pu changer
  sur un autre appareil, remplace la copie locale.
- **Copie serveur perdue** : avec Supabase (comptes et `SUPABASE_SECRET_KEY`),
  le panier est enregistré dans la table `carts` et survit aux redémarrages et
  aux instances. Sans base, il est en mémoire et un redémarrage, un
  redéploiement ou une autre instance (Vercel) le perd. Si le serveur ne
  connaît pas le panier (`updatedAt` nul) ou n'en a qu'une version antérieure
  à la dernière qu'il a confirmée à ce navigateur (`syncedAt`, persisté), la
  copie locale lui est renvoyée au lieu d'être remplacée.
- **Déconnexion, ou autre compte sur le même navigateur** : la copie locale est
  abandonnée. Le panier reste sur le serveur (en base, ou tant que le processus
  qui le garde en mémoire tourne) et revient à la prochaine connexion.

Un visiteur sans session ne sollicite pas l'API panier : `/api/auth/session`
est sondé d'abord.

## API

Toutes les routes exigent une session et ne portent que sur le panier du compte
connecté.

| Méthode | Route | Corps | Effet |
|---|---|---|---|
| `GET` | `/api/cart` | — | Panier du compte (`{ ownerId, items, updatedAt }`). |
| `PUT` | `/api/cart` | `{ items }` | Remplace le panier. |
| `POST` | `/api/cart/merge` | `{ items }` | Fusionne un panier visiteur. |

Au plus 50 références et 99 bouteilles par référence (la table `carts` refuse
aussi plus de 50 lignes). Le panier est une ligne de `carts` par compte
(`owner_id`, `items` jsonb, `updated_at`), écrite par upsert ; sans base, il
reste en mémoire (voir [la base de données](database.md)).

Prix, libellés et visuels d'une ligne sont des instantanés pris à l'ajout : ils
servent à l'affichage. Le checkout devra recalculer les montants à partir du
catalogue.

## Totaux

`computeCartTotals()` (`lib/cart/pricing.ts`) calcule en centimes :

- **Sous-total** : somme des lignes. Les prix du catalogue sont TTC.
- **Livraison assurée** : 29 €, offerte dès 1 000 € de sous-total, nulle pour un
  panier vide.
- **TVA** : 20 %, extraite du total TTC (affichée « dont TVA »).
