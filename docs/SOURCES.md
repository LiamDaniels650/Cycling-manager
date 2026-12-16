# Sources des fourchettes de calibration

`tests/calibrate.js` compare 40 mesures de la simulation à des fourchettes réelles. Ce document dit d'où vient
chacune. Statut : **sourcée** (chiffre publié), **dérivée** (déduite d'une mesure sourcée), **à l'échelle du jeu**
(le jeu a 18 équipes et un calendrier resserré : pas de comparaison directe possible), **estimée** (ordre de
grandeur connu du milieu, sans chiffre publié retrouvé).

| Mesure | Fourchette | Statut | Source / raisonnement |
|---|---|---|---|
| GT_vitesse | 39–42,5 km/h | sourcée | Tour 2016-2025 : 39,6 à 42,8 km/h (BikeRadar, ProCyclingStats) ; Giro et Vuelta plus lents |
| GT_finishers_pct | 75–90 % | sourcée | Tour 2019-2024 : 135 à 155 arrivants pour 176 à 184 partants (77 à 88 %) |
| GT_abandons_etape | 0,8–2,1 | dérivée | mêmes éditions : 21 à 43 abandons en 21 étapes (corrigée en v4 : l'ancienne borne 0,4–1,6 contredisait la précédente) |
| echap_plat | 3–15 % | sourcée / élargie | Tour : 2 % des étapes plates gagnées par l'échappée (Frontier Economics) ; borne haute élargie pour les courses moins contrôlées |
| echap_vallonne | 35–55 % | sourcée | Tour, moyenne montagne : 43 % (Frontier Economics) |
| echap_montagne | 35–60 % | sourcée | Tour, haute montagne : 47 % (Frontier Economics) |
| echap_punch, echap_sommet | 20–45 %, 28–45 % | estimée | entre le plat et la montagne ; arrivées au sommet plus souvent pour les favoris |
| taille_echap_montagne_GT | 8–35 | sourcée (indirecte) | les échappées de 16 coureurs et plus réussissent dans 77 % des cas (Frontier Economics) : elles sont fréquentes en montagne |
| taille_echap_plat | 2–7 | estimée | échappées de 2 à 6 coureurs sur les étapes de sprint |
| watts_vainqueur_col | 5,8–6,9 W/kg | sourcée | estimations : 6,0-6,4 W/kg pour gagner une montée de 30-40 min, jusqu'à ≈7 pour Pogačar (Velo, Rouleur) |
| kom_vainqueur_top10_gc | 0,2–0,55 | sourcée | Grands Tours 2019-2025 : 5 maillots sur 21 gagnés par un coureur du top 10 (Tour 4, Giro 1, Vuelta 0) |
| gc2_GT, gc3_GT, gc10_GT | 0,5–8, 2–12, 10–30 min | sourcée (partielle) | Tour 2019-2024 : 2e à 1:11-7:29, 3e à 1:31-10:56 ; le 10e est plus loin sur le Tour récent (jusqu'à ≈30-45 min), plus près sur Giro et Vuelta |
| gc2/3/10_1sem | 0,1–1,5, 0,3–2,5, 2–7 min | estimée | courses d'une semaine (Paris-Nice, Dauphiné…) |
| v_* (vitesses par type d'étape) | voir le fichier | estimée | ordres de grandeur PCS ; contre-la-montre 48-54 km/h (étape 7 du Tour 2024 : plus de 52 km/h) |
| 10e_* (écart du 10e de l'étape) | voir le fichier | estimée | |
| jours_course_p90, jours_course_max | 60–90, 78–95 | sourcée (partielle) | ProCyclingStats : 85 à 89 jours pour les coureurs les plus chargés (2024, 2026). Corrigé : l'IA compte désormais la course à venir dans sa limite de jours (le plus chargé passait de ≈97 à ≈86 jours) |
| saison_victoires_n1 | 10–28 | à l'échelle du jeu | l'équipe dominante réelle gagne 50 à 80 courses (UAE 2024), mais sur un calendrier 3 à 4 fois plus long |
| hors_delais | 0–1 par étape | estimée | |
| solo_flandres_1j | 50–85 % | sourcée (palmarès) | classiques à monts : Tour des Flandres gagné seul 7 fois sur 10 (2016-2025, 12 s à 1 min d'avance), Strade Bianche ≈ 9/10, E3 ≈ 7/10, Omloop ≈ 5/10 |
| solo_ardennes_1j | 30–65 % | sourcée (palmarès) | Liège-Bastogne-Liège seul 6 fois sur 10 (2016-2025), Amstel ≈ 3/10 |
| solo_paves_1j | 15–50 % | sourcée (palmarès) | Paris-Roubaix seul 4 fois sur 9 (2016-2025, sans 2020), Gand-Wevelgem surtout au sprint |
| favori_flandres_1j, favori_paves_1j, favori_ardennes_1j | 60–95 %, 60–95 %, 50–90 % | sourcée (palmarès) | 2016-2025 : Tour des Flandres gagné par un favori 9 fois sur 10 (seul Bettiol 2019 en outsider), Paris-Roubaix 8 fois sur 9 (Hayman 2016, échappée matinale), Liège 8 fois sur 10 (Poels, Jungels en outsiders), Amstel ≈ 6/9. Le jeu désigne les 10 favoris avant la course, comme les journaux : d'après l'aptitude au final du parcours et la forme connue (sans la forme du jour, révélée en course). Mesure d'information : favjour_* (favoris désignés avec la forme du jour) |
| sprint_meilleur | 30–60 % | estimée | sprints massifs des Grands Tours 2023-2025 : le sprinteur dominant gagne 3 à 4 sprints sur 7 à 9 (Philipsen 2023, Girmay/Philipsen 2024, Milan/Merlier Giro 2024) |
| GT_abandons / arrivées | | | voir plus haut |
| GT_porteurs_maillot | 2–8 | sourcée (palmarès) | Tour 2019-2024 : 5 (2019), 5 (2020), 3 (2021), 4 (2022), 3 à 4 (2023-2024) porteurs du maillot jaune ; Giro et Vuelta en comptent souvent davantage (jusqu'à 6-7) |
| GT_equipes_etapes | 7–15 | sourcée (palmarès), à l'échelle du jeu | Tour 2019-2024 : 10 à 14 équipes différentes gagnent au moins une étape (sur 22 équipes ; le jeu en aligne 18) |
| ecart_max_echap_plat_min | 1,5–7 min | estimée | étapes de plaine des Grands Tours : l'échappée matinale plafonne le plus souvent entre 3 et 5 min, le peloton la tenant « en laisse » |
| reprise_echap_plat_km | 2–20 km | estimée | reprise de l'échappée sur les étapes de sprint : le plus souvent entre 5 et 15 km de l'arrivée |
| age_top20_saison | 25,5–29,5 ans | estimée (classements) | âge médian des 20 premiers du classement UCI individuel 2019-2025 : environ 26 à 28 ans (pic de carrière des coureurs complets) ; le jeu prend les 20 coureurs qui ont marqué le plus de points dans la saison |
| GT_sprinteur_montagne_min | 12–45 min | estimée | retard du gruppetto (où roulent les sprinteurs) sur les étapes de haute montagne des Grands Tours : le plus souvent 15 à 40 min, dans les délais |
| GT_effondrement_part | (information) | — | part des Grands Tours où un des 5 premiers du général aux deux tiers de la course finit hors du top 10 (abandon compris) : Tour 2019 (Pinot) et 2020 (Bernal) en sont des exemples ; trop peu de cas sourcés pour une fourchette |

Sources principales : Frontier Economics, *The Tour de France: breaking down the breakaway* ; BikeRadar et
Domestique (vitesses moyennes du Tour) ; Velo, Rouleur, FasCat (estimations de puissance) ; ProCyclingStats
(classements, jours de course).
