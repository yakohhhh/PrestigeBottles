# Valorisation adossée au marché & insights

## Architecture (backend)

```
market/
  market-source.interface.ts   # contrat des connecteurs (Wine-Searcher, iDealwine, Liv-ex, enchères…)
  sources/local-snapshot.*     # cache d'ingestion embarqué (même format ComparableSale)
  market-valuation.service.ts  # médiane pondérée + fourchette P25/P75 + repli documenté (#69)
  condition-factors.ts         # pondération état/provenance : ullage, OWC, étiquette… (#71)
  confidence.ts                # score de confiance basé données (#70)
  authenticity.ts              # règles de cohérence & signaux contrefaçon (#73)
  recommendation.ts            # règles explicables boire/garder/vendre (#81)
insights/                      # composition des briques ci-dessus + endpoints
reports/                       # rapports + contre-signature expert (#78)
```

## Moteur de valorisation (#69)

- **Entrée** : nom/domaine, millésime, appellation, état (#71).
- **Comparables** : collectés auprès de toutes les sources actives (`MARKET_SOURCES`).
  Un connecteur = une implémentation de `MarketSource` ; le snapshot local embarqué
  sert de cache d'ingestion et sera complété par les connecteurs temps réel (binôme).
- **Algo** : prix normalisés à l'équivalent 75 cl, pondérés par récence
  (demi-vie 12 mois) et format ; `mid` = médiane pondérée, `low/high` = P25/P75
  pondérés ; l'état s'applique en dernier.
- **Traçabilité** : chaque estimation expose `comparablesUsed` (source, prix,
  date, pondération, référence), `sources`, `asOf`.
- **Repli** (< 3 comparables) : barème appellation/domaine × multiplicateurs
  millésime/qualité, `basis: repli-heuristique` + `fallbackReason`.
  **Aucune composante aléatoire** : `seededRandom` a été retiré du chemin de
  valorisation (deux appels identiques → même résultat).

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
  SHA-256** du contenu signé. `GET /api/reports/:id` renvoie `signatureValid`
  (toute altération post-signature invalide la preuve).

## Endpoints

| Méthode | Route | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/insights/bottles/:id` | — | valorisation marché + confiance + authenticité + reco |
| GET | `/api/insights/recommendations` | — | actions recommandées au niveau cave |
| POST | `/api/reports` | JWT | crée un rapport de valorisation |
| GET | `/api/reports`, `/api/reports/:id` | JWT | liste / détail (+ `signatureValid`) |
| POST | `/api/reports/:id/certify` / `:id/reject` | JWT + admin | contre-signature expert |
