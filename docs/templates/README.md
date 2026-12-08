# Gabarits d'import des données de marché

Deux formats équivalents, lus par le même code (`backend/src/market-data/import-template.ts`) :

- `market-observations.csv` : ligne d'en-têtes seule. Séparateur `,` ou `;`
  (détecté), encodage UTF-8, guillemets RFC 4180. Les lignes commençant par
  `#` sont ignorées. L'ordre des colonnes est libre.
- `market-observations.json` : schéma JSON d'un tableau de lignes (ou d'un objet `{ "rows": [...] }`).

Utilisés par :

- l'import administrateur `POST /api/market/import` (`{ sourceId, format, content }`) ;
- les flux licenciés des maisons de ventes (`<PREFIX>_FEED_URL`, voir
  [market-data.md](../market-data.md)).

Une ligne = **un prix observé pour une bouteille du format indiqué**. Pour un
lot de 12 bouteilles adjugé 12 000 €, indiquer `price=1000`, `lot_quantity=12`.

## Colonnes

| Colonne | Obligatoire | Contenu |
| --- | --- | --- |
| `wine_name` | oui | Nom de la cuvée tel que publié (« Château Margaux », « Krug Grande Cuvée »). 200 caractères max. |
| `producer` | non | Producteur. Avec `wine_type`, permet de créer le vin s'il est absent du référentiel (imports et flux licenciés uniquement). |
| `vintage` | oui | Année sur 4 chiffres, ou `NV` pour un non millésimé. |
| `region` | non | Région ou appellation libre (« Pauillac », « Bourgogne »), sert à classer un vin créé. |
| `wine_type` | non | `vin_rouge`, `vin_blanc`, `vin_rose`, `vin_liquoreux`, `vin_effervescent`, `champagne`, `vin_mute` (vin muté : Jerez, porto, madère). |
| `kind` | oui | Nature du prix (voir ci-dessous). Chaque source n'accepte que ses natures (`market_sources.produces`). |
| `price` | oui | Prix d'une bouteille du format, dans la devise. `1 234,50` et `1234.50` sont acceptés. |
| `currency` | non | Code ISO 4217 (`EUR` par défaut). Conversion au taux BCE du jour de `observed_at`. |
| `format` | non | `demi-bouteille`, `bouteille` (défaut), `magnum`, `double-magnum`, `jeroboam`, `rehoboam`, `mathusalem`, `imperiale`, ou un volume (`150cl`). Libellés espagnols reconnus : `botella`, `media botella`, `mágnum`, `doble magnum`. |
| `volume_ml` | non | Contenance réelle si elle n'est pas standard (500 ml, 620 ml). Prime sur `format` pour l'équivalent 75 cl. |
| `lot_quantity` | non | Nombre de bouteilles du lot (1 par défaut), informatif. |
| `includes_buyer_premium` | non | `true` / `false` : le prix inclut-il la commission acheteur ? |
| `buyer_premium_pct` | non | Taux de commission acheteur (0-60), enchères uniquement. **TTC par défaut** (taux réellement payé par l'acheteur). |
| `observed_at` | oui | Date de la vente ou de l'observation, ISO 8601 (`2026-06-12`). Jamais dans le futur. |
| `country` | non | Pays du lieu de vente, ISO 3166 à 2 lettres, ou nom usuel (`France`, `Espagne`, `España`…). |
| `venue` | non | Maison de ventes, marchand ou plateforme. |
| `sale_name` | non | Nom de la vacation. |
| `lot_number` | non | Numéro de lot. |
| `url` | non | Lien `https://` vers la page publique du résultat. |
| `provenance` | non | Provenance documentée (« ex-château », « cave particulière, OWC »). |
| `external_ref` | non, recommandé | Référence stable chez la source : rend l'import rejouable sans doublon (`source:référence`). |
| `lwin` | non | LWIN-7 ou LWIN-11 : appariement prioritaire au référentiel. |
| `license` | oui | Référence du droit d'usage (contrat, licence, CGU). Une ligne sans droit établi ne doit pas être importée. |
| `appellation` | non | Appellation publiée (« Pauillac », « Saint-Joseph »), reprise telle quelle dans l'enregistrement canonique. |
| `condition_ullage` | non | Niveau publié (« base du goulot », « haute épaule »). |
| `condition_label` | non | État de l'étiquette publié (« légèrement tachée »). |
| `condition_capsule` | non | État de la capsule publié. Sans aucune des trois colonnes d'état : « non renseigné », jamais « parfait ». |
| `buyer_premium_vat_pct` | non | TVA sur la commission (0-30) quand `buyer_premium_pct` est publié **HT** (Espagne : commission + IVA 21 %). Le taux est alors ramené TTC à l'import : 20 % HT + IVA 21 % → 24,2 % ; un marteau de 1 000 € donne 1 242 € frais compris. Exige `buyer_premium_pct`. |

## Natures (`kind`)

| Valeur | Sens | Compte dans la cote ? |
| --- | --- | --- |
| `enchere_marteau` | Adjudication hors frais | Oui (majorée de `buyer_premium_pct` si connu) |
| `enchere_frais_inclus` | Adjudication frais acheteur inclus | Oui |
| `transaction_bourse` | Transaction conclue sur une bourse (Liv-ex…) | Oui |
| `vente_marketplace` | Vente conclue sur une autre plateforme | Oui |
| `offre_bourse` / `demande_bourse` | Meilleure offre / demande d'une bourse | Non (contexte) |
| `prix_marchand` | Prix affiché par un marchand | Non (contexte) |
| `annonce_marketplace` | Annonce active | Non (contexte) |

`vente_plateforme` est réservé aux ventes Prestige Bottles (écrites par la base).

## Refus

Chaque ligne refusée est renvoyée avec son numéro et son motif. En CSV, c'est
la ligne du fichier, en-tête et commentaires compris (en-tête = ligne 1, comme
dans un tableur) ; en JSON, le rang de l'élément (1 = premier). Motifs : champ invalide, `spiritueux`, `prix_inferieur_seuil`
(moins de 50 € pour l'équivalent 75 cl), `vin_non_apparie` (vin absent du
référentiel et non créable), `taux_change_indisponible`.

## Vérité de référence du scan

`corpus-scan.csv` : modèle de la vérité de référence du corpus photo de
mesure du scan (#86), une ligne par photo. Les deux lignes `exemple=oui` sont
ignorées par `npm run eval:scan`. Colonnes et règles de saisie :
[protocole-mesure-scan.md](../protocole-mesure-scan.md#2-vérité-de-référence).
