/* Réglages du jeu : les principaux leviers de la simulation, regroupés et commentés.
   Chaque valeur a été réglée pour que la calibration (tests/calibrate.js, 33 mesures comparées au cyclisme réel)
   reste dans les plages réelles. Modifier une valeur change la simulation : ./dev.sh check puis ./dev.sh calib.
   Les tables de données (archétypes, courses, barèmes) restent dans 02-data.js et 04-calendar.js ;
   docs/REGLAGES.md liste aussi toutes les autres constantes nommées du moteur. */
const R = {
  // --- Monde et progression ---
  // vitesse de progression d'un coureur selon son âge (décalé selon l'âge de pic de son profil) : [âge max, facteur]
  progAge: [
    [20, 1.45],
    [23, 1.2],
    [26, 0.55],
    [29, 0.2],
    [99, 0.03],
  ],
  // monde de départ : points ajoutés aux coureurs des équipes selon leur âge, pour qu'il ressemble d'emblée à un
  // peloton formé par le jeu (mesuré sur des parties de 14 saisons : les coureurs de 23-33 ans y valent 2 à 4 points
  // de plus qu'à la création, les tout jeunes un peu moins) : [âge max, points]
  initAge: [
    [19, -4],
    [20, -1.5],
    [21, 1.2],
    [22, 1.7],
    [24, 2.5],
    [30, 3.2],
    [33, 3],
    [99, 3.3],
  ],
  youngGapMax: 1.6, // jusqu'à 22 ans, multiplicateur maximal de progression selon la marge au plafond (1,2 ensuite)
  winterKg: 1.8, // kilos pris à l'intersaison (1 pour un coureur régulier), reperdus à l'entraînement et en course
  kgClimb: 0.013, // perte de capacité par kilo au-dessus du poids de course, dans les fortes pentes
  formeRate: 0.22, // part de l'écart à la forme visée comblée chaque semaine
  daysCap: 75, // jours de course au-delà desquels la forme plafonne plus bas (fatigue chronique)
  daysMalus: 0.15, // points de forme visée perdus par jour de course au-delà
  daysSlackAI: 8, // un coureur IA ne court pas plus de la moitié des jours de course de la saison, plus 8

  // --- Économie ---
  salary: { base: 25, k: 0.35, exp: 2.4, youngMul: 0.7 }, // salaire = base + k × (note − 60)^exp (k€/an), × youngMul avant 24 ans
  lvlRef: 77.3, // niveau de référence du peloton (moyenne des 200 meilleurs, fin de première saison)
  lvlK: 0.75, // part de la hausse du niveau du peloton retranchée de la note pour fixer un salaire
  startPayRef: 2400, // nouvelle partie : masse salariale (k€) au-delà de laquelle le sponsor verse une prime de lancement
  sponsorBase: 52, // apport du sponsor principal (k€ par semaine)
  // part variable de l'apport du sponsor (k€ par semaine) : modeste, comme les primes de résultats d'un vrai contrat
  // (réglée pour qu'une équipe entièrement déléguée finisse en moyenne au niveau des équipes IA voisines en normal)
  sponsorConf: 0.15, // par point de confiance du sponsor
  sponsorUci: 0.0015, // par point UCI de la saison
  raceDay: 4.5, // coût d'une journée de course (k€), avant difficulté

  // --- Licence WorldTour ---
  wtN: 13, // licences WorldTour (sur 18 équipes)
  wtCycle: 3, // saisons par cycle d'attribution
  wtDown: { conf: -15, spons: 0.88, moral: -8 }, // relégation : confiance, apport du sponsor (×), moral de l'effectif
  wtUp: { conf: 10, spons: 1.08, moral: 6 }, // promotion
  wtExit: { p: 0.45, amb: 60, ov: 72 }, // clause de sortie d'un leader d'une équipe reléguée : chance, ambition et note minimales
  wtSign: { star: -0.12, good: -0.05 }, // chance de signature en moins pour une ProTeam (coureur ≥ 75, ≥ 71)

  // --- Commissaires ---
  feedKm: 20, // ravitaillement interdit dans les derniers km
  feedPen: 20, // pénalité (s)
  feedFine: 1, // amende (k€)
  shelterPen: 20, // abri derrière les voitures : pénalité (s)
  shelterFine: 0.5, // et amende (k€)
  shelterSeen: 0.3, // chance d'être vu par les commissaires

  // --- Course ---
  sprintNoise: 2.4, // aléa du sprint (placement, timing, jambes du jour)
  sprintVk: 0.13, // sprint simulé : vitesse de pointe (m/s) gagnée par point de qualité de sprint (16,6 m/s à 75)
  sprintPlc: 0.8, // … mètres d'avance au départ du sprint par point de placement au-dessus de 65
  sprintSpread: 0.8, // … mètres de retard sur la tête au dernier km par point de placement manquant (0-100)
  sprintDraft: 0.45, // … gain de vitesse (m/s) dans la roue d'un coureur à moins de 6 m (×1,6 vent de face)
  sprintFade: 0.7, // … perte de vitesse (m/s par s) une fois la pointe tenue (≈ 10 s)
  sprintSpent: 1.2, // … un sprinteur à bout de pointe tombe sous la vitesse du groupe (m/s) : lancer trop tôt se paie
  climbFinKm: 3, // final en côte simulé au détail : sur les 3 derniers km d'une vraie montée finale (1 km sinon)
  climbFinK: 0.006, // final en côte simulé : écart de vitesse (part) par point de capacité du jour
  climbFinCost: 0.33, // … réserve (W' relatif) brûlée par seconde et par unité de vitesse au-dessus de son allure
  climbFinSurge: 0.12, // … surcroît de vitesse d'une attaque (12 %)
  leaderFollow: 0.8, // chance qu'un leader suive une attaque qui compte (0,95 s'il court défensif)
  leaderFollowDef: 0.95,
  leaderFollowIdle: 0.03, // … et une attaque qui ne compte pas (bagarre pour l'échappée)
  rivalGap: 300, // un attaquant à moins de 300 s au général est un rival qu'on suit
  breakTry: 0.1, // chance par pas de temps qu'un candidat à l'échappée attaque (× baroud / 72)
  hunterTry: 0.6, // idem pour le chasseur du maillot de la montagne (× max(baroud, montagne) / 72)
  hunterBridge: 180, // le chasseur part en contre tant que l'échappée a moins de 180 s
  hunterShare: 95, // % des équipes sans ambition au général qui désignent un chasseur de maillot
  hunterMon: 69, // note de montagne minimale du chasseur
  sitUpPace: 0.74, // allure d'un chasseur relevé (part de la capacité médiane du groupe)
  // classiques d'un jour : les équipes des favoris contrôlent l'échappée (écart toléré = (km restants − catchKm) × gapKm s)
  classicCatchKm: 50, // classique : l'échappée matinale doit être reprise vers 50 km de l'arrivée…
  classicGapKm: 3, // … l'écart toléré diminuant de 3 s par km
  classicChaseMax: 11, // rouleurs engagés au plus dans la poursuite (7 sur une course par étapes)
  classicLeaderKm: 45, // … et dans les derniers km, les favoris sans équipier devant roulent eux-mêmes derrière l'échappée
  classicLeaderWork: 0.86, // intensité du relais d'un favori derrière l'échappée
  classicHardKm: 90, // … et dans les côtes de leurs derniers km, le groupe des favoris monte au rythme des meilleurs
  classicClimbPace: 0.9, // côtes du final : allure (part de la capacité du 15e centile le plus fort du groupe)
  courseSprintW: 0.45, // aptitude au parcours d'une classique à arrivée plate : poids de la pointe de vitesse (sprint du groupe)
  classicCoLeaders: 2, // classique : équipiers au plus gardés en « carte libre » s'ils valent presque le leader…
  classicCoGap: 2.5, // … à moins de 2,5 points d'aptitude au final du parcours
  cobbleBlowN: 12, // final d'une classique pavée : seul un groupe d'au moins 12 coureurs est dynamité par le plus fort
  cobbleSmall: 0.97, // final d'une classique pavée : un petit groupe de tête roule à l'allure du plus fort sur les pavés
  murPace: 1.1, // mur pavé dans le final d'une classique : allure du plus fort du groupe (part de sa capacité)
  lastClimbPace: 1.04, // dernière côte d'une classique accidentée : allure du plus fort du groupe des favoris
  murFollow: 0.99, // pour suivre une attaque sur un mur pavé, il faut 99 % de la capacité de l'attaquant (95 % ailleurs)
  murAttack: 1.2, // envie d'attaquer d'un leader sur un mur pavé du final (0,6 sur un secteur pavé plat)
  classicDayVar: 1.8, // classique d'un jour accidentée ou pavée : écart de forme du jour (× celui d'une course par étapes)
  classicMarking: 65, // % du temps où un leader « se regarde » au lieu de chasser un favori parti seul (final de classique)
  mtnChaseK: 0.6, // montagne : marge laissée à l'échappée (écarts mesurés en temps de passage, plus justes en montée)
  summitChaseK: 0.5, // … et pour une arrivée au sommet, marge laissée par les favoris qui visent l'étape
  mtnLeaderGap: 180, // dernière montée d'une étape : les favoris roulent eux-mêmes derrière une échappée à moins de 180 s
  breakEco: 0.97,
  homeForm: 2, // forme du jour en plus pour un coureur qui court dans son pays
  cutRushPace: 0.88, // allure d'un gruppetto qui risque les délais (part de la capacité médiane du groupe) // échappée sur le plat à plus de 30 km de l'arrivée : allure tenue (part de l'allure de relais)
  flatChaseK: 0.75, // équipes de sprinteurs : marge laissée à l'échappée (part de l'écart toléré d'origine)
  sprintCatchKm: 5, // poursuite des équipes de sprinteurs : reprendre l'échappée vers 5 km de l'arrivée…
  chaseMisSd: 0.18, // erreur de jugement du peloton sur sa vitesse de reprise (écart type, tiré chaque étape)
  hesitMis: 0.2, // … au-delà de cette erreur, le peloton « se regarde » quelques minutes dans le final
  chaseRelaxKm: 20, // … une équipe en avance lève le pied jusqu'à tant de km de son objectif de reprise
  brkAllInKm: 30, // échappée poursuivie, à moins de tant de km : les échappés roulent à fond…
  brkAllIn: 0.95, // … à cette part de leur capacité
  formStretch: 0.8, // formation du groupe : allure / capacité médiane au-delà de laquelle il s'étire…
  formFile: 0.95, // … et roule en file indienne (cassures possibles derrière un coureur qui lâche la roue)
  splitGap: 0.1, // cassure : part d'aspiration perdue en bouchant le trou laissé par un lâché
  splitMax: 6, // … nombre de coureurs au plus derrière lui qui peuvent être piégés
  splitCost: 4, // … ce que coûte de boucher le trou (points de réserve anaérobie)
  ttWetCrr: 0.0056, // chrono : roulement d'une chaussée mouillée (au-delà de 0,0055, descentes prudentes)
  ttDayP: 0.33, // chrono : part des journées où les conditions changent pendant que les coureurs se succèdent
  grupKm: 1.5, // gruppetto : groupe d'attardés à plus de tant de km derrière les favoris, en montagne…
  grupPace: 0.72, // … qui monte au rythme du coureur médian du groupe (part de sa capacité)
  altNative: 0.65, // altitude : perte de puissance d'un coureur né en altitude (part de celle d'un coureur de plaine)
  satWait: 150, // relais devant (satellite) : il attend son leader revenu à moins de tant de secondes
  draftWindK: 1, // abri selon le vent dans l'axe : 1 = effet physique entier (part de l'air dans l'effort), 0 = sans
  hesitMin: 5, // … pendant tant de minutes de course
  chaseAhead: 2, // … une équipe en avance sur cet objectif (vitesse de reprise > 1,4 × nécessaire) lève le pied
  chaseBehind: 0.85, // … en retard (< 0,7 × nécessaire), elle accélère et engage un rouleur de plus
  pavFinalPace: 0.9, // 30 derniers km d'une classique pavée : allure d'un groupe de tête où personne ne relaie
  noWorkAhead: 0.7,
  favChaseK: 1.6, // côte et vallonné : marge laissée à l'échappée par les favoris qui visent l'étape
  punchChaseK: 1.9, // arrivée en côte : marge laissée à l'échappée par une équipe de sprinteur-puncheur
  hillyChaseK: 1.6,
  hillyFavK: 1.15, // vallonné : marge supplémentaire laissée par les favoris (final moins sélectif qu'une côte) // vallonné : marge laissée à l'échappée par une équipe de sprinteur (× la marge du plat)
  hillyControlK: 1.9, // vallonné : marge laissée par une équipe qui contrôle la course (× celle du plat)
  sprintHillCol: 72, // vallonné : une équipe ne roule pour son sprinteur que s'il passe les côtes (collines ≥ 72)
  brkSprintKm: 12, // un échappé dont le sprinteur est derrière relaie au ralenti dans les 12 derniers km
  tttK: 0.98, // contre-la-montre par équipes : réglage de vitesse de l'exercice (51-57 km/h dans la réalité)
  komPassK: 2, // grands tours : multiplicateur des points des cols de passage
  // alimentation : consommation (part de réserve par heure) = foodDrain × (4 + 14 × intensité²) : abrité dans le
  // peloton on dépense peu et on mange, en tête ou en échappée on brûle beaucoup sans avoir le temps de manger
  foodDrain: 1.6, // réglé pour 1 à 6 fringales par grand tour sur tout le peloton (calibration : GT_fringales)
  yelCtrlGap: 360, // l'équipe du maillot contrôle une échappée au-delà de cet écart (s), quel que soit son porteur
  windRider: 0.75, // part du vent annoncé ressentie à hauteur de cycliste
  maxBreakGap: 600, // course par étapes : au-delà, les équipes de leaders et de sprinteurs roulent toutes
  ttWindLoop: 0.85, // contre-la-montre : part du vent moyen compensée par la forme du parcours (boucle, aller-retour)
  ttRefL: 80, // contre-la-montre : capacité de référence autour de laquelle la vitesse suit la physique
  ttOff: 45, // contre-la-montre : constante ajoutée à la capacité pour en faire une puissance
  cutChaseKm: 15, // groupe coupé dans les derniers km : il chasse à bloc pour revenir sur le peloton
};
