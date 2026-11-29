/* Économie du joueur : difficulté, comptes de la saison, staff, sponsor principal (contrat et part variable),
   demandes de revalorisation salariale */
// À l'appel, depuis d'autres modules :
//   04-calendar.js : LAST_WEEK
//   13-people.js : contractDemand, transferFee
//   14-press.js : press
//   26-mercato.js : mercLog
//   28-image.js : imageLabel, imageSponsorBonus
//   29-ai-economy.js : aiCanAfford
//   36-inbox.js : msg
//   37-relations.js : friendLeaves
//   58-equipment-plus.js : MECA_COST
//   67-staff.js : ADJ_COST, crewLvl, crewSetLevel
export const DIFF = {
  facile: { lbl: 'Facile', spons: 1.15, cost: 0.85, budget: 1900, obj: -1 },
  normal: { lbl: 'Normal', spons: 1, cost: 1, budget: 1500, obj: 0 },
  difficile: { lbl: 'Difficile', spons: 0.85, cost: 1.15, budget: 1200, obj: 1 },
};
const SPONSOR_NAMES = [
  'Banque Régionale',
  'Énergies Nouvelles',
  'Assurances Mutuelles',
  'Supermarchés Horizon',
  'Télécom Avenir',
  'Cafés du Monde',
  'Immobilier Atlantique',
  'Pneus Grand Prix',
];
// Paramètres de la difficulté choisie.
export function diffOf() {
  return DIFF[S.diff] || DIFF.normal;
}
// Difficulté et sponsor principal (nouvelle partie ou ancienne sauvegarde).
export function initEconomy(diff) {
  if (diff) S.diff = diff;
  S.diff = S.diff || 'normal';
  if (!S.spons) S.spons = { name: pick(SPONSOR_NAMES), base: R.sponsorBase, years: 3 };
  S.raiseReq = S.raiseReq || null;
}
// Coût d'une journée de course (déplacements, hôtels, assistance), selon la difficulté.
export function raceDayCost() {
  return R.raceDay * diffOf().cost;
}
// Fin de saison : le contrat du sponsor arrive à échéance tous les 2 ou 3 ans et se renégocie selon sa confiance.
export function sponsorEndSeason() {
  initEconomy();
  const sp = S.spons;
  sp.years--;
  if (sp.years > 0) return;
  // une identité forte se vend bien : bonus jusqu'à +8 % à la signature
  const ib = imageSponsorBonus();
  const ibTxt =
    ib >= 0.01 ? ` L'image de l'équipe (${imageLabel().lbl.toLowerCase()}) a pesé : +${Math.round(ib * 100)} %.` : '';
  if (S.conf >= 60) {
    sp.base = Math.round(sp.base * (1.1 + ib) * 10) / 10;
    sp.years = 3;
    msg('Sponsor', `${sp.name} est ravi et prolonge son engagement pour 3 saisons, en l'augmentant de 10 %.${ibTxt}`);
  } else if (S.conf >= 35) {
    sp.base = Math.round(sp.base * (1 + ib) * 10) / 10;
    sp.years = 2;
    msg('Sponsor', `${sp.name} prolonge de 2 saisons, aux mêmes conditions. Il attend mieux.${ibTxt}`);
  } else {
    const old = sp.name;
    S.spons = {
      name: pick(SPONSOR_NAMES.filter(n => n !== old)),
      base: Math.round(sp.base * (0.8 + ib) * 10) / 10,
      years: 2,
    };
    S.conf = 45;
    msg(
      '⚠️ Changement de sponsor',
      `${old} se retire. ${S.spons.name} le remplace, mais avec un budget réduit de 20 %.`
    );
    press(
      `${old} quitte ${S.teams[0].name}`,
      `Le sponsor principal se retire après des résultats jugés insuffisants.`,
      -1
    );
  }
}
// Un coureur qui a fortement progressé (ou qui est devenu populaire) réclame une revalorisation de son contrat.
export function raiseCheck() {
  if (S.raiseReq || !(S.week === 18 || S.week === 34)) return;
  const cands = S.teams[0].riders
    .map(id => S.riders[id])
    .filter(r => !r.aca && r.contract >= 2 && r.amb > 50 && contractDemand(r) > r.salary * 1.35);
  if (!cands.length) return;
  const r = cands.sort((a, b) => contractDemand(b) / b.salary - contractDemand(a) / a.salary)[0];
  if (rnd() > 0.6) return;
  S.raiseReq = { id: r.id, ask: Math.round((contractDemand(r) * 0.9) / 5) * 5, w: S.week };
  msg(
    `${riderName(r)} demande une augmentation`,
    `${riderName(r)} estime mériter ${fmtMoney(S.raiseReq.ask)}/an (actuellement ${fmtMoney(r.salary)}). Répondez-lui dans l'onglet Équipe.`
  );
}
// Réponse du joueur (ou de l'adjoint) à une demande d'augmentation.
export function answerRaise(ok) {
  const q = S.raiseReq;
  if (!q) return null;
  const r = S.riders[q.id];
  S.raiseReq = null;
  if (!r || r.team !== 0) return null;
  if (ok) {
    r.salary = q.ask;
    r.moral = clamp(r.moral + 8, 0, 100);
    return `${riderName(r)} est satisfait : nouveau salaire ${fmtMoney(q.ask)}/an.`;
  }
  r.moral = clamp(r.moral - 12, 0, 100);
  if (r.amb > 70 && rnd() < 0.4) r.wantsOut = true;
  return `${riderName(r)} est déçu${r.wantsOut ? ' et demande à partir' : ''}.`;
}
export function finAdd(k, v) {
  S.fin = S.fin || {};
  const f = (S.fin[S.season] = S.fin[S.season] || {
    sal: 0,
    staff: 0,
    spons: 0,
    prize: 0,
    transf: 0,
    aca: 0,
    other: 0,
  });
  f[k] = (f[k] || 0) + v;
}
// coût annuel du staff par niveau (k€) : un vrai choix économique (entraîneurs, médecins, recruteurs)
export const STAFF_COST = [0, 100, 225, 400, 625, 900];
export const STAFF_LBL = { coach: 'Entraîneurs', doctor: 'Médecins & kinés', scout: 'Recruteurs' };
// Coût hebdomadaire du staff.
export function staffWeekly() {
  return (sum(Object.values(S.staff).map(l => STAFF_COST[l])) + MECA_COST[S.meca || 1]) / LAST_WEEK;
}
// Change le niveau d'un membre du staff (prime d'embauche à la hausse).
// (chaque poste est tenu par une personne : embaucher quelqu'un du niveau voulu, 67-staff.js)
export function setStaff(k, l) {
  return crewSetLevel(k, clamp(l, 1, 5));
}
// Versement hebdomadaire du sponsor (confiance et points UCI).
export function sponsorWeekly() {
  const base = S.spons ? S.spons.base : 52;
  return (base + S.conf * R.sponsorConf + (S.teams[0].uci || 0) * R.sponsorUci) * diffOf().spons + (S.clubBonus || 0);
}

/* Prévision de trésorerie, semaine par semaine jusqu'à la fin de la saison : les versements réguliers du jeu
   (sponsor, équipementiers, salaires des pros et de l'académie, staff, adjoint) et les frais des courses à venir
   (jours de course des épreuves où l'équipe est engagée). Sans les primes de course, transferts, stages et primes
   d'objectifs, qui ne se prévoient pas : c'est le scénario prudent. Lecture seule, aucun tirage au hasard. */
export function cashForecast() {
  const P0 = S.teams[0];
  const adj = S.crew && S.crew.adjoint ? ADJ_COST[crewLvl(S.crew.adjoint)] / LAST_WEEK : 0;
  const weekly =
    sponsorWeekly() +
    sum(Object.values(S.eqDeal || {}).map(d => d.pay)) / LAST_WEEK -
    sum(P0.riders.map(id => S.riders[id].salary)) / LAST_WEEK -
    sum(S.academy.map(id => S.riders[id].salary)) / LAST_WEEK -
    staffWeekly() -
    adj;
  const race = {};
  for (const c of S.cal)
    if (!c.done && !c.worlds && c.w >= S.week && !(c.inv && !c.inv.includes(0)))
      race[c.w] = (race[c.w] || 0) + c.stagesSpec.length * raceDayCost();
  let b = S.budget - (race[S.week] || 0),
    min = b,
    minW = S.week,
    neg = b < 0 ? S.week : null;
  const pts = [{ w: S.week, b }];
  for (let w = S.week + 1; w <= LAST_WEEK; w++) {
    b += weekly - (race[w] || 0);
    pts.push({ w, b });
    if (b < min) {
      min = b;
      minW = w;
    }
    if (neg == null && b < 0) neg = w;
  }
  return { weekly, pts, min, minW, neg, end: b, races: sum(Object.values(race)) };
}
// Alerte de trésorerie : si la prévision passe dans le rouge dans les six semaines, la direction prévient (au plus
// une fois toutes les quatre semaines), avant que les intérêts et la confiance du sponsor n'en pâtissent.
export function cashWarnWeekly() {
  if (S.car || S.budget < 0 || (S.cashWarnW != null && S.cashWarnS === S.season && S.week - S.cashWarnW < 4)) return;
  const F = cashForecast();
  if (F.neg == null || F.neg - S.week > 6) return;
  S.cashWarnW = S.week;
  S.cashWarnS = S.season;
  msg(
    '📉 Trésorerie',
    `À ce rythme, le budget passera dans le rouge vers la semaine ${F.neg} (au plus bas ${fmtMoney(Math.round(F.min))} en semaine ${F.minW}), hors primes de course et transferts. Dans le rouge, chaque semaine coûte des intérêts et, toutes les deux semaines, un point de confiance du sponsor. Pour l'éviter : alléger la masse salariale (prêter, libérer ou vendre un coureur), reporter un stage ou une embauche au staff.`
  );
}

/* Dette. Un budget dans le rouge coûte des intérêts (0,4 % de la dette par semaine) et entame la confiance du
   sponsor (1 point toutes les deux semaines), avec un rappel de la direction toutes les quatre semaines. En fin de
   saison dans le rouge : confiance -6 à -25 selon la dette ; au-delà de 400 k€ de dette, la direction vend le
   coureur dont l'indemnité suffit tout juste à l'éponger (jamais le meilleur de l'équipe). */
export function debtWeekly() {
  if (S.car) return;
  if (S.budget >= 0) {
    S.debtW = 0;
    return;
  }
  const it = -S.budget * 0.004;
  S.budget -= it;
  finAdd('other', -it);
  S.debtW = (S.debtW || 0) + 1;
  if (S.debtW % 2 === 0) S.conf = clamp(S.conf - 1, 0, 100);
  if (S.debtW % 4 === 1)
    msg(
      '⚠️ Budget dans le rouge',
      `La trésorerie est négative (${fmtMoney(S.budget)}) : intérêts de ${fmtMoney(it)} par semaine et confiance du sponsor qui s'effrite. Réduisez la masse salariale (libérer ou vendre un coureur) ou les dépenses (stages, staff).`
    );
}
export function debtEndSeason() {
  if (S.car || S.budget >= 0) return null;
  const debt = -S.budget;
  const dConf = -Math.min(25, 6 + Math.round(debt / 150));
  let line = `❌ Exercice dans le rouge (${fmtMoney(S.budget)}) : confiance ${dConf}`;
  if (debt > 400) {
    const P = S.teams[0];
    const best = P.riders.map(id => S.riders[id]).sort((a, b) => overall(b.s) - overall(a.s))[0];
    // le coureur dont la vente suffit tout juste à éponger la dette (sinon celui qui vaut le plus)
    const cands = P.riders
      .map(id => S.riders[id])
      .filter(r => r !== best && !r.car)
      .sort((a, b) => transferFee(a) - transferFee(b));
    const r = cands.find(r => transferFee(r) >= debt) || cands[cands.length - 1];
    const T = r
      ? S.teams
          .filter(T => !T.player && T.riders.length < ROSTER.max && aiCanAfford(T, r.salary))
          .sort((a, b) => (b.budget || 0) - (a.budget || 0))[0]
      : null;
    if (r && T && P.riders.length > ROSTER.minPlayer) {
      const fee = transferFee(r);
      friendLeaves(r.id);
      P.riders.splice(P.riders.indexOf(r.id), 1);
      T.riders.push(r.id);
      mercLog(r, 'transfert', 0, T.id);
      r.team = T.id;
      r.contract = Math.max(2, r.contract);
      S.budget += fee;
      finAdd('transf', fee);
      line += ` ; la direction vend ${riderName(r)} à ${T.name} (${fmtMoney(fee)}) pour éponger la dette`;
      press(`${P.name} contraint de vendre`, `Dans le rouge, ${P.name} cède ${riderName(r)} à ${T.name}.`, -1, [r.id]);
    }
  }
  return { dConf, line: line + '.' };
}
