# Taxonomie des régions — note de décision (#197)

Statut : **validée**, appliquée par les migrations `20261117000100` et `20261117000200` ;
région `RiasBaixas` ajoutée par `20261123000700` (albariños du référentiel
étendu, voir `docs/referentiel-espagne.md`).

## Contexte

La région est l'enum SQL `public.wine_region` (8 régions françaises + `Autre`,
`20261018000100_referentiel_vins.sql:21`). Il type 6 colonnes : `producers`,
`appellations`, `wines`, `products`, `cellar_bottles`, `marketplace_listings`,
le retour de `search_wines`, et remonte dans les vues `market_wines` et
`auction_results` et dans `refresh_market_indices` (`'PB-' || upper(region)`).

Les 26 vins espagnols du référentiel (Rioja 10, Ribera del Duero 8, Priorat 4,
Toro 2, Castilla y León 1, sans appellation 1) sont en `Autre`, avec 5
appellations et 20 producteurs. Conséquences : répartition de cave à 100 %
`Autre`, aucun filtre Rioja, indice `PB-AUTRE` qui mêle Espagne, Italie et
États-Unis.

## Options

| | A. Étendre l'enum | B. Table `wine_regions(code, country)` |
| --- | --- | --- |
| Schéma | `alter type … add value` | nouvelle table + 6 colonnes passées en `text references wine_regions(code)` |
| Dépendances | aucune à toucher | vues `market_wines` et `auction_results` à supprimer puis recréer |
| Code TypeScript | union de chaînes inchangée | idem : les libellés FR/ES et les couleurs vivent de toute façon dans le code |
| Ajouter une région | une migration + `regions.ts` | une ligne en base + `regions.ts` |
| Retour arrière | données seulement (voir plus bas) | complet |

## Décision

**Option A : étendre l'enum.**

- Le pays est déjà une colonne (`country`) sur `wines`, `appellations` et
  `producers` ; la table B n'apporterait que le lien région → pays, que
  `backend/src/shared/regions.ts` porte (nécessaire aussi pour `cellar_bottles`,
  qui n'a pas de pays).
- Les libellés et couleurs doivent rester dans le code (typage, interface) :
  une table ferait une deuxième définition, contraire au critère « une seule
  définition des régions ».
- Ajouter une région reste rare (Italie, États-Unis plus tard) : une migration
  d'une ligne suffit.

## Codes

Codes ASCII, sans espace ni accent (comme `Rhone`), car ils forment le code
d'indice `PB-<CODE>`. Libellés FR/ES dans `regions.ts`.

| Code | Libellé | Pays | Indice |
| --- | --- | --- | --- |
| `Rioja` | Rioja | ES | `PB-RIOJA` |
| `RiberaDelDuero` | Ribera del Duero | ES | `PB-RIBERADELDUERO` |
| `Priorat` | Priorat | ES | `PB-PRIORAT` |
| `Toro` | Toro | ES | `PB-TORO` |
| `CastillaYLeon` | Castilla y León | ES | `PB-CASTILLAYLEON` |
| `Jerez` | Jerez | ES | `PB-JEREZ` |
| `Penedes` | Penedès | ES | `PB-PENEDES` |
| `Cava` | Cava | ES | `PB-CAVA` |
| `Bierzo` | Bierzo | ES | `PB-BIERZO` |
| `RiasBaixas` | Rías Baixas | ES | `PB-RIASBAIXAS` (ajoutée par `20261123000700`, extension du référentiel espagnol) |
| `EspagneAutre` | Autres régions d'Espagne | ES | `PB-ESPAGNEAUTRE` |

`Autre` reste la région des vins hors France et hors Espagne, sans pays déduit.
Les indices par région espagnole et `PB-ES` ne sont publiés qu'à partir de 3
cotes (étape 5) ; depuis #252, ce seuil vaut pour tous les indices.

## Migration

Deux fichiers, car une valeur ajoutée par `add value` n'est pas utilisable dans
la transaction qui l'ajoute (PostgreSQL 17) :

1. `20261117000100_regions_espagne.sql` :
   `alter type public.wine_region add value if not exists '<code>' before 'Autre';`
   pour chaque code (`before 'Autre'` garde `Autre` en dernier dans les tris).
2. `20261117000200_reclassement_vins_espagnols.sql` : ne touche que des lignes
   en `Autre`.
   - Référentiel (`wines`, `producers`, `appellations`, pays connu) : région de
     l'appellation, puis du nom, puis du producteur ; un producteur prend la
     région la plus fréquente de ses vins. Sans indice : `EspagneAutre`.
   - Données des membres (`cellar_bottles`, `marketplace_listings`, `products`,
     sans pays) : région du vin lié au référentiel, sinon indices du nom et de
     l'appellation ; sans indice espagnol, la ligne reste en `Autre`.
   - Les indices SQL reprennent `REGION_HINTS` (`normalize.ts`) tels qu'au
     moment de la migration.

Contrôle versionné (critère du ticket) :
`supabase/checks/197_vins_espagnols_hors_autre.sql`, attendu : 0 ligne. Le test
`backend/src/shared/regions.spec.ts` vérifie la même règle sur
`referentiel.data.ts`.

## Retour arrière

PostgreSQL ne sait pas retirer une valeur d'enum. Le retour arrière
(`supabase/rollback/20261117000200_reclassement_vins_espagnols.down.sql`, avec
le retour du code) remet en `Autre` toute ligne classée dans une région
espagnole ; les valeurs restent dans le type, inutilisées et sans effet. Les supprimer exigerait de
recréer le type et les 6 colonnes : à ne faire que si l'abandon est définitif.

## Cas particuliers

- **Artadi Viña El Pisón** : le domaine a quitté la DOCa Rioja en 2015
  (appellation vide). Région `Rioja` (géographie, Laguardia), appellation
  laissée vide.
- **Rueda et autres DO de Castille-et-León** : `EspagneAutre`. `CastillaYLeon`
  désigne la mention « Vino de la Tierra de Castilla y León ».
- **Rías Baixas** : région à part depuis l'extension du référentiel
  (8 albariños, vendus en volume dans les monopoles) ; les autres DO de
  Galice (Valdeorras, Ribeiro, Ribeira Sacra) restent en `EspagneAutre`, comme
  Montsant, Jumilla, Navarra, Somontano, Montilla-Moriles, Málaga, les
  txakolis et Conca de Barberà. Une région n'est créée qu'à partir d'une
  demi-douzaine de cuvées au référentiel.
- **Cava** est une DO répartie sur plusieurs régions (surtout le Penedès) :
  gardée comme région à part, comme le demande le ticket.

## Mobile

L'application mobile importe aussi `backend/src/shared/regions.ts` : aucune
copie (critère « une seule définition »). Metro ne bundle que `mobile/` par
défaut, d'où un `mobile/metro.config.js` qui ajoute le dossier partagé :

```js
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.watchFolders = [path.resolve(__dirname, '../backend/src/shared')];
module.exports = config;
```

`regions.ts` reste donc un fichier de données sans aucun import. À vérifier au
premier build EAS : le dossier `backend/` doit faire partie de l'archive
envoyée ; sinon, déplacer `regions.ts` dans un dossier partagé à la racine.
