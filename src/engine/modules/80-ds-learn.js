/* Les directeurs adverses apprennent vos habitudes. Au fil de la saison, ils notent ce que fait votre équipe :
   attaquer dans les 15 derniers km, glisser un coureur dans l'échappée (plus de 30 km devant), gagner les sprints
   massifs. Une habitude répétée finit par être connue (un directeur le dit dans la presse), et la course s'adapte :
   - attaques dans le final : leaders et coureurs libres adverses sautent plus volontiers dans votre roue ;
   - échappées : le peloton laisse moins de marge à une échappée où roule un de vos coureurs ;
   - sprints gagnés : les équipes adverses mettent un rouleur de moins dans la poursuite et vous laissent le poids
     de la course.
   La mémoire s'efface à moitié à chaque nouvelle saison. Rien n'est tiré au sort ici. Mémoire : S.dsLearn. */
// À l'appel, depuis d'autres modules :
//   14-press.js : press
//   17-commentary.js : commentLog

const HAB = {
  att: { n0: 3, lbl: 'attaquer dans le final' },
  brk: { n0: 4, lbl: 'glisser un coureur dans l’échappée' },
  spr: { n0: 3, lbl: 'gagner les sprints massifs' },
};
// (mémoire : vos occurrences et celles des équipes de l'ordinateur, pour comparer ; n : étapes vues, nf : étapes
// plates, ai / nai : total des équipes de l'ordinateur et nombre d'« équipes-étapes » correspondantes)
function mem() {
  const blank = () => ({ att: 0, brk: 0, spr: 0 });
  if (!S.dsLearn || !S.dsLearn.ai)
    S.dsLearn = { season: S.season, n: 0, nf: 0, ...blank(), ai: blank(), nai: 0, naif: 0, said: {} };
  const M = S.dsLearn;
  if (M.season !== S.season) {
    // nouvelle saison : la moitié s'oublie (effectif changé, nouvelles habitudes)
    for (const k of Object.keys(HAB)) {
      M[k] = Math.floor(M[k] / 2);
      M.ai[k] = Math.floor(M.ai[k] / 2);
    }
    for (const k of ['n', 'nf', 'nai', 'naif']) M[k] = Math.floor(M[k] / 2);
    M.said = {};
    M.season = S.season;
  }
  return M;
}
// Niveau de connaissance d'une habitude (0 : inconnue, 1 : bien connue) : il faut que vous le fassiez souvent, et
// nettement plus souvent qu'une équipe de l'ordinateur en moyenne (toutes placent des coureurs dans l'échappée)
export function dsLearned(k) {
  const M = S.dsLearn;
  if (!M || !M.ai || M.season !== S.season || M[k] < HAB[k].n0) return 0;
  const flat = k === 'spr';
  const p = M[k] / Math.max(1, flat ? M.nf : M.n);
  const base = M.ai[k] / Math.max(1, flat ? M.naif : M.nai);
  return clamp((p / Math.max(base, 0.02) - 1.4) / 1.2, 0, 1);
}
// Pendant la course : une attaque dans les 15 derniers km (toutes les équipes, pour comparer)
export function dsLearnSeeAttack(sim, x, G) {
  if (sim.dist - G.pos < 15) (sim.attF = sim.attF || new Set()).add(x.team.id);
}
// Envie d'un adversaire de suivre votre attaque, quand vos habitudes sont connues
export function dsLearnFollow(sim, x, y, eo, want) {
  if (!x.player || y.player || sim.carId != null) return want;
  const lv = dsLearned('att');
  if (!lv || sim.dist - y.g.pos >= 15 || (eo !== 'leader' && eo !== 'free') || y.energy < 25) return want;
  const w = Math.max(want, 0.35 + 0.45 * lv);
  if (w > want) y._knew = true;
  return w;
}
export function dsLearnFollowed(sim, x, followers) {
  const y = followers.find(z => z._knew);
  for (const z of followers) z._knew = false;
  if (!y || sim.learnSaid) return;
  sim.learnSaid = 1;
  commentLog(
    sim,
    `${y.team.name} connaissait la musique : ${riderName(y.r)} saute dans la roue de ${riderName(x.r)} !`
  );
}
// Marge laissée à une échappée où roule un de vos coureurs (multiplicateur de l'écart toléré)
export function dsLearnBreakK(sim, ahead) {
  const lv = dsLearned('brk');
  if (!lv || sim.carId != null || !ahead.some(H => H.riders.some(y => y.player && !y.fin))) return 1;
  if (!sim.learnBrkSaid) {
    sim.learnBrkSaid = 1;
    commentLog(
      sim,
      `Le peloton se méfie : vos coureurs sont souvent devant, on ne leur laisse plus beaucoup de marge.`
    );
  }
  return 1 - 0.35 * lv;
}
// Poursuite d'une équipe adverse sur le plat quand votre sprinteur gagne souvent : un rouleur de moins
export function dsLearnSprint(sim, T, G, out) {
  if (T.player || out[0] <= 0 || out[0] >= 0.95 || out[1] <= 1 || sim.carId != null) return out;
  if (sim.spec.type !== 'plat' || G !== sim.pel) return out;
  const lv = dsLearned('spr');
  if (!lv) return out;
  const Sp = sim.teamSprinter[S.teams[0].id];
  if (!Sp || Sp.g !== G || Sp.fin) return out;
  if (!sim.learnSprSaid) {
    sim.learnSprSaid = 1;
    commentLog(sim, `Les équipes adverses lèvent le pied : à ${S.teams[0].name} de rouler pour son sprinteur.`);
  }
  return [out[0], Math.max(1, out[1] - Math.round(lv))];
}
// Fin d'étape : ce que les directeurs ont vu de votre équipe
export function dsLearnStage(sim) {
  if (sim.carId != null || sim.rc.worlds) return;
  const M = mem();
  const mine = sim.runners.filter(x => x.player);
  if (!mine.length) return;
  const ais = S.teams.filter(T => !T.player && sim.runners.some(x => x.team === T));
  const att = sim.attF || new Set();
  const inBrk = T => sim.runners.some(x => x.team === T && x.st && x.st.kf > 30);
  M.n++;
  M.nai += ais.length;
  if (att.has(S.teams[0].id)) M.att++;
  M.ai.att += ais.filter(T => att.has(T.id)).length;
  if (inBrk(S.teams[0])) M.brk++;
  M.ai.brk += ais.filter(inBrk).length;
  const w = sim.finish && sim.finish[0];
  if (sim.spec.type === 'plat' && w && sim.finish.length > 20) {
    M.nf++;
    M.naif += ais.length;
    if (w.player) M.spr++;
    else M.ai.spr++;
  }
  // une habitude devient connue : un directeur adverse le fait savoir
  for (const k of Object.keys(HAB)) {
    if (M.said[k] || dsLearned(k) <= 0) continue;
    M.said[k] = 1;
    const Ts = S.teams.filter(T => !T.player);
    const T = Ts[dsHash(k + S.season + S.teams[0].name) % Ts.length];
    const q =
      k === 'att'
        ? `On connaît leur coup : ils attaquent toujours dans le final. Cette fois, on sera dans la roue.`
        : k === 'brk'
          ? `${S.teams[0].name} met toujours quelqu'un dans l'échappée. On ne leur laissera plus de marge.`
          : `Leur sprinteur gagne ? Alors qu'ils roulent eux-mêmes. Nous, on ne fera plus la course pour eux.`;
    press(`${T.name} a étudié votre tactique`, `${dsName(T)} (${T.name}) : « ${q} »`, 0, [], true);
  }
}
// Pour l'écran de l'équipe ou le bilan : vos habitudes connues des adversaires
export function dsLearnList() {
  return Object.keys(HAB)
    .filter(k => dsLearned(k) > 0)
    .map(k => ({ k, lbl: HAB[k].lbl, lv: dsLearned(k) }));
}
