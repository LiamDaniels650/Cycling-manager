# Bilan de réalisme du moteur

Fichier généré par `node tools/realism.js` (ne pas modifier à la main). Chaque mesure du banc de calibrage
(`tests/calibrate.js`, 30 saisons simulées, toutes les équipes à l'ordinateur) est comparée à une fourchette
tirée du cyclisme professionnel réel (sources : `docs/SOURCES.md`). « Près du bord » : à moins de deux erreurs types
de la limite, le verdict pourrait changer avec d’autres saisons.

**45 mesures sur 45 dans le réel** (dont 4 près du bord) · centrage moyen 62 % (100 % : toutes au centre de leur fourchette).

Position : la fourchette réelle de gauche à droite, ● la valeur du jeu (◀ ▶ : en dehors).

## Vitesses

| Mesure | Jeu | Réel | Position | Verdict |
|---|---|---|---|---|
| vitesse moyenne du vainqueur, étape de plaine (km/h) | **44.3** | 42 – 45.5 | `····●··` | ✔ dans le réel |
| … étape vallonnée | **41.6** | 40 – 44 | `··●····` | ✔ dans le réel |
| … arrivée en côte | **41.6** | 39.5 – 43 | `····●··` | ✔ dans le réel |
| … arrivée au sommet | **37.4** | 35 – 39 | `····●··` | ✔ dans le réel |
| … étape de montagne | **38.6** | 35.5 – 39.5 | `·····●·` | ✔ dans le réel |
| … pavés | **43.5** | 42 – 46 | `··●····` | ✔ dans le réel |
| … contre-la-montre individuel | **50.1** | 48 – 54 | `··●····` | ✔ dans le réel |
| … contre-la-montre par équipes | **53.4** | 51 – 57 | `··●····` | ✔ dans le réel |
| vitesse moyenne du vainqueur d’un grand tour | **40.8** | 39 – 42.5 | `···●···` | ✔ dans le réel |

## Échappées

| Mesure | Jeu | Réel | Position | Verdict |
|---|---|---|---|---|
| part des étapes de plaine gagnées par l’échappée | **0.04** | 0.03 – 0.15 | `●······` | ✔ dans le réel, près du bord |
| … étapes vallonnées | **0.36** | 0.35 – 0.55 | `●······` | ✔ dans le réel, près du bord |
| … arrivées en côte | **0.22** | 0.2 – 0.45 | `·●·····` | ✔ dans le réel, près du bord |
| … arrivées au sommet | **0.33** | 0.28 – 0.45 | `··●····` | ✔ dans le réel |
| … étapes de montagne | **0.45** | 0.35 – 0.6 | `···●···` | ✔ dans le réel |
| taille de l’échappée en plaine (coureurs) | **5.00** | 2 – 7 | `····●··` | ✔ dans le réel |
| taille de l’échappée en montagne, grand tour | **16.0** | 8 – 35 | `··●····` | ✔ dans le réel |
| avance maximale de l’échappée en plaine (min) | **2.43** | 1.5 – 7 | `·●·····` | ✔ dans le réel |
| reprise de l’échappée en plaine (km de l’arrivée) | **14.0** | 2 – 20 | `····●··` | ✔ dans le réel |

## Écarts à l’arrivée et au général

| Mesure | Jeu | Réel | Position | Verdict |
|---|---|---|---|---|
| écart du 10e, étape de plaine (s) | **0.00** | 0 – 2 | `●······` | ✔ dans le réel |
| … arrivée au sommet (s) | **102** | 30 – 120 | `·····●·` | ✔ dans le réel |
| … étape de montagne (s) | **96.4** | 40 – 180 | `··●····` | ✔ dans le réel |
| écart du 2e au général d’un grand tour (min) | **2.50** | 0.5 – 8 | `··●····` | ✔ dans le réel |
| … du 3e (min) | **6.42** | 2 – 12 | `···●···` | ✔ dans le réel |
| … du 10e (min) | **21.8** | 10 – 30 | `····●··` | ✔ dans le réel |
| écart du 2e au général d’une course d’une semaine (min) | **0.70** | 0.1 – 1.5 | `···●···` | ✔ dans le réel |
| … du 3e (min) | **1.58** | 0.3 – 2.5 | `···●···` | ✔ dans le réel |
| … du 10e (min) | **4.84** | 2 – 7 | `···●···` | ✔ dans le réel |

## Vie d’un grand tour

| Mesure | Jeu | Réel | Position | Verdict |
|---|---|---|---|---|
| part des partants à l’arrivée (%) | **81.3** | 75 – 90 | `···●···` | ✔ dans le réel |
| abandons par étape | **1.05** | 0.8 – 2.1 | `·●·····` | ✔ dans le réel |
| porteurs différents du maillot de leader | **4.00** | 2 – 8 | `··●····` | ✔ dans le réel |
| équipes qui gagnent au moins une étape | **8.00** | 7 – 15 | `·●·····` | ✔ dans le réel |
| fringales dans le peloton | **3.00** | 1 – 6 | `··●····` | ✔ dans le réel |
| coureurs hors délais par étape | **0.00** | 0 – 1 | `●······` | ✔ dans le réel |
| meilleur grimpeur dans le top 10 du général (part) | **0.30** | 0.2 – 0.55 | `··●····` | ✔ dans le réel |
| puissance du vainqueur dans un col (W/kg) | **6.18** | 5.8 – 6.9 | `··●····` | ✔ dans le réel |

## Classiques et sprints

| Mesure | Jeu | Réel | Position | Verdict |
|---|---|---|---|---|
| classiques flandriennes gagnées en solitaire (part) | **0.72** | 0.5 – 0.85 | `····●··` | ✔ dans le réel |
| classiques ardennaises gagnées en solitaire | **0.52** | 0.3 – 0.65 | `····●··` | ✔ dans le réel |
| classiques pavées gagnées en solitaire | **0.30** | 0.15 – 0.5 | `···●···` | ✔ dans le réel |
| flandriennes gagnées par un des 10 favoris | **0.90** | 0.6 – 0.95 | `·····●·` | ✔ dans le réel, près du bord |
| pavées gagnées par un des 10 favoris | **0.77** | 0.6 – 0.95 | `···●···` | ✔ dans le réel |
| ardennaises gagnées par un des 10 favoris | **0.81** | 0.5 – 0.9 | `·····●·` | ✔ dans le réel |
| sprints massifs gagnés par le meilleur sprinteur présent | **0.42** | 0.3 – 0.6 | `··●····` | ✔ dans le réel |

## Saisons

| Mesure | Jeu | Réel | Position | Verdict |
|---|---|---|---|---|
| jours de course (90e centile des coureurs) | **74.0** | 60 – 90 | `···●···` | ✔ dans le réel |
| jours de course du plus chargé | **91.0** | 78 – 95 | `·····●·` | ✔ dans le réel |
| victoires du meilleur coureur de la saison | **13.0** | 10 – 28 | `·●·····` | ✔ dans le réel |

## Profils des vainqueurs (pour information)

| Type de course | Victoires | Profils les plus fréquents |
|---|---|---|
| arch_ardennes_1j | 90 | puncheur 37 %, complet 28 %, flahute 18 %, sprinteur 6 % |
| arch_clm_1j | 30 | rouleur 57 %, complet 43 % |
| arch_clm_et | 450 | complet 61 %, rouleur 38 %, grimpeur 0 %, puncheur 0 % |
| arch_clmeq_et | 90 | complet 37 %, rouleur 21 %, puncheur 20 %, grimpeur 13 % |
| arch_flandres_1j | 120 | flahute 61 %, rouleur 25 %, sprinteur 8 %, complet 4 % |
| arch_montagne_1j | 30 | grimpeur 57 %, complet 43 % |
| arch_montagne_et | 540 | complet 55 %, grimpeur 40 %, puncheur 4 %, baroudeur 1 % |
| arch_paves_1j | 60 | flahute 47 %, rouleur 32 %, sprinteur 18 %, complet 3 % |
| arch_paves_et | 60 | rouleur 30 %, flahute 23 %, baroudeur 20 %, sprinteur 12 % |
| arch_plat_1j | 150 | sprinteur 97 %, flahute 1 %, rouleur 1 % |
| arch_plat_et | 1020 | sprinteur 92 %, puncheur 4 %, flahute 2 %, complet 1 % |
| arch_punch_1j | 90 | puncheur 67 %, complet 13 %, grimpeur 11 %, flahute 7 % |
| arch_punch_et | 360 | puncheur 56 %, complet 20 %, grimpeur 11 %, baroudeur 4 % |
| arch_sommet_et | 720 | grimpeur 65 %, complet 34 %, puncheur 1 %, baroudeur 0 % |
| arch_vallonne_1j | 60 | complet 32 %, puncheur 27 %, sprinteur 13 %, rouleur 12 % |
| arch_vallonne_et | 780 | sprinteur 30 %, puncheur 26 %, complet 13 %, rouleur 12 % |
| maillot_grimpeur | 90 | grimpeur 51 %, complet 39 %, baroudeur 4 %, puncheur 3 % |
| maillot_points | 90 | sprinteur 60 %, puncheur 31 %, complet 4 %, flahute 2 % |
