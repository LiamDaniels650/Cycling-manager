/* La une du lendemain. Après chaque grande course (catégorie reine : grands tours, monuments) et après toute course
   gagnée par votre équipe, un journal en fait sa une : titre, sur-titre, chapeau qui raconte la course (comment elle
   s'est gagnée, le podium, votre meilleur coureur, le tournant), les autres titres du jour, et la photo de l'arrivée
   (rejouée en 3D à l'affichage, quand elle a été gardée : 53-replay.js, unePhotoKeep). Gardées : les 12 dernières
   unes, les photos des 6 plus récentes (taille de la sauvegarde). Rien n'est tiré au sort : la variété des titres
   vient d'une empreinte de la course. Mémoire : S.unes ; S.uneNew : la dernière, pas encore lue. */
// À l'appel, depuis d'autres modules :
//   74-news.js : newsFeed
//   82-rider-rivals.js : riderRivals

const UNE_KEEP = 12,
  UNE_PHOTOS = 6;
const JOURNAL_NAMES = ["L'Écho du Peloton", 'Vélo Matin', 'La Gazette des Cols', 'Le Braquet'];
const h32 = s => {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};
const pickH = (arr, key) => arr[h32(key) % arr.length];
const up = s => s.toLocaleUpperCase('fr-FR');
// Articles devant un nom de course : « la Ronde … », « le Tour … », « les Championnats … » (et « de la », « du », « des »)
const FEM =
  /^(Ronde|Course|Classique|Semi-classique|Fl[eè]che|Doyenne|Grande|Route|Cl[aá]sica|Cyclassique|Classicissima|Vuelta)\b/;
const PLUR = /^Championnats\b/;
const VOW = /^[AEIOUYÉÈÊÂÎÔÛaeiouyéèêâîôû]/;
export function raceArt(name) {
  return PLUR.test(name) ? 'les ' + name : VOW.test(name) ? "l'" + name : (FEM.test(name) ? 'la ' : 'le ') + name;
}
export function raceDe(name) {
  return PLUR.test(name)
    ? 'des ' + name
    : VOW.test(name)
      ? "de l'" + name
      : FEM.test(name)
        ? 'de la ' + name
        : 'du ' + name;
}
function gapTxt(sec) {
  if (sec < 1) return 'dans le même temps';
  if (sec < 60) return `${Math.round(sec)} secondes`;
  const m = Math.floor(sec / 60),
    s = Math.round(sec % 60);
  return s ? `${m} min ${String(s).padStart(2, '0')}` : `${m} minute${m > 1 ? 's' : ''}`;
}
// Course qui fait la une (≠ bigRace de 73-mental.js, les grands rendez-vous) : un grand tour (catégorie reine) ou une grande classique d'un jour (catégorie 1)
export function uneRace(rc) {
  return rc.cat === 0 || (rc.cat === 1 && rc.specs.length === 1);
}
export function uneMake(rc, gcl) {
  if (S.car || rc.worlds || !gcl || !gcl.length) return;
  const w = S.riders[gcl[0]];
  if (!w) return;
  const mine = w.team === 0;
  if (!(uneRace(rc) || mine)) return;
  const multi = rc.specs.length > 1;
  const T = teamById(w.team);
  const last = rc.stageRes[rc.stageRes.length - 1];
  const res = last ? last.res : [];
  const ln = w.ln || riderName(w);
  const key = `${S.season}|${rc.key}`;
  // comment la course s'est gagnée
  const margin = multi ? (rc.gc[gcl[1]] || 0) - (rc.gc[gcl[0]] || 0) : res[1] ? res[1].gap : 0;
  const bunch = !multi ? res.filter(e => e.gap < 1).length : 0;
  const kind = multi ? 'gt' : margin >= 15 ? 'solo' : bunch >= 15 ? 'sprint' : 'groupe';
  const wins = (w.palm || []).filter(p => p.k === 1).length;
  const ovRank =
    Object.values(S.riders).filter(r => r.team != null && !r.retired && overall(r.s) > overall(w.s)).length + 1;
  const surprise = ovRank > 40;
  const raceUp = up(raceDe(rc.name));
  let title;
  if (mine)
    title =
      rc.cat === 0
        ? pickH([`LE SACRE DE ${up(ln)}`, `${up(ln)} ENTRE DANS L'HISTOIRE`, `${up(ln)}, LE GRAND JOUR`], key)
        : wins <= 1
          ? `${up(ln)}, ENFIN !`
          : pickH([`${up(ln)} FRAPPE ENCORE`, `ET DE ${wins} POUR ${up(ln)}`, `${up(ln)} INSATIABLE`], key);
  else if (surprise) title = pickH([`LA SURPRISE ${up(ln)}`, `${up(ln)}, L'INCONNU QUI A TOUT RENVERSÉ`], key);
  else if (kind === 'solo')
    title = pickH([`${up(ln)} SEUL AU MONDE`, `LE NUMÉRO DE ${up(ln)}`, `${up(ln)} EN SOLITAIRE`], key);
  else if (kind === 'sprint')
    title = pickH([`${up(ln)} LE PLUS RAPIDE`, `${up(ln)} RÈGLE LE SPRINT`, `${up(ln)} DANS UN FAUTEUIL`], key);
  else if (kind === 'gt')
    title =
      margin < 60
        ? `${up(ln)} PAR UN SOUFFLE`
        : pickH([`${up(ln)} S'OFFRE ${up(raceArt(rc.name))}`, `${up(ln)} ROI ${raceUp}`], key);
  else title = pickH([`${up(ln)} AU BOUT DU SUSPENSE`, `${up(ln)} PLUS FORT QUE TOUS`], key);
  const kicker = `${rc.name}${multi ? ' · classement final' : ''}`;
  // chapeau : comment, le podium, votre meilleur coureur, le tournant
  const nm = id => riderName(S.riders[id]);
  const tn = id => {
    const U = teamById(S.riders[id].team);
    return U ? ` (${U.short})` : '';
  };
  const lines = [];
  if (kind === 'gt')
    lines.push(
      `${riderName(w)}${T ? ' (' + T.name + ')' : ''} remporte ${raceArt(rc.name)} avec ${gapTxt(margin)} d'avance sur ${nm(gcl[1])}${tn(gcl[1])}${gcl[2] != null ? ` ; ${nm(gcl[2])}${tn(gcl[2])} complète le podium` : ''}.`
    );
  else if (kind === 'solo')
    lines.push(
      `${riderName(w)}${T ? ' (' + T.name + ')' : ''} a franchi la ligne seul, avec ${gapTxt(margin)} d'avance sur ${nm(gcl[1])}${tn(gcl[1])}.`
    );
  else if (kind === 'sprint')
    lines.push(
      `Au terme d'un sprint massif à ${bunch} coureurs, ${riderName(w)}${T ? ' (' + T.name + ')' : ''} a devancé ${nm(gcl[1])}${tn(gcl[1])} et ${nm(gcl[2])}${tn(gcl[2])}.`
    );
  else
    lines.push(
      `${riderName(w)}${T ? ' (' + T.name + ')' : ''} s'impose devant ${nm(gcl[1])}${tn(gcl[1])} et ${nm(gcl[2])}${tn(gcl[2])}.`
    );
  if (surprise && !mine)
    lines.push(`Personne ne l'attendait à ce niveau : c'est la plus grande victoire de sa carrière.`);
  if (!mine) {
    const myBest = gcl.findIndex(id => S.riders[id] && S.riders[id].team === 0);
    if (myBest >= 0) lines.push(`Votre meilleur coureur, ${nm(gcl[myBest])}, termine ${myBest + 1}e.`);
  } else if (wins <= 1) lines.push(`C'est la première grande victoire de sa carrière.`);
  // une rivalité en jeu
  const riv =
    typeof riderRivals === 'function' ? riderRivals(w.id).concat(gcl.slice(1, 3).flatMap(id => riderRivals(id))) : [];
  const rv = riv.find(q => gcl.slice(0, 3).includes(q.a) && gcl.slice(0, 3).includes(q.b));
  if (rv) lines.push(`Le duel ${nm(rv.a)} – ${nm(rv.b)} a encore tenu ses promesses (${rv.wa}-${rv.wb} cette saison).`);
  if (multi) {
    // grand tour : ses victoires d'étape (la dernière étape ne raconte pas la course entière)
    const sw = rc.stageRes.filter(st => st.res[0] && st.res[0].id === w.id).length;
    if (sw) lines.push(`Il a aussi gagné ${sw > 1 ? sw + ' étapes' : 'une étape'} en chemin.`);
  } else {
    // classique : le moment décisif (pas un simple repère kilométrique, flamme rouge ou « 3 km »)
    const ms = (rc._moments || []).filter(m => !/^\s*(🚩|📍)/.test(String(m.txt)));
    const mom = ms.find(m => m.mine) || ms[0];
    if (mom)
      lines.push(
        `Le tournant, au km ${mom.km} : ${String(mom.txt)
          .replace(/<[^>]*>/g, '')
          .replace(/^\s*\S+\s/, '')}`
      );
  }
  // les autres titres du jour (fil d'actualité, hors cette course)
  const others = (typeof newsFeed === 'function' ? newsFeed(12) : [])
    .filter(e => !String(e.txt).includes(rc.name))
    .slice(0, 3)
    .map(e => e.txt);
  const u = {
    s: S.season,
    w: S.week,
    key: rc.key,
    race: rc.name,
    cat: rc.cat,
    j: pickH(JOURNAL_NAMES, key + 'j'),
    kicker,
    title,
    lead: lines,
    pod: gcl.slice(0, 3).map(id => ({ id, n: nm(id), nat: S.riders[id].nat, t: tn(id).replace(/[ ()]/g, '') })),
    mine,
    others,
    photo: rc._unePhoto || null,
    caption: `${riderName(w)}${kind === 'gt' ? ' sur la dernière étape' : ' sur la ligne'}${multi ? '' : ' d’arrivée'}.`,
  };
  rc._unePhoto = null;
  S.unes = [u].concat(S.unes || []).slice(0, UNE_KEEP);
  for (let i = UNE_PHOTOS; i < S.unes.length; i++) S.unes[i].photo = null;
  S.uneNew = { s: u.s, key: u.key };
}
