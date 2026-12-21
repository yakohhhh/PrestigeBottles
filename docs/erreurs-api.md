# Erreurs d'API et raisons de la cote : codes, paramètres, langue (#204)

## Erreurs

Toute erreur d'API ou d'authentification a le même corps :

```json
{ "statusCode": 400, "code": "trop-de-bouteilles", "params": { "max": 100 }, "message": "Como máximo 100 botellas por solicitud" }
```

- `code` est stable et ne dépend pas de la langue : c'est lui qu'un client teste,
  jamais `message`. `params` n'est présent que si le texte en a.
- `message` est dans la langue de la requête. Une réponse 429 ajoute `retryAfter`
  (secondes) et l'en-tête `Retry-After`.
- Le catalogue (code, statut, textes français et espagnol) est
  `backend/src/common/api-error-catalog.ts`. Renommer un code casse les clients.
- `weak_password` et `same_password` gardent leur forme d'origine (#203).
- Une création de compte refusée donne toujours `compte-impossible` : ni le code
  ni le texte ne disent qu'un compte existe.

### Lever une erreur

| Où | Comment |
| --- | --- |
| Service ou contrôleur NestJS | `throw apiError('bouteille-introuvable')` (`common/api-errors.ts`) |
| Route `/api/auth/*` | `return authFailure('corps-invalide')`, handler exporté par `localized()` |
| Routeur embarqué, routes du marché | `fail('…')`, `apiFailure('…')` |

Une erreur du framework (identifiant mal formé, limiteur global, route inconnue,
bug) n'a pas de code : `normalizeApiError` lui donne celui de sa cause ou de son
statut, et le texte d'origine, en anglais, n'est pas renvoyé. Un corps refusé par
un DTO donne `donnees-invalides` avec le nom des champs.

`__tests__/api-errors.test.ts` échoue si une erreur est levée avec un texte écrit
sur place, si un code n'a pas ses deux textes ou s'il ne sert plus.

### Langue

Cookie `pb_locale` (choix explicite), sinon `Accept-Language`, sinon l'espagnol.
Le relais `/backend-api` et les routes `/api/auth/*` transmettent cette langue à
NestJS par l'en-tête `x-pb-locale`. Un client qui appelle NestJS directement sans
cet en-tête reçoit du français.

Le navigateur écrit lui-même le texte quand la réponse n'est pas lisible (panne,
refus de la plateforme) : `lib/client-errors.ts`. `ApiError.code` donne le code.

## Raisons de la cote

Chaque raison, étape ou abstention de la cote a un `code` et des `params`, au même
rang que son texte :

| Texte | Codes |
| --- | --- |
| `explanation[]` | `explanationCodes[]` |
| `confidence.reasons[]`, `marketConfidence.reasons[]` | `reasonCodes[]` |
| `insufficientReason` | `insufficientReasonCode` |

```json
{ "code": "cote.fourchette", "params": { "basEur": 820, "medianeEur": 870, "hautEur": 915 } }
```

Les paramètres sont bruts : nombres non formatés, dates AAAA-MM-JJ, codes pays ISO.
Un client peut donc traduire dans une autre langue ; le site affiche les textes du
serveur, déjà en français ou en espagnol. Contrat : `backend/src/market/reason-codes.ts`
(types) et `reason-codes.spec.ts` (noms des paramètres, tous les codes émis).

Une valorisation suspendue ou un rapprochement à confirmer se lit dans
`valuation.status` et `marketMatch.status`, déjà codés.

## Sens du chiffre

Une cote est le prix payé par l'acheteur, frais inclus, pas le montant perçu par un
vendeur. Le composant `QuoteMeaning` l'écrit à côté de chaque cote : tableau de bord,
fiche, marché, valorisation, recommandations et scan.
