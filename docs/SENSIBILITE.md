# Sensibilité du moteur

Fichier généré par `node tools/autocalib.js --sens` (ne pas modifier à la main). Chaque réglage est poussé de
−15 % puis +15 % sur 8 saisons (mêmes graines) ; l'effet est la variation de la mesure, en largeurs de sa
fourchette réelle (1 = toute la fourchette). Seuls les effets nettement au-dessus du bruit sont notés. C'est la carte
des leviers : quel réglage bouger pour ramener une mesure dans le réel.

| Réglage | Valeur | Essais | Effets (mesure : variation) |
|---|---|---|---|
| `R.sprintNoise` | 2.40 | 2.04 / 2.76 | — |
| `R.breakTry` | 0.100 | 0.085 / 0.115 | — |
| `R.flatChaseK` | 0.750 | 0.637 / 0.862 | kom_vainqueur_top10_gc : -0.83 |
| `R.favChaseK` | 1.60 | 1.36 / 1.84 | — |
| `R.punchChaseK` | 1.90 | 1.61 / 2.18 | — |
| `R.hillyChaseK` | 1.60 | 1.36 / 1.84 | — |
| `R.hillyFavK` | 1.15 | 0.977 / 1.32 | — |
| `R.hillyControlK` | 1.90 | 1.61 / 2.18 | — |
| `R.mtnChaseK` | 0.600 | 0.510 / 0.690 | — |
| `R.summitChaseK` | 0.500 | 0.425 / 0.575 | — |
| `R.classicMarking` | 65 | 55 / 75 | echap_sommet : +0.61 · taille_echap_montagne_GT : -0.41 |
| `R.classicChaseMax` | 11 | 9.00 / 13 | — |
| `R.leaderFollow` | 0.800 | 0.680 / 0.920 | echap_punch : -0.53 |
| `R.climbFinK` | 0.006 | 0.005 / 0.007 | — |
| `R.foodDrain` | 1.60 | 1.36 / 1.84 | GT_fringales : +3.60 · echap_sommet : -0.70 · gc3_GT : +0.34 |
