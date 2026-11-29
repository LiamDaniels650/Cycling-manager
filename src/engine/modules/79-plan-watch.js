/* Plans adverses découverts en course. Les directeurs sportifs de l'ordinateur ont un plan (06-race-setup.js :
   aiPlan), mais personne ne le connaît au départ : on le devine quand il s'exécute. Une équipe se masse en tête dans
   le vent de côté (bordure), prend les commandes du peloton (sprint), met la course en file indienne dans une bosse
   (durcir, défense du maillot) ou a un coureur dans l'échappée. Le commentateur l'annonce une fois ; si le plan
   menace votre équipe, vos coureurs vous appellent à la radio (ou le DS automatique répond) :
   - bordure qui se prépare : remonter devant ou rester abrités (les rouleurs adverses partent devant) ;
   - une équipe durcit pour lâcher les sprinteurs : vos équipiers restent autour du sprinteur, ou il monte à son
     rythme ;
   - une équipe durcit en montagne : le leader suit les meilleurs, ou monte à son rythme ;
   - une équipe roule pour le sprint : vous l'aidez (un équipier prend des relais) ou vous la laissez s'user.
   Rien n'est tiré au sort ici ; les annonces suivent ce que la course montre. */
// À l'appel, depuis d'autres modules :
//   06-race-setup.js : planMode
//   07-tactics.js : applyRadio
//   30-radio.js : askOpen
//   17-commentary.js : commentLog, highlight

const TEAMMATE = ['control', 'protect', 'leadout', 'free'];
// Le plan d'une équipe vient de passer à l'exécution (appelé par la poursuite quand l'équipe durcit).
export function planGo(sim, T, what) {
  sim.planGo = sim.planGo || {};
  if (!sim.planGo[T.id]) sim.planGo[T.id] = what;
}
export function planWatch(sim) {
  const pel = sim.pel;
  if (!pel || sim.parade || !sim.rc.plan) return;
  sim.planSaid = sim.planSaid || {};
  const kmLeft = sim.dist - pel.pos;
  for (const T of S.teams) {
    if (T.player || sim.planSaid[T.id]) continue;
    const pl = sim.rc.plan[T.id];
    if (!pl || !pl.k || pl.k === 'style') continue;
    const inPel = pel.riders.filter(x => x.team === T && !x.fin && !x.dnf);
    let txt = null,
      react = null;
    if (pl.k === 'bordure') {
      if (pel.expo && (sim.P.wind || 0) >= 2 && inPel.length >= 4 && pel.riders.length >= 30 && kmLeft > 5) {
        txt = `${T.name} masse ses rouleurs en tête dans le vent de côté : ça sent la bordure !`;
        react = 'bord';
        // (l'équipe se place devant : c'est ce qui la trahit)
        for (const x of inPel) if (TEAMMATE.includes(effOrder(x)) && !x.manual) x.frontUntil = sim.t + 6;
        sim.echRival = T;
      }
    } else if (pl.k === 'sprint') {
      if (planMode(sim, T, pel) === 'controle' && inPel.some(x => x.work > 0) && kmLeft > 3) {
        txt = `${T.name} prend les commandes du peloton : ${lc(pl.but)}.`;
        react = 'spr';
      }
    } else if (pl.k === 'echappee') {
      const brk = sim.brkIds;
      const G =
        brk && sim.groups.find(H => H.pos > pel.pos + 0.05 && H.riders.some(x => x.team === T && brk.has(x.id)));
      if (G) {
        const x = G.riders.find(y => y.team === T);
        txt = `${T.name} a glissé ${riderName(x.r)} dans l'échappée : c'était le plan.`;
      }
    } else if (sim.planGo && sim.planGo[T.id]) {
      txt = `${T.name} met la course en file indienne : ${lc(pl.but)}.`;
      react = sim.spec.type === 'montagne' || sim.spec.type === 'sommet' ? 'mont' : 'durcir';
    }
    if (!txt) continue;
    sim.planSaid[T.id] = 1;
    commentLog(sim, txt);
    if (react) planReact(sim, T, react);
  }
}
const lc = s => s.charAt(0).toLowerCase() + s.slice(1);
// Votre équipe réagit au plan qu'elle vient de deviner (appel radio ; le DS automatique répond seul).
function planReact(sim, T, k) {
  const pel = sim.pel;
  if (sim.ask || sim.carId != null) return;
  const mine = pel.riders.filter(x => x.player && !x.fin && !x.dnf);
  if (!mine.length) return;
  highlight(sim, `🕵️ ${T.name} dévoile son plan`, false);
  const spr = mine.find(x => effOrder(x) === 'sprint');
  const ldr = mine.find(x => effOrder(x) === 'leader');
  const mates = mine.filter(x => TEAMMATE.includes(effOrder(x)) && x.energy > 30 && !x.manual);
  const who = (spr || ldr || mine[0]).r;
  if (k === 'bord') {
    // (la question des bordures, posée tout de suite, avec ce qu'on vient de voir)
    if ((sim.echAsks || 0) < 1) echelonAsk(sim);
    return;
  }
  if (k === 'durcir' && spr) {
    askOpen(sim, {
      key: 'plan' + T.id,
      txt: `📻 ${riderName(who)} : « ${T.name} durcit dans les bosses pour me lâcher. On fait quoi ? »`,
      opts: [
        ['garde', '🛡️ Les équipiers autour du sprinteur, on le ramène s’il saute'],
        ['rythme', '🧘 Il monte à son rythme, on verra dans la descente'],
      ],
      def: 'garde',
      self: 'ses équipiers restent avec lui.',
      auto: () => (mates.length >= 2 ? 'garde' : 'rythme'),
      act: c => {
        if (c === 'garde')
          for (const x of mates.slice(0, 2)) {
            x.waitFor = spr.id;
            if (!applyRadio(sim, x, 'wait', 'auto')) x.waitFor = null;
          }
        else applyRadio(sim, spr, 'pace', 'auto');
      },
    });
  } else if (k === 'mont' && ldr) {
    askOpen(sim, {
      key: 'plan' + T.id,
      txt: `📻 ${riderName(ldr.r)} : « ${T.name} met un tempo d'enfer. Je reste dans les roues ? »`,
      opts: [
        ['suivre', '🏔️ Oui, tu restes avec les meilleurs'],
        ['rythme', '🧘 Non, monte à ton rythme, tu reviendras'],
      ],
      def: 'suivre',
      self: 'il reste dans les roues.',
      auto: () => (ldr.energy > 45 ? 'suivre' : 'rythme'),
      act: c => {
        if (c === 'rythme') applyRadio(sim, ldr, 'pace', 'auto');
        else ldr.frontUntil = sim.t + 4;
      },
    });
  } else if (k === 'spr' && spr && mates.length) {
    askOpen(sim, {
      key: 'plan' + T.id,
      txt: `📻 ${riderName(spr.r)} : « ${T.name} roule pour son sprinteur. On les aide ou on les laisse s'user ? »`,
      opts: [
        ['laisse', '🪑 On les laisse rouler, on garde nos forces'],
        ['aide', '🤝 Un équipier prend des relais avec eux'],
      ],
      def: 'laisse',
      self: 'on les laisse rouler.',
      // (le DS automatique aide seulement si l'échappée a encore de l'avance à 40 km de l'arrivée)
      auto: () => {
        const head = sim.groups.find(H => H.pos > pel.pos + 0.05);
        return head && sim.dist - pel.pos < 40 && gapSec(head, pel) > 120 ? 'aide' : 'laisse';
      },
      act: c => {
        if (c === 'aide') applyRadio(sim, mates[0], 'tempo', 'auto');
      },
    });
  }
}
