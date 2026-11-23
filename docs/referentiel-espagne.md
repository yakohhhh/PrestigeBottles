# Référentiel espagnol — appellations officielles, mention de vieillissement (#196)

Statut : **en cours**. Livré : registre des indications géographiques (IG)
espagnoles, appellations alignées sur le MAPA, mention de vieillissement
discriminante dans l'appariement, alias usuels. Reste : ajout de vins sur
critère (voir la dernière section).

## Indications géographiques espagnoles (eAmbrosia × MAPA)

Fichier versionné : `backend/src/market-data/ig-espagne.data.ts` (149 lignes),
semé dans `public.geographical_indications` par `supabase/seed/referentiel.sql`
(généré : `node scripts/generate-referentiel-seed.mjs`, contrôle `--check`).
Table créée par `supabase/migrations/20261123000500_indications_geographiques.sql`.

| Champ | Source |
| --- | --- |
| `name` | nom protégé eAmbrosia (variantes linguistiques séparées par « / ») |
| `type` | `PDO` (AOP / DOP) ou `PGI` (IGP) — eAmbrosia |
| `fileNumber` | numéro de dossier UE (`PDO-ES-…`, `PGI-ES-…`) — eAmbrosia |
| `eambrosiaId` | identifiant eAmbrosia (`EUGI…`) |
| `mapaTerm` | terme traditionnel de l'étiquette : `DOCa`, `DO`, `VP` (Vino de Pago), `VC` (Vino de Calidad), `VT` (Vino de la Tierra, pour les IGP) — liste du MAPA |
| `community` | communauté autonome (« Supraautonómico » si plusieurs) — liste du MAPA |

Aucune coordonnée des groupements de producteurs n'est reprise : les champs
`producerGroupName`, `recognisedProducersGroup` et
`competentControlAuthorities` de l'API sont ignorés.

### Sources et réutilisation

- **eAmbrosia** (registre des IG de l'Union) :
  <https://ec.europa.eu/agriculture/eambrosia/geographical-indications-register/>.
  Relevé du **2026-11-22**. Réutilisation : eAmbrosia n'a pas d'avis propre,
  son lien « Legal notice » mène à l'avis juridique de la Commission
  (<https://commission.europa.eu/legal-notice_fr>), qui place les contenus de
  l'UE sous licence CC BY 4.0 ; la décision 2011/833/UE permet la
  réutilisation des documents de la Commission, y compris commerciale, et la
  décision C(2019) 1655 adopte CC BY 4.0. Conditions : citer la source,
  indiquer les modifications, ne pas suggérer un soutien de la Commission.
- **MAPA**, « Listado de denominaciones de origen protegidas e indicaciones
  geográficas protegidas de vinos registradas en la Unión Europea » :
  <https://www.mapa.gob.es/es/dam/jcr%3Af9643333-ef75-4a2f-8864-afd1ade63fd1/02_vinos.pdf>
  (mis à jour le **2026-07-02**). Sert au terme traditionnel et à la
  communauté autonome, rapprochés par numéro de dossier. Réutilisation : son
  aviso legal permet d'utiliser les informations du portail sans autorisation
  expresse en citant la source, sous le régime de la Ley 37/2007 (fins
  commerciales comprises) ; conditions générales du RD 1495/2011, art. 7 :
  citer la source et la date de mise à jour, ne pas dénaturer l'information.

Fiches de légalité `eambrosia` et `mapa`
(`backend/src/market-data/legalite/fiches.data.ts`, conditions lues le
2026-11-23) : `autorisé`, mais **provisoires** comme toutes les fiches du
registre, car relues par un agent seul. Elles ne valent que jusqu'au
2026-12-31 sans relecture par une personne nommée (#69) et restent à valider
par un juriste (#207). Tout affichage de ces données doit citer chacune des
deux sources avec sa date, toutes deux stockées dans chaque ligne de
`geographical_indications` :

- eAmbrosia (nom, type, dossier, identifiant) : `source_url` et
  `retrieved_at` (date de relevé) ;
- MAPA (terme traditionnel et communauté) : `national_list_url` et
  `national_list_updated_at` (date de mise à jour du PDF, exigée par le
  RD 1495/2011, art. 7), valeurs de `IG_ESPAGNE_SOURCE.mapaUrl` et
  `mapaUpdatedAt`.

Une contrainte interdit un terme traditionnel ou une communauté sans lien
et date de la liste nationale.

### Effectif : 149 et non 152

Le ticket annonçait 152 IG. Au 2026-11-22, eAmbrosia (vin, Espagne, statut
« Registered ») en liste **149** : 106 AOP et 43 IGP, comme le total du PDF du
MAPA. Les 5 autres dossiers espagnols du registre sont des demandes en cours
(« Applied » / « Published ») : une nouvelle AOP, « Cercado de la Huerta
Nueva », et 4 modifications d'IG déjà enregistrées (Arlanza, La Mancha,
Navarra, Valencia). Elles ne sont pas protégées et ne sont pas reprises ; le
test fixe 149 et devra suivre le registre à chaque relevé.

### Écarts entre les deux sources

- **Tharsys** : dossier `PDO-ES-02980` dans eAmbrosia, `PDO-ES-02086` dans le
  PDF du MAPA. Le numéro d'eAmbrosia (registre de référence) est conservé ; le
  rapprochement s'est fait par nom.
- Graphies : « Txakoli » (eAmbrosia) / « Txakolí » (MAPA) pour les trois AOP
  basques, et une liste de variantes plus longue pour Manzanilla. Le nom
  d'eAmbrosia est conservé.

### Mise à jour

L'interface publique d'eAmbrosia interroge une API JSON
(`https://ec.europa.eu/geographical-indications-register/eambrosia-public-api/api/gi-applications/filter`,
en `POST`). Filtres utilisés : `qualityProductTypeId = 1` (vin),
`countryId = es`, `statusId = 4` (« Registered ») :

```sh
curl -sS -X POST -H 'Content-Type: application/json' \
  'https://ec.europa.eu/geographical-indications-register/eambrosia-public-api/api/gi-applications/filter' \
  --data '{"filters":[{"fieldName":"qualityProductTypeId","fieldValue":["1"]},{"fieldName":"countryId","fieldValue":["es"]},{"fieldName":"statusId","fieldValue":["4"]}],"first":0,"rows":500,"lang":"en","sortField":"protectedName","sortOrder":1}'
```

Reprendre `protectedName`, `geographicalIndicatorTypeCode`, `fileName` et
`appUniqueId`, compléter le terme traditionnel et la communauté depuis le PDF
du MAPA (par numéro de dossier), mettre à jour `IG_ESPAGNE_SOURCE` (dates),
régénérer le seed et ajuster l'effectif attendu dans
`backend/src/market-data/referentiel-espagne.spec.ts`. Le seed met à jour les
lignes existantes (`on conflict (file_number) do update`). En secours, le
registre propose un export Excel (`…/gi-applications/xlsfilter`).

## Appellations du référentiel

| Référentiel | Registre MAPA | Terme | Dossier UE |
| --- | --- | --- | --- |
| Ribera del Duero | DOP Ribera del Duero | DO | PDO-ES-A0626 |
| Rioja | DOP Rioja | DOCa | PDO-ES-A0117 |
| Priorat | DOP Priorat / Priorato | DOCa | PDO-ES-A1560 |
| Toro | DOP Toro | DO | PDO-ES-A0886 |
| Castilla y León | IGP Castilla y León | VT (« Vino de la Tierra ») | PGI-ES-A0948 |

Priorat était noté « DOQ » : c'est le nom catalan du même terme
(Denominació d'Origen Qualificada), employé sur les étiquettes en catalan ; le
registre du MAPA utilise « DOCa ». La désignation devient `DOCa` (migration
`20261123000500` pour les bases déjà semées) ; « DOQ » reste l'équivalent
catalan, noté en commentaire dans `referentiel.data.ts`. Le nom de
l'appellation reste « Priorat » (slug inchangé, variante « Priorato » au
registre). Le test `les appellations espagnoles du référentiel suivent le
registre MAPA` vérifie les 5 désignations contre `IG_ESPAGNE`.

## Mention de vieillissement

Champ `agingMention` des vins espagnols (`referentiel.data.ts`, semé dans
`wines.metadata.agingMention`) : `joven`, `roble`, `crianza`, `reserva`,
`gran_reserva`, ou `null` si l'étiquette n'en porte pas. 8 vins sont des Gran
Reserva, les 18 autres n'ont pas de mention.

Règles de lecture (`backend/src/market-data/aging-mention.ts`) :

- « Gran Reserva Especial » (Castillo Ygay) est une Gran Reserva ;
- « Reserva Especial » (Vega Sicilia Único) est un nom de cuvée, pas la
  mention « Reserva » ;
- abréviations des catalogues et des maisons de ventes : « Gr. Rva » et
  « Gran Rva » valent Gran Reserva, « Rva » vaut Reserva ;
- un libellé sans mention reste compatible avec tout vin (catalogues qui
  l'omettent : « La Rioja Alta 890 ») ;
- un libellé qui porte une mention n'est apparié qu'à un vin de même mention :
  « Viña Tondonia Reserva » (≈ 43 €) n'est plus rattaché à la Gran Reserva
  (≈ 290 €), ni l'inverse.

La règle s'applique à l'appariement approché du pipeline (`matcher.ts`) et aux
ventes comparables de la valorisation (`supabase-observations.source.ts`),
avant le seuil et la marge : quand les deux cuvées sont connues, chaque
libellé rejoint la sienne sans ambiguïté. Pour un vin sans mention déclarée
(base semée avant #196, vin importé), la mention est lue dans son nom. La
migration `20261123000500` renseigne aussi la mention des bases déjà semées.

Le contrôle de cohérence (`backend/src/market/authenticity.ts` : durée
minimale d'élevage, millésime obligatoire avec la mention) lit la mention avec
le même lecteur (`regulatedAgingMention`, adossé à `agingMentionOf`) : une
étiquette abrégée « Gr. Rva » y est une Gran Reserva, comme dans
l'appariement. Seules « crianza », « reserva » et « gran reserva » y sont
gardées : « joven » et « roble » n'ont pas de règle d'élevage.

## Alias

Les 4 vins sans alias en reçoivent (libellés usuels des catalogues, avec
l'appellation quand elle suit le nom) : Flor de Pingus, Teso La Monja, Clos
Erasmus, Clos Mogador. `barcodes` et `lwin7` restent vides : ils ne seront
renseignés que depuis une bouteille ou une licence vérifiée.

## Vins ajoutés

Aucun pour l'instant. Critère d'entrée : prix ≥ 50 € daté **et** vente
publique ou 2 citations en entretien ; au plus 20 vins. Chaque vin ajouté doit
avoir sa preuve ici (prix, date, source) : travail de collecte reporté.
