# Bilan de réalisme du moteur

Fichier généré par `node tools/realism.js` (ne pas modifier à la main). Chaque mesure du banc de calibrage
(`tests/calibrate.js`, 30 saisons simulées, toutes les équipes à l'ordinateur) est comparée à une fourchette
tirée du cyclisme professionnel réel (sources : `docs/SOURCES.md`). « Près du bord » : à moins de deux erreurs types
de la limite, le verdict pourrait changer avec d’autres saisons.

**45 mesures sur 45 dans le réel** (dont 3 près du bord) · centrage moyen 66 % (100 % : toutes au centre de leur fourchette).

Position : la fourchette réelle de gauche à droite, ● la valeur du jeu (◀ ▶ : en dehors).

## Vitesses

| Mesure | Jeu | Réel | Position | Verdict |
|---|---|---|---|---|
| vitesse moyenne du vainqueur, étape de plaine (km/h) | **44.3** | 42 – 45.5 | `····●··` | ✔ dans le réel |
| … étape vallonnée | **41.7** | 40 – 44 | `··●····` | ✔ dans le réel |
| … arrivée en côte | **41.6** | 39.5 – 43 | `····●··` | ✔ dans le réel |
| … arrivée au sommet | **37.3** | 35 – 39 | `···●···` | ✔ dans le réel |
| … étape de montagne | **38.6** | 35.5 – 39.5 | `·····●·` | ✔ dans le réel |
| … pavés | **44.1** | 42 – 46 | `···●···` | ✔ dans le réel |
| … contre-la-montre individuel | **50.1** | 48 – 54 | `··●····` | ✔ dans le réel |
| … contre-la-montre par équipes | **53.6** | 51 – 57 | `···●···` | ✔ dans le réel |
| vitesse moyenne du vainqueur d’un grand tour | **40.8** | 39 – 42.5 | `···●···` | ✔ dans le réel |

## Échappées

| Mesure | Jeu | Réel | Position | Verdict |
|---|---|---|---|---|
| part des étapes de plaine gagnées par l’échappée | **0.04** | 0.03 – 0.15 | `●······` | ✔ dans le réel, près du bord |
| … étapes vallonnées | **0.39** | 0.35 – 0.55 | `·●·····` | ✔ dans le réel |
| … arrivées en côte | **0.25** | 0.2 – 0.45 | `·●·····` | ✔ dans le réel |
| … arrivées au sommet | **0.36** | 0.28 – 0.45 | `···●···` | ✔ dans le réel |
| … étapes de montagne | **0.51** | 0.35 – 0.6 | `····●··` | ✔ dans le réel |
| taille de l’échappée en plaine (coureurs) | **5.00** | 2 – 7 | `····●··` | ✔ dans le réel |
| taille de l’échappée en montagne, grand tour | **15.0** | 8 – 35 | `··●····` | ✔ dans le réel |
| avance maximale de l’échappée en plaine (min) | **2.52** | 1.5 – 7 | `·●·····` | ✔ dans le réel |
| reprise de l’échappée en plaine (km de l’arrivée) | **13.0** | 2 – 20 | `····●··` | ✔ dans le réel |

## Écarts à l’arrivée et au général

| Mesure | Jeu | Réel | Position | Verdict |
|---|---|---|---|---|
| écart du 10e, étape de plaine (s) | **0.00** | 0 – 2 | `●······` | ✔ dans le réel |
| … arrivée au sommet (s) | **98.8** | 30 – 120 | `·····●·` | ✔ dans le réel |
| … étape de montagne (s) | **118** | 40 – 180 | `···●···` | ✔ dans le réel |
| écart du 2e au général d’un grand tour (min) | **2.93** | 0.5 – 8 | `··●····` | ✔ dans le réel |
| … du 3e (min) | **5.84** | 2 – 12 | `··●····` | ✔ dans le réel |
| … du 10e (min) | **20.5** | 10 – 30 | `···●···` | ✔ dans le réel |
| écart du 2e au général d’une course d’une semaine (min) | **0.77** | 0.1 – 1.5 | `···●···` | ✔ dans le réel |
| … du 3e (min) | **1.67** | 0.3 – 2.5 | `····●··` | ✔ dans le réel |
| … du 10e (min) | **5.27** | 2 – 7 | `····●··` | ✔ dans le réel |

## Vie d’un grand tour

| Mesure | Jeu | Réel | Position | Verdict |
|---|---|---|---|---|
| part des partants à l’arrivée (%) | **81.6** | 75 – 90 | `···●···` | ✔ dans le réel |
| abandons par étape | **1.00** | 0.8 – 2.1 | `·●·····` | ✔ dans le réel |
| porteurs différents du maillot de leader | **4.00** | 2 – 8 | `··●····` | ✔ dans le réel |
| équipes qui gagnent au moins une étape | **8.00** | 7 – 15 | `·●·····` | ✔ dans le réel |
| fringales dans le peloton | **3.00** | 1 – 6 | `··●····` | ✔ dans le réel |
| coureurs hors délais par étape | **0.00** | 0 – 1 | `●······` | ✔ dans le réel |
| meilleur grimpeur dans le top 10 du général (part) | **0.38** | 0.2 – 0.55 | `···●···` | ✔ dans le réel |
| puissance du vainqueur dans un col (W/kg) | **6.18** | 5.8 – 6.9 | `··●····` | ✔ dans le réel |

## Classiques et sprints

| Mesure | Jeu | Réel | Position | Verdict |
|---|---|---|---|---|
| classiques flandriennes gagnées en solitaire (part) | **0.68** | 0.5 – 0.85 | `···●···` | ✔ dans le réel |
| classiques ardennaises gagnées en solitaire | **0.47** | 0.3 – 0.65 | `···●···` | ✔ dans le réel |
| classiques pavées gagnées en solitaire | **0.30** | 0.15 – 0.5 | `···●···` | ✔ dans le réel |
| flandriennes gagnées par un des 10 favoris | **0.93** | 0.6 – 0.95 | `······●` | ✔ dans le réel, près du bord |
| pavées gagnées par un des 10 favoris | **0.80** | 0.6 – 0.95 | `···●···` | ✔ dans le réel |
| ardennaises gagnées par un des 10 favoris | **0.82** | 0.5 – 0.9 | `·····●·` | ✔ dans le réel, près du bord |
| sprints massifs gagnés par le meilleur sprinteur présent | **0.40** | 0.3 – 0.6 | `··●····` | ✔ dans le réel |

## Saisons

| Mesure | Jeu | Réel | Position | Verdict |
|---|---|---|---|---|
| jours de course (90e centile des coureurs) | **75.0** | 60 – 90 | `···●···` | ✔ dans le réel |
| jours de course du plus chargé | **91.0** | 78 – 95 | `·····●·` | ✔ dans le réel |
| victoires du meilleur coureur de la saison | **16.0** | 10 – 28 | `··●····` | ✔ dans le réel |

## Profils des vainqueurs (pour information)

| Type de course | Victoires | Profils les plus fréquents |
|---|---|---|
| arch_ardennes_1j | 90 | complet 38 %, puncheur 31 %, flahute 12 %, rouleur 7 % |
| arch_clm_1j | 30 | rouleur 63 %, complet 37 % |
| arch_clm_et | 450 | complet 57 %, rouleur 42 %, grimpeur 1 % |
| arch_clmeq_et | 90 | complet 39 %, rouleur 22 %, puncheur 22 %, grimpeur 9 % |
| arch_flandres_1j | 120 | flahute 68 %, rouleur 23 %, sprinteur 5 %, complet 3 % |
| arch_montagne_1j | 30 | complet 53 %, grimpeur 43 %, puncheur 3 % |
| arch_montagne_et | 540 | complet 53 %, grimpeur 44 %, puncheur 2 %, rouleur 1 % |
| arch_paves_1j | 60 | flahute 45 %, rouleur 27 %, sprinteur 27 %, baroudeur 2 % |
| arch_paves_et | 60 | flahute 38 %, rouleur 28 %, complet 13 %, puncheur 7 % |
| arch_plat_1j | 150 | sprinteur 95 %, flahute 3 %, puncheur 1 %, rouleur 1 % |
| arch_plat_et | 1020 | sprinteur 91 %, puncheur 4 %, flahute 2 %, rouleur 2 % |
| arch_punch_1j | 90 | puncheur 66 %, complet 17 %, flahute 9 %, grimpeur 4 % |
| arch_punch_et | 360 | puncheur 54 %, complet 19 %, grimpeur 14 %, rouleur 6 % |
| arch_sommet_et | 720 | grimpeur 64 %, complet 34 %, puncheur 1 %, baroudeur 1 % |
| arch_vallonne_1j | 60 | complet 32 %, puncheur 25 %, flahute 18 %, rouleur 13 % |
| arch_vallonne_et | 780 | sprinteur 28 %, puncheur 22 %, complet 15 %, rouleur 14 % |
| maillot_grimpeur | 90 | grimpeur 52 %, complet 41 %, baroudeur 4 %, rouleur 1 % |
| maillot_points | 90 | sprinteur 56 %, puncheur 34 %, complet 3 %, rouleur 2 % |
