# Durées mesurées du pipeline (démonstration)

> Mesurées le 2026-10-19T09:12:28.509Z (instantané figé, réponses servies localement). Seule partie du rapport qui varie d'une exécution à l'autre (machine, charge) ; l'étape « import » inclut la collecte par le connecteur.

| Passage | Import | Nettoyage | Normalisation | Rapprochement | Dédoublonnage | Stockage | Journalisation | Total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Taux BCE (frankfurter-bce) | 9,1 ms | 0 ms | 0 ms | 0 ms | 0 ms | 0,1 ms | 0 ms | 9,2 ms |
| Open Prices — premier passage | 8,9 ms | 0,4 ms | 0,3 ms | 5,2 ms | 0,3 ms | 0 ms | 0 ms | 15,1 ms |
| Open Prices — rejeu | 4,6 ms | 0 ms | 0,1 ms | 1,6 ms | 0 ms | 0 ms | 0 ms | 6,3 ms |

Total des trois passages : 30,6 ms.
