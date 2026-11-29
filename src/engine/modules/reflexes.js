/* Réflexes de l'équipe : le plan de course conditionnel, comme un directeur sportif le donne au briefing (« si
   l'échappée dépasse quatre minutes, on roule » ; « si le leader est lâché, deux équipiers l'attendent »).
   Réglés avant l'étape (rc.reflexes[si] : { réflexe: seuil ou true }), proposés par l'adjoint selon l'étape et les
   consignes, vérifiés à chaque pas de la course pour l'équipe du joueur (reflexTick, dans simStep : donc dans la
   série de hasard de l'étape, et rejoués à l'identique), notés dans la radio et dans sim.reflexLog pour le bilan.
   Ils passent par les ordres habituels (teamOrder, applyRadio en « consigne ») : les coureurs peuvent désobéir. */
// À l'appel, depuis d'autres modules :
//   07-tactics.js : applyRadio
//   08-stage-sim.js : effOrder, gapSec, log
//   journal.js : teamOrder

export const REFLEX = {
  chase: {
    ico: '🚴',
    lbl: 'Si l’échappée (sans nous) a plus de … d’avance, toute l’équipe roule',
    p: [2, 3, 4, 5, 6],
    u: 'min',
    d: 'Pour un sprinteur ou un leader qui veut la victoire d’étape. Une fois l’échappée reprise, retour aux consignes.',
  },
  nochase: {
    ico: '✋',
    lbl: 'On ne roule jamais derrière notre coureur échappé',
    d: 'Si l’un des nôtres est devant, ceux du peloton arrêtent de rouler.',
  },
  wait: {
    ico: '🤝',
    lbl: 'Si le leader est lâché, deux équipiers l’attendent',
    d: 'Les deux équipiers les plus frais du peloton se relèvent pour le ramener (crevaison, chute, cassure).',
  },
  wind: {
    ico: '🌬️',
    lbl: 'Vent de côté : toute l’équipe se place devant',
    d: 'Pour ne pas être piégé si une bordure se forme.',
  },
  climb: {
    ico: '⛰️',
    lbl: 'Toute l’équipe devant au pied de la dernière difficulté',
    d: 'Le leader aborde la montée bien placé, entouré de ses équipiers.',
  },
  attack: {
    ico: '⚡',
    lbl: 'Le leader attaque dans la dernière montée s’il lui reste plus de … de jus',
    p: [40, 50, 60, 70, 80],
    u: '%',
    d: 'À mi-pente de la dernière difficulté. Avec moins de jus, il reste dans les roues.',
  },
  eat: {
    ico: '🍌',
    lbl: 'Leader et sprinteur mangent dès que leurs réserves passent sous …',
    p: [25, 35, 45],
    u: '%',
    d: 'Évite la fringale dans le final.',
  },
};
// Texte d'un réflexe avec son seuil.
export function reflexTxt(k, v) {
  const R = REFLEX[k];
  return R.lbl.replace('…', R.p ? `${v} ${R.u}` : '');
}
// Réflexes de l'étape en cours (null : aucun réglé).
export function reflexOf(rc) {
  return (rc && rc.reflexes && rc.reflexes[rc.si]) || null;
}
// Proposition de l'adjoint, selon l'étape et les consignes (store : l'enregistre pour l'étape). Sans hasard.
export function reflexAuto(rc, store = true) {
  const spec = rc.specs[rc.si];
  const t = spec.type;
  const ids = rc.sel[0].filter(id => !rc.out[id]);
  const has = o => ids.some(id => (rc.orders[id] || {}).o === o);
  /** @type {Record<string, any>} */
  const R = { nochase: true, wind: true, eat: 35 };
  if (has('sprint') && (t === 'plat' || t === 'vallonne')) R.chase = t === 'plat' ? 3 : 4;
  if (has('leader')) R.wait = true;
  if (has('leader') && ['montagne', 'sommet', 'vallonne', 'punch'].includes(t)) R.climb = true;
  if (has('leader') && ['montagne', 'sommet', 'punch'].includes(t)) R.attack = 60;
  if (store) {
    rc.reflexes = rc.reflexes || {};
    rc.reflexes[rc.si] = R;
  }
  return R;
}
// Active, désactive ou règle un réflexe de l'étape en cours (v : seuil, true, ou false pour l'enlever).
export function reflexSet(rc, k, v) {
  const R = { ...(reflexOf(rc) || reflexAuto(rc, false)) };
  if (v === false || v == null) delete R[k];
  else R[k] = v;
  rc.reflexes = rc.reflexes || {};
  rc.reflexes[rc.si] = R;
  return R;
}
// À chaque pas de la course : les réflexes dont la condition est remplie se déclenchent.
export function reflexTick(sim) {
  const R = sim.reflex;
  if (!R || S.car) return;
  const T = S.teams[0];
  const alive = x => x && !x.fin && !x.dnf;
  const mine = sim.runners.filter(x => x.player && alive(x));
  if (!mine.length) return;
  const L = sim.groups.filter(G => G.riders.some(alive));
  if (!L.length) return;
  const head = L.reduce((a, b) => (b.pos > a.pos ? b : a));
  const pel = sim.pel && L.includes(sim.pel) ? sim.pel : head;
  const kmL = sim.dist - pel.pos;
  /** @type {Record<string, any>} */
  const st = (sim.rfx = sim.rfx || {});
  const fire = (k, txt) => {
    log(sim, `⚙️ Réflexe : ${txt}`, 'me');
    (sim.reflexLog = sim.reflexLog || []).push({ k, km: Math.round(pel.pos), kmL: Math.round(kmL), txt });
  };
  const mineIn = G => G.riders.some(x => x.player && alive(x));
  const ldr = sim.teamLeader[T.id];
  const lc = sim.lastClimb;
  // on ne roule pas derrière notre échappé
  if (
    R.nochase &&
    head !== pel &&
    mineIn(head) &&
    pel.riders.some(x => x.player && x.work > 0) &&
    !(st.nochase > sim.t)
  ) {
    st.nochase = sim.t + 15;
    const x = head.riders.find(y => y.player && alive(y));
    fire('nochase', `${riderName(x.r)} est devant : on arrête de rouler derrière lui.`);
    teamOrder(sim, 'stop');
  }
  // l'échappée prend trop de champ : on roule, puis retour aux consignes quand elle est reprise
  if (R.chase && !st.chase && head !== pel && !mineIn(head) && mineIn(pel) && kmL > 5) {
    const g = gapSec(head, pel);
    if (g >= R.chase * 60) {
      st.chase = 'on';
      fire('chase', `l’échappée a ${fmtGap(g).replace(/^\+/, '')} : toute l’équipe roule.`);
      teamOrder(sim, 'chase');
    }
  }
  if (st.chase === 'on' && head === pel) {
    st.chase = 'done';
    fire('chase', `échappée reprise à ${Math.round(kmL)} km de l’arrivée : retour aux consignes.`);
    teamOrder(sim, 'reset');
  }
  // le leader est lâché : deux équipiers frais l'attendent (de nouveau prêt une fois le leader revenu)
  // (un vrai retard, 15 s ou plus : pas un trou de quelques mètres dans un peloton étiré)
  if (R.wait && alive(ldr) && ldr.g !== pel && ldr.g.pos < pel.pos && gapSec(pel, ldr.g) >= 15 && kmL > 3 && !st.wait) {
    const help = pel.riders
      .filter(x => x.player && alive(x) && x !== ldr && !['leader', 'sprint'].includes(effOrder(x)))
      .sort((a, b) => b.energy - a.energy)
      .slice(0, 2);
    if (help.length) {
      st.wait = true;
      fire(
        'wait',
        `${riderName(ldr.r)} est lâché : ${help.map(x => riderName(x.r)).join(' et ')} l’attend${help.length > 1 ? 'ent' : ''}.`
      );
      for (const x of help) applyRadio(sim, x, 'wait', 'cond');
    }
  }
  if (st.wait && alive(ldr) && ldr.g === pel) st.wait = false;
  // vent de côté : devant, à l'entrée d'une zone exposée (après 5 km à l'abri) ; pas tant qu'elle dure, ni à chaque
  // coupure d'arbres : remonter en tête du peloton coûte des forces
  if (pel.expo && (sim.P.wind || 0) >= 2) {
    const fresh = st.lastExpo == null || pel.pos - st.lastExpo > 5;
    st.lastExpo = pel.pos;
    if (R.wind && fresh && pel.pos > 2 && kmL > 3 && mineIn(pel)) {
      fire('wind', 'vent de côté : toute l’équipe se place devant.');
      teamOrder(sim, 'front');
    }
  }
  // au pied de la dernière difficulté : devant
  if (R.climb && lc && !st.climb && lc.start > pel.pos && lc.start - pel.pos <= 3 && mineIn(pel)) {
    st.climb = true;
    fire('climb', `${lc.name} dans ${(lc.start - pel.pos).toFixed(1).replace('.', ',')} km : toute l’équipe devant.`);
    teamOrder(sim, 'front');
  }
  // le leader attaque à mi-pente de la dernière montée, s'il lui reste assez de jus
  if (R.attack && alive(ldr) && lc && !st.attack && ldr.g.riders.length > 1) {
    const at = ldr.g.pos;
    if (at >= lc.start + (lc.end - lc.start) * 0.4 && at < lc.end - 0.2) {
      st.attack = true;
      if (ldr.punch >= R.attack) {
        fire('attack', `${riderName(ldr.r)} attaque dans ${lc.name} (${Math.round(ldr.punch)} % de jus).`);
        applyRadio(sim, ldr, 'attack', 'cond');
      } else
        fire(
          'attack',
          `${riderName(ldr.r)} n’a que ${Math.round(ldr.punch)} % de jus dans ${lc.name} : il reste dans les roues.`
        );
    }
  }
  // un coureur clé mange quand ses réserves baissent (au plus toutes les 20 minutes de course)
  if (R.eat)
    for (const x of mine)
      if (['leader', 'sprint'].includes(effOrder(x)) && x.food < R.eat && !(st['e' + x.id] > sim.t)) {
        st['e' + x.id] = sim.t + 20;
        fire('eat', `${riderName(x.r)} passe sous ${R.eat} % de réserves : il mange.`);
        applyRadio(sim, x, 'eat', 'cond');
      }
}
