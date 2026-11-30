/* Pacte d'avant-course : au briefing, vous proposez un accord à une équipe adverse pour l'étape du jour.
   - « poursuite » : derrière une échappée sans vos coureurs, elle roule avec vous (l'alliance de poursuite se noue
     d'elle-même en course, sans négociation) ;
   - « echappee » : chacun laisse filer les échappés de l'autre (elle ne roule pas derrière votre coureur échappé,
     sauf si son leader est menacé au général ; vos coureurs ne roulent pas derrière le sien). Un ordre radio de
     chasse ou de tempo de votre part derrière son coureur rompt le pacte : la relation en pâtit.
   Elle accepte selon vos relations, son intérêt du jour (son plan de course) et le caractère de son directeur ; sans
   tirage au sort : le briefing dit pourquoi. Un pacte par étape, trois demandes au plus. Mémoire : rc.pact. */
// À l'appel, depuis d'autres modules :
//   06-race-setup.js : aiPlan
//   27-raceplus.js : teamRelOf, addTeamRel, breakAheadNoMine
//   17-commentary.js : commentLog

export const PACT_LBL = {
  poursuite: 'Partager la poursuite derrière l’échappée',
  echappee: 'Ne pas chasser les échappés de l’autre',
};
// Ce que l'équipe répondrait (sans rien changer) : {ok, why}
export function pactAnswer(rc, T, k) {
  const spec = rc.specs[rc.si];
  const p = aiPlan(T, spec, rc);
  const rel = teamRelOf(T.id);
  const d = typeof dsOf === 'function' ? dsOf(T) : null;
  const interest =
    k === 'poursuite'
      ? ['sprint', 'maillot', 'bordure'].includes(p.k) || T.style === 'sprint'
      : p.k === 'echappee' || T.style === 'agressif' || T.style === 'opportuniste';
  let sc = rel + (interest ? 2 : 0);
  if (d && d.temper === 'pragmatique' && interest) sc += 0.5;
  if (d && d.temper === 'rancunier' && rel < 0) sc -= 1;
  if (d && d.temper === 'loyal' && rel > 0) sc += 0.5;
  const ok = sc >= 1.5;
  const why = ok
    ? interest
      ? k === 'poursuite'
        ? 'elle veut aussi reprendre l’échappée aujourd’hui'
        : 'elle compte aussi sur l’échappée aujourd’hui'
      : 'vos bonnes relations'
    : rel <= -1
      ? 'elle ne vous a pas pardonné'
      : 'elle n’y a pas intérêt aujourd’hui';
  return { ok, why };
}
// Proposition du joueur (bouton du briefing) : message à afficher
export function pactPropose(rc, tid, k) {
  const T = S.teams.find(U => U.id === tid);
  if (!T || T.player || !PACT_LBL[k]) return 'Proposition impossible.';
  rc.pactAsk = rc.pactAsk && rc.pactAsk.si === rc.si ? rc.pactAsk : { si: rc.si, n: 0 };
  if (rc.pact && rc.pact.si === rc.si && !rc.pact.broken) return `Un pacte est déjà conclu avec ${rc.pact.name}.`;
  if (rc.pactAsk.n >= 3) return 'Trois demandes par étape : les autres équipes ne vous écoutent plus.';
  rc.pactAsk.n++;
  const a = pactAnswer(rc, T, k);
  if (!a.ok) return `🤝 ${T.name} refuse : ${a.why}.`;
  rc.pact = { si: rc.si, tid: T.id, name: T.name, k };
  return `🤝 Pacte conclu avec ${T.name} (${PACT_LBL[k].toLowerCase()}) : ${a.why}.`;
}
export function pactCancel(rc) {
  if (rc.pact && rc.pact.si === rc.si) rc.pact = null;
}
export function pactOf(rc) {
  return rc && rc.pact && rc.pact.si === rc.si && !rc.pact.broken ? rc.pact : null;
}
// À chaque pas, avant les alliances de poursuite : le pacte s'applique en course
export function pactTick(sim, chase) {
  const pc = pactOf(sim.rc);
  const pel = sim.pel;
  if (!pc || !pel || sim.carId != null) return;
  const T = S.teams.find(U => U.id === pc.tid);
  const P0 = S.teams[0];
  if (!T || !pel.riders.some(x => x.team === T)) return;
  const ahead = sim.groups.filter(H => H !== pel && H.pos > pel.pos + 0.03);
  const kmLeft = sim.dist - pel.pos;
  if (pc.k === 'poursuite') {
    // l'alliance de poursuite se noue d'elle-même (27-raceplus.js : allyTick la fait vivre ensuite)
    if (!sim.ally && !sim.pactUsed && breakAheadNoMine(sim) && kmLeft > 3 && kmLeft < 80) {
      sim.pactUsed = true;
      sim.ally = { T, until: sim.t + 40 };
      log(sim, `🤝 Pacte d'avant-course : ${T.name} roule avec vous derrière l'échappée.`, 'me');
    }
    return;
  }
  // « echappee » : son coureur devant, les vôtres ne roulent pas ; le vôtre devant, elle ne roule pas
  const theirs = ahead.some(H => H.riders.some(y => y.team === T && !y.fin));
  const mine = ahead.some(H => H.riders.some(y => y.player && !y.fin));
  if (mine && !theirs) {
    const k = ckey(pel, T);
    const c = chase.get(k) || [0, 0];
    if (c[0] > 0 && c[0] < 0.9) {
      chase.set(k, [0, 0]);
      if (!sim.pactSaid) {
        sim.pactSaid = 1;
        log(sim, `🤝 ${T.name} tient parole : elle ne roule pas derrière votre échappé.`, 'me');
      }
    }
  }
  if (theirs && !mine) {
    chase.set(ckey(pel, P0), [0, 0]);
    // un ordre de chasse ou de tempo de votre part derrière son coureur : pacte rompu
    if (pel.riders.some(x => x.player && (x.radio === 'chase' || x.radio === 'tempo') && x.manual)) {
      pc.broken = true;
      addTeamRel(T.id, -2, 'Pacte d’avant-course rompu');
      log(sim, `💔 Vous roulez derrière le coureur de ${T.name} : le pacte est rompu, ils s'en souviendront.`, 'bad');
    }
  }
}
