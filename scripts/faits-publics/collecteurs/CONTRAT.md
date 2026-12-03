# Contrat des collecteurs (veille mensuelle des bouteilles)

Un collecteur = un module ESM `scripts/faits-publics/collecteurs/<id>.mjs` (`<id>` = `id` de la fiche de
légalité, ex. `bonhams`, `munich-wine-company`). Il ne touche ni au disque ni au réseau directement :
tout passe par le client `http` fourni par le runner (robots.txt, cadence, User-Agent, journal).

```js
/** Identité : doit correspondre à une fiche « autorisé » de backend/src/market-data/legalite/fiches.data.ts. */
export const source = {
  id: 'bonhams',
  fiche: 'bonhams',                 // id de la fiche
  hotes: ['bonhams.com'],           // hôtes interrogés (sous-ensemble de fiche.hotes)
  nature: 'enchères',               // 'enchères' | 'monopole' | 'communiqués'
  license: 'Résultat public de vente publié par Bonhams, cité avec sa source',
};

/**
 * @param {object} ctx
 * @param {string} ctx.depuis   AAAA-MM-JJ inclus (ventes publiées / conclues à partir de cette date)
 * @param {string} ctx.jusqu    AAAA-MM-JJ inclus (jour du relevé)
 * @param {Array}  ctx.referentiel  REFERENTIEL_WINES (producer, name, aliases, country, wineType…)
 * @param {object} ctx.http     client fourni par le runner (voir ci-dessous)
 * @param {(msg: string) => void} ctx.log
 * @param {number} [ctx.maxRequetes]  plafond de requêtes pour ce passage (défaut 400)
 * @returns {Promise<{ lignes: Ligne[], horsReferentiel: Ligne[], pagesLues: number, notes: string[] }>}
 */
export async function collecter(ctx) { … }
```

`Ligne` = « Format de collecte » de docs/donnees-faits-publics.md (wine_name et producer **copiés du
référentiel**, vintage, kind, price par bouteille du format, currency, format, lot_quantity, buyer_premium_pct,
buyer_premium_vat_pct, observed_at, country du lieu de vente, venue, sale_name, lot_number, url de la page
publique, license, source_title, source_published_at, evidence ≤ 15 mots copiés de la page, notes,
external_ref `maison:date:lot:slug-vin:millesime:format`). `horsReferentiel` : même format + `producer_publie`,
`appellation_publiee` (vins vus mais absents du référentiel, surtout espagnols).

## Client `http` (runner)

```js
http.get(url, { accept })          // → { status, texte, url, enTetes } ; respecte robots.txt (refuse si interdit,
                                   //   ou hors créneau `Visit-time` : `ErreurHorsCreneau`, à ne pas intercepter, source ignorée),
                                   //   cadence ≥ 2 s par hôte, UA « PrestigeBottles-veille/1.0 (+https://github.com/yakohhhh/PrestigeBottles) »,
                                   //   2 nouvelles tentatives sur 429/5xx, aucun cookie, aucune connexion, jamais plus que ctx.maxRequetes.
http.json(url)                     // → objet (Accept: application/json)
http.pdfTexte(url)                 // → texte extrait du PDF (pdfjs-dist), pages séparées par \f
http.requetes                      // nombre de requêtes faites
```

Un collecteur refuse (lève `ErreurCollecte`) plutôt que de deviner : pas de prix sans « vendu / sold /
adjugé » explicite, pas de ligne sans URL publique lue. Le rapprochement au référentiel : nom exact ou alias
exact après normalisation (`normaliserNom` du module `commun.mjs` : minuscules, sans accents, sans ponctuation,
espaces réduits) ; jamais approché. Tests : `scripts/faits-publics/collecteurs/<id>.node-test.mjs` sur des
fixtures (`__fixtures__/<id>/…`, extraits HTML/JSON/PDF-texte réels, anonymisés, ≤ 100 Ko chacun) avec un
`http` simulé : aucun test ne touche le réseau.
