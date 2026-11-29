// Longue carrière : 15 saisons d'affilée (toutes les courses simulées), pour surveiller ce qui dérive avec les
// années : temps de calcul d'une saison, taille de la sauvegarde, effectifs, et qu'une partie rechargée continue à
// l'identique. Échoue si une saison dépasse le temps prévu, si la sauvegarde dépasse sa taille prévue, ou si le
// rechargement change la partie.
// Usage : node tests/long_career.js [saisons=15] [graine=41]   (≈ 10 minutes)
// Repères (serveur de développement, novembre 2026) : ≈ 40 s par saison, ≈ 110 Ko de sauvegarde en plus par saison
// (736 Ko après une saison, 1,2 Mo après cinq) ; sur un téléphone moyen (processeur ≈ 4 fois plus lent), environ une
// seconde par étape de course simulée.
const fs = require('fs');
require('vm').runInThisContext(fs.readFileSync(__dirname + '/../dist/engine.js', 'utf8').replace("'use strict';", ''));
const NS = +(process.argv[2] || 15),
  SEED = +(process.argv[3] || 41);
const MAX_S = 90; // secondes par saison (le double du repère : une machine de CI est plus lente)
const MAX_KO = 400 + 160 * NS; // taille de sauvegarde tolérée
newGame('Long', SEED);
let fails = 0;
const rows = [];
for (let s = 0; s < NS; s++) {
  const t0 = Date.now();
  for (let i = advanceToNextRace(); i >= 0; i = advanceToNextRace())
    if (S.cal[i].worlds) runWorlds(i);
    else simulateRaceAuto(i);
  endSeason();
  // (licencié : la première offre est acceptée, comme le ferait le jeu sans choix du joueur)
  if (S.fired && S.jobOffers && S.jobOffers.length) acceptJob(S.jobOffers[0].tid);
  const sec = (Date.now() - t0) / 1000;
  const ko = Math.round(JSON.stringify({ S, sd: _sd, rid: _rid }).length / 1024);
  const riders = Object.keys(S.riders).length;
  rows.push({ s: S.season - 1, sec, ko, riders });
  console.log(
    `saison ${S.season - 1} : ${sec.toFixed(1)} s · sauvegarde ${ko} Ko · ${riders} coureurs · rang ${S.teamHist.at(-1).rank}`
  );
  if (sec > MAX_S) {
    console.log(`✖ saison trop longue à calculer (${sec.toFixed(0)} s, plus de ${MAX_S} s)`);
    fails++;
  }
}
const last = rows[rows.length - 1];
if (last.ko > MAX_KO) {
  console.log(`✖ sauvegarde trop lourde après ${NS} saisons : ${last.ko} Ko (au plus ${MAX_KO} Ko)`);
  fails++;
} else console.log(`✔ sauvegarde après ${NS} saisons : ${last.ko} Ko (au plus ${MAX_KO} Ko)`);
const per = rows.slice(1).map((r, i) => r.ko - rows[i].ko);
console.log(
  `  croissance moyenne : ${Math.round(per.reduce((a, b) => a + b, 0) / Math.max(1, per.length))} Ko par saison`
);
// rechargement : la partie relue doit continuer exactement comme celle d'origine
const snap = JSON.stringify({ S, sd: _sd, rid: _rid });
const next = () => {
  const i = advanceToNextRace();
  if (i >= 0) simulateRaceAuto(i);
  return JSON.stringify({ S, sd: _sd, rid: _rid });
};
const direct = next();
const o = JSON.parse(snap);
S = o.S;
_sd = o.sd;
_rid = o.rid;
migrate();
stateRestored();
if (next() !== direct) {
  console.log('✖ après une longue carrière, la partie rechargée ne continue pas à l’identique');
  fails++;
} else console.log('✔ partie rechargée identique après une longue carrière');
console.log(fails ? `\n${fails} échec(s)` : '\nTout est bon.');
process.exit(fails ? 1 : 0);
