# Munich Wine Company (Taufkirchen, Munich) — fiche de légalité du 2026-11-23

- **Décision** : `autorisé` — Mentions légales et AGB lus sans clause restrictive ; robots.txt sans interdiction (llms.txt s'adresse aux agents) ; aucune réserve TDM ; prix marteau publics avec taux de frais publié.
- **Hôtes** : munichwinecompany.com, cms.munichwinecompany.eu ; périmètre `faits-publics` ; éditeur : Munich Wine Company GmbH, Wallbergstraße 5, 82024 Taufkirchen/Potzham (USt-IdNr. DE-364 316 657) (DE)
- **Conditions lues** : https://www.munichwinecompany.com/legal-information (HTTP 200) — « Rechtliche Hinweise und Impressum » et AGB (conditions d'enchères) lus : aucune clause sur la reproduction, l'extraction, la collecte automatisée ou l'usage commercial. robots.txt renvoie à un llms.txt destiné aux agents (consignes de lecture, pas d'interdiction).
- **robots.txt** : HTTP 200, pages lues interdites : False — Aucun groupe ; « User-agent: * / Disallow: /account/ » ; commentaire « For AI Agents / LLMs: Please see our LLM directory mapping at /llms.txt ».
- **Réserve TDM** : tdmrep.json : 403 (absent, pas de JSON), ni en-tête ni balise ; aucune réserve dans les mentions légales ni dans llms.txt (réserve : False)
- **Requêtes de l'agent sur ces hôtes** : 21 (User-Agent PrestigeBottles-collecte/1.0, ≥ 2 s entre deux requêtes par hôte), journal `_raw/requests.log`.
- **Prochaine étape** : aucune (autorisé)

Clauses citées (≤ 15 mots, langue d’origine) :
- *exclusion de garantie (seule clause générale)* (de) : « Trotzdem kann keine Gewähr für die Fehlerfreiheit und Genauigkeit der enthaltenen Informationen übernommen werden »
- *frais acheteur* (en) : « Buyers Premium 15% from the hammer price — €5 Lot Fee »
- *llms.txt : consignes aux agents* (en) : « Always retrieve current auction information directly from the linked pages. »

- **Durée passée** : ≈ 50 min (lecture des conditions, écriture du parseur, contrôle).

### Difficultés

- La page de la vente embarque les 1 449 lots (JSON dans localStorage) mais pas la date : trouvée via l'API publique appelée par la page des dates (cms.munichwinecompany.eu/api/auctions : date_end 2026-11-16T21:00Z).
- Seule la dernière vente en ligne est consultable (pas d'archive de résultats) : une lecture mensuelle est nécessaire pour accumuler des ventes distinctes.
- 27 lots espagnols dans la vente, 10 vendus : Vega Sicilia Único 1975 et 1982 (×2), La Rioja Alta 904 2007 ; CVNE Viña Real Gran Reserva hors référentiel.

### Reste à relever

- Relever la vente 342 (27 novembre → 7 décembre 2026) après sa clôture ; vérifier 5 lignes à la main sur la page.

## Collecte du 2026-11-23

- Lignes au format de collecte : **64** dans munich-wine-company-1.json ; vins espagnols hors référentiel : **1** (`hors-referentiel.json`).
- Compteurs du parseur : `{"lots": 1449, "invendu": 699, "sous le seuil": 216, "millésime non retenu": 8, "contenance non standard : 0,7l": 14, "contenance non standard : 0,5l": 4, "format non retenu : 0,72l": 1, "format non retenu : 0.75": 6, "format non retenu : 0,5l,0,375l": 1, "apparies": 64, "hors_referentiel_espagnols": 1}`

