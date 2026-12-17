# Directeur Sportif — code source

Jeu de gestion d'équipe cycliste joué dans le navigateur, en un seul fichier HTML hors ligne.

## Dans ce dépôt

- `index.html` : le jeu prêt à jouer (ouvrir dans un navigateur).
- Construire depuis les sources : `npm install`, puis `npm run build` (ou `./dev.sh build`). Le jeu (interface
  React) sort dans `dist/index.html` (et `dist/react.html`) ; le moteur seul, utilisé par les tests Node, dans
  `dist/engine.js`. Copier `dist/index.html` en `index.html` pour publier.
- Vérifications : `./dev.sh check` (lint, types, empreinte de la simulation), `./dev.sh test` (tout, interface
  comprise), `./dev.sh calib 60` (réalisme, 2 × 60 saisons), `node tests/career.js`, `python3 tests/play_react.py`.
  L'intégration continue GitHub (`.github/workflows/verifications.yml`) lance check, tests fonctionnels et
  non-régression à chaque push.

Le moteur est assemblé par `build.py` (tests) ; le jeu par `tools/build_react.mjs` (moteur + couche d'application
de `src/ui` + application React de `src/react`). Il n'y a plus qu'une interface : React. `src/ui` n'est plus une
interface : c'est la couche qui relie l'écran au moteur (sauvegardes, Web Worker, boucle de la course en direct,
actions du joueur) ; React s'en sert partout, elle ne se supprime pas.

Règles d'architecture, vérifiées par des tests :
- l'affichage ne touche jamais au hasard de la partie (garde dans App.jsx, qui rétablit la série et signale l'écran
  fautif ; tests/ui_rng_react.py parcourt tous les écrans) ;
- le Web Worker ne reçoit que l'état S, la série aléatoire et le compteur d'identifiants ; ce qui se déduit de l'état
  est recalculé par stateRestored() (98-worker.js) au chargement, dans le Worker et au retour ; tests/worker_roundtrip.js
  compare un calcul fait dans un contexte vierge à un calcul fait sur place, état et données dérivées compris ;
- toute sauvegarde passe par saveText() (01-core.js) ;
- le moteur ne touche ni à l'interface ni à la page (window, document, UI, render…), et n'accumule pas de code mort :
  tools/deps.js --check, à chaque envoi ;
- un module du moteur (src/engine/modules) ne dépend du moteur classique qu'à l'appel, jamais à son chargement ;
- le calibrage et le détecteur d'anomalies tournent chaque semaine dans GitHub Actions (workflow « Calibrage »,
  lançable à la main) : échec si une mesure sort du réel ou si une règle du détecteur dépasse nettement son seuil.

## Organisation

```
src/
  engine/                 moteur (exécutable aussi dans Node pour les tests)
                          socle classique (scripts partagés : paramètres, hasard, état S, identifiants)
    01-util.js            hasard reproductible (graine), formats de temps/argent
    03-world.js           génération des coureurs et des équipes, nouvelle partie
    10-time-trials.js     contre-la-montre individuels et par équipes
    24-worlds.js          Championnats du monde par sélections nationales (maillot arc-en-ciel) ; légendes (score de palmarès)
    55-directors.js       directeurs adverses : caractère, mémoire, objectifs, offres, presse, carrousel
    modules/              tout le reste : modules ES (exports explicites, fonctions internes privées, imports de ce
                          qui sert au chargement ; dépendances à l'appel listées en tête), regroupés par esbuild
                          après le socle (tools/bundle_modules.mjs, conversion : tools/modularize.js)
      02-data.js            données de référence : caractéristiques, nations, archétypes, ordres, barèmes
      04-calendar.js        calendrier, profils d'étapes, météo, vent
      05-physics.js         capacité d'un coureur, vitesse, aspiration
      06-race-setup.js      sélection, consignes et plans de course des équipes IA
      07-tactics.js         obéissance, radio, ordres conditionnels, DS auto, attaques, poursuites, bordures
      08-stage-sim.js       simulation d'une étape en ligne, pas de 30 s (simTick et ses étapes)
      09-stage-finish.js    sommets des côtes, arrivées, classement de l'étape, watts et records de puissance
      11-results.js         résultats, classements, palmarès, primes
      12-season.js          semaine, finances, staff, sponsor, fin de saison
      13-people.js          brouillard d'information, académie, marché, relations entre coureurs
      14-press.js           presse, interviews, notoriété de l'équipe, popularité des coureurs
      15-equipment.js       équipementiers : marques, effets en course, contrats et offres
      16-career.js          carrière du DS : réputation, offres d'emploi, changement d'équipe, licenciement
      17-commentary.js      commentateur, moments forts, réponses radio selon le caractère (sans toucher au hasard de la course)
      18-assistant.js       adjoint : décisions automatiques de gestion (boutons « Auto » et délégation hebdomadaire)
      19-economy.js         difficulté, contrat du sponsor (renégocié tous les 2-3 ans), revalorisations salariales
      20-ai-season.js       stratégie de saison des équipes IA : objectif (général, sprints, classiques), Grand Tour visé, style
      21-planner.js         planificateur de saison (programme de courses par coureur, jours de course, planification auto)
      22-goals.js           objectifs personnels des coureurs (suivi pendant la saison, effet sur le moral)
      23-gear.js            matériel du jour (roues, pneus) selon le profil et la météo ; reconnaissances de parcours
      25-titles.js          titres de champion national, bilan individuel de fin de saison
      26-mercato.js         journal du mercato (transferts, signatures, départs, retraites) et rumeurs de presse
      27-raceplus.js        course : plan d'alimentation, barres en poche, alliances de poursuite, résumé d'étape
      28-image.js           image de l'équipe (identité construite par les résultats) et ses effets
      29-ai-economy.js      économie des équipes IA (budget selon le standing, masse salariale, standing qui évolue)
      52-commentary.js      le résumé du commentateur à la fin de chaque étape (lecture seule des relevés d'étape)
      53-replay.js          rejeux des arrivées (reconstitution des solitaires, podiums conservés pour le film)
      54-moments.js         moments décisifs au détail (sommets, descentes, pavés), consignes, bordures
      56-prep.js            préparation : stages, tests d'effort, entraîneur en chef, statistiques de forme
      57-academy-plus.js    académie : centre de formation, prospection ciblée, journée de détection, anciens
      58-equipment-plus.js  équipement : roues, pneus, nutrition, secondes, mécaniciens, soufflerie, adaptation
      59-legacy.js          héritage du directeur (dynastie, panthéon, distinctions) ; événements de la vue du ciel
      60-locker.js          vestiaire : caractères, capitaine, ambitions ciblées, promesses, parrainage, réunions
      61-negotiation.js     négociations : agents, coureurs courtisés, clauses, contre-propositions
      62-physio.js          préparation physique : périodisation, laboratoire, santé typée, déplacements, chaleur
      63-racereal.js        course plus vraie : délais et gruppetto, radio-course, abandons tactiques
      64-metier.js          métier : visibilité TV et sponsor, Jeux olympiques, motivation à domicile
      65-reglement.js       règlement : calendrier des transferts, néo-pros, salaire minimum, antidopage
      66-monde.js           monde qui évolue : courses, sponsors, faillites, réformes de l'UCI
      67-staff.js           staff en personnages : postes, compétences, caractères, débauchage, adjoint
      68-reserve.js         équipe de développement (réserve) : places, âge limite, espoirs avec les pros
      69-notes.js           notes des coureurs après chaque étape et sur la course (attendu contre obtenu)
      70-scouting.js        réseau de recrutement : missions (zone, profil, âge, salaire), rapports, recommandations
      71-facilities.js      installations : centre de performance, service médical, logistique, soufflerie, analyse
      72-board.js           direction du club : président, projet sur trois saisons, confiance, réunions et demandes
      73-mental.js          caractère caché : grands rendez-vous et professionnalisme, découverts peu à peu
      74-news.js            monde du vélo : fil d'actualité, rivalité de la saison, classement des directeurs
      75-identity.js        identité des équipes de l'ordinateur : projet, super-équipe, recrutement ciblé
      76-ttpacing.js        contre-la-montre : allures, limite du jour, réserve et défaillances, intermédiaires
      77-fresh.js           fraîcheur mentale sur la saison, coupure
      78-tactics-review.js  bilan tactique d'une étape et d'une course par étapes
      98-worker.js          Web Worker : état dérivé recalculé à chaque reprise (stateRestored), traitement des demandes
      99-migration.js       mise à niveau des anciennes sauvegardes (champ S.v) — toujours en dernier
      journal.js          journal de partie ; actions du joueur en course (liveAct), notées pour rejouer l'étape
      reflexes.js         réflexes de l'équipe : plan de course conditionnel réglé au briefing, appliqué en course
  ui/                     couche d'application (entre l'écran React et le moteur)
    01-core.js            sauvegardes (saveText, IndexedDB, copies), navigation, modales
    02-team.js            actions sur l'effectif, la fiche coureur, la négociation, l'académie
    03-calendar.js        calendrier, sélection, simulation des courses dans le Web Worker (repli sur la page)
    04-race.js            briefing et départ d'étape
    04b-live.js           boucle de la course en direct (vitesse, ralentis, moments décisifs), radio
    05-office.js          marché, gestion, messages, options, export de la sauvegarde
    06-help.js            premiers pas (bulles d'aide par écran) et guide du directeur sportif
    07-home.js            accueil : choses à traiter, rivaux, navigation
    09-errors.js          erreurs JavaScript notées (journal, signalement), bandeau ; écran de secours : ErrorBoundary.jsx
  react/                  l'interface (React, Tailwind)
tests/
  season_report.js        une saison complète simulée, résultats course par course
  multi_seasons.js        plusieurs saisons : stabilité, finances, progression des jeunes
  regress.sh              non-régression à graine fixe (résultats identiques attendus)
  features.js             tests fonctionnels : matériel, presse, carrière du DS
  ui_smoke_react.py       interface dans Chrome sans écran (aucune erreur JS tolérée)
  ui_auto_react.py        chaque bouton « Auto » cliqué pour de vrai, appel radio, DS automatique
  ui_worker.py            simulation d'une course dans un Web Worker (même résultat qu'en direct)
  ui_rng_react.py         l'affichage ne touche pas au hasard (tous les écrans, en saison, en course, en carrière)
  ui_errors.py            une erreur de la page et un écran qui plante : notés, signalables, écran de secours
  long_career.js          15 saisons d'affilée : temps par saison, taille de la sauvegarde, rechargement identique
  ui_clicks.py            navigation par de vrais clics seulement : chaque clic doit changer l'écran
  ui_visual.py            écrans comparés à leurs images de référence (tests/visual ; --update après un changement voulu)
  ui_3d.py                vue 3D de la course : image dessinée, hasard intact, aucune erreur, retour à la 2D
  properties.js           tests de propriétés (fast-check) : ordres au hasard, rejeu exact, sauvegarde rechargée
  ui_replay.py            une étape jouée avec des ordres, signalée puis rejouée hors du jeu : course identique
  worker_roundtrip.js     Web Worker : un calcul dans un contexte vierge donne exactement le même état qu'en direct
  anomalies.js            détecteur d'anomalies de course (./dev.sh anomalies)
  finals.js               ordres de final : bancs d'essai du sprint et de la côte (chaque ordre garde son sens)
  calibrate.js            comparaison avec le cyclisme réel (vitesses, écarts, échappées, profils de vainqueurs)
  baseline/calibrage.txt  dernière mesure de calibration de référence
  fixtures/               anciennes sauvegardes pour tester la migration
  out/                    captures d'écran produites par ui_smoke_react.py
dist/                     fichiers produits (ne pas éditer)
```

Les fichiers sont concaténés dans l'ordre alphabétique : tout est global, les dépendances
entre modules passent par des fonctions (déclarées avant d'être appelées à l'exécution).

## Style

Le code est formaté avec Prettier (`.prettierrc`, lignes de 120 caractères) :
`prettier --write "src/**/*.js" "tests/*.js"`. Chaque fonction non évidente du moteur porte
un commentaire d'une ligne qui dit ce qu'elle fait.

## Commandes

```
./dev.sh build                       # produit dist/index.html (jeu) et dist/engine.js (tests)
tests/regress.sh                     # vérifie qu'un nettoyage n'a rien changé
tests/regress.sh update              # après un changement voulu de comportement
node tests/season_report.js 7        # une saison, graine 7 (L=1 pour le journal, AUTO=1 pour le DS auto)
node tests/multi_seasons.js 11 5     # 5 saisons, graine 11
python3 tests/ui_smoke_react.py      # test complet de l'interface
node tests/features.js               # matériel, presse, carrière (changement d'équipe, licenciement)
node tests/calibrate.js 6 100        # réalisme sur 6 saisons, comparé aux fourchettes réelles (✔/✖)
./dev.sh calib 60                    # référence : deux séries de 60 saisons (graines 200 et 300), tous les cœurs
./dev.sh rapide                      # vérification rapide : deux séries de 20 saisons (≈ 5 min)
node tools/replay.js signalement.json # rejoue l'étape d'un signalement du joueur (--pas km, --tout, --apres km)
```

## Points clés du modèle

- La course est simulée par groupes (échappée, peloton, contres, lâchés). Le rythme d'un groupe
  vient de ceux qui roulent ; chaque coureur a une réserve de fond, une réserve d'explosivité (jus)
  et une jauge d'alimentation ; un coureur au-delà de ses capacités est lâché.
- Les consignes passent toujours par un test d'obéissance (discipline, moral, ambition, caractère,
  relations avec le leader, situation de course).
- Les sauvegardes ne doivent jamais casser : toute nouvelle donnée a une valeur par défaut dans
  `99-migration.js`.
- Le « peloton » (sim.pel) est le groupe principal contenant le plus de favoris, pas forcément le
  plus gros (le gruppetto peut l'être).
- Règle des 3 km sur les arrivées plates des courses par étapes ; abri de la caravane pour les
  petits groupes juste derrière le peloton sur le plat.
- Watts : chaque montée de plus de 1,5 km est chronométrée par coureur ; la puissance est calculée
  physiquement (gravité, roulement, air) à partir du temps, de la pente et du poids (r.kg).
- Effort : modèle « puissance critique ». Chaque coureur a une réserve anaérobie W' (kJ) qui se vide
  au-dessus de son seuil et se recharge en dessous (récupération de Skiba) ; la jauge « jus » = W'bal / W'.
- Dernière montée (arrivée au sommet, ou dernier col à moins de 40 km) : chaque lâché forme son propre
  groupe et monte à son rythme maximal ; le groupe des favoris s'égrène coureur par coureur.
- Sprints : trains de poissons-pilotes (compte à 3 km, « train perdu »), saut de roue, coureurs enfermés,
  vent de face ou de dos à l'arrivée.
- Altitude : -7 % de capacité par 1 000 m au-dessus de 1 500 m (moitié moins si acclimaté) ; froid en haute
  montagne ; jours sans plus fréquents avec la fatigue ; virus qui circule dans une équipe.
- Classement par équipes (3 meilleurs temps par étape), bonifications 10-6-4 s, délais par type d'étape.
- IA : pic de forme et stage en altitude des leaders avant leur Grand Tour ; mercato entre équipes IA.
- Carrières : âges de pic par profil (PEAK_AGE), déclin plus rapide du sprint, révélations tardives.
- Terrain : routes étroites (il faut être placé), vent qui tourne en cours d'étape.
- Le commentateur et l'interface n'utilisent jamais le hasard de la course : ils ne changent aucun résultat.
- Peloton : 18 équipes ; 36 courses, certaines la même semaine ; les équipes IA choisissent leur programme.
- Économie : trois niveaux de difficulté ; le sponsor principal se renégocie et peut partir ; les coureurs
  qui progressent demandent une augmentation ; frais par jour de course.
- Sauvegarde : les coureurs retraités sans victoire sont oubliés après un an (pruneWorld) ; si le stockage
  du navigateur est plein, élagage d'urgence puis alerte.
- Interface : sur écran étroit, les listes de coureurs s'affichent en cartes (bouton pour le tableau complet).
- Peloton : 18 équipes ; 37 courses (dont les Mondiaux en semaine 36), certaines la même semaine.
- Mondiaux : les 14 meilleures nations alignent 6 coureurs choisis selon le parcours et la forme ; les équipes
  de marque sont mises de côté le temps de la course puis restaurées (runWorlds). Le joueur est spectateur.
- Matériel : roues hautes (+ plat/chrono, − montée, chutes par grand vent), basses (+ montée), pneus larges
  (+ pavés, − crevaisons, chutes sous la pluie). Les équipes IA prennent le choix « de bon sens » (autoGear).
- Reconnaissance : coût selon le nombre d'étapes, +3 de fatigue ; pièges et chutes en descente moins fréquents.
- Optimisations : simulation des courses sans le joueur étape par étape (l'écran reste réactif) ; sauvegarde
  compressée (gzip) dans IndexedDB ; calibrage réparti sur plusieurs processus ; vérification des types
  (tests/typecheck.sh).
- Mondiaux : le DS peut demander un rôle (leader, carte libre, équipier) pour ses coureurs sélectionnés ;
  le rôle de leader n'est accordé qu'aux deux meilleurs de leur sélection.
- Championnat national : le mieux classé de chaque nation devient champion de son pays pour un an (🏅).
- Performance du moteur : tous les coureurs et tous les groupes ont la même forme d'objet (champs déclarés à la
  création), tables de poursuite à clés numériques, équipiers protecteurs comptés une fois par groupe. Simulation
  2,1 fois plus rapide, résultats identiques à l'octet (tests/regress.sh, empreinte md5 de l'état).
- Vérifications : tests/lint.sh (ESLint sur le jeu assemblé), tests/typecheck.sh, tests/features.js,
  tests/regress.sh, tests/calibrate.js, tests/ui_smoke.py.
- Équipementiers : chaque offre se négocie une fois — plus d'argent (risque de refus ou de retrait de l'offre),
  prototypes (moins d'argent, matériel plus aéro et plus léger mais plus fragile, réservé au joueur) ou prime à
  la victoire (moins de fixe, bonus par succès versé en fin de saison).
- Mercato : tous les mouvements de coureurs sont journalisés (S.merc). Les rumeurs de presse sont tirées par un
  hachage (saison, semaine) et ne consomment jamais le hasard de la partie : elles ne changent aucun résultat.
- Rumeurs fiables : une rumeur marque le coureur (r.rumor). En fin de contrat, un coureur IA visé rejoint
  l'équipe citée dans 60 % des cas ; un coureur du joueur visé a 2,5 fois plus de chances de signer un
  pré-contrat, et c'est l'équipe citée qui le fait signer.
- Rivaux : points UCI de chaque équipe relevés chaque semaine (S.uciTrack, saison précédente dans S.uciPrev).
- Interface : l'accueil réunit la prochaine échéance, les choses à traiter, la situation et les rivaux. Sur
  téléphone, barre de navigation en bas et menu ☰ ; calendrier en liste, courses passées repliées.
- Outils communs : teamById(id) et uciRanking() (moteur) remplacent les recherches et tris répétés.
- Course : plan d'alimentation par étape (normal / renforcé, 3 k€), deux barres en poche par coureur, alerte faim ;
  alliances de poursuite (propositions des IA au joueur, demandes du joueur, relations S.teamRel) ; résumé
  d'étape copiable. Les équipes IA courent exactement comme avant.
- Image de l'équipe (S.image) : six axes nourris par les résultats, estompés chaque hiver ; effets sur les
  demandes salariales et l'acceptation des coureurs du même profil, et sur la renégociation du sponsor.
- Réalisme (audit) : sprint plus ouvert (aléa accru, écarts resserrés au sommet : sprintPeak) ; fatigue
  chronique au-delà de 75 jours de course ; la sélection proposée au joueur suit la même rotation que les IA ;
  gestion de l'effort identique pour coureurs du joueur et de l'IA ; les IA disputent 96 % des courses de
  catégorie 1 ; l'adjoint ne signe plus de salaires que les recettes ne couvrent pas (payrollRoom).
- Vérifications : tests/audit.js (cohérence sur plusieurs saisons, adjoint aux commandes) et tests/ui_auto.py
  (chaque bouton « auto » cliqué pour de vrai, DS automatique en course).
- Équilibrage (v2.1) :
  - Bug majeur corrigé : à égalité de temps, le classement d'une course d'un jour suivait le numéro interne des
    coureurs (ceux du joueur, créés en premier, raflaient les places d'honneur). Départage UCI : somme des places.
  - Effectifs réels : 24 à 28 coureurs par équipe IA, 22 pour le joueur (16 minimum, 30 maximum) ; rotation à
    environ la moitié du calendrier (jours de course : 80 pour le 90e centile, 98 au maximum).
  - Classement UCI par équipes sur les 20 meilleurs coureurs de l'effectif actuel (uciRefresh).
  - Économie IA : budget salarial selon le standing ; le standing suit le classement (80/20 par saison) ;
    signatures, prolongations, transferts et rumeurs limités par les moyens ; dégraissage des équipes trop chères.
  - Charge récente (r.load) : un bloc de courses enchaînées se récupère jusqu'à 35 % moins vite.
  - Climat : régimes météo hebdomadaires persistants (anticyclone, variable, perturbé) selon la période.
  - Économie du joueur recalée sur les nouveaux effectifs (sponsor 52, frais de course 4,5 k€ par jour).
- Interface repensée :
  - Cinq espaces au lieu de onze rubriques : Aujourd'hui (à faire, messages, presse, histoires), Courses
    (calendrier, course en cours), Effectif (coureurs, préparation, vestiaire, académie), Marché, Club (sponsor,
    finances, staff, matériel, carrière) ; menu secondaire Archives et Options. Rail de navigation sur grand écran,
    cinq onglets sur téléphone, sous-onglets soulignés dans chaque espace.
  - Langage visuel : gris d'asphalte et couleurs des maillots (jaune : action principale et sélection ; vert : bon
    état ; rouge : alerte ; rose : vos coureurs), typographie Barlow (étroite pour les titres et les chiffres),
    panneaux sans bordure, une seule famille d'icônes (plus d'émojis dans les titres et les boutons ; ils restent
    dans la radio et les commentaires). Les couleurs sont définies une fois, dans tools/build_react.mjs (THEME).
  - Aujourd'hui : la prochaine course avec le profil de ses étapes et l'action principale, toutes les décisions en
    attente dans une seule liste, la situation, les rivaux et les nouvelles dans une colonne à droite.
  - Courses : le fil de chaque course (sélection, briefing, direct, bilan) ; en direct, un bandeau fixe donne les
    kilomètres restants, la situation en tête avec l'écart de la radio-course, la vitesse et la pente.
  - Tableaux des coureurs aérés ; contenu sur toute la largeur du grand écran.
  - Briefing en deux colonnes (parcours et consignes ; matériel et départ), action « Départ » en haut ; fiche d'un
    coureur ou d'une équipe en panneau latéral sur grand écran ; mode carrière avec le même rail de navigation.
- Règlement (fichier 65-reglement.js) : pré-contrats pour la saison suivante à partir du 1er août (semaine 31),
  pour vous comme pour l'ordinateur ; néo-pros deux ans minimum ; salaire minimum UCI (30 k€ WorldTour, 25 k€
  ProTeam, 15 % de moins pour un néo-pro). Antidopage côté règlement, sans triche possible : localisation et
  contrôles manqués (trois en douze mois : six mois de suspension), contaminations (suspension provisoire, puis
  relaxe ou trois mois), contrôles inopinés ; cellule antidopage (30 k€ par saison) ; Effectif › Préparation.
- Monde qui évolue (fichier 66-monde.js) : en fin de saison, une petite course peut disparaître et une nouvelle naître
  la même semaine, une course monter en WorldTour pendant qu'une autre redescend, une équipe changer de sponsor ou
  faire faillite (une nouvelle structure reprend sa place) ; l'UCI annonce ses réformes un an à l'avance (taille des
  effectifs, licences WorldTour, salaire minimum). Grands tours, monuments, championnats et Jeux ne changent jamais.
  Archives › Le monde.
- Staff en personnages (Gestion › Staff, fichier 67-staff.js) : chaque poste (entraîneurs, médecins et kinés,
  recruteurs, chef mécanicien, directeur adjoint) est tenu par une personne dont la compétence fixe le niveau ;
  caractère (pédagogue, ambitieux, fidèle, rigoureux, passionné), âge, progression, retraite ; débauchage des
  meilleurs par les autres équipes (les retenir avec une prime ou recruter) ; candidats renouvelés toutes les quatre
  semaines ; l'adjoint fait mieux appliquer ses consignes dans les courses qu'on lui confie.
- Équipe de développement (Effectif › Académie, fichier 68-reserve.js) : 150 k€ puis 60 k€ par saison ; quatre places
  de plus à l'académie, espoirs gardés jusqu'à 23 ans, deux espoirs avec les pros sur les courses de deuxième catégorie
  toute la saison, progression +10 %.
- Confort de jeu : sauvegardes nommées (jusqu'à huit par mode), raccourcis clavier (1 à 5 pour les espaces, Entrée pour
  avancer, en course Espace pour la pause, 1 à 5 pour la vitesse, F pour la fin, Échap pour fermer), taille du texte et
  contraste renforcé (Options › Affichage), libellés pour lecteur d'écran, animations coupées si le système le
  demande ; polices intégrées (assets/fonts, licence SIL OFL) : la typographie tient hors connexion.
- L'espace Club reprend le nom « Gestion », avec un onglet Adjoint (tout déléguer, domaine par domaine) ; raccourci
  « Tout déléguer » sur Aujourd'hui.
- Notes des coureurs (fichier 69-notes.js) : après chaque étape, une note sur 10 par coureur (6 : conforme) avec une
  phrase. Pour qui joue sa carte, place obtenue contre place attendue (terrain, forme, fatigue) ; pour un équipier,
  travail fourni et résultat de son leader ou de son sprinteur. Moyenne sur toute la course dans le bilan final et
  dans le rapport des courses confiées à l'adjoint.
- Vue du ciel : bandeau qui dit ce qu'on regarde (groupe, écart, qui roule, vos coureurs, favoris, terrain, dernier
  incident), mini-carte de l'étape avec tous les groupes (un clic y envoie la caméra), coureurs qui roulent cerclés
  de blanc, légende, image plus grande sur grand écran.
- v5.1 — final immersif et économie de départ :
  - Sprint rejoué : les 450 derniers mètres animés coureur par coureur (lancements, enfermements, prises de tête),
    commentés en direct, puis photo-finish avec les écarts en boyaux et longueurs. « Revoir » et « Passer ».
  - Arrivées en solitaire et en côte rejouées aussi (dernier kilomètre) : l'échappé et l'écart de ses poursuivants,
    l'attaque décisive et ceux qui lâchent prise dans une arrivée en bosse, commentaire adapté à l'écart.
  - Ordres de sprint en direct dans les 4 derniers km : lancer long, attendre, ou prendre la roue d'un rival.
  - Ordres de final en côte (3 derniers km, pour un coureur qui joue la gagne) : attaquer maintenant, attendre la
    fin (paie pour un puncheur explosif, coûte à un pur grimpeur) ou suivre le meilleur grimpeur adverse (marquage :
    gros gain s'il est à portée, explosion s'il est trop fort). Sans ordre, la course ne change pas.
  - Bouton 🤖 Auto pour ces ordres de final : l'adjoint choisit et explique à la radio (sprint : mal placé, dans la
    roue du plus rapide, sinon lancer long ; côte : attendre si explosif, roue du meilleur grimpeur s'il est proche,
    son rythme s'il est un peu plus fort, rien forcer s'il est bien plus fort). Réglé sur des arrivées rejouées :
    +3,3 places en moyenne au sprint, +2,8 en côte, sans perte notable.
  - Sprint recalé : un sprinteur à bout de pointe tombe sous la vitesse du groupe (partir trop tôt se paie), la
    pointe dépend davantage de l'endurance, le vent agit dans le bon sens (face : attendre ; dos : lancer long),
    un coureur collé à un lanceur suit son accélération dans l'aspiration. Lancer long (≈ 280 m) sert l'endurant ou
    le vent de dos, attendre (≈ 170 m) le vent de face ou le finisseur explosif ; aucun ordre ne domine.
  - Écran de course allégé : un seul message à la fois au-dessus des commandes (décision, message, moment fort),
    plus court et fermé d'un toucher ; moments forts des autres équipes espacés ; négociation dans l'échappée et
    pacte dans la page ; réglages de la course (rythme, pauses, DS auto) repliés derrière ⚙.
  - Les équipes de l'ordinateur jouent aussi leurs finals : à 3 km, leur directeur raisonne comme le bouton Auto
    (sprint : roue, lancer long ou attendre selon placement, vent et endurance ; côte : attendre, attaquer, suivre ou
    monter à son rythme), un sur quatre laisse faire l'instinct. Mon équipe en profite quand l'adjoint la dirige
    (DS auto, course confiée) ; un ordre du joueur n'est jamais remplacé.
  - 🎙️ Le résumé du commentateur à la fin de chaque étape : le cadre, l'échappée et qui l'a reprise, les moments
    décisifs, la montée la plus rapide (W/kg), le final, le vainqueur et son compteur de victoires, le maillot de
    leader, et notre équipe. Tournures variées d'une étape à l'autre ; aussi dans le bilan d'une course d'un jour
    confiée à l'adjoint.
  - Le dernier kilomètre des arrivées en côte se court au détail (à la demi-seconde), comme le sprint : allure de
    chacun selon sa forme du jour, réserve explosive (W') pour tenir une roue plus rapide ou attaquer, aspiration
    sous 7 %, lâchés quand la réserve est vide ; le plus fort grimpeur attaque de loin, les puncheurs attendent les
    300 m, les groupes proches courent ensemble (on peut revenir ou être repris). Les ordres « attendre la fin » et
    « suivre » y agissent pour de vrai ; le rejeu montre ce kilomètre (attaques, lâchés, passages en tête).
  - Objectif « victoires » du sponsor recalé sur les victoires réelles des équipes de chaque rang (médianes mesurées
    sur des saisons simulées) : il était trop dur pour le milieu et le bas du classement.
  - Vrai train de sprint : les poissons-pilotes (jusqu'à 3) roulent en file devant leur sprinteur dans le dernier
    kilomètre, le moins bon en tête, le meilleur en dernier ; chacun mène à haute vitesse (aptitude à rouler,
    réserves) puis s'écarte, le dernier dépose le sprinteur juste avant son lancement. Le peloton suit dans les roues
    et s'étire. Remplace l'ancien bonus abstrait ; visible dans le rejeu (« 🚂 Le train … dépose … à 250 m »).
  - Sprint, bataille du placement : un sprinteur sans train surfe physiquement dans la roue du sprinteur du meilleur
    train ; un frotteur adverse peut couper un train (« ✂️ X coupe le train Y ») et prendre la roue du sprinteur.
    Le train roule soudé (chacun tient la roue de l'équipier devant lui, le sprinteur celle du dernier) ; le peloton
    suit les roues au rythme du train.
  - Arrivées au sommet : les 3 derniers km d'une vraie montée finale (au moins 3 km à 5 %) sont simulés au détail
    (attaques de loin, lâchés, retours) ; les ordres de final se donnent avant (boutons jusqu'à 5 km de la ligne).
  - Météo qui change en route : une averse arrive (une étape sèche sur dix) ou la pluie cesse (une sur quatre) ; la
    physique, les chutes et le commentateur en tiennent compte. Le vent qui tourne existait déjà.
  - Neutralisation fair-play : si le leader du général (ou l'un des trois premiers) tombe à plus de 25 km de
    l'arrivée, le peloton lève le pied quelques minutes et n'attaque pas.
  - Rejeu d'une victoire en solitaire : l'écart des poursuivants encore en course est affiché comme une estimation.
  - Nouveau test `tests/finals.js` (`./dev.sh finals`, intégration continue) : bancs d'essai du sprint et de la côte
    qui vérifient que chaque ordre de final garde son sens (il a déjà attrapé un train qui desservait son sprinteur).
  - Interface plus compacte et plus lisible :
    - Effectif (et marché, académie) : une ligne par coureur (pastille de forme, note, potentiel) qui se déplie
      d'un toucher ; filtres en pastilles (profil, contrat à prolonger, fatigués, blessés). 5 300 → 2 000 px.
    - Fin d'étape en onglets (Résumé · Arrivée · Équipe · Général · Plus) : 3 300 → 1 100 px.
    - Calendrier par mois repliables (mois en cours et suivant ouverts) : 4 850 → 2 000 px.
    - Briefing : le plan de course en une ligne en tête, une ligne par coureur avec sa consigne à côté.
    - Pastille aux couleurs de l'équipe devant chaque nom de coureur ; « Premiers pas » replié en une ligne.
    - Lisibilité : plus de texte sous 12 px, gris secondaire plus contrasté (≈ 6,9:1 au lieu de 3,9:1).
    - Grand écran : la course en direct sur deux colonnes (retransmission et groupes | mes coureurs et radio).
    - Courbes de forme et de fraîcheur (16 dernières semaines) dans l'effectif déplié et sur la fiche coureur.
    - Ce qui demande une décision ressort : carte « ⚠️ À traiter » et fins de contrat en encadré ambré.
    - Menu « Plus » par familles (Gérer l'équipe · Suivre la saison · Réglages), chaque écran avec sa ligne
      d'explication ; ceux qui attendent une action sont surlignés.
  - Rejeux : « 🎬 Revoir l'arrivée » sur l'écran de fin d'étape ; mes podiums conservés (16, compactés) et à revoir
    dans le film de la saison et le bilan.
  - Bilan de saison : la clôture mène à l'onglet Bilan (classement, victoires, budget, confiance et objectifs du
    sponsor, primes, mes arrivées de l'année, bilan individuel, lien vers le film).
  - Comparer deux coureurs (fiche → « ⚖️ Comparer », puis « Comparer avec … ») : âge, note, salaire, contrat, forme
    et chaque caractéristique côte à côte, la meilleure en vert.
  - Ordinateur : le bluff dans l'échappée (un malin joue les cuits, saute ses relais puis attaque dans le final ;
    mon coureur prévient à la radio).
  - Sauvegarde : retraités notables allégés ; bilan de santé de 2 × 15 saisons (équilibre stable, ≈ 31 s par saison,
    sauvegarde ≈ +90 Ko par saison).
  - Course sur téléphone : radio repliée (dernier message en titre) ; en-tête aligné sur la page en grand écran.
  - Moments décisifs simulés au détail en cours d'étape (pas seulement l'arrivée) : au sommet du dernier grand col
    (dans les 45 derniers km, quand la course se joue entre favoris) et à la sortie des deux derniers secteurs pavés
    difficiles, les deux derniers km sont rejoués comme un final (allures, réserves, roues, attaques) ; le groupe
    éclate selon les écarts et la course continue. Carte « ⚡ Moment décisif » avec son rejeu en direct, à revoir dans
    le bilan d'étape.
  - Directeurs adverses : chaque équipe a un directeur (nom, âge, caractère rancunier / pragmatique / loyal, style de
    jeu), qui retient ce que je lui fais (pactes, alliances, coureurs pris) ; un rancunier fâché roule derrière mon
    échappée ; deux courses objectifs par saison (coureurs mieux préparés, annonce au départ). Visible sur la fiche
    de chaque équipe.
  - Préparation (écran Gestion) : stages d'équipe (altitude, train de sprint, montagne, cohésion), test d'effort
    (vrai potentiel et profil de puissance d'un coureur), entraîneur en chef spécialisé parmi trois candidats.
  - Économie : prime de lancement selon la masse salariale héritée (plus de faillite en saison 1), objectifs du
    sponsor adaptés au rang de l'équipe. Nouveau test `./dev.sh economie`.
  - Agir pendant un moment décisif : à 3 km du sommet du col décisif (ou avant le secteur pavé décisif), mon meilleur
    coureur du groupe appelle la voiture : attaquer dans les 2 derniers km, s'accrocher à la roue du plus fort, ou
    garder des forces pour plonger dans la descente (pavés : frotter pour entrer devant, attaquer, rester à l'abri).
    Bilan à la radio (bon groupe ou secondes concédées).
  - Descentes au détail : la descente qui suit le col décisif (3 km et plus à −5 %) est rejouée à son tour, à
    l'adresse (descente, pluie), sans puiser dans la réserve d'effort ; carte ⤵️ et rejeu.
  - Bordures : à l'entrée d'une portion exposée au vent de côté, mes coureurs demandent s'il faut remonter devant
    (−3 d'énergie, devant si l'éventail se forme dans les 25 minutes) ou rester abrités.
  - Directeurs plus vivants : offres de rachat pour mes coureurs (vendre, contre-offre +15 % selon le caractère du
    directeur, refuser — un ambitieux le prend mal), piques dans la presse avant leurs courses objectifs (répondre
    du tac au tac, avec respect, ou pas du tout), carrousel des directeurs en fin de saison (retraite, limogeage
    après une saison très en dessous de son rang, sauf objectif gagné ; le successeur arrive sans mémoire).
  - Tests d'effort au recrutement : jeunes du vivier et coureurs de 23 ans et moins (12 k€, cinq par saison),
    caractéristiques et potentiel exacts ensuite. La connaissance d'un coureur ne redescend plus.
  - Forme : courbe de forme de toute la saison sur la fiche, forme moyenne et pic de chaque saison dans la carrière,
    forme et fraîcheur de l'effectif semaine par semaine et bilan de chaque stage (écran Gestion → Préparation).
  - Équipes de l'ordinateur qui se préparent : stage en altitude dans les trois semaines avant chacune de leurs
    courses objectifs (forme visée +3), annoncé par la presse pour les grands rendez-vous.
  - Bordures au détail : largeur de l'éventail selon le vent, lutte à la cassure (les rouleurs encore frais sautent
    dans la bordure), équipiers qui ramènent leur leader piégé, deuxième bordure par grand vent ; rejeu 🌬️.
  - L'avant-dernier col hors catégorie (80 derniers km) est lui aussi rejoué au détail.
  - Peloton nerveux : chute collective possible entre 12 et 3 km d'une arrivée pour sprinteurs (plus sous la pluie
    et par vent), qui touche les coureurs mal placés.
  - Sprints intermédiaires disputés par les prétendants au maillot vert (vraie pointe de vitesse, effort payé).
  - Chaleur : les gabarits lourds s'usent davantage.
  - Coalition contre un leader dominant (plus de 90 s d'avance) : les équipes dont le leader est dans les dix
    premiers durcissent la course en montagne. Mercato d'été (semaine 26) entre équipes de l'ordinateur.
  - Interface : journal de course filtrable (l'essentiel / mes coureurs / tout) avec les messages d'un même moment
    regroupés ; stages d'équipe en lignes compactes ; fins de contrat en compteur dépliable avec bouton « +2 ans » ;
    écran Rivaux enrichi des directeurs adverses (caractère, relation, objectifs, stage en cours, dernier souvenir,
    dernière pique, offre en cours) ; astuce de chaque écran réduite à une pastille ; frise de la saison dans le
    calendrier (courses, coureurs prévus, stages, pics de forme, objectifs adverses).
  - Les directeurs adverses donnent aussi leurs consignes aux moments décisifs (le maillot marque le plus dangereux,
    un rancunier ou un offensif attaque s'il est le plus fort, un favori en difficulté garde des forces, un bon
    descendeur plonge) ; affichées à la radio quand je suis dans le groupe.
  - Chutes dans la descente rejouée (adresse, pluie, technicité, prise de risque de ceux qui plongent).
  - Bordure simulée seconde par seconde (90 s) : hors de l'éventail, chacun lutte dans le vent de côté selon sa
    puissance et son énergie ; la cassure se fait là où l'écart dépasse 4 m. Le rejeu montre la vraie simulation.
  - Zones dangereuses du final (ronds-points, rétrécissements, îlots, emplacements tirés de l'empreinte de
    l'étape) : chutes plus probables pour les mal placés, accordéon qui coupe la queue du peloton.
  - Sprint intermédiaire : un poisson-pilote dans le groupe lance son sprinteur ; le prétendant au maillot vert va
    chercher les points dans l'échappée sur une étape accidentée.
  - Coalition contre un leader dominant : les équipes coalisées durcissent la course (poursuite ×1,25) plutôt que
    d'attaquer plus ; chasseurs du maillot à pois dès 71 en montagne.
  - Dette : un budget dans le rouge coûte des intérêts (0,4 % par semaine) et la confiance du sponsor ; en fin de
    saison, sanction de confiance et, au-delà de 400 k€, vente forcée du coureur qui suffit à éponger la dette.
  - Offres de rachat ramenées entre 75 et 100 % de la valeur du coureur (contre-offre +15 %, plus rarement
    acceptée) : revendre n'est plus un filon.
  - Banc de difficulté `tests/expert.js` (`./dev.sh expert`) : joueur passif contre joueur expert automatisé. Sur
    8 saisons, l'expert passe du 11e au 4e–10e rang (budget stable), le passif reste entre le 11e et le 17e.
  - Sauvegarde : au-delà de 2,5 Mo (≈ 20 saisons), la copie locale de secours est compressée (gzip, ≈ 6 fois plus
    petite) au lieu d'être abandonnée ; IndexedDB reste la copie principale. Croissance mesurée : ≈ 85 Ko brut et
    13 Ko compressés par saison (2,5 Mo brut et 416 Ko compressés après 21 saisons, écriture en 25 ms).
  - Écran de course plus compréhensible : panneau « 🧭 La course en clair » (ce qui se passe devant et qui roule,
    où sont mes coureurs, prochaine difficulté, conseil d'action avec le nom du bouton à utiliser) ; à chaque moment
    décisif la course se met en pause et le rejeu reste affiché avec son explication et le sort de mes coureurs,
    jusqu'à « Reprendre la course » (réglable : « pause aux moments décisifs ») ; boutons « Revoir » pour chaque
    moment de l'étape ; bandeaux de moments forts affichés plus longtemps (7 s pour mon équipe).
  - Choix de l'équipe en début de partie : créer la sienne (petit budget, moyen, ambitieux) ou reprendre une des 17
    équipes du peloton (elle est remplacée par une équipe de réserve). Pour chacune, niveau prévisionnel (rang
    attendu d'après les 8 meilleurs coureurs : Favori, Ambitieux, Milieu de tableau, Outsider), leaders par terrain,
    effectif et masse salariale ; budget et objectifs du sponsor s'y adaptent.
  - Deuxième division : classement ProSeries de la saison entre ProTeams (titre, primes de 250/120/60 k€, +5 de
    confiance pour le champion, palmarès), courses de catégorie 2 comme terrain des ProTeams (92 % de présence, les
    équipes WorldTour une fois sur deux) ; carte « Division 2 » dans les statistiques avec la ligne de licence.
  - Académie : centre de formation (4 niveaux : 8 à 14 places, progression des espoirs jusqu'à +30 %, académie plus
    attirante, entretien), prospection ciblée par région (Flandres, Andes, Alpes, écoles de sprint, chrono du Nord :
    12 jeunes au profil et à la nationalité de la région, un peu plus doués), journée de détection (les six plus
    gros potentiels mieux connus), anciens de l'académie 10 % moins chers à (re)signer (fichier 57-academy-plus.js).
  - Défauts du moteur corrigés : une chute ne piège plus que les coureurs juste derrière (25 au plus, quelques
    secondes) au lieu de la moitié du peloton ; classiques pavées d'un jour jouées sur leurs trois derniers secteurs
    difficiles (moins de sprints groupés) ; placement plus décisif au départ du sprint. Essai écarté : un baroud plus
    marqué effaçait l'effet des équipiers protecteurs en montagne (banc tests/impact.js).
  - Classiques pavées : un petit groupe de tête est lui aussi mis sous pression par le plus fort sur les pavés ;
    allure de course (et non de promenade) dans les 30 derniers km ; usure sur les pavés selon l'aisance (72 :
    normale, 86 : −35 %, 60 : +30 %) ; le sprint qui conclut une classique pavée tient compte de la force qui reste
    (pavés 40 %). Placement : un frotteur gagne des mètres au départ du sprint hors du plafond de position (il ne
    comptait plus chez les sprinteurs déjà bien placés). Baroud : tentatives d'échappée nettement plus marquées hors
    montagne (exposant 3), proportionnelles en montagne.
  - Retransmission vue du ciel (src/react/race/Sky.jsx), en haut de l'écran de course et dans le final : la route
    de l'étape en 2D (tracé tiré de l'empreinte de l'étape, lacets en montée, bas-côtés couleur de la pente, pavés,
    portions exposées au vent, routes étroites, arbres, maisons, spectateurs dans les cols et le final), repères
    (kilomètres, flamme rouge, arrivée, sommets, sprint), coureurs placés dans leur groupe (peloton plus long que
    large qui s'étire à vive allure, échappée en file, éventail en diagonale dans une bordure, maillot de leader
    cerclé de jaune, mes coureurs de rose), étiquettes des groupes avec leur écart ; caméras « Réalisateur »
    (alterne tête et peloton, suit l'action), « Tête de course », « Peloton », « Mes coureurs », cadrage adapté à
    la taille du groupe ; sons désactivables (cloche du dernier kilomètre et de l'arrivée, foule dans les cols et le
    final, bip de la radio). Animation interpolée entre deux pas de la simulation : ≈ 43 images/s sur un téléphone
    moyen simulé (processeur bridé 4 fois), une étape entière calculée en moins d'une seconde.
  - Vue du ciel, refonte de la clarté : bandeau d'information (kilomètres restants, pente en couleur, vent de face,
    de dos ou de côté, vitesse), coureurs plus grands aux couleurs de leur équipe (liseré jaune : leader ; rose : les
    vôtres ; blanc : ceux qui roulent), noms des favoris et des vôtres, groupes dessinés comme une masse colorée
    selon leur rôle (tête, contre, peloton, retardataires) avec une étiquette « Échappée · 4 +1'20" » ; plan élargi
    automatique quand deux groupes sont à moins de 300 m (jonction, reprise) ; saut de caméra après une avance
    rapide ; bandeau d'événement (chute, crevaison, attaque). Classement des écarts façon télévision (à droite de
    l'image sur grand écran, en pastilles sur téléphone), un clic sur un groupe le filme. Sous l'image, le vrai
    profil de l'étape (altitude, cols en rouge avec leur catégorie, sprint, kilomètres restants) avec les groupes
    placés dessus, eux aussi cliquables.
  - Final plus net : une seule piste des 15 derniers km (la bande des écarts en double est retirée), chaque groupe
    avec « effectif · écart » placé au-dessus ou en dessous sans chevauchement (tête en jaune, mes groupes en rose) ;
    pendant le final, la vue du ciel ne répète plus le profil et les écarts que l'encart donne déjà.
  - Gestion à long terme, comme un manager de football :
    - Réseau de recrutement (Marché › Recrutement) : missions par zone (monde, France-Belgique-Pays-Bas, Europe du
      Sud, du Nord, pays alpins, Colombie et Australie), profil, âge et salaire maximal ; 3 à 5 semaines selon le chef
      recruteur, qui fixe aussi le nombre de missions simultanées (1 à 3) ; rapport des cinq meilleurs profils avec
      recommandation (à signer, à suivre, pas pour nous), points forts et faibles, situation et coût, trait de
      caractère deviné ; les coureurs du rapport sont mieux connus. Liste de suivi portée à 20 coureurs.
    - Installations (Gestion › Installations) : cinq chantiers de trois niveaux (centre de performance +4 % de
      progression par niveau, service médical -8 % de durée des blessures, logistique +1 point de récupération par
      soir, soufflerie +0,5 de forme en chrono, cellule d'analyse -10 % d'erreur d'estimation), un seul à la fois,
      de 6 à 26 semaines, entretien à chaque fin de saison.
    - Direction (Gestion › Direction) : un président (patient, exigeant ou généreux) et un projet sur trois saisons
      parmi sept (jeunesse, grands tours, classiques, victoires, classement, comptes, équipe de chez nous), jugé
      chaque fin de saison ; sa confiance déteint sur celle du sponsor, une prime de 150 à 300 k€ en fin de cycle
      réussi ; réunions toutes les six semaines : rallonge pour le mercato, moitié d'un chantier payée, changement
      de projet.
    - Caractère caché de chaque coureur : grands rendez-vous (forme du jour de -1,5 à +1,5 sur grands tours,
      monuments, Mondiaux, Jeux) et professionnalisme (progression de -14 % à +14 %), découverts après quelques
      courses ensemble ou par le recrutement (fiche coureur). Centrés sur le peloton : l'équilibre général ne bouge pas.
    - Le monde du vélo (Aujourd'hui › Le monde) : fil d'actualité du peloton (vainqueurs, blessures des coureurs en
      vue, mercato, inaugurations, directeurs remerciés, point sur la saison), rivalité de la saison avec l'équipe la
      plus proche au classement (duels dans les dix premiers, moral et notoriété), classement des directeurs sportifs.
  - Optimisations : moteur plus rapide à résultats identiques (équipes devant chaque groupe cumulées le long de la
    route au lieu d'une double boucle, équipes en course comptées en un passage, sommets ignorés tant que personne
    ne les a franchis) ; Mondiaux et avances de plus de deux semaines calculés en arrière-plan (Worker) comme les
    courses ; retraités gardés pour le palmarès encore allégés ; polices réduites aux caractères utiles
    (tools/subset_fonts.sh, 261 → 119 Ko, originaux dans assets/fonts/full) ; calibrage avec arrêt anticipé
    (./dev.sh auto : 20 saisons par graine, 60 seulement si une mesure est trop près d'un bord pour le bruit statistique).
  - Calibration recentrée : 14 mesures restaient collées à un bord de leur fourchette réelle depuis des dizaines de
    versions (chaque réglage était accepté dès qu'il repassait « dans le réel », jamais au centre). Corrigé à la
    source : un échappé dont l'équipe a un sprinteur derrière ne cessait de relayer qu'à 12 km (et non 60 km) de
    l'arrivée, d'où des échappées toutes reprises à 60-100 km ; sans vrai rival devant, seule l'équipe du maillot
    défend sa place hors montagne ; les favoris d'une classique sont choisis sur les côtes et pavés du final (côtes
    courtes comprises) et non plus surtout sur le plat et le sprint ; les hommes du général laissent les points des
    cols de passage aux chasseurs ; peloton patient sur le plat si la reprise s'annonce trop tôt ; équipes de
    sprinteurs moins pressées en vallonné ; vitesses abaissées de 1 à 3 % ; taille de l'échappée sur le plat mesurée
    sans les cassures en bordure. Résultat (60 saisons × 2 graines) : 44/44, et 3 mesures près d'un bord au lieu de
    14 (écart du 10e aux arrivées au sommet, équipes gagnant une étape de grand tour : affaire de répartition des
    forces entre équipes, à revoir avec la construction des effectifs de l'ordinateur).
  - Course en direct plus lisible sur téléphone : la caméra de la vue du ciel est accrochée au groupe filmé (seuls
    le zoom et le cadrage sont lissés ; avant, elle le suivait avec un retard qui grandissait avec la vitesse et le
    perdait sur petit écran) ; plan élargi cadré de la queue du groupe le plus en arrière à la tête du plus en avant.
    Vitesses ralenties : lent ×3, normal ×7,5 (au lieu de ×15), ▶▶ ×30 ; le rythme automatique n'accélère plus une
    course animée, seulement les temps morts et la bagarre du début.
  - Écarts cohérents et jonctions fluides : la radio-course mesurait chaque groupe avec une erreur tirée à part, si
    bien qu'un contre pouvait être annoncé derrière le peloton qu'il précède ; l'erreur porte désormais sur l'écart
    entre deux groupes qui se suivent, et un écart affiché n'est jamais plus petit que celui d'un groupe qui roule
    devant. Vue du ciel : chaque coureur suit exactement son groupe mais glisse en douceur vers sa place (≈ 0,5 s),
    ordre stable dans le groupe ; une jonction se voit au lieu d'une téléportation.
  - Alimentation calibrée sur la réalité (fringales rares mais réelles : 1 à 6 par grand tour sur tout le peloton,
    nouvelle mesure GT_fringales ; avant : aucune, les réserves ne descendaient jamais sous 50 %) : consommation selon
    l'effort (abrité, on mange ; en tête ou en échappée, on brûle sans avoir le temps), métabolisme propre à chaque
    coureur (±15 %), chaleur moins écrasante (les équipes compensent par les bidons) ; toutes les équipes envoient
    chercher des bidons (avant : seulement le DS automatique du joueur) ; un coureur en fringale reçoit vite un bidon
    et des gels de la voiture (sauf dans les 20 derniers km). Correctif : la mémoire des ordres du directeur sportif
    était partagée par toutes les équipes (un ordre donné par l'une empêchait les autres de le donner) ; elle est
    propre à chaque équipe.
  - Course en direct sur téléphone sans longue page à faire défiler : bandeau, moment décisif et vue du ciel en
    haut, puis des onglets collés sous l'en-tête (Course, Mon équipe, Groupes, Radio, Écarts ; un seul ouvert, pastille
    rouge si un coureur a faim ou si la radio a du nouveau) ; fiches de mes coureurs compactes (trois jauges sur une
    ligne) ; légende du profil repliée. La page passe de 4,9 écrans de haut à 1,4 (onglet Course). Correctif général :
    la racine de l'application coupait le débordement avec `overflow-x: hidden`, ce qui empêchait tout élément
    collant de rester en place (en-tête du téléphone, onglets du bilan d'étape) ; `overflow-x: clip` à la place.
  - Question de la radio, moment décisif ou proposition d'alliance restés sans réponse : c'est le directeur adjoint,
    dans la voiture avec vous, qui répond (le choix raisonné de la situation), et le compte à rebours dit ce qu'il
    choisira ; avant, le coureur décidait seul (les têtes brûlées et équipiers modèles suivant leur pente). En mode
    carrière, le coureur décide toujours seul.
  - Vue du ciel au plus près : zoom serré par défaut (plus encore sur téléphone) et boutons − / + (du peloton entier
    au gros plan) ; en gros plan, de vrais petits cyclistes vus du dessus (ombre, roues, jambes qui pédalent au
    rythme de la vitesse, maillot de l'équipe, jaune pour le leader, casque ; liseré rose pour mes coureurs, blanc
    pour ceux qui roulent), noms des coureurs des petits groupes, jauge de réserves et couleur de l'effort au-dessus
    de mes coureurs ; toucher un coureur ouvre sa fiche ; image plus haute sur téléphone.
  - Tactique du général sur les étapes de plaine (un maillot perdait plus d'une minute le dernier jour) :
    - un leader du général ne suit plus n'importe quelle attaque dans le final d'une étape plate d'une course par
      étapes : seulement celle d'un rival au classement (les « favoris » du jour y sont les sprinteurs) ; avant, les
      hommes du général s'y jetaient, le peloton éclatait et le maillot perdait 30 à 90 s une étape sur deux ;
    - la dernière étape plate d'un grand tour est une parade : pas de bordure, les leaders ne suivent rien ;
    - règle des 3 km étendue aux morceaux de peloton à moins de 15 s ; règle des 3 s des grands tours (même temps
      pour qui suit le précédent à moins de 3 s sur une arrivée plate d'une course par étapes, 1 s ailleurs).
  - Détecteur d'anomalies (`./dev.sh anomalies [saisons]`, tests/anomalies.js) : simule des saisons complètes et
    signale, étape par étape, ce qui choquerait un connaisseur (un leader du général qui perd du temps sur le plat, le
    podium qui change le jour de la parade, une échappée sans danger qui prend vingt minutes, un sprinteur vainqueur
    en montagne, des vitesses ou des écarts hors du réel, des fringales en série dans une équipe…), avec le taux pour
    100 étapes, des exemples et le journal de la course autour du moment en cause ; les pertes au général sont classées
    par cause (chute, bordure, attaque, sans raison) ; TRACE=graine:course:étape déroule une étape km par km. Ce qu'il
    a trouvé, et qui est corrigé :
    - un homme du général envoyé chercher les bidons à la voiture ne revenait jamais (le 3e d'un grand tour perdait
      6 min sur la parade) : les quinze premiers ne font plus le porteur d'eau ;
    - des attaquants repris pendant leur effort ne pouvaient plus se mettre dans les roues du peloton qui les doublait
      (il fallait rouler aussi vite que lui) : ils s'y calent désormais, à moins de 10 s ;
    - un leader du général n'attaque plus, et ne suit plus, dans les 10 derniers km d'une étape de sprint d'une
      course par étapes : les trains des sprinteurs s'en chargent ;
    - un groupe coupé (accordéon, chute, route étroite) juste derrière le peloton dans le final temporisait faute
      d'équipier désigné et perdait 15 s au km : tout le monde y roule, au rythme des plus forts ; sur le plat abrité,
      un groupe coupé de moins de deux minutes revient ;
    - un leader piégé (bordure, chute) dans un groupe que le moteur prenait pour « le peloton » le laissait temporiser
      pendant que les autres leaders filaient devant (10 min perdues) : un groupe où roule un leader du général
      chasse dès qu'un groupe de leaders est devant ; quand une chute loin de l'arrivée piège des leaders, le peloton
      se relève (fair-play), comme pour un leader tombé ;
    - l'équipe du maillot contrôle l'échappée au-delà de six minutes même quand le porteur n'est pas son leader
      désigné (un sprinteur en jaune la première semaine) : un échappé sans danger prenait vingt minutes ;
    - la dernière étape d'un grand tour (parade) : temps du général neutralisés, chacun prend le temps du peloton ;
    - un grimpeur équipier dans les dix premiers du général n'a plus la consigne de s'économiser sur le plat.
    - un leader ne suit plus les attaques de la bagarre du départ, même celles des favoris du jour (seul un rival
      direct au général compte) : avant, tous les leaders pouvaient partir dans l'échappée du km 8 et le peloton,
      resté aux équipes de sprinteurs, laissait 45 minutes ;
    - plafond d'écart d'une course par étapes : au-delà de 10 min (15 en montagne), toutes les équipes qui ont un
      leader ou un sprinteur dans le peloton roulent (un échappé seul gagnait l'étape pavée avec un quart d'heure) ;
      le maillot contrôle à 6 min, à 10 en montagne ;
    - vent ressenti à hauteur de cycliste : 75 % du vent annoncé (un peloton roulait à 73 km/h vent dans le dos) ;
    - un coureur du podium court pour lui (carte libre, et il suit les attaques comme un leader) : le maillot jaune
      ne se sacrifie plus pour un coéquipier moins bien classé ;
    - un groupe de chasse de trois coureurs ou plus roule à l'allure du seuil de ses meilleurs relayeurs ;
    - après une fringale, la voiture apporte bidon et gels à volonté (+40 de réserves au lieu de +22) ;
    - obéissance de base relevée (un équipier refusait un ordre radio sur cinq) ;
    - la jonction d'un groupe dépassé ne vaut que sur le plat et les pavés : en côte, être dépassé c'est être lâché
      (première version : les échappées des étapes accidentées se faisaient avaler à tort).
    Sur 12 saisons (graines 500-511), part des étapes concernées, au début du chantier puis à la fin : maillot qui
    perd plus de 10 s sur le plat 33 % → 2,5 % ; leader du top 10 qui perd plus de 20 s sur le plat ≈ 25 % → 10 %
    (surtout des chutes et des cassures du final) ; podium changé le jour de la parade 22 % → 0 ; trois de mes
    coureurs ou plus qui désobéissent dans l'étape 20 % → 11 %. Restent au-dessus des seuils du détecteur : un top 3
    qui perd plus de 2 min sur le plat (2 %, groupes de grimpeurs coupés d'un peloton lancé par les rouleurs), un
    vainqueur avec plus de 8 min d'avance et une étape plate à plus de 52 km/h (un cas chacun sur 1 632 étapes).
    Calibrage 45/45 sur deux séries de 60 saisons (échappées au sommet 0,37, vallonné 0,38, côte 0,25-0,27).
  - Écarts en temps (premier signalement d'un joueur, rejoué à l'identique avec tools/replay.js : « peloton à
    12 min » à un endroit, 2'45" dans l'onglet Groupes) : les écarts se calculent avec les temps de passage de la
    tête, mais le dernier tronçon de la tête n'était jamais relevé ; l'écart retombait alors sur distance ÷ vitesse
    instantanée du groupe de derrière, faux d'un facteur 3 quand la tête descend et que le peloton monte (écart qui
    sautait de 3'30" à 12'45" et retour en une minute). Le dernier tronçon est interpolé (passAt, 08-stage-sim.js).
    Les équipes de l'ordinateur décident de rouler d'après ces écarts : leurs poursuites sont désormais fondées sur
    le vrai temps. Test : écart affiché comparé à l'écart réel à chaque instant de trois étapes de montagne (11 521
    incohérences avant, aucune après).
    Les échappées, mieux suivies par des poursuivants qui voient le vrai écart, réussissaient un peu moins : marges
    réajustées (favChaseK 1,2 → 1,6 pour les favoris qui visent l'étape en côte et en vallonné, hillyChaseK 1,35 →
    1,6, nouveau punchChaseK 1,9 pour les équipes de sprinteur-puncheur sur une arrivée en côte, hillyFavK 1,15 pour les favoris en vallonné).
  - Moteur en modules : 77 des 83 fichiers classiques convertis en modules ES (tools/modularize.js, analyse par
    l'analyseur de TypeScript : un fichier devient module si rien du socle ne l'utilise au chargement et s'il ne
    déclare aucune variable réaffectée ailleurs). Chaque module exporte seulement ce qui sert ailleurs ; ses autres
    fonctions sont privées. Il importe ce qu'il utilise au chargement ; ce qui ne sert qu'à l'appel passe par les
    globales exposées une fois tout chargé (des imports créeraient des cycles et un mauvais ordre d'évaluation) et
    est listé en tête du module. Restent classiques les six fichiers du socle partagé (paramètres, hasard et état S,
    identifiants, crochet des chronos, registre des courses, coalitions), réaffectés partout, y compris par les
    tests et le Web Worker. Simulation identique (empreinte), tous les tests passent.
  - Technique :
    - performances mesurées (profil d'une saison, chronomètres par étape de la boucle) : pas de point chaud, le
      moteur est déjà sobre (capacités calculées une fois par groupe et par pas) ; ≈ 40 s par saison sur le
      serveur, ≈ 1 s par étape de course simulée sur un téléphone moyen (processeur bridé ×4), enregistrement
      24 ms. Le vrai gain (×2 à ×3) demanderait de simplifier les courses sans coureur du joueur, donc de
      recalibrer : décision laissée en suspens. Banc tests/long_career.js (./dev.sh longue) : 15 saisons, temps
      stable (40 à 48 s), sauvegarde 1,96 Mo (+88 Ko par saison), partie rechargée identique ;
    - capture des erreurs (src/ui/09-errors.js, ErrorBoundary.jsx) : erreurs de la page, des promesses, de
      l'affichage et du Web Worker notées une fois par session, au journal de partie et dans le rapport de
      signalement (message, endroit, pile d'appels) ; bandeau « Signaler cette erreur » ; un écran qui plante
      affiche un message et « Revenir à l'accueil » au lieu d'une page blanche (test tests/ui_errors.py) ;
    - modules : carte des dépendances (tools/deps.js : 85 fichiers, 833 liens, un grand cycle de 82 fichiers ;
      cinq variables partagées réaffectées hors de leur fichier : S, _sd, _rid, STAGE_DONE, RACE_BY_NAME) ; code
      mort supprimé (4 déclarations) ; garde-fou en CI (pas de nouvelle fuite de couche ni de code mort) ; premiers
      modules ES (src/engine/modules : journal, réflexes), regroupés par esbuild et exposés comme avant (Web
      Worker, tests et interface inchangés ; empreinte identique). Méthode pour convertir un fichier : le déplacer
      dans modules/, ajouter export à ce qui sert ailleurs (tools/deps.js --detail le dit), garder privé le reste ;
      il ne doit rien appeler du moteur classique à son chargement.
  - Retransmission en 3D (src/react/race/Sky3D.js, three.js), étape 1 : bouton « 3D » sous la vue du ciel (choix
    gardé dans le navigateur ; la 2D reste par défaut et reprend la main sans WebGL ou si la 3D échoue). La route
    est posée sur le vrai profil de l'étape (spline par les points du tracé 2D et de l'altitude, un point tous les
    5 m) ; terrain « low-poly » autour : collines et champs en plaine, versant qui monte d'un côté et vallée de
    l'autre en montagne, roche et neige en altitude, forêts sous 1 900 m, montagnes à l'horizon ; pavés, routes
    étroites (maisons), lignes de rive et médiane ; arches de la flamme rouge, de l'arrivée (damier), des sommets
    (pois) et du sprint, panneaux des derniers kilomètres, barrières et public dans le final et en haut des cols.
    Coureurs : vélo, maillot aux couleurs de l'équipe (leader en jaune), casque, jambes qui pédalent (genou calculé
    à chaque image), ombre ; mes coureurs et le leader cerclés au sol. Ils sont exactement à la place qu'ils ont
    dans la 2D : placement des groupes, cadrage, rejeu des moments, bandeaux, étiquettes et jauges sont désormais
    des fonctions communes (layoutGroup, frameCam, replayOf, drawHud, drawGroupTags, drawLabels, drawGauge).
    Caméra « hélicoptère » de trois quarts avant, qui glisse lentement autour du groupe, toujours du côté de la
    vallée en montagne et jamais sous le relief ; la largeur de l'image couvre la même longueur que la 2D (plan
    large limité à 110 m : au-delà les coureurs ne seraient que des points). Un seul appel de dessin par type
    d'objet (InstancedMesh) ; décor reconstruit par tronçons de 4 km autour de la caméra avec une origine locale
    (précision des flottants). Mesures (rendu logiciel, sans carte graphique) : ≈ 1 ms de calcul par image,
    25 à 60 ms par tronçon de décor (tous les 700 m). three.js ajoute ≈ 560 Ko à la page. Test tests/ui_3d.py
    (plat, pavés, montagne, ordinateur et téléphone). Les cinq étapes prévues sont faites.
  - Retransmission en 3D, étape 2 (coureurs) : silhouettes complètes (cadre aux couleurs du vélo de l'équipe, roues,
    guidon, selle ; maillot avec bandes latérales, cuissard, casque, visage, bras et avant-bras jusqu'aux cocottes,
    cuisses, jambes et chaussures), tenue tirée du nom de l'équipe (toujours la même), maillot jaune du leader.
    Positions : assis ; en danseuse (pente raide et gros effort, attaque, sprint final ; les grimpeurs se lèvent de
    temps en temps), vélo qui se balance ; recroquevillé et roue libre dans les descentes rapides ; transitions
    lissées. Cadence réaliste (≈ 90 tours/min, moins en montée et en danseuse), inclinaison dans les virages selon
    la vitesse et le rayon. Placement des groupes (commun à la 2D) : le train de l'équipe qui roule en file devant le
    peloton, coéquipiers voisins, peloton en goutte (étroit derrière le train, plein au premier tiers, effilé vers
    la queue) ; dans une échappée, les relayeurs tournent (un relais par minute de course) et celui qui a fini son
    relais s'écarte et redescend sur le côté ; bordure : éventail sur la largeur de la route puis file dans le
    caniveau. Noms au-dessus des casques. Toujours ≈ 1 à 2 ms de calcul par image.
  - Retransmission en 3D, étape 3 (décor selon le terrain et la météo) : ciel, brume et lumière selon la météo de
    l'étape (pluie : ciel gris, brume plus proche, route mouillée plus sombre, pluie qui tombe autour de la caméra ;
    chaleur : lumière chaude et voilée ; froid : lumière pâle et givre sur l'herbe) ; villages sur les routes
    étroites (maisons serrées des deux côtés, teintes variées, une église à clocher par village) ; ville d'arrivée
    derrière les barrières, bâches de couleur « ALLEZ » et rampe métallique sur le dernier kilomètre ; plaines
    exposées sans arbres, champs de chaume et éoliennes qui tournent ; bord de mer pour les courses côtières (plage,
    mer du côté opposé à la caméra) ; secteurs pavés dessinés pierre à pierre (plus sombres sous la pluie) ; dans les
    trois derniers kilomètres des cols, public de plus en plus dense jusqu'au sommet, drapeaux qui s'agitent, noms
    des favoris et « ALLEZ » peints sur la route ; relief modéré pour les côtes hors montagne. Tout est tiré
    d'empreintes de l'étape : le décor est le même à chaque visionnage.
  - Retransmission en 3D, étape 4 (réalisation télé) : un réalisateur choisit le plan (7 à 15 s chacun, coupe
    franche) : hélicoptère, moto devant le groupe qui filme les coureurs de face, travelling de bord de route,
    plan large, caméra fixe posée au sommet des cols (le groupe arrive vers elle) ; la moto sur une attaque, la
    moto et l'hélicoptère dans le dernier kilomètre ; bouton « Plan » pour imposer un plan ; habillage télé (le
    plan en cours en bas à droite). Voitures et motos : voiture rouge de la direction de course et voitures des
    équipes les plus représentées derrière le peloton (carrosserie aux couleurs de l'équipe, vélos de rechange sur
    le toit), voiture neutre jaune et voiture de l'équipe derrière l'échappée, moto de la télévision devant,
    motos des photographes près de la tête ; plus de voitures dans le dernier kilomètre. Sprint rejoué en 3D sur
    l'écran d'arrivée (vue 3D choisie), avec la même trace que les couloirs : téléobjectif sur la ligne face aux
    sprinteurs, puis caméra de la ligne, de côté, au ralenti dans les 35 derniers mètres (« RALENTI ») ; la
    route continue 500 m après la ligne. Test : le sprint est rejoué en 3D (tests/ui_3d.py).
  - Retransmission en 3D, étape 5 (qualité et fluidité) : trois niveaux de qualité (basse : 30 images/s, pixels
    natifs, sans lissage des bords, coureurs moins facettés, décor allégé ; moyenne ; haute), choisis
    automatiquement d'après l'appareil (cœurs, mémoire, téléphone) puis ajustés en jeu : si les images tardent
    (moins de 22 par seconde sur 4 s de lecture), un cran de moins ; déjà en basse et moins de 15 : retour à la 2D
    avec un message. Bouton « ⚙️ » pour imposer un niveau. Le décor du tronçon suivant se prépare par petites
    étapes (générateur, 6 ms au plus par image) puis remplace l'ancien d'un coup avec sa nouvelle origine : plus
    d'à-coup tous les 700 m (plus longue étape 4 à 18 ms en rendu logiciel, contre 25 à 60 ms d'un bloc avant).
    Plus de dessin quand la vue n'est pas à l'écran. La 3D devient la vue par défaut si l'appareil a WebGL et
    n'est pas classé « basse » (un choix déjà fait reste). Test : préparation du décor par étapes et bouton de
    qualité (tests/ui_3d.py) ; toute la suite de l'interface passe avec la 3D par défaut.
  - Retransmission 3D, corrections après essai : (1) une vitesse choisie à la main est respectée : le rythme auto
    (qui accélérait les temps morts jusqu'à ×120 par-dessus le choix) se coupe au premier choix de vitesse, avec un
    message, et se remet dans « Réglages » ; (2) la caméra suit le groupe en lissant son décalage PAR RAPPORT au
    groupe (et non sa position absolue) : avant, à vitesse de lecture élevée ou avec peu d'images par seconde, elle
    visait jusqu'à 160 m derrière le peloton, qui sortait de l'image ; (3) cadrage : tout le groupe filmé (sa
    longueur réelle + marge), plus de zoom serré par défaut sur téléphone, vue plus plongeante ; le réalisateur
    reste surtout sur l'hélicoptère (20 s), plans rapprochés courts (6 s) ; pluie dessinée devant la caméra.
  - Retransmission 3D, réglages pour téléphone (objectif : iPhone 16e fluide et joli) : pédalage dans le bon sens
    (l'angle de la manivelle tournait à l'envers : tout le peloton pédalait en arrière) ; rendu des couleurs
    « télé » (ACES) ; vraies ombres portées par le soleil en qualité moyenne et haute (la zone d'ombre suit le plan) ;
    grain de l'herbe et du bitume (textures créées une fois par vue) ; qualité qui monte d'un cran si l'appareil tient
    plus de 50 images/s (une seule fois si elle a dû baisser), « haute » jusqu'à 2,5 pixels par point ; vue 3D plus
    haute dans le final sur téléphone ; dans les 3 derniers km, l'hélicoptère et la moto alternent ; rejeu du sprint :
    plus de temps négatif entre deux images (pouvait planter).
  - Retransmission 3D, lumière et matières : vrai ciel (dôme en dégradé du zénith à l'horizon, halo autour du
    soleil, disque du soleil, nuages bas qui dérivent ; gris et plus nombreux sous la pluie) ; heure de la journée
    (départ vers 13 h, arrivée vers 17 h : le soleil baisse, les ombres s'allongent, lumière et horizon se dorent
    dans le final) ; perspective aérienne (les sommets lointains prennent la couleur de l'horizon). Maillots dessinés
    par équipe sur une planche de motifs (uni avec bande, cerceaux, rayures, moitiés, écharpe, chevron ; épaules et
    nom de l'équipe ; maillot jaune « LEADER ») lue par instance ; lunettes de soleil. Route mouillée (pluie, qualité
    moyenne ou haute) : chaussée brillante et en partie transparente, reflet du ciel et des coureurs retournés
    sous la chaussée ; gerbes d'eau derrière les roues.
  - 3D plus vivante. Coureurs : danseuse, sprint en balancement, lâchés qui peinent (buste bas, cadence lourde),
    vainqueur bras levés sur la ligne ; dossards numérotés par équipe (11 à 19, 21 à 29…) dans le dos. Montagne :
    sommets enneigés à l'horizon (neige plus basse par temps froid), sapins à deux étages, foule qui déborde sur la
    route près des sommets et s'écarte au passage des coureurs, fumigènes colorés dans les derniers hectomètres.
    Lumière : halo doux autour du soleil, voile de lumière face au soleil en qualité haute, brume dans les vallées,
    poussière derrière les coureurs sur les pavés secs. Réalisation : plan « dans le peloton » (moto au milieu d'un
    gros peloton, aussi au choix du bouton Plan), plan depuis le sommet d'un grand col sur les derniers lacets, et deux
    ralentis de l'arrivée après le sprint (vue du ciel, dans la roue). Film de l'étape : le titre de la séquence
    s'efface après 3 s.
  - Correction : la une du journal définissait une fonction au même nom qu'une autre (grands rendez-vous, mental),
    qui la remplaçait ; la fraîcheur avant les grandes courses retrouve son calcul d'origine.
  - Banc de mesures renforcé (tests/calibrate.js, docs/SOURCES.md) : favoris des classiques désignés avant la course,
    comme dans les journaux (aptitude au parcours et forme connue, sans la forme du jour révélée en course ; l'ancienne
    mesure reste pour information, favjour_*) ; âge médian des 20 meilleurs de la saison (25,5–29,5 ans) ; retard du
    gruppetto en haute montagne des grands tours (12–45 min) ; part des grands tours où un homme du top 5 aux deux
    tiers s'effondre (information : ≈ 23 % sur 60 saisons). Constats : les favoris dominent vraiment les flandriennes (≈ 90 %, réel 9/10 au
    Tour des Flandres) et aucun réglage tactique des classiques n'y change rien (analyse de sensibilité) ; les
    sprinteurs perdaient trop peu en montagne (13 min).
  - Gruppetto (08c-physics-tick.js) : en montagne, dans une course par étapes, un groupe sans favori ni homme du top
    15 du général, à plus de 1,5 km des favoris, ne chasse plus et monte à l'économie (R.grupPace) ; les délais le
    font accélérer s'il risque l'élimination. Sprinteurs : 13 → 20 min de retard en haute montagne, aucun hors délais.
  - Relais devant (satellite) : l'équipier grimpeur qu'une équipe de grand tour place dans l'échappée pour son leader
    ne la prenait jamais (peu baroudeur, il renonçait vite) ni ne servait ; il insiste maintenant comme le chasseur du
    maillot à pois (jonction au pied des montées), sur les arrivées au sommet aussi, pour un leader jusqu'à la 8e
    place, et se relève dès que le groupe de son leader revient à moins de 2 min 30 (attaque ou non).
  - Altitude : un coureur né en altitude (Colombie) perd un tiers de moins au-dessus de 1 500 m (R.altNative) ; le
    reste existait (−7 % par 1 000 m, moitié moins après un stage en altitude, pour toutes les équipes).
  - Abri selon le vent dans l'axe (MOPED, Trenchard ; aeroShare) : l'abri porte sur la part de l'air dans l'effort,
    rapportée à la même vitesse sans vent. Vent de face de 4 m/s, les abrités fournissent 68 % de l'effort de tête ;
    vent de dos, 74 % (70 % sans vent) : le peloton reste groupé face au vent, se sélectionne vent de dos.
  - La une du lendemain (83-une.js, Une.jsx) : après chaque grande course (grands tours, grandes classiques de
    catégorie 1) et chaque victoire de votre équipe, un journal (L'Écho du Peloton, Vélo Matin, La Gazette des Cols,
    Le Braquet) fait sa une : manchette, sur-titre, titre en capitales selon la course (sacre de votre coureur,
    numéro en solitaire, sprint, surprise, grand tour gagné par un souffle…), photo de l'arrivée rejouée en 3D (image
    fixe vue de la ligne), chapeau (comment la course s'est gagnée, le podium, votre meilleur coureur, la rivalité en
    jeu, le tournant d'une classique ou les étapes gagnées par le vainqueur d'un grand tour), podium avec drapeaux,
    autres titres du jour. Carte « la une de demain » dans le bilan de la course, onglet « Unes » des archives. Titres
    variés par empreinte de la course (aucun tirage) ; 12 unes gardées, photos des 6 plus récentes.
  - Le film de la saison en 3D (archives, onglet Film) : vos podiums de la saison enchaînés dans la vue 3D, chacun sur
    le parcours de sa course (les arrivées gardées emportent maintenant leur parcours, ≈ 1,4 Ko). Le résumé de
    l'étape et le film partagent le même lecteur de séquences (Reel3D) ; un parcours passé est rebâti sans tirage
    (filmSim). Simulation inchangée (empreinte identique hors des nouvelles données : unes, parcours des rejeux).
  - Retransmission plein écran (bouton « 📺 Plein écran » de la course ; Tv.jsx) : téléphone à l'horizontale, la vue
    3D (ou 2D) sur tout l'écran, habillée comme à la télévision : course et kilomètres restants, écarts des groupes
    (vos coureurs en rose), dernière phrase du commentateur, profil de l'étape en bandeau avec la position des
    groupes ; pause, vitesse, sortie (croix ou Échap). Les appels radio de vos coureurs (et les offres d'alliance)
    s'affichent par-dessus. (Un commentateur à la voix a été essayé puis retiré.)
  - Chronos : la journée change (10-time-trials.js). Ordre de départ réaliste (course par étapes : l'inverse du
    général, le maillot part le dernier ; course d'un jour : les meilleurs à la fin ; chrono par équipes : l'inverse
    du général des équipes). Une journée sur trois (R.ttDayP) les conditions changent pendant que les coureurs se
    succèdent, à partir d'un point de la liste de départ : vent qui forcit ou tombe (même direction ; sans vent, une
    brise se lève), pluie qui arrive (roulement d'une chaussée mouillée, descentes prudentes : ≈ 1 à 3 % de temps)
    ou qui cesse. Tiré d'une empreinte de l'étape (sans toucher au hasard de la partie) : le briefing donne une
    prévision, juste le plus souvent, parfois fausse ; le bilan du chrono dit ce qui s'est passé. Écarts mesurés
    face au réel : 2e à 0,4 s/km en médiane, 10e à 1,9 s/km, chrono par équipes 2e à 14-18 s et 6e à 55 s.
  - Pacte d'avant-course (81-pacts.js, carte du briefing) : proposer à une équipe adverse, pour l'étape du jour,
    de partager la poursuite derrière l'échappée (l'alliance se noue d'elle-même en course) ou de ne pas chasser les
    échappés de l'autre (elle ne roule pas derrière votre échappé sauf danger au général ; vos coureurs ne roulent
    pas derrière le sien, et un ordre radio de chasse ou de tempo derrière lui rompt le pacte : −2 de relation).
    Réponse selon relations, intérêt du jour (plan de course) et caractère du directeur, sans tirage ; trois demandes
    par étape.
  - Rivalités de coureurs (82-rider-rivals.js) : trois duels au coude à coude dans le top 5 (deux places d'écart au
    plus) font naître une rivalité (presse, boîte de réception). Ensuite : duel annoncé au départ avec son score, le
    rival marque votre coureur, revanche à prendre (+1,5 de forme du jour après une défaite), moral au fil des duels
    (une fois par étape), revanches dans le fil d'actu ; la fiche coureur montre ses rivaux. Une rivalité continue
    d'une saison à l'autre tant que les deux se retrouvent ; pas aux championnats par nations. Contre-recrutement :
    l'équipe rivale de la saison recrute en priorité un coureur du profil de votre meilleur coureur.
  - Bilan de réalisme à jour (docs/REALISME.md, 30 saisons) : 45/45, centrage moyen 62 % → 66 %, 3 mesures près du
    bord (échappées en plaine 4 %, favoris flandriens 93 %, ardennais 82 %). Forme du jour des classiques
    R.classicDayVar 1,8. Limite connue : le banc désigne les favoris d'après la forme du jour, si bien qu'une forme
    plus variable change surtout qui est favori ; plus d'hésitation du peloton faisait au contraire chuter les
    échappées vallonnées (essai écarté).
  - Résumé de l'étape en 3D (bilan d'étape, onglet Résumé) : comme le résumé télévisé du soir, les moments décisifs
    (trois au plus, ceux de votre équipe d'abord, dans l'ordre de la course : bordure, secteur pavé, col, descente)
    puis l'arrivée, rejoués chacun là où ils se sont passés dans une seule vue 3D ; titre de chaque séquence, points
    d'avancement, « Passer », vainqueur en conclusion. Lecture seule (la vue de rejeu du sprint sait maintenant
    rejouer n'importe quel moment, st.sprint.end).
  - Lisibilité sur téléphone (interface seule, aucune mécanique changée, ni image ni bibliothèque) : drapeau de la
    nationalité en emoji devant chaque coureur (noms cliquables, groupes, arrivée, fiche, consignes) ; fiches coureur
    et équipe, comparaison, consignes radio et menu en panneaux qui montent du bas (animation Tailwind, poignée :
    glisser vers le bas pour fermer ; panneau latéral conservé sur grand écran) ; moments forts de la course en
    petites bulles discrètes sous les onglets (deux au plus, effacées seules, liseré rose pour votre équipe, masquées
    quand un panneau est ouvert) au lieu du gros bandeau au-dessus des commandes ; onglet « Profil » : profil d'étape
    en direct à la verticale (arrivée en haut, altitude à gauche, côtes nommées, pavés et vent de côté sur la route,
    chaque groupe avec effectif, écart annoncé et vos coureurs, étiquettes sans chevauchement), profil complet à
    l'horizontale dans un repli.
  - Formation du peloton (inspirée des modèles « Peloton » de Trenchard et de MOPED, Ratamero 2013) : chaque groupe
    d'au moins 12 coureurs a une formation tirée du rapport entre l'allure imposée et la capacité de son coureur
    médian (G.phi, G.form) : groupé sous 0,8, étiré jusqu'à 0,95, en file indienne au-delà. En file indienne sur le
    plat (hors pavés, dernière montée et classiques d'un jour accidentées), quand un coureur lâche la roue, les six suivants au plus doivent boucher le
    trou sans abri (10 % d'aspiration en moins) : celui qui n'en a pas la force est piégé à son tour, le premier qui y
    parvient referme la cassure (et le paie sur sa réserve anaérobie). Avant, sur le plat, le nombre de lâchés ne
    dépendait presque pas de l'allure ; en montée, le moteur suivait déjà le seuil de Trenchard. Les vues 2D et 3D
    dessinent la formation du moteur (deux de front au plus en file indienne). Forme du jour des classiques
    accidentées un peu plus variable (R.classicDayVar 1,3 → 1,4 : les favoris flandriens restaient au bord haut).
    Calibrage : 45 mesures sur 45.
  - Échappées plus vraies : dans les 30 derniers km d'une étape de plaine ou d'une course par étapes, l'échappée
    poursuivie vide le réservoir (elle roulait comme si elle avait toute l'étape devant elle : 85 % d'énergie à 20 km
    de l'arrivée) ; le peloton se trompe parfois sur sa vitesse de reprise (erreur tirée chaque jour, R.chaseMisSd),
    et ces jours-là il « se regarde » quelques minutes entre 25 et 10 km quand l'échappée garde 20 s à 2 min
    (« personne ne veut sacrifier ses derniers équipiers »). Sur 60 saisons : étapes vallonnées gagnées par
    l'échappée 36 % → 41 % (Tour réel : 43 %), arrivées en côte 24 % → 25 %, plaine 4 à 5 %, 45 mesures sur 45 dans le réel.
    Classiques d'un jour accidentées ou pavées : la forme du jour y varie davantage (R.classicDayVar : un favori qui
    coince, un outsider en état de grâce) et le plus fort impose une allure un peu moins écrasante dans la dernière
    côte (R.lastClimbPace 1,07 → 1,04) ; les favoris y gagnaient au bord haut de la fourchette réelle.
  - Réserve anaérobie : les efforts brefs comptés à part (sprint intermédiaire disputé, relance après une chute,
    tentative de bordure, contre-attaque d'un moment décisif) puisent maintenant dans la vraie réserve W' (spendPunch) ;
    avant, la jauge était recalculée au pas suivant et la dépense s'effaçait.
  - Les directeurs adverses apprennent vos habitudes (80-ds-learn.js) : attaquer dans les 15 derniers km, avoir un
    coureur dans l'échappée, gagner les sprints massifs, comparés à ce que font en moyenne les équipes de l'ordinateur
    (une habitude ne se remarque que si vous la répétez nettement plus qu'elles). Une habitude connue est annoncée
    par un directeur dans la presse et la boîte de réception, puis la course s'adapte : les leaders adverses sautent
    dans la roue de vos attaquants du final, le peloton laisse moins de marge à vos échappés, les équipes vous
    laissent le poids de la poursuite derrière votre sprinteur. Le briefing rappelle ce qu'ils savent de vous ; la
    mémoire s'efface à moitié chaque saison.
  - Plans de course de l'ordinateur selon la situation : chaque équipe part de ce qu'elle peut espérer ce jour-là
    (son meilleur coureur sur le terrain du jour, classé parmi tous les partants) avant son style. « Contrôler pour le
    sprint de … » (un des trois meilleurs sprinteurs), « Durcir dans les dernières bosses pour … » (un puncheur parmi
    les trois meilleurs, sans sprinteur rapide, avec une côte dans le dernier tiers), « Bordure dans les zones
    ventées » (vent de force 2 ou plus, quatre bons rouleurs, une des trois équipes les plus fortes au plat : elle
    tente la bordure presque deux fois plus volontiers), « Prendre l'échappée » (aucune carte pour gagner), et au
    général « Défendre le maillot » ou « Durcir pour reprendre du temps ». Comme en vrai, personne ne connaît ces
    plans au départ : on les devine en course, quand ils s'exécutent. Le commentateur les dévoile (« Crédit Rural
    masse ses rouleurs en tête dans le vent de côté : ça sent la bordure ! », « … prend les commandes du peloton »,
    « … met la course en file indienne »), et quand le plan menace votre équipe, vos coureurs vous appellent à la
    radio (le DS automatique répond seul) : remonter devant avant la bordure, garder des équipiers autour du
    sprinteur qu'on veut lâcher, suivre le tempo ou monter à son rythme, aider l'équipe qui roule ou la laisser
    s'user (module 79-plan-watch.js).
  - Placement face au vent et bordures qui naissent de la course : en vent de côté fort, la route n'abrite qu'un
    éventail d'une vingtaine de coureurs ; derrière, la file s'étire au bord de la route et chacun prend le vent de
    travers (jusqu'à +0,8 % d'effort par force de vent pour les derniers). Tout le peloton cherche donc à remonter
    (ce qui coûte aussi). Une équipe de l'ordinateur ne déclenche plus une bordure au hasard : elle le fait quand ses
    rouleurs sont devant, que son leader est à l'abri et que des favoris, leaders ou sprinteurs adverses sont mal
    placés ; le commentaire dit qui elle cherche à piéger. Sur 12 saisons : 49 % des étapes ventées ont une bordure
    (57 % avant), 0,7 bordure par étape ventée (1,0 avant). Mesures « bordure_* » ajoutées au banc pour information.
  - Outils de réalisme : `node tools/realism.js` (bilan lisible de toutes les mesures du banc face au cyclisme réel :
    docs/REALISME.md, 45/45 sur 30 saisons, 4 près du bord) ; `node tools/autocalib.js --sens` (carte des leviers :
    docs/SENSIBILITE.md), `--tune` (recherche automatique de réglages, mêmes graines) et `--apply`. Le banc accepte
    `CAL_PARAMS` (réglages remplacés) et `CAL_JSON=1` (résumé chiffré). Constat : les échappées gagnent un peu trop
    rarement (plaine, vallonné, côte : bas de fourchette) et les réglages de poursuite seuls n'y changent presque rien.
  - Plan de course à réflexes (modules/reflexes.js) : au briefing, une carte « Réflexes de l'équipe » propose (adjoint)
    puis laisse régler sept consignes conditionnelles d'équipe : rouler si l'échappée sans nous dépasse 2 à 6 min
    (retour aux consignes une fois reprise), ne pas rouler derrière notre échappé, deux équipiers attendent le
    leader lâché (15 s ou plus), toute l'équipe devant à l'entrée d'une zone de vent de côté et au pied de la
    dernière difficulté, attaque du leader à mi-pente de la dernière montée s'il lui reste assez de jus, un coureur
    clé mange sous un seuil de réserves. Vérifiés à chaque pas (reflexTick, dans la série de hasard de l'étape :
    rejeu identique), passés par les ordres habituels (les coureurs peuvent désobéir), notés dans la radio, rappelés
    dans « La course en clair » et détaillés au bilan d'étape (déclenchés, avec le km ; prêts mais pas déclenchés).
    Sur 95 étapes, la proposition de l'adjoint n'est pas un avantage gratuit : rang du leader ou du sprinteur
    meilleur dans 3 séries sur 4, écart au vainqueur inchangé en moyenne (dans le bruit). Propriété ajoutée :
    réflexes tirés au hasard, jamais de plantage, rejeu identique.
  - Parade : risque de chute divisé par sept tant que le peloton roule au pas (avant, un homme du podium chutait et
    abandonnait le dernier jour dans une parade sur vingt) ; détecteur : un chrono de 25 km ou moins peut aller
    jusqu'à 58,5 km/h (Ganna, prologue du Giro 2021 : 8,6 km à 58,4 km/h). Calibrage 45/45, aucune alerte.
  - Départ équitable (START_BANDS, 03-world.js) : à la création, l'effectif du joueur est retiré jusqu'à tomber
    dans la fourchette de son niveau (rang prévu et meilleur coureur parmi les premiers du peloton) ; au niveau
    moyen, rang prévu 10 à 13 au lieu de 6 à 16 ; sur 16 parties, écart type du rang obtenu 1,25 → 0,90.
  - Course en direct plus claire : « La course en clair » en haut de l'écran (au-dessus de la vue du ciel), le
    leader et le sprinteur marqués d'une étoile, et chaque conseil avec son bouton (toute l'équipe devant, rouler,
    arrêter de rouler derrière mon échappé, faire attendre deux équipiers, manger, se placer avant un col) ; vue
    du ciel moins haute sur téléphone, caméras sur une ligne.
  - Moments décisifs rejoués dans la vue du ciel : au sommet d'un col, en bas d'une descente, à la sortie d'un
    secteur pavé ou dans une bordure, les dix premiers et mes coureurs sont rejoués sur la vraie route, mètre par
    mètre, avec le commentaire au moment où il se produit (attaques, lâchés) ; avant, la vue montrait un groupe
    compact puis ses morceaux apparus d'un coup. Verdict replié dans le panneau, pour le découvrir en regardant.
  - Prévision de trésorerie (cashForecast, 19-economy.js) : budget projeté semaine par semaine jusqu'à la fin
    de la saison (versements réguliers, frais des courses à venir) ; alerte de la direction six semaines avant le
    passage dans le rouge ; écran des finances : point bas et semaine où il serait atteint (prévision exacte à
    la semaine près dans le test). Banc de difficulté plus juste : l'adjoint gère vraiment tout, l'expert garde
    une réserve ; rang UCI moyen passif 12,5, adjoint 11,1, expert 9,2, aucune saison finie dans le rouge.
  - Équilibre du jeu vérifié (docs/EQUILIBRE.md) : l'habileté paie sans rendre le jeu trivial (rang UCI moyen
    9,2 pour le joueur expert, 12,0 pour le passif, sur 4 parties de 8 saisons) ; toutes les caractéristiques et
    presque tous les choix ont un effet mesurable, dans le bon sens. « Garder au chaud » n'en avait presque pas
    (+3 points d'énergie) : le coureur laisse désormais filer dès que ça monte fort et grimpe à son rythme, mieux
    abrité en queue de groupe (+8). Calibrage 45/45 sur deux séries de 60 saisons.
  - Changement d'équipe (offre acceptée ou licenciement) : les contrats d'équipementiers étaient recréés pour le
    vélo et le chrono seulement (roues, pneus et nutrition, ajoutés plus tard, disparaissaient) ; la semaine
    suivante, la génération des offres plantait et la partie était bloquée. Toutes les catégories sont reprises
    (trouvé par le banc de difficulté : le joueur passif, licencié, plantait à sa 3e saison) ; test ajouté.
  - Correctif urgent (boutons sans effet) : la compaction du code avec minifySyntax supprimait les appels aux
    fonctions vides ; or render() est vide dans la couche d'application et remplacée au démarrage par le pont
    React : tous les appels internes à render() avaient disparu, l'état changeait mais l'écran ne se redessinait
    plus. Compaction réduite aux espaces et commentaires (jeu à 1 475 Ko au lieu de 1 849) ; l'assemblage échoue
    si des appels à render() disparaissent ; nouveau test tests/ui_clicks.py, qui ne navigue que par de vrais clics
    (les autres tests appelaient render() de l'extérieur et n'avaient rien vu) : il échoue sur la version fautive.
  - Outils gratuits pour le jeu et sa fabrication :
    - moteur et couche d'application compactés à l'assemblage (esbuild, espaces et commentaires seulement, sans
      renommer : tout reste global) : jeu de 1 849 à 1 475 Ko ;
    - écran du téléphone gardé allumé pendant la course en direct (Screen Wake Lock), relâché en la quittant ;
    - tests de propriétés (tests/properties.js, fast-check) : des cas tirés au hasard (graine, course, ordres du
      joueur et leurs instants) et des règles qui doivent toujours tenir ; dès le premier passage, ils ont trouvé
      deux défauts : un écart calculé à l'ancienne quand la tête dépassait de quelques mètres le dernier relevé
      (un regroupement l'avance après le relevé : passage prolongé à la vitesse du groupe), et une partie neuve
      sans encadrement en personnages, créé au premier rechargement (niveaux du staff modifiés : la suite de la
      partie dépendait d'un rechargement ; newGame finit désormais comme un chargement, par migrate) ;
    - comparaison des écrans (tests/ui_visual.py) : neuf écrans, sur téléphone et sur ordinateur, dans une partie
      toujours identique (graine et horloge figées), comparés pixel par pixel à leurs références (tests/visual) ;
      une différence de 0,2 % des pixels suffit à le signaler (vérifié avec un simple espacement de lettres).
  - Deux défauts révélés par le détecteur après la correction des écarts :
    - un groupe coupé où roule un leader du général, sur le plat, chassait à l'allure de son tiers le plus fort :
      dans le final, face à un peloton lancé par les trains, il perdait 7 s au km (maillot à plus d'une minute) ;
      ce sont désormais les plus forts (le sixième sur sept) qui roulent pour ramener le leader (maillot qui perd
      plus de 10 s sur le plat : 2,5 % → 0,6 % des étapes) ;
    - le « temps du peloton » donné au général (règle des 3 km, parade) était le temps arrondi le plus fréquent,
      pris avant la règle du même temps : il tombait quelques secondes après la tête du peloton, et le dernier jour
      un 4e pouvait passer 3e de quelques secondes. Il est pris après la règle du même temps, et le jour de la
      parade tout le monde reçoit exactement ce temps.
  - Le final sur téléphone (15 derniers km), réorganisé comme le reste de la course :
    - en haut, toujours visibles : le décompte et la route jusqu'à la ligne (groupes, écarts, flamme rouge), puis
      une vue du ciel réduite, aux caméras sur une seule ligne ;
    - dessous, cinq onglets collés en haut au défilement : Mes ordres (ouvert d'office), Groupes (groupes, tendance
      de l'écart, derniers faits), Équipe, Radio, Écarts ; pastille rose quand un coureur a faim ou qu'un message
      radio me concerne ;
    - cartes d'ordres plus compactes : « tous les ordres » en icône à côté du nom, deux ou quatre cases selon la
      situation, une ligne d'aide par bouton ;
    - écran d'environ 2 400 px de haut ramené à 1 500 px ; sur ordinateur, rien ne change ;
    - le bouton 🚩 du bandeau de commandes tient sur la ligne des réglages, et son champ s'ouvre au-dessus du
      bandeau ;
    - caméra : dans les 3 derniers km, le réalisateur ne quitte plus la tête de course pour un incident loin
      derrière (sauf s'il touche un de mes coureurs).
  - Journal de partie, signalement et rejeu exact :
    - toutes les actions du joueur en course (radio, marquage, ordres d'équipe, négociations, alliances, réponses
      aux moments décisifs, ordres de final) passent par liveAct (modules/journal.js) : exécutées dans le hasard de
      l'étape et notées avec leur instant ; avec l'état au départ de l'étape, l'étape se rejoue à l'identique (les
      ordres de final tiraient auparavant dans le hasard de la partie) ;
    - bouton « 🚩 Signaler » en course (met la course en pause), sur le bilan d'étape et dans les options : un
      commentaire, puis un fichier signalement-….json (état de départ, ordres, empreintes de la course, fin du
      journal) ; node tools/replay.js le rejoue et vérifie que la course est identique à celle du joueur ;
    - journal de partie (S.journal, 300 entrées) lisible dans les options : bilans d'étape de mes coureurs et du
      général, ordres donnés, signalements ;
    - test : tests/ui_replay.py joue une étape avec des ordres dans le navigateur, la signale en cours et à
      l'arrivée, la rejoue (identique) et vérifie qu'un rejeu sans les ordres diffère.
  - Fragilités d'architecture traitées, et ancienne interface nettoyée :
    - l'affichage ne touche plus au hasard, par construction : garde dans App.jsx (série rétablie, écran fautif
      signalé) et test qui parcourt tous les écrans (tests/ui_rng_react.py, vérifié en y introduisant un tirage) ;
    - Web Worker : aller-retour centralisé dans le moteur (98-worker.js : stateRestored, workerRun ; le Worker
      exécute exactement ce code) ; un crochet STAGE_DONE remplace la réaffectation de runStageAuto ; test
      d'aller-retour dans un contexte vierge (état, série, données dérivées) ;
    - intégration continue : workflow hebdomadaire « Calibrage » (calibrage 2 × 30 saisons et détecteur sur 12
      saisons, résultats en pièce jointe) ; ./dev.sh calib et le détecteur renvoient un échec (détecteur : seulement
      sur une alerte, plus du double du seuil et au moins trois cas) ; à chaque envoi, en plus : aller-retour du
      Worker, affichage sans hasard et parcours de l'interface ;
    - ancienne interface : src/ui reste (c'est la couche d'application dont React se sert), mais son code d'affichage
      mort est supprimé (ancienne retransmission tvHTML, profil, bande de route, graphique d'écart, maillot virtuel,
      copies de sécurité en HTML, badges, barres et drapeaux en HTML : environ 170 lignes) ; src/shell.html (page et
      feuille de styles de 1 275 lignes) disparaît : seules quatre règles s'appliquaient encore, reprises telles quelles
      (styles calculés de la page vérifiés identiques, sur téléphone et sur ordinateur).
  - Revue d'architecture (failles logiques corrigées) :
    - mode carrière : l'écran de préparation d'étape tirait les consignes de l'équipe dans le hasard de la partie à
      chaque affichage (la course dépendait du nombre de rafraîchissements, et la consigne annoncée pouvait différer
      de celle donnée au départ) : elles sont tirées une fois par étape dans un hasard propre (carTeamOrders) et
      appliquées telles quelles au départ, aperçu affiché ou non ; le nom du directeur sportif ne touche plus au
      hasard ;
    - hachage : mercHash attend un nombre ; deux appels lui passaient une chaîne (directeur sportif de l'équipe,
      incertitude du potentiel en carrière), d'où une valeur constante : tous les directeurs avaient le même
      caractère et l'estimation du potentiel le même biais (dsHash à la place) ;
    - sauvegardes : pendant une course de jeunes en carrière, le monde est en configuration de course (équipes
      temporaires) ; la sauvegarde automatique gardait la copie d'avant la course, mais pas la sauvegarde nommée,
      l'export en fichier, la copie de début de saison ni le repli d'urgence : une partie enregistrée ainsi perdait
      ses vraies équipes. Tous passent désormais par saveText() ;
    - Web Worker : les définitions de courses dérivées de l'état (courses disparues ou créées, catégories, taille
      des effectifs) sont recalculées dans le Worker et au retour (avant : calendrier d'origine dans le Worker) ;
    - migration : l'état est vérifié avant d'être lu ;
    - tests : l'affichage du directeur sportif ne consomme pas de hasard, les directeurs sont variés, l'écran de
      préparation n'appelle plus de fonction aléatoire.
  - Détecteur d'anomalies, troisième série :
    - un groupe coupé ne revient plus d'office en montagne (un leader lâché dans un col s'épuisait à chasser) ; loin
      de l'arrivée, hors de la montée finale, un leader ne se met plus dans le rouge pour suivre : il monte à son
      rythme ;
    - sans directeur sportif automatique, les « ordres » de l'adjoint sont des décisions du coureur lui-même : s'il
      n'en a pas envie, il ne le fait pas, sans « refuser » sa propre idée ni compter une désobéissance (trois
      désobéissances ou plus dans une étape sur neuf, presque toutes de ce faux type) ; une échappée à quelques
      secondes d'un peloton lancé se relève sans discuter ;
    - les leaders du général roulent devant dans le final d'une étape de plaine : l'accordéon d'un rond-point ou
      d'un rétrécissement coupe la queue du peloton, pas eux ;
    - la chasse organisée pour un leader (après une bordure ou une chute) roule à un rythme qu'il tient dans les
      roues : elle ne le vide plus lui-même.
    Sur 12 saisons : maillot qui perd plus de 10 s sur le plat 0,6 % des étapes (33 % au début du chantier) ; leader
    du top 10 qui perd plus de 20 s 6 % ; top 3 qui perd plus de 2 min 0,3 % ; désobéissances 0,5 % ; effondrements de
    leaders en montagne 2,6 % ; toutes les règles du détecteur dans leurs seuils sauf trois étapes plates en ligne à
    52 km/h et deux chronos par vent fort à 58 km/h (sur plus de 1 800 étapes).
  - Détecteur d'anomalies, deuxième série (montagne, contre-la-montre, grands tours) : nouvelles règles
    (effondrement d'un homme du top 5 en montagne, vitesse et écart des chronos, dispersion des chronos, écart
    entre leaders du général en chrono, abandons en masse, grand tour gagné avec plus de 12 min ; GTDBG=course suit
    les meilleurs grimpeurs étape par étape). Ce qu'il a trouvé, et qui est corrigé :
    - un grand tour se gagnait avec 20 min d'avance : au-delà du plafond d'écart, une échappée qui ferait passer
      ses coureurs devant mon leader au général est désormais une menace, même sans « rival » désigné (en début de
      grand tour, le classement ne dit pas encore qui compte ; une échappée prenait 18 min et ruinait le général) ;
    - vitesse en contre-la-montre : seul contre l'air, la vitesse suit la racine cubique de la puissance (exposant
      qui monte vers 1 dans une vraie montée), et la puissance suit la capacité plus une constante (environ 25 %
      d'écart entre le meilleur rouleur et le moins bon, pas 40 % et plus) : un grimpeur de premier plan concédait
      3 à 5 min à un rouleur sur 16 à 34 km ; coureur médian désormais à 6,5 s/km du vainqueur (Tour : 6 à 9) ;
    - un parcours de chrono fait souvent une boucle ou un aller-retour : 85 % du vent moyen y est compensé, et le
      gain aérodynamique du vélo de chrono baisse de 3 % (des chronos plats se gagnaient à 58-62 km/h) ;
    - un grimpeur dans les cinq premiers du général garde sa carte (co-leader) au lieu de se sacrifier.
    Calibrage 45/45 (60 saisons × 2 ; chronos à 49,8 km/h de moyenne). Résultat sur 12 saisons : contre-la-montre anormaux 0 à 1 % (dispersion, écart entre leaders, vitesses), grands
    tours gagnés avec plus de 12 min 0 sur 36 ; reste au-dessus du seuil : un homme du top 5 qui perd plus de 8 min
    en montagne sans chute ni fringale (≈ 5 % des étapes de montagne, surtout un leader lâché dès le premier col qui
    s'épuise à chasser dans les vallées : un jour sans, réaliste mais un peu trop fréquent).
  - Moteur, quatre chantiers :
    - Identité des équipes de l'ordinateur (75-identity.js) : grands tours, classiques, sprint, échappées, et une
      super-équipe (le plus haut standing, de vraies vedettes) ; vedettes de départ, recrutement (marché, transferts,
      néo-pros) orientés vers le profil qui manque ; petites équipes plus offensives ; une équipe encore bredouille
      après le premier tiers d'une course par étapes cherche l'échappée ; sur un grand tour, une équipe de classement
      général laisse son sprinteur à la maison.
    - Gestion de l'effort en contre-la-montre (76-ttpacing.js) : cinq allures (prudent, régulier, à bloc, départ
      prudent puis fin à bloc, tout pour la montée), limite du jour selon l'endurance, la spécialité, la distance et
      la fraîcheur (avec une incertitude), réserve qui se vide au-dessus : à sec, le coureur explose ; temps
      intermédiaires au tiers et aux deux tiers ; conseil de l'adjoint au briefing, bilan « Le chrono de mes coureurs ».
    - Fraîcheur mentale (77-fresh.js) : usée par les jours de course, les grands rendez-vous et le rôle de leader,
      libérée par une victoire, reconstituée par le repos et l'hiver ; un coureur usé perd un peu de forme du jour et
      devient irrégulier ; coupure de deux semaines (fiche coureur), alerte sur l'accueil ; l'ordinateur ménage ses
      coureurs usés.
    - Bilan tactique (78-tactics-review.js) : ce que les autres équipes ont fait (rancunes, alliances, coalitions),
      vos consignes (km en tête, attaques, refus), et où le général se joue (étapes où votre leader a perdu ou repris
      du temps, étape qui a fait le leader).
  - Moteur, nouvelles mesures réelles dans la calibration (44 au lieu de 40) : porteurs du maillot de leader d'un
    grand tour (≈ 5), équipes qui gagnent une étape (≈ 8 sur 18), écart maximal de l'échappée sur le plat (≈ 4 min),
    distance de reprise (≈ 17 km). Corrections : une échappée reprise très tôt laisse place à une nouvelle bagarre ;
    l'échappée n'est « partie » qu'avec une minute d'avance ; les échappés roulent un peu en dedans loin de l'arrivée ;
    le peloton se relève quand il reprendrait une petite échappée beaucoup trop tôt. Contre-la-montre par équipes :
    les coureurs à la peine sautent leurs relais. Grands tours : phases (on économise la première semaine, on attaque
    la troisième et sur la dernière étape de montagne), équipes qui renoncent au général pour viser les étapes.
    Vent qui tourne en cours d'étape (nouvelles portions exposées, vent de face devenu de dos). Chutes plus probables
    pour les mal placés sur les routes étroites. Dernière côte des étapes vallonnées des courses par étapes rejouée
    au détail. Maillot à pois : chasseurs plus nombreux, cols de passage mieux payés en grand tour (+40 %, réglage de jeu).
  - Équipement (fichier 58-equipment-plus.js) : trois nouveaux partenaires (roues : aéro, légèreté, rigidité au
    sprint ; pneus : rendement, robustesse, adhérence sous la pluie ; nutrition : assimilation, récupération entre
    étapes) ; effets affichés en secondes sur des parcours de référence (offres, matériel actuel) et estimation du
    matériel du jour sur l'étape ; pression des pneus, petit braquet pour les murs, vélo de rechange en haut des
    cols (2 k€) ; mécaniciens (staff) et ennuis mécaniques en course ; soufflerie et étude posturale par coureur
    (25 k€, chrono plus rapide deux saisons) ; marque préférée des vedettes et quatre courses d'adaptation à un
    nouveau vélo ; offre anticipée d'une meilleure marque après une grande victoire.
  - Marge du sprint : le meilleur sprinteur gagne 36 à 37 % des sprints massifs (contre 31 %).
  - Vue du ciel : chutes, crevaisons, ennuis mécaniques, attaques, bordures, échappées reprises et moments décisifs
    sont montrés sur la route (cercle qui pulse sur le coureur concerné, icône, nom) ; le réalisateur va filmer
    ceux qui touchent vos coureurs, un favori ou le final.
  - Héritage (Statistiques → Héritage, fichier 59-legacy.js) : score de dynastie (grands tours, classiques,
    étapes, maillots, podium UCI, saisons en WorldTour) et sa courbe, grands succès, vos coureurs devenus
    légendes (🌱 formés à l'académie), neuf distinctions, panthéon des directeurs (vous, ceux de l'ordinateur en
    poste et ceux partis au carrousel). Reconstruit à partir des résultats pour une partie déjà commencée.
  - Vestiaire (onglet Équipe, fichier 60-locker.js) : caractère de chaque coureur (capitaine né, fidèle, égoïste,
    tête brûlée, timide, ambitieux, équilibré) et leadership ; capitaine de route (consignes mieux appliquées quand
    il court, moral du groupe, médiations plus sûres) ; objectifs de saison visant une course précise (« leader à
    … ») et ambitieux déçus s'ils n'y sont pas ; promesses de rôle sur une course, tenues ou rompues, et confiance
    du groupe en votre parole ; parrainage d'un jeune pro par un ancien ; rivalités de leaders à trancher ;
    frustrés qui se plaignent dans la presse ; réunions d'équipe (remobiliser, recadrer, écouter), une toutes les
    quatre semaines.
  - Négociations (fichier 61-negotiation.js) : agents (requin, conciliant, de carrière, ou en famille pour les
    jeunes), coureurs cotés courtisés par d'autres équipes, clauses (prime de victoire payée à chaque succès, rôle
    de leader garanti sur une course, clause libératoire qu'une équipe riche peut lever en fin de saison),
    contre-propositions de l'agent en trois tours au plus. L'adjoint négocie comme avant.
  - Préparation physique (onglet Équipe et fiche coureur, fichier 62-physio.js) : plan de saison par coureur vers
    ses courses objectifs (foncier, intensité, affûtage, récupération), appliqué chaque semaine, avec un pic plus
    haut quand l'affûtage a été préparé (jusqu'à +5 de forme visée) ; plans automatiques vers les objectifs ; tests
    en laboratoire (seuil, W/kg, VO2max, profil 5 s à 20 min, toutes les six semaines) ; blessures et maladies
    typées (fracture, plaies, tendinite, virus, covid), maladies d'hiver et tendinites de surcharge pour tous,
    médecin-chef spécialisé, reprise anticipée avec risque de rechute, infirmerie ; fatigue des déplacements entre
    régions éloignées (toutes les équipes) ; chambre chaude pour s'acclimater à la chaleur.
  - Course plus vraie (fichier 63-racereal.js) : délais selon le type d'étape et la vitesse du vainqueur ; le
    gruppetto calcule et accélère quand il risque l'élimination ; au-delà de 20 % de coureurs hors délais, repêchage
    avec 20 points de pénalité au classement par points. Radio-course : les écarts affichés au directeur sportif
    viennent de pointages (tous les 5 km, plus souvent dans le final), avec une petite erreur, « ≈ » pour un
    groupe pas encore pointé ; option « écarts exacts ». Abandons tactiques dans les grands tours (sprinteurs après
    la dernière étape plate, leaders distancés qui visent un autre grand tour, un jour de repos), et pour vos
    coureurs entre deux étapes. La file des voitures (ordre, dépannage neutre, voiture derrière l'échappée) existait
    déjà.
  - Métier (fichier 64-metier.js) : temps d'antenne partagé pendant la retransmission (échappée, groupes en chasse,
    équipes qui mènent le peloton, arrivée et podiums), pondéré par l'audience (grands tours ×3, WorldTour ×1,5),
    payé par le sponsor après chaque course et pris en compte pour sa confiance en fin de saison (Bureau →
    Sponsor). Jeux olympiques les années bissextiles : contre-la-montre (deux coureurs par pays) puis course en
    ligne (quatre), médailles, primes, palmarès et héritage. À domicile : un coureur qui court dans son pays est un
    peu plus motivé (forme du jour +2 sur une course d'un jour, +1 sur une course d'une semaine, rien sur trois
    semaines de grand tour) et gagne plus de popularité s'il brille ; signalé au briefing.
  - Tests automatiques des nouveautés dans `tests/features.js` (moments, consignes, rejeux, directeurs, offres,
    carrousel, presse, stages, tests d'effort, forme).
- v5.0 — explications, récit, IA de course, sprint simulé, base de données ouverte, une seule interface :
  - Bilan d'étape : pourquoi ils ont lâché, sprint perdu ou gagné (placement, train, lancement, enfermement),
    échappée reprise ou allée au bout, raisons des désobéissances, moments décisifs. Récit des courses confiées à
    l'adjoint. Le film de la saison (Statistiques → Film).
  - Découverte progressive : presse, planification, staff, équipementiers, histoires et académie se débloquent au
    fil de la première saison (l'adjoint s'en charge en attendant).
  - IA : peloton bien désigné dans les finals ; écarts mesurés en temps de passage (justes en montée) ; poursuite
    par projection du point de jonction ; les favoris roulent eux-mêmes derrière l'échappée sur la dernière montée.
  - Sprint simulé au quart de seconde sur le dernier kilomètre ; ordres de sprint (lancement long ou court, dans la
    roue d'un sprinteur adverse).
  - Progression décimale liée à la charge de course ; poids de forme (kilos de l'intersaison, coût en montée) ;
    secteurs pavés de 1 à 5 étoiles.
  - Base de données ouverte : export / import complet (coureurs et caractéristiques, équipes, courses, parcours),
    ajout de coureurs ; parcours réels importés en GPX.
  - Une seule interface (React) ; ≈ 2 080 lignes de l'ancienne interface supprimées ; intégration continue GitHub.
  - Calibration 2 × 60 saisons.
- v4.15 — classiques réalistes et recalibration (40 mesures, dont 7 nouvelles) :
  - Diagnostic : les classiques étaient gagnées par des outsiders (favoris vainqueurs : 6 % sur les monts pavés, 8 %
    dans les Ardennes ; réel ≈ 80-90 %). Les équipes désignaient leur leader sur une seule caractéristique (7 des 10
    meilleurs du parcours couraient en équipiers), l'échappée n'était pas contrôlée, et les favoris s'éparpillaient
    sur les pavés.
  - Classiques d'un jour : favoris et leaders d'après l'aptitude au final du parcours (courseScorer), co-leaders en
    carte libre, sprinteur désigné seulement s'il peut suivre ; contrôle de l'échappée pour la reprendre vers 50 km ;
    les favoris roulent eux-mêmes dans le final ; sélection par le plus fort sur les murs pavés et la dernière côte ;
    les leaders se regardent derrière un favori parti seul ; dernier mur à 14-16 km, côtes ardennaises resserrées.
  - Jours de course : l'IA compte la course à venir (le plus chargé passe de ≈97 à ≈91 jours ; réel 85-89).
  - Jeunes : progression plus rapide jusqu'à 23 ans (2 moins de 23 ans dans le top 20 ; avant 0,5).
  - Chasseurs de maillot de la montagne plus nombreux (70 %).
  - Bilan d'étape : « pourquoi ils ont lâché » (origine du rythme, état du coureur, conseil).
  - Calibration 2×30 saisons : 40/40 sur les deux graines.
- v4.14 — les coureurs du joueur courent d'eux-mêmes. Avant, sans DS automatique, ils attendaient les ordres :
  personne ne chassait, ne suivait, ne profitait d'une bordure (et c'était aussi le cas des coureurs de l'académie
  et de l'équipe du joueur dans le banc de calibrage). Désormais ils jugent la course comme ceux des autres équipes,
  selon leur consigne ; un ordre radio ou une consigne conditionnelle du joueur prime jusqu'à « retour à la
  consigne ». Sans réponse à un appel, le coureur choisit lui-même la bonne option (les caractères marqués suivent
  leur pente) ; une alliance proposée est jugée par les coureurs. Le DS automatique ne fait plus que répondre aux
  appels à la place du joueur. Mesure sur 9 classiques : sans rien toucher, place moyenne 12,4 contre 15,2 avec le
  DS auto (avant : 22 contre 16), au niveau des équipes de l'ordinateur de même force. Sans DS automatique, l'équipe
  du joueur suit exactement la logique d'une équipe de l'ordinateur ; le DS automatique y ajoute ses consignes
  radio. Calibrage 33/33 sur les deux séries (30 saisons).
- v4.13 — chantier de la critique. Clause de leader dans les contrats (offerte par une équipe où tu es parmi les
  trois meilleurs, ou négociée : chance selon statut et agent), offres et transferts d'équipes plus modestes qui
  font de toi leur leader ; en course, la clause fait de toi le leader (ou le sprinteur désigné sur le plat). Talent
  à la création (modeste, prometteur, doué, phénomène). L'argent sert : entraîneur personnel, ostéo et nutritionniste,
  soufflerie, stage privé en altitude, aide au club formateur. Écran Entraînement en deux onglets (Entraînement /
  Corps et staff), menu Plus réduit à quatre entrées (palmarès et génération, image, vie et argent, options et aide).
  Déclin : vérifié contre le monde (même rythme ; âges du top 30 et des retraites réalistes), pas de changement.
  « Moments clés » s'arrête à la distance de la tête de course, cohérente avec l'écran du final.
  Parties jouées : actions du final remontées sous la route (visibles sans défiler), message de course qui s'efface
  seul, étiquettes d'écarts qui ne se chevauchent plus, retour au bureau depuis les messages, écran Vie simplifié
  tant qu'on vit chez ses parents. Talents plus marqués (un « doué » ne tombe plus sur un potentiel de modeste).
  Gérone +12 % d'entraînement, Andorre +6 %. Le moral du coureur revenait deux fois par semaine vers la normale.
  Nouveau test tests/play_react.py : parties jouées par de vrais clics (directeur puis carrière).
- v4.12 — audit de cohérence (carrières complètes simulées de 16 à 36 ans). Corrigé : fatigue de course comptée
  deux fois (forme des pros bloquée vers 50), moral sans retour à la normale (il tombait sous 20), équipier puni
  pour sa place alors qu'il a fait son travail, interviews de « contre-performance » pour un équipier, progression
  des jours de course qui annulait le déclin après le pic, coureur épuisé sélectionné quand même, pro « anonyme »,
  pro qui reste chez ses parents (question du logement au premier contrat), compagne tirée dans les prénoms de
  coureurs, tensions de couple trop rapides, train de vie modeste trop cher pour un néo-pro. Le héros démarre
  parmi les bons cadets de sa région. Guide « Comment ça marche » dans les options du mode carrière.
- v4.11 — mode carrière, passe 7 : fin de carrière et après (moteur 49-career-end.js). Record de l'heure (une
  tentative par saison, niveau de la mer ou altitude), retraite choisie dès 33 ans et imposée à 39, bilan, rêves
  d'enfant accomplis ou non, biographie, reconversion (directeur sportif, fondateur d'équipe, consultant) et
  ouverture du mode directeur : l'équipe (à ton nom si tu la fondes, budget gonflé par tes économies) et ton ancien
  coureur dans les légendes du nouveau monde.
- v4.10 — mode carrière, passe 6 : vie hors vélo (moteur 48-career-life.js, écran Vie). Lieu de vie (parents,
  région, Gérone, Andorre, Monaco : entraînement, forme, impôts, loyer, moral), train de vie, placements de l'épargne,
  dettes qui pèsent sur le moral, couple et enfants, priorité vélo ou famille et tensions dues aux absences, crise de
  couple, naissance pendant une course, l'ami qui monte une marque de vélos.
- v4.9 — mode carrière, passe 5 : réputation (moteur 47-career-rep.js, écran Image). Popularité, relations avec la
  presse, abonnés, style de course déduit de tes courses (attaquant, gagneur, finisseur, équipier de l'ombre),
  déclarations d'après-course (humble, ambitions à tenir, pique au rival, langue de bois), surnom, statut, réseaux
  sociaux (popularité contre polémiques), sponsors personnels (argent contre obligations) et rang parmi les légendes.
  La popularité augmente les salaires proposés et, au-delà de 70, la place dans les sélections pros.
- v4.8 — mode carrière, passe 4 : corps et santé (moteur 46-career-body.js). Hygiène de vie (stricte, normale,
  relâchée), poids visé dès 19 ans (gain en montée contre perte sur le plat, sprint et pavés ; trop maigre = blessures
  et maladies), maladies d'hiver, rééducation prudente ou accélérée avec risque de rechute, déclin modulé par
  l'hygiène, caractère (mental fragile, régulier, équipier modèle, leader né…) qui pèse sur moral, forme et confiance,
  courses des rêves qui motivent. « Demander ma chance » passe par le moteur (type de directeur sportif, confiance,
  forme, caractère). Nouveau test tests/career_impact.js : chaque choix du joueur, joué contre son contraire sur les
  mêmes graines, doit changer le résultat.
- v4.7 — mode carrière, passe 3 : chez les pros (moteur 45-career-team.js, écran Équipe). Directeur sportif
  avec sa personnalité (paternaliste, exigeant, calculateur, joueur) et sa confiance : il juge chaque course
  (consigne respectée, attaque pour soi au lieu d'aider — pardonnée seulement sur un podium —, résultats, panache
  pour le « joueur »), et la confiance pèse sur la sélection et sur la carte libre accordée. Coéquipiers : leader,
  rival interne (même profil, même niveau), amitiés et tensions selon le travail rendu, équipier fidèle qui te suit
  en cas de transfert. Transferts : offres en cours de saison (selon niveau, visibilité, agent, confiance), directeur
  sportif qui change d'équipe et veut t'emmener. Changer de profil : environ deux saisons d'entraînement ciblé.
  Ordres radio du joueur suivis en course (rc.carRadio). Simulation du mode directeur inchangée.
- v4.6 — course plus lisible et écran stable. Ordres expliqués : chaque ordre radio avec ce qu'il fait et ce
  qu'il coûte, regroupés (attaquer, rouler, économiser, ravitaillement) ; sur chaque coureur, sa consigne (et son
  explication), l'ordre radio en cours (annulable d'un tap) et ce qu'il fait en ce moment (mène à bloc, abrité dans
  les roues, en pleine attaque, dans le rouge…) ; boutons du final avec leur effet. Écran stable : hauteurs fixes
  (groupes et radio-course défilent dans leur cadre, graphiques et lignes réservés), cartes des coureurs dans un
  ordre fixe, décisions (appel radio, échappée, alliance) et annonces dans un panneau flottant au-dessus des
  commandes ; seuls l'entrée dans le final et l'arrivée remontent l'écran, une fois.
- v4.5 — mode carrière, passe 2 : les espoirs (19-22 ans). Équipe formatrice, réserve d'une équipe pro ou club
  amateur ; calendrier espoirs de 11 courses (classiques, Ronde, Petite Boucle, Tour de l'Avenir et Mondiaux sur
  sélection nationale, jeunes pros aux grands rendez-vous) ; agent (sérieux, gourmand ou ami de la famille :
  commission, nombre d'offres, salaires) ; stage chez les pros en août (jusqu'à 4 courses pros) ; offres de contrat
  pro, ou une saison espoir de plus ; puis vie de pro : programme de courses décidé par le directeur sportif
  (rotation, Grands Tours aux meilleurs), courses pros en direct (un seul coureur piloté dans le vrai peloton,
  résultats comptés comme les autres), salaire et épargne, renouvellement de contrat. La génération suivie progresse
  chez les espoirs et passe pro chaque hiver. Code : carrière découpée en quatre fichiers (41 à 44), gain
  d'entraînement commun au monde pro et à la carrière (`trainGain`), test `tests/career.js` (./dev.sh carriere),
  formatage de l'interface React ajouté à ./dev.sh fmt. Simulation du mode directeur inchangée.
- v4.4 — mode carrière, passe 1 (moteur 41-career.js, écrans career/) : partie séparée (deux emplacements de
  sauvegarde, passage d'un mode à l'autre sans rien perdre). Création du coureur à 16 ans (nom, nation, caractère,
  profil, gabarit, rêves d'enfant, études) avec potentiel et taille adulte cachés ; croissance jusqu'à 19 ans (chaque
  kilo change le profil) ; cadets puis juniors : calendrier de 8 à 11 courses (régionales, coupe, championnat
  national, internationales, Mondiaux juniors sur sélection), courues en direct (le joueur ne pilote que son
  coureur, toujours obéissant ; ses équipiers suivent le directeur sportif du club, qui fixe les rôles ; on peut
  demander sa chance), simulées ou sautées ; entraînement (plan, volume, blessures, surmenage), études et bac,
  changement de club, génération suivie (classement, duels) qui rejoint ensuite le vivier du monde pro ; le monde pro
  tourne autour (courses dans le Web Worker). Moteur de course : un seul coureur piloté (sim.carId), simulation du
  mode directeur inchangée.
- v4.3 — Histoires (écran 📖, moteur 40-stories.js) : arcs narratifs nés du caractère des coureurs et des
  résultats, avec une décision à prendre (option par défaut à l'échéance de trois semaines) : bête noire (duels
  comptés, rivalité attisée ou non), deux coqs (choisir le leader ou laisser la route décider), la pépite (protéger,
  lancer, prolonger), le vieux lion (tournée d'adieux, saison de plus), l'équipier frustré, la tête brûlée. Effets
  par les leviers existants (moral, discipline, ambition, relations, promesse, envie de partir, contrat, retraite) ;
  hasard propre aux histoires (série de courses inchangée). Histoires visibles dans « À traiter » et la fiche coureur.
- v4.2 — tes vrais noms (Options → « Tes vrais noms ») : équipes (nom, abréviation, couleur), coureurs (prénom,
  nom, recherche), courses (avec retour au nom d'origine). L'historique suit : palmarès, records, mercato, légendes,
  objectifs (moteur : 39-names.js ; les noms de courses sont gardés dans S.names car le calendrier est reconstruit
  chaque saison). Fichier de noms à exporter, modifier sur ordinateur et réimporter (seuls les changements sont
  appliqués ; échange de deux noms d'équipes possible). Simulation identique.
- v4.1 — course en direct au bon rythme : « Rythme auto » (activé par défaut) accélère quand il ne se passe rien
  (×600 en milieu d'étape calme, ×150 pendant la bagarre pour l'échappée, ×45 sur pavés, cols et à l'approche du
  final) et revient instantanément à la vitesse choisie dès un moment fort, un appel ou un souci d'un de vos coureurs ;
  le final garde son ralenti. Moments forts en bandeau flottant au-dessus des commandes, visibles où que l'on soit
  dans la page (vibration brève quand ils concernent votre équipe). Étape d'environ 4 minutes sans rien toucher.
- v4.0 — l'interface React devient le jeu principal (même adresse, mêmes sauvegardes) : derniers morceaux de
  l'ancienne interface convertis (fiche d'une équipe, Mondiaux, pictos d'étapes, difficultés et « Ce qui va décider
  l'étape »). L'ancienne interface ne sert plus que de couche de commandes (mêmes fonctions de jeu).
- v4.0-α8 — chantier moteur, étape 1 (mesure) : profil d'une saison (0,2 s par étape sur serveur ; physique 42 %,
  plans d'équipe 24 %, décisions 14 % ; aucun goulot isolé, micro-optimisations sans gain mesurable, donc non
  gardées). Banc d'essai dans Options (« Vitesse du moteur ») : six étapes d'une partie à part, dans un Web Worker,
  pour mesurer la vitesse réelle de l'appareil. Simulation identique.
- v4.0-α7 — final de course repensé pour le téléphone : dans les 15 derniers km l'écran bascule en mode final
  (décompte, carte des groupes jusqu'à la ligne avec bornes et difficultés, écarts avec tendance ▼/▲, puis « Mes
  cartes pour le final » : la meilleure carte de chaque groupe, deux jauges et 2-3 ordres radio selon la situation,
  dernière réponse radio, ordres d'équipe) ; retransmission, groupes et radio-course repliés. Vibration à l'arrivée.
  Mêmes ordres moteur qu'avant : simulation identique.
- v4.0-α6 — interface React : statistiques (10 onglets : saison en cours ou passée, courses, records, UCI coureurs,
  watts, palmarès, rivaux avec courbe SVG, légendes, bilan, équipes), presse (notoriété, interview, popularité,
  revue de presse), options (sauvegardes, copies de sécurité, mode essentiel, renommage, nouvelle partie, guide),
  écran de démarrage et bulles « premiers pas » convertis en composants. Tous les écrans sont désormais en React.
- v4.0-α5 — interface React : gestion (sponsor et objectifs, finances, staff, historique, adjoint et délégation,
  équipementiers, carrière et offres d'emploi, image de l'équipe) et messages (importants ou tous, marqués lus
  après affichage) convertis en composants.
- v4.0-α4 — interface React : marché (libres, fins de contrat, sous contrat, suivis, mercato ; filtre de profil,
  profils de l'effectif, demande, indemnité, pastilles d'aide à la décision) et académie (espoirs avec charge,
  mentor, programme, entraînement, tests, stagiaires ; calendrier et résultats espoirs ; vivier ; anciens)
  convertis en composants. Bouton « danger » pour les actions irréversibles.
- v4.0-α3 — interface React : calendrier (prochaine action, courses et espoirs, atout de l'équipe, courses
  importantes) et planification de la saison, sélection d'une course (barre d'actions fixée en bas), briefing
  (profil, ce qui va décider l'étape, matériel et ravitaillement, consignes, chrono par équipes, plan de course,
  ordres conditionnels, départ), résultats d'étape (bilan, arrivée, analyse, désobéissances, classements, résumé
  à copier, puissances) et voile de progression des courses confiées à l'adjoint convertis en composants.
- v4.0-α2 — interface React : accueil (prochaine action, à traiter, situation, rivaux, nouvelles), effectif
  (liste triable en cartes sur téléphone ou en tableau complet, plans d'entraînement, demande d'augmentation) et
  fiche coureur (onglets Fiche / Carrière / Palmarès, puissance, actions, négociation avec chance estimée,
  relations, courbe de progression, records) convertis en composants. `src/react/screens/`.
- v4.0-α1 — interface React (en cours, publiée à part ; le jeu principal reste l'interface classique) :
  - `src/react/` (JSX, Tailwind CSS v4, icônes lucide intégrées), assemblé par `./dev.sh react` en
    `dist/react.html` avec esbuild. Le moteur est inclus tel quel (zéro changement de simulation).
  - Converti en composants : en-tête, navigation (barre du bas sur téléphone, onglets sur grand écran), fenêtres,
    course en direct complète (retransmission, profil de l'étape, groupes sur la route, écart, final et
    photo-finish, peloton, mes coureurs avec jauges, négociations, alliances, ordres d'équipe, radio d'un coureur,
    radio-course, commandes de vitesse fixées en bas).
  - Écrans pas encore convertis : affichés par l'ancienne interface dans l'application React (mêmes fonctions,
    mêmes boutons) — rien n'est perdu pendant la conversion. `tests/ui_smoke_react.py` : saison complète sans
    erreur.
- v3.15 — bilan « pourquoi » de la saison et rangement du code (simulation inchangée) :
  - Fin de saison : message et carte « 🔎 Pourquoi la saison » (Stats) — rang et évolution, d'où viennent les
    points (dépendance à un coureur), victoires, objectifs et confiance du sponsor, recettes et dépenses, progression
    de l'effectif, coureurs surchargés (80 jours et plus), position pour la licence. Saisons précédentes repliées.
  - Code rangé par domaine (empreinte identique) : finances, staff et sponsor dans 19-economy ; entraînement des IA
    dans 20-ai-season ; transferts IA dans 26-mercato ; objectifs du sponsor dans 22-goals ; académie dans
    31-academy ; nouveaux fichiers 36-inbox (messages), 37-relations, 38-review (bilans). `tools/split.py` sait
    ajouter à un fichier existant. Carte « Où changer quoi » de docs/ARCHITECTURE.md complétée.
- v3.14 — mode normal plus exigeant sur une longue carrière (équipes IA et calibration inchangées) :
  - Part variable du sponsor réduite (0,15 k€/semaine par point de confiance au lieu de 0,23 ; 0,0015 par point
    UCI au lieu de 0,004) : le succès ne s'autofinance plus aussi vite.
  - Staff 2,5 fois plus cher (100 à 900 k€/an selon le niveau) : renforcer entraîneurs, médecins et recruteurs
    devient un vrai choix économique.
  - Banc de l'adjoint sur 8 saisons : en normal, équipe déléguée 10e-12e (équipes IA voisines 10e-12e ; avant
    5e-6e) ; facile 9e-10e ; difficile ≈16e avec licenciements : il faut gérer soi-même.
- v3.13 — roadmap v4.0, étape 4 : mécaniques visibles (simulation inchangée) :
  - Négociation : chance estimée d'accord et ce qui la compose (salaire et rang de l'équipe, promesse, notoriété,
    image, statut ProTeam, durée, attachement à son équipe), mise à jour en bougeant le curseur ; calculée sur le
    salaire demandé estimé, le seul que voit le directeur sportif (moteur : negoChance, partagée avec negotiate).
  - Course : une crevaison dit le temps perdu et pourquoi (place de la voiture dans la file, dépannage neutre,
    voiture derrière l'échappée, retour à l'abri des voitures) ; bilan d'étape « Ce qui a pesé » (crevaisons,
    chutes, pénalités de mes coureurs).
  - Licence : en ProTeam, chances d'invitation à un Grand Tour et à une grande course (wtInviteOdds).
- v3.12 — roadmap v4.0, étape 3 : l'adjoint (simulation inchangée hors texte des messages) :
  - Nouveau banc `./dev.sh adjoint` (tests/adjoint.js) : partie entièrement déléguée, courses dirigées par
    l'adjoint, comparée aux équipes IA de standing voisin.
  - Constat (corrige le diagnostic précédent, faussé par un banc où l'équipe du joueur ne courait pas) : en
    difficulté normale, l'équipe déléguée finit en moyenne 5e-6e sur 18 (équipes voisines : 11e-12e) et garde
    2 à 4 M€ de réserve ; en difficile, 14e, avec des licenciements. L'adjoint est compétent ; la difficulté
    normale est plutôt généreuse sur une longue carrière.
  - Les rapports de l'adjoint expliquent ses choix : motif d'une augmentation accordée ou refusée, d'une
    prolongation, d'un recrutement (niveau estimé, salaire), coût d'un renfort de staff.
- v3.11 — roadmap v4.0, étape 2 : monde de départ en régime de croisière :
  - À la création, chaque coureur d'équipe reçoit le niveau qu'aurait un coureur du même âge formé par le jeu
    (R.initAge, mesuré sur des parties de 14 saisons) ; ses contrats ont été signés une ou deux saisons plus tôt.
  - Résultat sur 25 saisons (deux graines) : niveau du peloton, nombre de coureurs à 80+ (≈100-120) et masse
    salariale (≈4 500-5 000 k€ par équipe IA) stables dès la première saison. Avant : 36 coureurs à 80+ au départ.
  - Calibration 2×30 saisons : 33/33.
- v3.10 — roadmap v4.0, étape 1 (socle ; aucun changement de simulation, empreinte identique) :
  - `src/engine/00-params.js` : les principaux leviers du moteur réunis et commentés (objet `R`) ;
    `./dev.sh reglages` génère `docs/REGLAGES.md` (ces leviers et l'inventaire des autres constantes).
  - `docs/SOURCES.md` : origine de chaque fourchette de calibration (sourcée, dérivée, estimée, à l'échelle du
    jeu). Correction : abandons par étape de Grand Tour 0,8–2,1 (l'ancienne borne contredisait celle des
    arrivants). Écart relevé : le coureur le plus chargé court ≈97 jours, contre 85-89 en vrai.
- v3.9 — vers une version finale : sauvegardes et longues carrières :
  - Sauvegardes : chargement d'un fichier depuis l'appareil ; import vérifié (une sauvegarde invalide ne touche plus
    la partie en cours) ; si la sauvegarde est illisible au démarrage, reprise automatique à la dernière copie de
    sécurité ; stockage protégé demandé au navigateur ; date du dernier fichier téléchargé dans les options et rappel
    sur l'accueil en début de saison.
  - Partie test de 25 saisons (sans erreur, ≈22 s par saison simulée, sauvegarde compressée < 500 Ko) : le niveau
    du peloton monte les premières saisons puis se stabilise (top 10 ≈86). Les salaires suivent désormais ce niveau
    (S.lvl) : masse salariale stable (±5 %) au lieu de +18 %.
  - Calibration 2×30 saisons : 33/33.
- v3.8 — course de montagne plus réaliste, maillot de la montagne recalé :
  - Diagnostic : les leaders du général se retrouvaient devant dès le début des étapes de montagne (ils suivaient
    toutes les attaques de la bagarre pour l'échappée, et des coureurs du top 10 étaient envoyés dans l'échappée),
    puis raflaient les points des cols intermédiaires.
  - Un leader ne suit plus que les attaques qui comptent : un favori, un rival à moins de 5 min au général, ou tout
    ce qui bouge dans le final. Un coureur du top 10 au général n'est plus envoyé dans l'échappée.
  - Calibration 2×30 saisons : 33 mesures sur 33 dans les plages réelles, pour la première fois. Maillot de la
    montagne gagné par un coureur du top 10 : 0,41 et 0,46 (réel 0,2-0,55 ; avant ≈0,65).
- v3.7 — licence WorldTour qui pèse, maillot de la montagne :
  - Relégation : clause du sponsor (−12 % d'apport), confiance −15, moral −8, les leaders ambitieux font jouer leur
    clause de sortie (aussi dans les équipes IA). Promotion : +8 % d'apport, moral +6. Une ProTeam attire moins les
    coureurs cotés (−5 à −12 points de chance de signature). Dernière saison du cycle : alertes en semaines 20 et 34.
  - Maillot de la montagne : barèmes propres à chaque Grand Tour (Tour : arrivées au sommet doublées ; Giro : gros
    écart pour le premier ; Vuelta : peu de places classées). Le chasseur de maillot se bat pour l'échappée (contre
    jusqu'à 3 min au pied d'une montée) et, repris, se relève pour la suivante : il perd du temps au général. Un
    leader au général ne contre plus dans la première partie d'une étape.
  - Calibration 2×30 saisons : maillot de la montagne gagné par un coureur du top 10 ≈0,65 (avant ≈0,70 ; réel
    ≈0,25-0,55) ; tout le reste dans les plages réelles. Les leaders marquent encore beaucoup dans les cols
    intermédiaires quand la course explose tôt : piste suivante.
- v3.6 — licences WorldTour, file des voitures et commissaires (engine/35-officials.js) :
  - 13 licences WorldTour attribuées sur un cycle de trois saisons (points UCI cumulés) ; relégation ou promotion
    en fin de cycle (moral de l'équipe ±). Les équipes WorldTour vont partout, les 2 meilleures ProTeams de la saison
    sont invitées d'office ; les autres dépendent de la réputation et de la confiance du sponsor.
  - File des voitures : ordre selon le meilleur coureur au général de chaque équipe (classement UCI pour les
    classiques). Une crevaison coûte plus cher quand la voiture est loin dans la file ou le coureur hors du peloton.
  - Commissaires : ravitaillement interdit dans les 20 derniers km (20 s + amende), abri derrière la voiture
    sanctionné parfois (20 s + amende). Pénalités ajoutées au temps à l'arrivée et signalées en course.
  - Interface : statut WorldTour sur l'accueil, classement des licences dans Stats, place de la voiture en direct.
  - Calibration 2×30 saisons : toutes les mesures dans les plages réelles sauf le maillot de la montagne (inchangé).
- v3.5 — interface et aide à la décision (aucun changement de simulation : empreinte identique) :
  - Course en direct : résumé « en bref », peloton toujours affiché, cartes de mes coureurs triées (jauges Fond, Jus,
    Alimentation), radio-course alignée et colorée, ligne de mon meilleur coureur dans le final.
  - Briefing : carte « Ce qui va décider l'étape » (final, grands cols, pavés, vent, météo) et adversaires à surveiller.
  - Résultats d'étape : bilan (meilleur coureur, général, coureurs vidés, abandons, étape suivante), puissances repliées.
  - Accueil (actions pleine largeur), effectif (jauges nommées), marché (badges besoin / prix / âge, profils de
    l'effectif), calendrier (atout de l'équipe), classement UCI (écart à l'objectif du sponsor), gestion (ordre par
    importance, projection des flux réguliers), fiche coureur (terrains de prédilection, grille de saison), messages
    (par semaine, icônes, regroupements), presse, planification (6 courses dépliées, meilleurs candidats), vivier
    (badges). Aides calculées uniquement sur ce que voit le directeur sportif (ui/08-insights.js).
  - Maillot de la montagne : trois pistes testées et abandonnées (chasseurs plus offensifs : échappées trop
    victorieuses ; points des cols intermédiaires réservés aux hommes de tête : sans effet). Les leaders du général
    marquent surtout aux arrivées au sommet : écart toujours ouvert (≈0,73 contre ≈0,3).
- v3.4.1 — code (aucun changement de jeu : empreinte de simulation identique) :
  - `./dev.sh` : check (≈ 1 min, empreinte exacte), test, calib (deux graines en parallèle), impact, prodiges,
    play, profile, accept, fmt. Guide du code : docs/ARCHITECTURE.md.
  - tests/fingerprint.js : deux saisons à graine fixe hachées ; toute optimisation doit la conserver.
  - Fichiers découpés par rôle : 08-stage-sim (boucle), 08b-decide (décisions), 08c-physics-tick (physique,
    incidents), 34-jerseys (maillots) ; interface 04-race (briefing), 04b-live (direct), 04c-results (après l'étape).
  - Petites optimisations sans effet sur les résultats (groupes devant et équipes devant calculés une fois par pas,
    score du peloton calculé une fois par groupe) ; correction d'une erreur de type (téléchargement).
- v3.4 — final des étapes en direct (src/engine/33-finale.js) et maillot de la montagne :
  - Carte « Final » dans les 15 derniers km : compte à rebours (en mètres sous la flamme rouge), ce qui reste à
    franchir (dernière difficulté, secteurs pavés, arrivée en côte ou au sprint), la tête, le peloton et les
    lâchés qui comptent (mes coureurs, favoris) avec leurs écarts, les équipes qui mènent ou roulent, la tendance
    de l'écart tête/peloton et sa projection (« jonction prévue vers 2,3 km », « la tête devrait garder ~12 s »),
    les trois derniers faits marquants.
  - Annonces aux points de passage (10 km, 5 km, 3 km, flamme rouge) avec la situation de course (bandeau et
    radio-course) ; ralenti automatique à 8 km puis à 1,6 km (le joueur peut réaccélérer).
  - Photo-finish : ordre d'arrivée du premier groupe, apparition un par un, écarts lus sur la ligne (un boyau, une
    demi-longueur, une longueur…) pour un sprint, en secondes pour une arrivée en côte, avance du vainqueur en
    solitaire ; mes coureurs déjà arrivés. Rien ne tire au hasard : la course est la même, mieux racontée.
  - Maillot de la montagne : un chasseur de maillot désigné par équipe pour toute la course par étapes (déjà bien
    classé, ou meilleur grimpeur d'une équipe sans ambition au général), qui prend l'échappée dès qu'il y a des
    cols. Mesure toujours trop haute (0,72-0,73 contre ~0,3 en réalité) : les leaders du général ramassent les
    places restantes dans les groupes d'élite et les arrivées au sommet.
- v3.3 — « bon à jouer » :
  - Délégation des courses (src/engine/32-delegate.js) : « Confier à l'adjoint » une course, ou « Confier jusqu'à »
    la prochaine course importante (Grands Tours, monuments, Mondiaux ; étoile ☆/★ du calendrier pour en ajouter ou
    en retirer). L'adjoint sélectionne, donne les consignes, règle matériel, ravitaillement et plan, dirige la
    course comme les DS IA (calcul dans le Worker, progression affichée, arrêt possible après la course en cours).
  - Mode essentiel (nouvelle partie, cochée par défaut ; Options) : l'adjoint règle matériel, ravitaillement, plan,
    presse, staff et équipementiers ; les réglages restent accessibles, repliés.
  - Course en direct : bouton 🎬 « moments clés » (avance rapide jusqu'au final ou à un événement de l'équipe).
  - Messages : regroupés quand le même sujet revient la même semaine ; onglets Importants / Tous ; pastilles et
    « choses à traiter » ne comptent que les importants.
  - Fin de saison : moments forts (plus belles victoires) et coureur de la saison dans le bilan du sponsor.
  - Sauvegarde : copie de sécurité automatique avant chaque fin de saison (trois dernières, restaurables dans
    Options), téléchargement d'un fichier ; historique des courses allégé au-delà de cinq saisons.
  - Noms courts uniques parmi les coureurs en activité.
  - Moteur : attentisme des poursuivants (« on ne roule pas pour les autres » : sur un parcours accidenté,
    quand plusieurs équipes ont intérêt à chasser, chacune laisse parfois les autres rouler quelques minutes) ;
    final des classiques pavées qui explose (les meilleurs spécialistes à bloc dans les derniers 35 %) et pavés
    qui usent davantage ceux qui ne savent pas y rouler ; les leaders ne disputent plus les points de la montagne
    aux sommets intermédiaires. Mesure du maillot de la montagne recalée sur le réel (Grands Tours 2019-2025 :
    environ 6 vainqueurs sur 21 dans le top 10 du général) : 0,60-0,71 dans le jeu, encore trop haut.
  - tests/playthrough.py : une saison jouée comme un joueur dans le navigateur (~45 s de calcul, ~300 actions
    dont ~200 pour les étapes des courses importantes dirigées une à une).
- v3.2 — intelligence des directeurs sportifs (IA et boutons auto, même raisonnement) :
  - Avant l'étape (autoOrders) : situation au général de chaque leader (gcSituation : rang, retard, avance,
    étapes clés restantes, encore jouable ou non) ; façon de courir du leader (leaderAtt) : à l'abri sur les
    étapes de transition, maillot qui contrôle quand son avance est confortable, attaque de loin quand il faut
    reprendre du temps avec peu d'étapes clés ; sprinteurs au gruppetto en montagne ; grimpeurs équipiers
    préservés sur les étapes de transition qui précèdent la montagne ; « relais devant » (un équipier dans
    l'échappée pour un leader qui joue le podium en Grand Tour) ; équipe sans leader au général : chasse aux étapes,
    parfois avec son meilleur grimpeur dans l'échappée.
  - Plan de course selon le général (aiPlan) : le maillot contrôle l'échappée (en lui laissant une marge, bien plus
    large si elle ne menace pas le général), un prétendant en retard fait durcir les dernières étapes de montagne.
    Le bouton « Plan auto » du joueur suit le même raisonnement.
  - En course (dsBrain, le même cerveau pour l'IA et le DS automatique du joueur) : placement avant pavés et vent,
    marquage du rival direct au général dans le final, leader en jour sans qui monte à son rythme, relais devant
    qui se relève pour son leader, coureurs qui mangent, échappée condamnée qui se relève (seulement si elle n'a plus
    que quelques secondes, loin de l'arrivée, face à un peloton qui roule). Les radios de l'IA ne s'affichent pas.
  - Boutons « Consignes auto » et « Tout régler en auto » : le message explique les choix du DS.
  - Tenue dans la durée : au-delà de ~25 kJ/kg de travail dans la journée, la puissance s'érode (moins chez les
    endurants) ; les échappés qui ont beaucoup roulé faiblissent dans le final. Mesure du risque de chute
    (st.risk) ; tests/impact.js plus robuste (cibles fixées, même hasard hors course, plusieurs mondes).
  - Calibrage 33/33 sur deux séries de 30 saisons.
- v3.1 — prodiges, poids des caractéristiques et des choix, académie et interface :
  - Jeunes : 2,5 % de prodiges (plafond 86-89, déjà parmi les bons pros à 20-21 ans), 6 % de pépites précoces
    (82-86) ; plafond de tout jeune limité à 90, révélations tardives à 89 ; un talent précoce sur quatre plafonne
    entre 21 et 23 ans. Vedettes du monde initial surtout confirmées (23-34 ans). tests/prodigies.js : 2 à 5
    coureurs de 23 ans et moins dans le top 20 (réel 2-5), meilleur niveau ≤ 90.
  - tests/impact.js : expériences appariées croisées (même monde, même hasard) ; chaque caractéristique change le
    résultat sur son terrain, chaque choix testé du joueur a un effet (reconnaissance, ravitaillement, équipiers
    au service du leader, coureur gardé au chaud, entraînement, entraîneurs).
  - Moteur, pour que tout pèse : position dans le peloton = rang réel (pas de place pour tous devant, le placement
    la défend) ; secteurs pavés plus sélectifs en seconde moitié de course ; descentes techniques où les moins bons
    descendeurs perdent le contact ; réserves sous 60 % qui coûtent plus cher (l'endurance compte sur les longues
    étapes) ; récupération qui règle la fatigue accumulée d'une étape à l'autre ; abri des équipiers pour le
    leader et le sprinteur (jusqu'à ~5 % d'effort en moins sur le plat) ; reconnaissance utile aussi sur les pavés ;
    placement plus important au sprint ; aux sommets intermédiaires, les leaders ne disputent pas les points.
  - Académie : juniors (17-18 ans, 4 courses dont un Mondial) séparés des espoirs (19-22 ans) ; cartes par jeune
    avec un volet « Gérer » ; libérer un jeune depuis sa carte.
  - Interface : textes d'explication repliés (ℹ️), marges et boutons plus grands, tri par liste déroulante,
    effectif affiché sur le vrai maximum (30). Aide : ce que fait chaque caractéristique.
- Académie (v3.0) — src/engine/31-academy.js :
  - Calendrier espoirs de 8 rendez-vous (courses de club, Ronde des Espoirs en 4 étapes, championnats nationaux,
    Tour de l'Avenir en 6 étapes, Mondial), simulés par le vrai moteur de course : l'académie court sous les
    couleurs du joueur face au vivier et à des clubs espoirs (coureurs créés pour la course puis effacés) ;
    championnats, Avenir et Mondial en sélections nationales (U23 des équipes pros compris), où un espoir peut ne
    pas être retenu. Jours de course comptés à part, ni victoire pro ni point UCI ; pas de records de puissance.
  - Stagiaires : à partir d'août (semaine 31), 3 espoirs de 19 ans et plus peuvent courir avec les pros
    (auparavant, tout espoir de 18 ans pouvait courir chez les pros toute la saison).
  - Maturité des jeunes (précoce, normale, tardive ; quelques pépites précoces) ; tests physiques
    (profil de puissance 5 s / 1 min / 5 min / 20 min, VO2max) qui révèlent la maturité et affinent le potentiel.
  - Mentors (coureur de l'équipe de 27 ans et plus, deux espoirs au plus) : progression +10 à 20 %, moral,
    discipline. Surmenage : au-delà d'une charge de courses selon l'âge, moral et potentiel s'érodent.
  - Concurrence : les équipes pros signent en cours de saison des pré-contrats avec les jeunes du vivier qui
    brillent, et approchent les espoirs de l'académie après un résultat (départ possible en fin de saison).
  - Réputation de l'académie (résultats espoirs, réussite des anciens) : les plus grands talents refusent une
    académie peu réputée. Onglets Courses espoirs et Anciens. L'adjoint gère aussi mentors, tests, stagiaires, charge.
- Moteur (v3.0) — maillots : les prétendants aux maillots de la montagne et des points se dépensent pour passer
  en tête aux sommets et aux sprints intermédiaires ; l'IA envoie son prétendant à la montagne dans l'échappée.
  Nouvelle mesure : le maillot de la montagne revient à un coureur du top 10 du général dans 72-73 % des cas
  (réel 30-75 %). Ambitieux non sélectionnés : mécontents seulement s'ils étaient disponibles et peu utilisés,
  un message au plus toutes les six semaines (auparavant à chaque grande course, ce qui minait le moral).
- Vérifié (v3.0) : calibrage 33/33 sur deux séries de 30 saisons, 6 saisons enchaînées, tous les tests.
- Moteur (v2.6) — ententes entre coureurs IA :
  - Dans une échappée d'une course par étapes, un leader IA ambitieux au général (top 30) peut s'entendre avec
    un chasseur d'étapes d'une autre équipe : l'un roule pour le général de l'autre, qui lui laisse l'étape.
    Accord plus probable si le chasseur n'est pas sûr de battre le leader au final ; refusé si son propre leader
    est en difficulté derrière. Trahisons possibles à l'arrivée, annoncées à la radio-course.
  - Nettoyage : formatage uniforme (prettier), aucun code mort hors simulateRaceAuto (outil des tests).
  - Vérifié : calibrage 32/32 sur 30 saisons, 6 saisons enchaînées sans incident (multi_seasons), tous les tests.
- Course en direct (v2.5) — radio vivante et négociations (src/engine/30-radio.js) :
  - Appels radio : un coureur demande une décision (« je suis à bloc », « il ne passe plus ses relais »,
    « j'ai de bonnes jambes, j'y vais ? »). Une question à la fois, affichée sous la télé ; sans réponse en
    6 minutes de course, le coureur décide seul selon son caractère ; le DS automatique répond aussitôt.
  - Échappée : demander à tous de rouler (refus si un leader ou un sprinteur attend derrière) ; pactes
    « je roule pour ton général, tu me laisses l'étape » (ou l'inverse), proposés par un adversaire ambitieux
    au général ou par le joueur. À l'arrivée, celui qui s'est engagé laisse passer son partenaire ; un adversaire
    peut trahir (plus souvent les têtes brûlées et les gagneurs), un refus vexe (il ne relaie plus 20 min),
    rompre un pacte coûte cher dans les relations entre équipes.
  - Tests : features (pacte à l'arrivée, décision du coureur sans réponse, réponse du DS auto),
    ui_auto (carte d'appel radio cliquée pour de vrai).
- Moteur (v2.4) — consolidation :
  - L'échappée se disperse dans la dernière montée : les meilleurs grimpeurs durcissent dès le pied et une grosse
    échappée de montagne (plus de 14 coureurs) s'attaque dans le final au lieu d'arriver groupée.
  - Jour sans : en plus de la forme du jour, 3 à 7 % de capacité en moins (1 à 3 minutes perdues en montagne).
  - Un leader ne roule plus derrière un grimpeur déjà loin au général (course par étapes) : les échappées
    d'arrivée au sommet arrivent au pied avec une vraie avance.
  - Banc de calibrage : référence sur 30 saisons (erreur type divisée par 1,7) ; 32/32 mesures sur deux séries
    de 30 saisons. Résultats d'un sous-processus écrits en entier avant de sortir (gros volumes).
- Moteur (v2.3) — formation de l'échappée :
  - Bataille pour l'échappée : chaque étape a une taille d'échappée cible (plat 2–5, montagne de GT 14–30, hors GT 7–16,
    pavés 5–12). Tant que le bon coup n'est pas parti, les équipes qui n'y ont personne roulent, les contres font la
    jonction et les attaquants isolés se relèvent ; l'échappée est « partie » quand elle atteint sa taille avec de l'avance,
    ou au plus tard à 15–35 % de l'étape.
  - Le peloton n'est plus confondu avec une grosse échappée contenant des favoris.
  - Calibrage : 32 mesures dans les fourchettes réelles (taille médiane de l'échappée en montagne de GT : 11 à 16).
- Moteur (v2.2) :
  - Hasard par étape : stageSeed(saison, course, étape) ; sélections IA et parcours ont aussi leur série.
    Une étape se rejoue à l'identique avec les mêmes choix ; les menus ne changent plus le déroulement des courses.
  - Physique de la vitesse (05-physics) : la vitesse calibrée vaut pour des conditions de référence ; la puissance
    (gravité + roulement + air) recalcule la vitesse selon l'altitude et la température (densité de l'air), le vent
    dans l'axe de la route (orientation par tronçons de 10 km), les pavés et la pluie (roulement), et limite la vitesse
    en descente selon sa technicité. Watts affichés calculés dans les mêmes conditions.
  - Physiologie : « allumettes brûlées » (chaque passage dans le rouge ralentit la recharge de W').
  - Descentes : technicité par descente (0,2 à 1) ; vitesse maximale et risque de chute en dépendent, pluie aggravante.
  - Tactique : intérêt des attaques (attackUtility : chance de tenir, valeur, fraîcheur) ; stratégie sur la course par
    étapes (leaders économisés sur les étapes de transition, attaque de loin quand il reste peu de grandes étapes) ;
    « isoler le maillot » ; lutte de placement (avant une difficulté, remonter un gros peloton coûte des forces).
  - Départages : maillots à égalité de points départagés au général (classOrder), jamais par numéro.
  - Courses simulées dans un Web Worker (même résultat qu'en direct ; repli par étapes si indisponible).
  - Tests : tests/bias.js (invariance numéros / ordre des équipes), tests/ui_worker.py ; banc de calibrage élargi
    (taille des échappées, abandons sur Grand Tour, jours de course) : 31 mesures dans les fourchettes réelles.

