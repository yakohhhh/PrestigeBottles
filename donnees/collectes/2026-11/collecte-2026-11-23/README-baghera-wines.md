# Baghera/wines (Genève) — fiche de légalité du 2026-11-23

- **Décision** : `autorisé` — Conditions lues sans clause restrictive ; robots.txt sans interdiction ; aucune réserve TDM ; résultats publiés par la maison (PDF « sale results »), prix frais inclus.
- **Hôtes** : bagherawines.com, bagherawines.auction ; périmètre `faits-publics` ; éditeur : Baghera/wines Auction & Trading SA, Rue Adhémar-Fabri 2, 1201 Genève (CH)
- **Conditions lues** : https://www.bagherawines.com/en/terms-of-use/ (HTTP 200) — La page « Terms of use » ne contient que l'identification de l'éditeur, de l'hébergeur et des concepteurs : aucune clause sur la reproduction, l'extraction, la collecte automatisée ou l'usage commercial. Les conditions de vente (page de vente, « guidelines ») portent sur l'enchère (commission 22 % HT, TVA suisse 8,1 % selon régime). Les PDF « sale results » ne portent aucune mention de droits.
- **robots.txt** : HTTP 200, pages lues interdites : False — bagherawines.com : « User-agent: * / Disallow: » (vide, bloc Yoast) ; bagherawines.auction : robots.txt 404.
- **Réserve TDM** : tdmrep.json 404 sur les deux hôtes, ni en-tête ni balise tdm-reservation (réserve : False)
- **Requêtes de l'agent sur ces hôtes** : 179 (User-Agent PrestigeBottles-collecte/1.0, ≥ 2 s entre deux requêtes par hôte), journal `_raw/requests.log`.
- **Prochaine étape** : aucune (autorisé)

Clauses citées (≤ 15 mots, langue d’origine) :
- *identification de l'éditeur (seule mention de la page)* (en) : « Name: Baghera/wines Auction & Trading SA — Registered office: Rue Adhémar-Fabri 2 – 1201 Geneva »
- *commission acheteur (conditions de la vente)* (fr) : « UNE COMMISSION ACHETEUR DE 22% H.T. SERA FACTURÉE SUR LE PRIX MARTEAU DE CHAQUE LOT »

- **Durée passée** : ≈ 55 min (lecture des conditions, écriture du parseur, contrôle).

### Difficultés

- Seules les ventes en salle publient un PDF de résultats par lot ; les ventes en ligne « Wine o'clock » (dont les ventes riches en Vega Sicilia Único 1941-1995 et Viña Tondonia : WoC #118, #122, #125, #133…) n'affichent que les estimations : 0 ligne espagnole.
- Le PDF ne donne ni format ni quantité : jointure avec le xlsx « CataloguingGuest » de la vente (colonnes Lot, Producer & Appellation, Vintage, Quantity, Format, VAT Mode).
- Kipling#15 « Prelude » (2026-05-10) : le lien « résultats » est un communiqué de presse, pas une liste par lot (0 ligne). Kipling#16 « Heartbeat » écartée (vente de charité).
- Formats « Jeroboam(s) » (contenance non publiée), 500cl, Melchior, Salmanazar… écartés ; 600cl classé imperiale (6 L).

### Reste à relever

- Ventes en salle antérieures à la fenêtre (non lues) ; vérifier à la main 5 lignes de chaque vente (prix ÷ quantité) ; demander à la maison si les résultats des Wine o'clock peuvent être communiqués (contact : voir page Terms of use).

## Collecte du 2026-11-23

- Lignes au format de collecte : **875** dans baghera-wines-1.json, baghera-wines-2.json, baghera-wines-3.json, baghera-wines-4.json, baghera-wines-5.json ; vins espagnols hors référentiel : **0** (`hors-referentiel.json`).
- Compteurs du parseur : `{"lots_pdf": 1985, "lots_xlsx": 2915, "apparies": 875, "ecartes": {"au-delà de 12 lots/vente": 130, "format non retenu : Melchior": 3, "format non retenu : Nabuchodonosor": 1, "format non retenu : Barrel": 2, "format non retenu : Various": 1, "format non retenu : Salmanazar": 1, "millésime non retenu": 16, "format non retenu : 500cl": 20, "format non retenu : 1500cl": 2, "format non retenu : 70cl": 2, "format non retenu : Jeroboam(s)": 2}, "hors_referentiel_espagnols": 0}`
- Ventes lues :
  - 2024-06-23 Vente en salle Dear pebbles : 359 lignes (476 lots au PDF, 636 au xlsx) — https://www.bagherawines.auction/assets/uploads/bilan/catalogues/113/Dear_Pebbles_DucruBeaucaillou_BagheraWines_Results.pdf
  - 2024-07-03 Vente en salle Kipling #8 "Sunkissed" : 178 lignes (244 lots au PDF, 536 au xlsx) — https://www.bagherawines.auction/assets/uploads/bilan/catalogues/120/sale_Kipling_8-report.pdf
  - 2024-12-23 Wine o'clock “North-East” : 0 lignes (2 lots au PDF, 3 au xlsx) — https://www.bagherawines.auction/assets/uploads/bilan/catalogues/131/sale_131-report.pdf
  - 2025-02-21 Vente en salle Kipling #9 "At home" : 100 lignes (369 lots au PDF, 434 au xlsx) — https://www.bagherawines.auction/assets/uploads/bilan/catalogues/134/sale_Kipling9-report.pdf
  - 2025-03-16 Vente en salle Domaine François Gaunoux “Climats de Famille” : 0 lignes (110 lots au PDF, 111 au xlsx) — https://www.bagherawines.auction/assets/uploads/bilan/catalogues/136/sale_1-report.pdf
  - 2025-04-11 Vente en salle Kipling#10 "Legends" : 101 lignes (253 lots au PDF, 289 au xlsx) — https://www.bagherawines.auction/assets/uploads/bilan/catalogues/140/sale_10-report.pdf
  - 2025-05-22 Vente en salle Kipling#11 "Yours Truly" : 131 lignes (134 lots au PDF, 136 au xlsx) — https://www.bagherawines.auction/assets/uploads/bilan/catalogues/144/sale_Kipling11-report.pdf
  - 2025-09-26 Vente en salle Kipling#14 “A table !” : 6 lignes (397 lots au PDF, 397 au xlsx) — https://www.bagherawines.auction/assets/uploads/bilan/catalogues/153/Bagherawines-Results-Kipling14-A-table.pdf
  - 2026-05-10 Vente en salle Kipling#16 “Heartbeat” - Vente de Charité : écartée : vente de charité
  - 2026-05-10 Vente en salle Kipling#15 “Prelude” : 0 lignes (0 lots au PDF, 373 au xlsx) — https://www.bagherawines.auction/assets/uploads/bilan/catalogues/174/baghera-10ans-cp3-resultats-fr.pdf

