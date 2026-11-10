# Valorisation adossée au marché & insights

## Architecture (backend)

```
market/
  market-source.interface.ts   # contrat des sources de comparables du moteur
  sources/local-snapshot.*     # fixtures synthétiques réservées aux tests
  sources/supabase-observations.source.ts  # ventes conclues ingérées (market_observations)
  market-valuation.service.ts  # médiane pondérée + fourchette P25/P75, sinon « données insuffisantes » (#69)
  condition-factors.ts         # pondération état/provenance : ullage, OWC, étiquette… (#71)
  confidence.ts                # score de confiance basé données (#70)
  authenticity.ts              # règles de cohérence & signaux contrefaçon (#73)
  recommendation.ts            # règles explicables boire/garder/vendre (#81)
market-data/                   # connecteurs, ingestion, synchronisation, API marché (docs/market-data.md)
insights/                      # composition des briques ci-dessus + endpoints
reports/                       # rapports + contre-signature expert (#78)
```

## Moteur de valorisation (#69)

- **Entrée** : nom/domaine, millésime, appellation, état (#71).
- **Comparables** : collectés auprès de toutes les sources actives (`MARKET_SOURCES`,
  `createMarketSources()`). Quand Supabase est configuré, `SupabaseObservationsSource`
  fournit les **ventes conclues** réellement ingérées par les connecteurs de
  `backend/src/market-data/` (enchères sous licence ou importées, transactions
  Liv-ex, ventes eBay Marketplace Insights, ventes de la plateforme) sur 36 mois.
  Prix marchands, annonces et cotations de bourse n'en font jamais partie.
  Appariement prudent (nom exact, ou similarité trigramme ≥ 0,6 avec marge sur le
  second candidat), sinon aucun comparable. Sans Supabase, `MemoryObservationsSource`
  applique les mêmes règles aux ventes du stockage mémoire des données de marché
  (mode `memoire`, instance du processus partagée avec les pages Marché). Le jeu
  local reste synthétique et chargé uniquement dans les tests. Sans au moins
  3 ventes, le moteur renvoie `donnees-insuffisantes` : aucun montant
  (low/mid/high à null).
- **Synthèse par millésime** : la même fonction (`computeComparableStats`) calcule
  la cote publique `wine_market_summary` après chaque synchronisation ; là,
  moins de 3 ventes donne `donnees-insuffisantes` (aucune estimation publiée,
  pas de repli). Détails : [données de marché](market-data.md).
- **Algo** : prix normalisés à l'équivalent 75 cl, pondérés par récence
  (demi-vie 12 mois) et format ; `mid` = médiane pondérée, `low/high` = P25/P75
  pondérés ; l'état s'applique en dernier.
- **Traçabilité** : chaque estimation expose `comparablesUsed` (source, prix,
  date, pondération, référence), `sources`, `asOf`.
- **Données insuffisantes** (< 3 comparables) : `basis: donnees-insuffisantes`,
  `estimatedLow/Mid/High: null` + `insufficientReason`. Les rares ventes
  trouvées restent listées dans `comparablesUsed`/`stats`. Il n'existe plus de
  barème de repli : aucune estimation n'est inventée (scan, cave, alertes,
  rapports). Déterministe : deux appels identiques → même résultat.
- **Valeur déclarée ≠ cote** : `valeurUnitaire` d'une bouteille est la valeur
  déclarée par le propriétaire (prix d'achat ou estimation, 0 = non
  renseignée). La cote de marché n'est jamais recopiée dedans ; le scan ne
  l'alimente qu'avec la saisie facultative « Prix d'achat / valeur déclarée ».
  `confiance`/`liquidite` à 0 signifient « inconnu » et sont exclus des moyennes.
- **Agrégats** (`/api/analytics/portfolio`) : la valeur de marché ne somme que
  les bouteilles cotées ; `coverage` compte les bouteilles avec/sans cote ; la
  plus-value latente ne porte que sur les positions cotées ET à valeur
  déclarée ; volatilité/liquidité valent null sans donnée. L'alerte « pic de
  valeur » exige une cote ; les alertes d'apogée sont des fenêtres
  indicatives (région × millésime) et le disent. L'historique (#72) n'archive
  que des cotes issues de ventes comparables.

## Score de confiance (#70)

`computeConfidence()` est une fonction pure de : nombre de comparables,
concordance inter-sources, fraîcheur, dispersion des prix, confiance OCR,
saisie de l'état, signaux d'incohérence. Sortie : score 0-100 + niveau
(`eleve` ≥ 70, `moyen` ≥ 45, sinon `faible`) + raisons lisibles. Peu ou pas de
comparables ⇒ score bas explicite.

## Détection de contrefaçon (#73)

`checkAuthenticity()` : millésime futur/impossible, domaine connu dans la
mauvaise région, appellation incompatible, NV hors Champagne, prix aberrant vs
marché, millésime faible survendu (pattern de faux connu). Verdict `suspect`
⇒ **valorisation suspendue** (valeurs nulles + raison) et confiance plafonnée.

## Recommandations (#81)

`recommend()` : fenêtres de dégustation par région, tendance 12 mois,
liquidité, écart marché/valeur en cave. Chaque action (`boire`/`garder`/
`vendre`) est justifiée. Vue cave : `GET /api/insights/recommendations`
(+ page `/dashboard/recommandations`).

## Rapports & contre-signature expert (#78)

- `POST /api/reports` (authentifié) : snapshot valorisé de la cave.
  Total > seuil (`REPORT_EXPERT_THRESHOLD`, défaut 10 000 €) ⇒ statut
  `en-attente-expert`, sinon `auto`.
- `POST /api/reports/:id/certify|reject` (expert accrédité — rôle admin) :
  enregistre identité, accréditation, commentaire, date et une **empreinte
  HMAC-SHA-256** du rapport et de tous les champs de revue. `GET /api/reports/:id` renvoie `signatureValid`
  (toute altération invalide le sceau serveur). L'accréditation reste déclarative : ce sceau ne constitue pas une signature légale ni une validation de qualification professionnelle. La rotation du secret invalide les anciens sceaux ; une gestion de clés dédiée reste nécessaire pour des rapports durables.

## Endpoints

| Méthode | Route | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/insights/bottles/:id` | JWT | valorisation marché + confiance + authenticité + reco (+ fenêtre #79) |
| GET | `/api/insights/bottles/:id/valuations` | JWT | historique versionné & auditable des valorisations (#72) |
| GET | `/api/insights/recommendations` | JWT | actions recommandées au niveau cave |
| GET | `/api/analytics/portfolio` | JWT | ROI, volatilité, liquidité, diversification (#80) |
| GET | `/api/alerts` | JWT | alertes prix / pic de valeur / apogée / incohérences (#82) |
| GET | `/api/storage/warehouses` | JWT | entrepôts partenaires pro & sous douane (#85) |
| PUT | `/api/storage/bottles/:id/custody` | JWT | affecter la garde d'une bouteille (#85) |
| GET | `/api/storage/sellable` | JWT | bouteilles vendables sans déplacement (#85) |
| POST | `/api/ai/query` | JWT | requête en langage naturel sur la cave (#88) |
| GET | `/api/ai/reports/:id/succession-narrative` | JWT | récit de succession généré depuis un rapport (#88) |
| POST | `/api/reports` | JWT | crée un rapport de valorisation |
| GET | `/api/reports`, `/api/reports/:id` | JWT | liste / détail (+ `signatureValid`) |
| POST | `/api/reports/:id/certify` / `:id/reject` | JWT + admin | contre-signature expert |
| GET | `/api/market/*` | public / admin | données de marché, voir [market-data.md](market-data.md) |
| PATCH | `/api/auth/profile` | JWT | mise à jour du profil (#25) |
| POST | `/api/auth/change-password` | JWT | changement de mot de passe (#25) |
