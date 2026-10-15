# Monitoring serveur

Visibilité sur la santé et l'utilisation de chaque feature du backend NestJS :
trafic, latence, taux d'erreur, flows critiques et alertes. Complète le
monitoring côté client (#39).

```
Backend NestJS ──/metrics──▶ Prometheus ──▶ Grafana (dashboard)
  (prom-client)              │ règles
                             ▼
                        Alertmanager (alertes)
```

## Lancer la stack en local

```bash
export METRICS_TOKEN=$(openssl rand -hex 32)  # même valeur pour le backend et la stack
npm run dev                                   # backend sur :3001
cd monitoring && docker compose up -d         # Prometheus, Alertmanager, Grafana
```

La stack ne démarre pas sans `METRICS_TOKEN` : Docker Compose exige la variable
qui alimente le secret lu par Prometheus. Les trois outils n'écoutent que sur
`127.0.0.1` ; Prometheus et Alertmanager n'ont pas d'authentification.

| Outil | URL | Usage |
| --- | --- | --- |
| Grafana | http://localhost:3002 (admin / admin) | Dashboard « PrestigeBottles — Santé des features » (page d'accueil) |
| Prometheus | http://localhost:9090 | Requêtes PromQL, état des cibles (`/targets`) et des règles (`/alerts`) |
| Alertmanager | http://localhost:9093 | Alertes déclenchées, silences |

Arrêt : `docker compose down` (ajouter `-v` pour effacer l'historique).

Sous Fedora/RHEL, les montages portent l'option `:z` (SELinux) ; elle est
ignorée sur les autres systèmes.

## Configuration

| Variable | Où | Rôle |
| --- | --- | --- |
| `METRICS_TOKEN` | backend **et** `docker compose` | Bearer exigé par `GET /metrics`. Non défini : ouvert en dev, **refusé en production** ; en production, 32 caractères minimum. |
| `GRAFANA_ADMIN_USER` / `GRAFANA_ADMIN_PASSWORD` | `docker compose` | Compte admin Grafana (`admin` / `admin` par défaut, à changer hors local). |

`/metrics` n'est pas joignable par le proxy Next (`/backend-api/*` ne relaie que
les routes `/api/*` et refuse les segments `.`/`..`), mais reste protégé par
jeton sur le backend. Générer un token avec `openssl rand -hex 32` et passer la
même valeur aux deux côtés :

```bash
METRICS_TOKEN=... npm run dev
cd monitoring && METRICS_TOKEN=... docker compose up -d
```

## Métriques exposées

Toutes les métriques sont préfixées `pb_`. Le label `feature` est déduit
automatiquement de la route (`/api/<feature>/...`) : un nouveau module est
suivi sans configuration.

| Métrique | Type | Labels | Sert à |
| --- | --- | --- | --- |
| `pb_http_requests_total` | counter | `feature`, `method`, `route`, `status_code` | Trafic et taux d'erreur |
| `pb_http_request_duration_seconds` | histogram | idem | Latence (p50/p95/p99) |
| `pb_http_requests_in_flight` | gauge | — | Requêtes en cours |
| `pb_feature_events_total` | counter | `feature`, `event`, `outcome`, `error_type` | Utilisation et fiabilité des flows critiques |
| `pb_errors_total` | counter | `feature`, `type` | Erreurs catégorisées par feature |
| `pb_dependency_failures_total` | counter | `dependency`, `operation` | Échecs de connexion à une dépendance externe (Ollama), même rattrapés par un repli |
| `pb_process_*`, `pb_nodejs_*` | divers | — | CPU, mémoire, event loop, GC |

Une requête interrompue avant la réponse (client parti, proxy Next qui abandonne
après 55 s) est comptée avec `status_code="499"`, jamais comme un succès.

`route` est le template Nest (`/api/bottles/:id`), jamais l'URL réelle, pour
éviter une série par identifiant. Les 404 sont regroupés sous `route="unmatched"`.

### Catégories d'erreur (`type` / `error_type`)

| Catégorie | Origine |
| --- | --- |
| `validation` | 400 / 422 (DTO, fichier invalide) |
| `auth` | 401 / 403 |
| `not_found` | 404 |
| `payload_too_large` | 413 |
| `rate_limit` | 429 (throttling, compte verrouillé) |
| `client` | autre 4xx |
| `upstream` | dépendance externe (Ollama, API marché, erreurs réseau) ou 502/503/504 |
| `internal` | exception non prévue (bug) |

## Suivre un flow critique

Annoter le handler du controller :

```ts
@Post('scan')
@TrackEvent('ocr', 'scan')
async scan(...) { ... }
```

Chaque appel incrémente `pb_feature_events_total` (succès ou échec, avec la
catégorie d'erreur) et écrit un log JSON d'une ligne, sans donnée personnelle :

```
[FeatureEvent] {"kind":"feature_event","feature":"ocr","event":"scan","outcome":"success","error_type":"none","duration_ms":812}
```

Flows suivis : `auth` (login, register, change_password), `bottles` (create,
update, delete), `scan-and-add`, `ocr` (scan), `ai` (nl_query,
succession_narrative).

## Dashboard

Fichier : `monitoring/grafana/dashboards/prestige-bottles.json` (chargé
automatiquement, modifications via l'UI non persistées : exporter le JSON et
le committer).

- **Vue d'ensemble** : backend UP/DOWN, requêtes/s, taux de 5xx, latence p95,
  nombre de features dégradées.
- **État par feature** : statut 🟢 OK / 🟠 Dégradé / 🔴 Critique, pire des deux
  signaux ci-dessous, et **alertes actives**.
- **Santé HTTP par feature** : trafic, taux d'erreur, latence, codes HTTP,
  routes les plus lentes.
- **Flows critiques & erreurs** : utilisation des `@TrackEvent`, taux d'échec
  par flow, erreurs par catégorie.
- **Runtime Node.js** : mémoire, CPU, lag de l'event loop.

| Signal (fenêtre 5 min) | Dégradé | Critique |
| --- | --- | --- |
| Taux de réponses 5xx | > 1 % | > 5 % |
| Latence p95 | > 1 s | > 2,5 s |
| Latence p95 OCR, scan, IA | > 10 s | > 25 s |

Les 4xx (mauvais mot de passe, validation, rate limiting) ne dégradent pas le
statut : ce sont des comportements attendus.

## Alertes

Règles : `monitoring/prometheus/alerts.yml`, mêmes seuils que le dashboard.
Les alertes de taux et de latence exigent au moins 10 requêtes sur 5 min pour
éviter les faux positifs à faible trafic.

| Alerte | Sévérité | Condition |
| --- | --- | --- |
| `BackendDown` | critical | `/metrics` injoignable depuis 1 min |
| `FeatureErrorRateCritical` | critical | 5xx > 5 % pendant 5 min |
| `FeatureErrorRateHigh` | warning | 5xx > 1 % pendant 10 min |
| `FeatureLatencyCritical` | critical | p95 > 2,5 s pendant 5 min (hors OCR, scan, IA) |
| `FeatureLatencyHigh` | warning | p95 > 1 s pendant 10 min (hors OCR, scan, IA) |
| `SlowFlowLatencyCritical` | critical | OCR, scan, IA : p95 > 25 s pendant 5 min |
| `SlowFlowLatencyHigh` | warning | OCR, scan, IA : p95 > 10 s pendant 10 min |
| `CriticalFlowFailing` | critical | > 20 % d'échecs `internal`/`upstream` d'un flow sur 10 min |
| `UpstreamDependencyErrors` | warning | > 5 appels en échec vers une dépendance (Ollama) en 5 min, repli compris |
| `EventLoopBlocked` | warning | lag p99 > 500 ms pendant 5 min |

Alertmanager regroupe par alerte et feature, relance toutes les 4 h, et
masque les `warning` d'une feature déjà en `critical` ainsi que toutes les
alertes quand `BackendDown` est actif.

### Notifications

Aucun canal n'est branché pour l'instant : les alertes sont visibles dans
Alertmanager et dans le panel « Alertes actives ». Pour notifier un salon
Discord, compléter le receiver de `monitoring/alertmanager/alertmanager.yml` :

```yaml
receivers:
  - name: team
    discord_configs:
      - webhook_url_file: /etc/alertmanager/discord-webhook-url
```

puis monter ce fichier (non versionné) dans le service `alertmanager`. Slack
fonctionne de la même façon avec `slack_configs`.

### Tester les règles

```bash
cd monitoring/prometheus
docker run --rm -v "$PWD:/w:ro,z" -w /w --entrypoint promtool prom/prometheus:v3.5.0 test rules alerts.test.yml
```

`alerts.test.yml` simule des séries (5xx, latence, échecs de flows, trafic
faible) et vérifie quelles alertes se déclenchent et quand.

## Limites

- Le mode embarqué (`VERCEL=1` / `EMBEDDED_BACKEND=1`, backend exécuté dans
  Next) n'utilise pas les modules Nest : il n'est pas instrumenté. C'est le mode
  déployé aujourd'hui sur Vercel ; le suivi en production fait l'objet d'un
  ticket dédié (export poussé ou log drain, canal de notification).
- Les métriques sont en mémoire et repartent de zéro à chaque redémarrage du
  backend (comportement normal de Prometheus, `rate()` le gère).
- Une seule instance backend est scrapée ; plusieurs instances nécessiteraient
  d'ajouter leurs cibles dans `prometheus.yml`.
