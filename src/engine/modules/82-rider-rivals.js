/* Rivalités de coureurs sur la saison. Quand un de vos coureurs et un coureur de l'ordinateur se retrouvent au coude à
   coude dans le top 5 (à deux places au plus l'un de l'autre) trois fois, une rivalité naît (presse, boîte de
   réception). Ensuite, à chaque course où les deux sont au départ :
   - le commentateur annonce le duel et son score ;
   - le rival marque votre coureur (il saute dans sa roue quand il attaque) ;
   - votre coureur battu la dernière fois a une revanche à prendre (+1,5 de forme du jour) ;
   - le duel compte : le moral suit (victoire +3, défaite −2), la presse parle de revanche quand le score bascule.
   Une rivalité continue d'une saison à l'autre tant que les deux se retrouvent (elle s'éteint après une saison sans
   duel) ; les rencontres sans rivalité s'oublient à moitié chaque saison ; un coureur qui change d'équipe la clôt. Contre-recrutement : l'équipe rivale de la saison (74-news.js) cherche en
   priorité un coureur du profil de votre meilleur coureur (26-mercato.js). Rien n'est tiré au sort ici.
   Mémoire : S.rr = { season, p: { "a-b": {a, b, n, wa, wb, on, last} } } (a : votre coureur, b : le rival). */
// À l'appel, depuis d'autres modules :
//   14-press.js : press
//   17-commentary.js : commentLog
//   40-stories.js : smo
//   74-news.js : newsAdd, rivalTeam

function rrMem() {
  if (!S.rr) S.rr = { season: S.season, p: {} };
  if (S.rr.season !== S.season) {
    // nouvelle saison : une rivalité vivante (les deux se sont retrouvés la saison passée) continue, score gardé ;
    // une rivalité sans duel depuis un an s'éteint ; les rencontres sans rivalité s'oublient à moitié
    for (const k of Object.keys(S.rr.p)) {
      const q = S.rr.p[k];
      if (q.on) {
        if (!q.met) delete S.rr.p[k];
        else q.met = false;
        continue;
      }
      q.n = Math.floor(q.n / 2);
      q.wa = Math.floor(q.wa / 2);
      q.wb = Math.floor(q.wb / 2);
      if (q.n < 1) delete S.rr.p[k];
    }
    S.rr.season = S.season;
  }
  return S.rr;
}
// rivalités en cours d'un de vos coureurs (pour la fiche coureur)
export function riderRivals(id) {
  if (!S.rr) return [];
  return Object.values(S.rr.p).filter(q => q.on && (q.a === id || q.b === id));
}
// Départ d'une étape : duels annoncés, marquage du rival, revanche à prendre
export function rivalStart(sim) {
  if (!S.rr || sim.carId != null || (sim.rc && sim.rc.worlds)) return;
  const byId = new Map(sim.runners.map(x => [x.id, x]));
  const said = [];
  for (const q of Object.values(S.rr.p)) {
    if (!q.on) continue;
    const a = byId.get(q.a),
      b = byId.get(q.b);
    if (!a || !b || !a.player || b.player) continue;
    if (!b.markId) b.markId = a.id;
    if (q.last === 'b') a.dayForm += 1.5;
    said.push(`${riderName(a.r)} contre ${riderName(b.r)} (${q.wa}-${q.wb})`);
  }
  if (said.length) commentLog(sim, `Duel${said.length > 1 ? 's' : ''} à suivre : ${said.join(' ; ')}.`);
}
// Fin d'étape : les rencontres du top 5
export function rivalStage(sim, res) {
  // (pas aux championnats par nations : les coureurs y portent le maillot de leur pays, pas celui de leur équipe)
  if (sim.carId != null || !res || !res.length || (sim.rc && sim.rc.worlds)) return;
  const M = rrMem();
  const top = res.slice(0, 5).map(e => e.id);
  const moved = new Set(); // (un seul effet sur le moral par coureur et par étape, même avec plusieurs rivaux)
  for (let i = 0; i < top.length; i++) {
    const ra = S.riders[top[i]];
    if (!ra || ra.team !== 0) continue;
    for (let j = Math.max(0, i - 2); j <= Math.min(top.length - 1, i + 2); j++) {
      const rb = S.riders[top[j]];
      if (j === i || !rb || rb.team === 0 || rb.team == null) continue;
      const key = ra.id + '-' + rb.id;
      const q = (M.p[key] = M.p[key] || { a: ra.id, b: rb.id, n: 0, wa: 0, wb: 0, on: false, last: null });
      const aWon = i < j;
      const prev = q.last;
      q.n++;
      if (aWon) q.wa++;
      else q.wb++;
      q.last = aWon ? 'a' : 'b';
      q.met = true;
      if (q.on) {
        if (!moved.has(ra.id)) {
          moved.add(ra.id);
          smo(ra, aWon ? 3 : -2);
        }
        if (prev && prev !== q.last)
          newsAdd(
            'rival',
            aWon
              ? `${riderName(ra)} tient sa revanche sur ${riderName(rb)} (${q.wa}-${q.wb}).`
              : `${riderName(rb)} reprend l'avantage sur ${riderName(ra)} (${q.wa}-${q.wb}).`
          );
      } else if (q.n >= 3) {
        q.on = true;
        const T = teamById(rb.team);
        press(
          `Rivalité : ${riderName(ra)} contre ${riderName(rb)}`,
          `${riderName(ra)} et ${riderName(rb)}${T ? ' (' + T.name + ')' : ''} se sont retrouvés ${q.n} fois au coude à coude : ${q.wa}-${q.wb}. Désormais, ${riderName(rb)} aura l'œil sur ${riderName(ra)}.`,
          0,
          [ra.id, rb.id],
          true
        );
      }
    }
  }
  // un coureur qui a changé d'équipe : la rivalité s'éteint
  for (const k of Object.keys(M.p)) {
    const q = M.p[k];
    if (!S.riders[q.a] || S.riders[q.a].team !== 0 || !S.riders[q.b] || S.riders[q.b].team === 0) delete M.p[k];
  }
}
// Contre-recrutement : envie de l'équipe rivale de la saison pour un coureur du profil de votre meilleur coureur
export function rivalWant(T, r) {
  const R0 = typeof rivalTeam === 'function' ? rivalTeam() : null;
  if (!R0 || R0 !== T || !r) return 0;
  const mine = S.teams[0].riders.map(id => S.riders[id]).filter(Boolean);
  if (!mine.length) return 0;
  const star = mine.reduce((a, b) => (overall(b.s) > overall(a.s) ? b : a));
  return r.arch === star.arch ? 4 : 0;
}
