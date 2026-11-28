# Équilibre du jeu — bilan du 28 novembre 2026

Mesures faites avec les bancs du projet, après les corrections du moteur de fin novembre (écarts en temps,
poursuites, échappées, staff créé dès le départ).

## Difficulté : passif, adjoint, expert (tests/expert.js, 4 parties de 8 saisons)

Classement UCI par équipes de mon équipe (18 équipes), saison par saison :

| Partie | Joueur passif | Tout délégué à l'adjoint | Joueur expert automatisé |
|---|---|---|---|
| graine 41 | 15 14 12 11 10 13 12 13 | 11 13 11 17 15 13 12 13 | 13 9 10 7 8 6 4 **3** |
| graine 57 | 13 12 18 13 12 15 15 16 | 14 13 14 17 18 16 17 10 | 12 13 12 17 14 13 13 13 |
| graine 73 | 14 14 14 18 8 10 10 9 | 14 12 14 12 14 12 7 16 | 13 12 7 7 9 15 14 12 |
| graine 89 | 6 9 9 9 7 10 15 9 | 8 10 9 7 10 5 4 **3** | 7 7 4 5 4 5 3 **2** |
| **rang moyen** | **12,0** | **11,9** | **9,2** |

- **L'habileté paie, sans rendre le jeu trivial.** L'expert gagne en moyenne trois places sur le passif, et finit
  sur le podium UCI dans deux parties sur quatre au bout de huit saisons ; jamais premier. Dans les deux autres,
  il stagne : la qualité de l'effectif de départ et la chance comptent encore beaucoup.
- **Le départ pèse lourd.** Avec la graine 89, les trois façons de jouer finissent bien placées ; avec la 57,
  aucune.
- **Déléguer ne fait pas mieux que ne rien faire** dans ce banc (11,9 contre 12,0). À nuancer : le banc fait
  lui-même le recrutement d'intersaison pour l'adjoint (12 coureurs visés, comme le passif). Le banc d'économie,
  où l'adjoint gère aussi le recrutement, montre une gestion saine (confiance du sponsor de 51-54 à 59-100 en
  trois saisons).
- **Licenciements fréquents** : 20 saisons sur 96 finies avec une confiance du sponsor à 15 ou moins, surtout chez
  le joueur passif (objectifs manqués, environ −6 par objectif) et chez l'expert du banc, qui dépense dès qu'il
  le peut (staff, stages, 16 coureurs) et passe jusqu'à 28 semaines dans le rouge : −1 de confiance toutes les
  deux semaines, soit −14 sur la saison, même avec tous les objectifs remplis.

## Deuxième mesure, après correction du banc et prévision de trésorerie

Le banc faisait lui-même le recrutement de l'adjoint, et l'expert dépensait sans compter. Désormais l'adjoint gère
vraiment tout (prolongations, recrutement, académie, courses), et l'expert consulte la prévision de trésorerie et
garde une réserve de 300 k€ au point bas de la saison.

| Partie | Joueur passif | Tout délégué à l'adjoint | Joueur expert |
|---|---|---|---|
| graine 41 | 12 13 11 12 11 11 10 13 | 12 15 12 12 12 11 12 10 | 10 9 7 7 4 4 **1** 5 |
| graine 57 | 15 15 15 13 13 12 15 12 | 12 13 16 10 11 7 7 **4** | 15 13 16 12 15 15 15 14 |
| graine 73 | 16 12 17 18 17 12 17 14 | 16 17 16 17 16 9 9 11 | 17 12 18 8 9 10 8 5 |
| graine 89 | 8 7 9 10 8 11 9 12 | 10 12 10 8 9 8 5 7 | 8 7 8 7 4 4 5 **2** |
| **rang moyen** | **12,5** | **11,1** | **9,2** |
| saisons finies sous 15 de confiance | 5 sur 32 | 0 sur 32 | 2 sur 32 |
| saisons finies dans le rouge | 0 | 0 | 0 |

- La hiérarchie est celle qu'on attend : ne rien faire < déléguer < bien gérer soi-même. Déléguer à l'adjoint
  rapporte une place et demie et protège du licenciement ; bien gérer en rapporte trois et, dans trois parties
  sur quatre, mène dans les cinq premiers, une fois au premier rang UCI.
- L'expert prudent n'est plus jamais dans le rouge ; ses deux saisons à faible confiance viennent d'objectifs
  manqués (graine 57, un départ difficile où aucune façon de jouer ne perce).

## Chaque choix compte-t-il ? (tests/impact.js, 30 essais appariés)

Toutes les caractéristiques changent le résultat sur leur terrain, dans le bon sens (montagne, collines,
sprint, chrono, pavés, plat, endurance, descente, placement, récupération, baroud). Les plus faibles : descente
(mieux dans 52 % des paires) et placement (51 %).

Choix du joueur : reconnaissance des pavés, ravitaillement renforcé, équipiers au service du leader,
entraînement ciblé, niveau des entraîneurs : tous efficaces. **« Garder au chaud » ne l'était presque pas**
(+3 points d'énergie) : le coureur suivait le groupe dans chaque côte. Corrigé : il laisse filer dès que ça monte
fort et grimpe à son rythme, et profite mieux de l'abri (+8 points).

## Économie (tests/economy.js, 4 graines, 3 saisons, tout délégué)

Budget positif chaque saison, aucun licenciement, confiance en hausse : la première saison ne se joue pas sur la
loterie de l'effectif de départ.

## Défaut trouvé en chemin

Un changement d'équipe (offre acceptée ou licenciement) recréait les contrats d'équipementiers pour deux
catégories sur cinq : la partie plantait la semaine suivante. Corrigé, avec un test.

## Prévision de trésorerie (ajoutée)

cashForecast (19-economy.js) projette le budget semaine par semaine jusqu'à la fin de la saison (versements
réguliers et frais des courses à venir, sans primes ni transferts) : sur une saison réelle, elle tombe à environ 90 k€ près sur 2 M€ de mouvements,
un peu prudente. La direction prévient six semaines avant le passage dans le rouge ; l'écran des finances montre
le point bas et la semaine où il serait atteint.

## Départ équitable (ajouté)

Sur 80 graines au niveau « moyen », l'équipe de départ du joueur se classait du 6e au 16e rang prévisionnel, et
deux traits expliquaient l'essentiel du résultat des premières saisons (16 parties passives de 3 saisons) : le rang
du meilleur coureur de l'équipe dans le peloton (corrélation 0,66) et le rang prévisionnel (0,60). Désormais, à la
création, l'effectif du joueur est retiré jusqu'à ce qu'il tombe dans la fourchette de son niveau (START_BANDS,
03-world.js : rang prévu 14-17, 10-13 ou 5-8 et meilleur coureur parmi les 60, 40 ou 25 premiers du peloton). Les
équipes de l'ordinateur ne changent pas.

| 16 parties passives, 3 saisons | rang moyen | écart type | plus facile → plus difficile |
|---|---|---|---|
| avant | 12,3 | 1,25 | 10,7 → 15,0 |
| après | 11,6 | 0,90 | 10,0 → 13,0 |

## Pistes
- Départ : l'écart entre les effectifs de départ reste grand ; à surveiller si des joueurs trouvent leur
  partie jouée d'avance.
