/* Bilans de fin de saison : bilan individuel des coureurs et bilan « pourquoi » de l'équipe (lecture seule de la
   saison qui s'achève, sans hasard). */
// À l'appel, depuis d'autres modules :
//   11-results.js : seasonWins
//   26-mercato.js : mercNotable
//   35-officials.js : WT_CYCLE
//   36-inbox.js : msg
//   40-stories.js : STORY_KINDS
//   66-monde.js : wtN

// Bilan individuel de la saison pour les coureurs du joueur (à partir de la ligne de carrière de la saison).
export function seasonReview() {
  const rows = [];
  for (const id of S.teams[0].riders.concat(S.academy)) {
    const r = S.riders[id];
    if (!r || !r.career || !r.career.length) continue;
    const cur = r.career[r.career.length - 1];
    if (cur.s !== S.season || !cur.d) continue;
    const prev = r.career.length > 1 ? r.career[r.career.length - 2] : null;
    rows.push({
      id,
      d: cur.d,
      w: cur.w,
      p: cur.p,
      u: cur.u,
      ov: cur.ov,
      dov: prev ? cur.ov - prev.ov : null,
      goal: r.goal && r.goal.s === S.season ? { k: r.goal.k, ok: !!r.goal.done } : null,
    });
  }
  rows.sort((a, b) => b.u - a.u || b.w - a.w);
  S.review = { s: S.season, rows };
  if (rows.length) {
    const nm = x => riderName(S.riders[x.id]);
    const prog = rows.filter(x => x.dov != null).sort((a, b) => b.dov - a.dov)[0];
    msg(
      `📋 Bilan individuel ${S.season}`,
      `Meilleur coureur : <b>${nm(rows[0])}</b> (${rows[0].u} pts UCI, ${rows[0].w} victoire(s)).` +
        (prog && prog.dov > 0 ? `<br>Plus forte progression : ${nm(prog)} (+${prog.dov} de niveau global).` : '') +
        `<br>Détail par coureur : Stats → Bilan.`
    );
  }
  return S.review;
}
// Bilan « pourquoi » de la saison : ce qui explique le classement, la confiance du sponsor et les finances.
// (aucun hasard : simple lecture de la saison qui s'achève)
export function seasonWhy(myRank, why0, objLines, objMoney) {
  const P = S.teams[0];
  const L = [];
  const pts = P.uci || 0;
  const evo = why0.rank ? why0.rank - myRank : 0;
  L.push(
    `🏁 <b>${myRank}e</b> sur ${S.teams.length} au classement UCI (${pts} pts)${why0.rank ? ` — ${evo > 0 ? `${evo} place(s) gagnée(s)` : evo < 0 ? `${-evo} place(s) perdue(s)` : 'même rang'} par rapport à la saison passée` : ''}.`
  );
  const rows = (S.review && S.review.s === S.season ? S.review.rows : []).filter(x => x.u > 0);
  if (rows.length && pts > 0) {
    const nm = x => riderName(S.riders[x.id]);
    const top = rows.slice(0, 3).map(x => `${nm(x)} ${Math.round((x.u / pts) * 100)} %`);
    const share = rows[0].u / pts;
    L.push(
      `📊 D'où viennent les points : ${top.join(', ')}${share >= 0.4 ? ` — <b>forte dépendance à ${nm(rows[0])}</b> : une blessure ou un départ coûterait cher` : rows.length >= 6 && share < 0.25 ? ' — points bien répartis' : ''}.`
    );
  }
  const wins = seasonWins(0);
  const winners = (S.review && S.review.rows ? S.review.rows : []).filter(x => x.w > 0);
  L.push(
    wins
      ? `🏆 ${wins} victoire(s) : ${winners.map(x => `${riderName(S.riders[x.id])} (${x.w})`).join(', ')}.`
      : '🏆 Aucune victoire : il manque un coureur capable de conclure (sprinteur ou puncheur de premier plan).'
  );
  const ok = objLines.filter(t => t.startsWith('✅')).length;
  const dc = S.conf - why0.conf;
  L.push(
    `🤝 Objectifs du sponsor : ${ok}/${objLines.length} atteints (primes d’objectifs et de classement : ${fmtMoney(objMoney)}) — confiance ${why0.conf} → ${S.conf} (${dc >= 0 ? '+' : ''}${dc})${S.conf < 35 ? ' : <b>le contrat est menacé au prochain renouvellement</b>' : S.conf >= 60 ? ' : il prolongera volontiers, avec une hausse' : ''}.`
  );
  const f = S.fin && S.fin[S.season];
  if (f) {
    const inc = f.spons + f.prize + (f.equip || 0);
    const exp = f.sal + f.staff + f.other + f.aca + f.transf; // négatifs
    const parts = /** @type {[string, number][]} */ ([
      ['salaires', -f.sal],
      ['staff', -f.staff],
      ['courses et stages', -f.other],
      ['académie', -f.aca],
      ['transferts', -f.transf],
    ]);
    parts.sort((a, b) => b[1] - a[1]);
    L.push(
      `💶 Recettes ${fmtMoney(Math.round(inc))} (sponsor ${Math.round((f.spons / Math.max(1, inc)) * 100)} %, primes de course ${fmtMoney(Math.round(f.prize))}) ; dépenses ${fmtMoney(Math.round(-exp))}, dont ${parts[0][0]} ${Math.round((parts[0][1] / Math.max(1, -exp)) * 100)} % — solde de la saison ${inc + exp >= 0 ? '+' : ''}${fmtMoney(Math.round(inc + exp))}.`
    );
  }
  const prog = (S.review && S.review.rows ? S.review.rows : []).filter(x => x.dov != null);
  if (prog.length) {
    const avg = prog.reduce((a, x) => a + x.dov, 0) / prog.length;
    const best = prog.slice().sort((a, b) => b.dov - a.dov)[0];
    L.push(
      `📈 Progression de l'effectif : ${avg >= 0 ? '+' : ''}${avg.toFixed(1)} de niveau global en moyenne${best.dov > 0 ? ` (meilleure : ${riderName(S.riders[best.id])} +${best.dov})` : ''}${avg < 0 ? ' — effectif vieillissant : pensez aux jeunes' : ''}.`
    );
  }
  const busy = (S.review && S.review.rows ? S.review.rows : []).filter(x => x.d >= 80);
  if (busy.length)
    L.push(
      `😮‍💨 Trop de jours de course pour ${busy.map(x => `${riderName(S.riders[x.id])} (${x.d})`).join(', ')} : au-delà de 75, la forme plafonne plus bas.`
    );
  const w = why0.wt;
  if (w)
    L.push(
      `🪪 ${w.member ? 'WorldTour' : 'ProTeam'} : ${w.rk}e du classement des licences (saison ${w.y}/${WT_CYCLE} du cycle)${w.y >= WT_CYCLE ? ' — licences réattribuées : voir le message dédié' : w.rk > wtN() ? ' — sous la ligne de licence' : w.rk > wtN() - 3 ? ' — juste au-dessus de la ligne' : ''}.`
    );
  S.seasonWhy = S.seasonWhy || {};
  S.seasonWhy[S.season] = L;
  msg(`🔎 Pourquoi cette saison ${S.season}`, L.join('<br>'));
  return L;
}
// Moments forts de la saison de l'équipe du joueur : plus belles victoires et coureur de l'année.
export function seasonHighlights() {
  const mine = S.teams[0].riders.map(id => S.riders[id]).filter(Boolean);
  const wins = [];
  for (const r of mine)
    for (const p of r.palm || [])
      if (p.s === S.season && p.k === 1 && !/espoirs|juniors/i.test(p.e)) wins.push({ r, p });
  const cat = p => {
    const c = S.cal.find(c => c.name === p.r);
    return c ? c.cat : 2;
  };
  wins.sort(
    (a, b) =>
      cat(a.p) - cat(b.p) || (/général|Classement/i.test(b.p.e) ? 1 : 0) - (/général|Classement/i.test(a.p.e) ? 1 : 0)
  );
  const best = mine.slice().sort((a, b) => (b.stats.pts || 0) - (a.stats.pts || 0))[0];
  let h = '';
  if (wins.length)
    h += `<br><br><b>Moments forts</b> :<br>${wins
      .slice(0, 5)
      .map(w => `🏆 ${riderName(w.r)} — ${w.p.r}, ${w.p.e.toLowerCase()}`)
      .join('<br>')}`;
  if (best && best.stats.pts)
    h += `<br><b>Coureur de la saison</b> : ${riderName(best)} (${best.stats.pts} pts UCI, ${best.stats.wins || 0} victoire(s)).`;
  return h;
}

// ---------- Le film de la saison ----------
// Récit de la saison qui s'achève (lecture seule, aucun hasard) : grandes victoires, coureur de l'année, saison de
// l'équipe, révélations, records, histoires, mercato et adieux. Gardé pour les 5 dernières saisons (S.films).
// Première partie, avant la remise à zéro des statistiques de la saison (appelée par endSeason).
export function seasonFilm(myRank) {
  const s = S.season;
  const ch = [];
  const nm = id => {
    const r = S.riders[id];
    return r ? riderName(r) : '?';
  };
  const tsh = id => {
    const r = S.riders[id];
    const T = r ? teamOf(r) : null;
    return T ? ` (${T.short})` : '';
  };
  // grandes victoires : Grands Tours, monuments, championnat du monde
  const big = [];
  for (const c of S.cal) {
    const h = (S.raceHist[c.key] || []).find(e => e.s === s);
    if (!h || !h.pod || !h.pod[0]) continue;
    const gt = c.cat === 0 && c.stagesSpec.length >= 15;
    if (!gt && !MONUMENTS.includes(c.key) && !c.worlds) continue;
    const w = h.pod[0];
    big.push({
      o: gt ? 0 : c.worlds ? 1 : 2,
      w: c.w,
      txt: `${gt ? '🟡' : c.worlds ? '🌈' : '🏛️'} ${c.name} : ${w.n}${w.t ? ` (${w.t})` : ''}${
        h.pod[1] ? `, devant ${h.pod[1].n}` : ''
      }${gt && h.kom ? ` · montagne : ${h.kom}` : ''}${gt && h.pts ? ` · points : ${h.pts}` : ''}`,
    });
  }
  big.sort((a, b) => a.o - b.o || a.w - b.w);
  if (big.length) ch.push({ ic: '🏆', t: 'Les grandes victoires', l: big.map(b => b.txt) });
  // coureur de l'année (points UCI de la saison) et le plus victorieux
  const pros = Object.values(S.riders).filter(r => !r.retired && r.team !== null && !r.aca && r.stats);
  const top = pros.slice().sort((a, b) => (b.stats.pts || 0) - (a.stats.pts || 0))[0];
  const most = pros.slice().sort((a, b) => (b.stats.wins || 0) - (a.stats.wins || 0))[0];
  const L1 = [];
  if (top && top.stats.pts)
    L1.push(
      `⭐ ${riderName(top)}${tsh(top.id)} : ${top.stats.pts} points UCI, ${top.stats.wins || 0} victoire(s), ${top.age} ans.`
    );
  if (most && most !== top && most.stats.wins >= 3)
    L1.push(`🔁 Le plus victorieux : ${riderName(most)}${tsh(most.id)}, ${most.stats.wins} victoires.`);
  if (L1.length) ch.push({ ic: '⭐', t: "Le coureur de l'année", l: L1 });
  // la saison de l'équipe du joueur
  const P = S.teams[0];
  if (P) {
    const mine = P.riders.map(id => S.riders[id]).filter(Boolean);
    const wins = [];
    for (const r of mine)
      for (const p of r.palm || [])
        if (p.s === s && p.k === 1 && !/espoirs|juniors/i.test(p.e))
          wins.push(`${riderName(r)} — ${p.r}, ${p.e.toLowerCase()}`);
    const best = mine.slice().sort((a, b) => (b.stats.pts || 0) - (a.stats.pts || 0))[0];
    const L2 = [`Classement UCI : ${myRank}e sur ${S.teams.length}, ${seasonWins(0)} victoire(s).`];
    for (const w of wins.slice(0, 4)) L2.push('🏅 ' + w);
    if (wins.length > 4) L2.push(`… et ${wins.length - 4} autre(s) victoire(s).`);
    if (best && best.stats.pts) L2.push(`Coureur de la saison : ${riderName(best)} (${best.stats.pts} pts UCI).`);
    ch.push({ ic: '🚴', t: `La saison de ${P.name}`, l: L2 });
  }
  // révélations : les jeunes (23 ans et moins) qui ont le plus progressé ou gagné
  const young = pros
    .filter(r => r.age <= 23 && r.career && r.career.length)
    .map(r => {
      const c = r.career;
      const cur = c[c.length - 1];
      const prev = c.length > 1 ? c[c.length - 2] : null;
      return { r, d: prev && cur.s === s ? cur.ov - prev.ov : 0, w: r.stats.wins || 0, ov: overall(r.s) };
    })
    .filter(x => x.d >= 3 || x.w >= 1)
    .sort((a, b) => b.w * 3 + b.d - (a.w * 3 + a.d))
    .slice(0, 3);
  if (young.length)
    ch.push({
      ic: '💎',
      t: 'Les révélations',
      l: young.map(
        x =>
          `${riderName(x.r)}${tsh(x.r.id)}, ${x.r.age} ans : niveau ${x.ov}${x.d > 0 ? ` (+${x.d})` : ''}${
            x.w ? `, ${x.w} victoire(s)` : ''
          }${x.r.team === 0 ? ' — chez vous !' : ''}`
      ),
    });
  // records de puissance de la saison
  const recs = (S.pwRec || []).filter(q => q.season === s).slice(0, 2);
  if (recs.length)
    ch.push({
      ic: '⚡',
      t: 'Les records',
      l: recs.map(
        q => `${nm(q.id)} : ${fmtDec(q.wkg, 2)} W/kg pendant ${Math.round(q.dur / 60)} min (${q.climb}, ${q.race}).`
      ),
    });
  const film = { s, ch };
  S.films = (S.films || []).filter(f => f.s !== s);
  S.films.unshift(film);
  if (S.films.length > 5) S.films.length = 5;
  return film;
}
// Seconde partie, après les départs et les histoires de fin de saison : histoires, mercato, adieux.
export function seasonFilmEnd() {
  const s = S.season;
  const film = (S.films || []).find(f => f.s === s);
  if (!film) return;
  const st = (S.stories || []).filter(t => t.s0 === s || (t.done && t.log.length && t.log[t.log.length - 1].s === s));
  if (st.length)
    film.ch.push({
      ic: '📖',
      t: 'Les histoires de la saison',
      l: st
        .slice(0, 4)
        .map(
          t =>
            `${STORY_KINDS[t.k].ic} ${STORY_KINDS[t.k].lbl} : ${String(t.log[t.log.length - 1].txt || '').replace(/<[^>]+>/g, '')}`
        ),
    });
  const merc = (S.merc || []).filter(m => m.s === s && m.imp);
  // les transferts entre équipes et les coureurs en vue d'abord (pas les signatures de complément au minimum)
  const big = m => S.riders[m.id] && mercNotable(S.riders[m.id]);
  const tr = merc
    .filter(m => (m.k === 'transfert' || m.k === 'signe') && (big(m) || m.k === 'transfert'))
    .sort(
      (a, b) => (big(b) ? 2 : 0) + (b.k === 'transfert' ? 1 : 0) - ((big(a) ? 2 : 0) + (a.k === 'transfert' ? 1 : 0))
    )
    .slice(0, 4);
  if (tr.length)
    film.ch.push({ ic: '🔀', t: 'Le mercato', l: tr.map(m => `${m.n} : ${m.f} → ${m.t}${m.my ? ' (vous)' : ''}`) });
  const bye = merc.filter(m => m.k === 'retraite').slice(0, 4);
  if (bye.length)
    film.ch.push({
      ic: '👋',
      t: 'Ils arrêtent',
      l: bye.map(m => {
        const r = S.riders[m.id];
        const w = r ? (r.palm || []).filter(p => p.k === 1).length : 0;
        return `${m.n}${r ? `, ${r.age} ans` : ''}${w ? ` — ${w} victoire(s) en carrière` : ''}`;
      }),
    });
}
