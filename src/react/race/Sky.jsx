// Retransmission vue du ciel : la route de l'étape en 2D (relief, pavés, vent, routes étroites, kilomètres, flamme
// rouge, sommets, sprint), les coureurs placés dans leur groupe (peloton en masse, échappée en file, éventail en
// diagonale dans une bordure), plusieurs caméras (réalisateur automatique, tête de course, peloton, mes coureurs)
// et quelques sons (cloche, foule, radio), désactivables. Dessin sur un canevas, à son propre rythme d'images :
// la position des groupes est interpolée entre deux pas de la simulation.
import { useEffect, useRef, useState } from 'react';
import { createSky3D, SHOTS } from './Sky3D.js';

const CAMS = [
  ['auto', '🎬 Réalisateur'],
  ['tete', 'Tête de course'],
  ['pel', 'Peloton'],
  ['moi', 'Mes coureurs'],
];
// Tracé de la route (mètres) : un cap qui dérive, des lacets dans les montées, des virages plus serrés sur les
// routes étroites. Déterministe (empreinte de l'étape), calculé une fois par étape.
export function roadOf(sim) {
  if (sim._road) return sim._road;
  const P = sim.P,
    n = P.n;
  const xs = new Float32Array(n + 1),
    ys = new Float32Array(n + 1),
    hd = new Float32Array(n + 1);
  let h = dsHash(sim.rc.key + '/' + sim.rc.si + 'road');
  const rnd01 = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0) % 10000) / 10000;
  let a = rnd01() * Math.PI * 2,
    x = 0,
    y = 0,
    turn = 0;
  for (let i = 0; i <= n; i++) {
    const g = P.g[Math.min(i, n - 1)] || 0;
    const narrow = P.narrow && P.narrow[Math.min(i, n - 1)];
    if (g >= 5 && rnd01() < 0.25)
      turn = (rnd01() < 0.5 ? -1 : 1) * (0.9 + rnd01() * 0.9); // lacets
    else if (rnd01() < (narrow ? 0.35 : 0.12)) turn = (rnd01() - 0.5) * (narrow ? 0.8 : 0.4);
    a += turn * 0.5;
    turn *= 0.5;
    xs[i] = x;
    ys[i] = y;
    hd[i] = a;
    x += Math.cos(a) * STEP * 1000;
    y += Math.sin(a) * STEP * 1000;
  }
  sim._road = { xs, ys, hd, n };
  return sim._road;
}
// Point de la route au kilomètre km (interpolé) : x, y, cap.
function at(R, km) {
  const f = clamp(km / STEP, 0, R.n - 0.001),
    i = Math.floor(f),
    t = f - i;
  return [R.xs[i] + (R.xs[i + 1] - R.xs[i]) * t, R.ys[i] + (R.ys[i + 1] - R.ys[i]) * t, R.hd[i]];
}
// Moments forts montrés sur la route : icône, couleur du cercle (alpha remplacé), libellé sans coureur.
export const SKY_EV = {
  chute: ['💥', 'rgba(239,68,68,A)', 'chute'],
  crevaison: ['🔧', 'rgba(251,191,36,A)', 'crevaison'],
  meca: ['⚙️', 'rgba(251,191,36,A)', 'ennui mécanique'],
  attaque: ['⚡', 'rgba(253,224,71,A)', 'attaque'],
  bordure: ['🌬️', 'rgba(125,211,252,A)', 'bordure !'],
  reprise: ['🔁', 'rgba(148,163,184,A)', 'échappée reprise'],
  moment: ['🎬', 'rgba(244,114,182,A)', 'moment décisif'],
};
export const fracNow = () =>
  clamp((UI.acc || 0) + ((performance.now() - (UI.loopT || performance.now())) / 1000) * (SPEEDS[UI.speed] || 0), 0, 1);
export const live = sim => sim.groups.filter(G => G.riders.some(x => !x.fin && !x.dnf));
// Groupe suivi par la caméra.
export function focusGroup(sim, cam, st) {
  const L = live(sim);
  if (!L.length) return null;
  const head = L.slice().sort((a, b) => b.pos - a.pos)[0];
  const pel = sim.pel && L.includes(sim.pel) ? sim.pel : head;
  const mine = () => {
    const xs = sim.runners.filter(x => x.player && !x.fin && !x.dnf);
    const k = xs.find(x => ['leader', 'sprint'].includes(effOrder(x))) || xs[0];
    return k ? k.g : pel;
  };
  if (cam === 'tete') return head;
  if (cam === 'pel') return pel;
  if (cam === 'moi') return mine();
  // groupe choisi sur la mini-carte
  if (cam === 'grp') return L.find(G => grpKey(G) === st.pick) || head;
  // réalisateur : le final sur la tête ; sinon la tête et le peloton en alternance (toutes les 12 s), et l'action
  // (dernier moment fort) pendant quelques secondes
  const now = performance.now();
  const hls = sim.hls || [];
  const last = hls[hls.length - 1];
  if (last && last !== st.hl) {
    st.hl = last;
    st.hlUntil = now + 6000;
    st.hlG = last.mine ? mine() : head;
  }
  // un incident ou une attaque qui vous concerne (ou un favori, ou dans le final) : la caméra y va
  const ev = (sim.skyEv || []).filter(e => e.mine || e.fav || sim.dist - e.km < 40).slice(-1)[0];
  if (ev && ev !== st.ev && sim.t - ev.t < 3) {
    st.ev = ev;
    const x = ev.id != null && sim.runners.find(y => y.id === ev.id);
    const g =
      x && !x.fin && !x.dnf ? x.g : L.slice().sort((a, b) => Math.abs(a.pos - ev.km) - Math.abs(b.pos - ev.km))[0];
    // dans les 3 derniers km, la caméra ne quitte la tête que pour un de mes coureurs
    if (g && (ev.mine || g === head || sim.dist - head.pos > 3)) {
      st.hlUntil = now + 6000;
      st.hlG = g;
    }
  }
  if (st.hlUntil > now && st.hlG && L.includes(st.hlG)) return st.hlG;
  if (sim.dist - head.pos < 15 || head === pel) return head;
  return Math.floor(now / 12000) % 2 ? pel : head;
}
// Sons (Web Audio) : cloche, foule (bruit filtré), bip radio.
const AUD = { ctx: null, crowd: null, gain: null };
function audio() {
  if (AUD.ctx) return AUD.ctx;
  try {
    AUD.ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch (e) {
    AUD.ctx = null;
  }
  return AUD.ctx;
}
function bell() {
  const c = audio();
  if (!c) return;
  for (const [f, d] of [
    [880, 0],
    [1320, 0.02],
  ]) {
    const o = c.createOscillator(),
      g = c.createGain();
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, c.currentTime + d);
    g.gain.exponentialRampToValueAtTime(0.25, c.currentTime + d + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + d + 1.6);
    o.connect(g).connect(c.destination);
    o.start(c.currentTime + d);
    o.stop(c.currentTime + d + 1.7);
  }
}
function crowd(level) {
  const c = audio();
  if (!c) return;
  if (!AUD.crowd) {
    const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource();
    s.buffer = b;
    s.loop = true;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 900;
    f.Q.value = 0.6;
    AUD.gain = c.createGain();
    AUD.gain.gain.value = 0;
    s.connect(f).connect(AUD.gain).connect(c.destination);
    s.start();
    AUD.crowd = s;
  }
  AUD.gain.gain.setTargetAtTime(level * 0.12, c.currentTime, 0.4);
}
function beep() {
  const c = audio();
  if (!c) return;
  const o = c.createOscillator(),
    g = c.createGain();
  o.type = 'square';
  o.frequency.value = 1200;
  g.gain.value = 0.04;
  o.connect(g).connect(c.destination);
  o.start();
  o.stop(c.currentTime + 0.12);
}

// État du rejeu d'un moment décisif ouvert (positions de chaque coureur montré, en km), ou null.
// Placement des coureurs dans leur groupe (commun aux vues 2D et 3D) : rangs selon la taille du groupe, file à vive
// allure, éventail en bordure ; chaque coureur glisse en douceur vers sa place (≈ 0,5 s), une jonction se voit.
// Renvoie, pour chacun, sa position sur la route (rp.abs, km) et son décalage latéral (rp.lat, m).
export function layoutBegin(sim, st) {
  const nowT = performance.now();
  const aEase = st.rpT ? 1 - Math.exp(-Math.min(200, nowT - st.rpT) / 450) : 1;
  st.rpT = nowT;
  if (!st.rp || st.rpSim !== sim) {
    st.rp = new Map();
    st.rpSim = sim;
  }
  return { nowT, aEase };
}
export function layoutGroup(sim, G, gKm, st, nowT, aEase) {
  const xs0 = G.riders.filter(x => !x.fin && !x.dnf);
  const n = xs0.length;
  // le peloton est plus long que large ; sa formation vient du moteur (G.form : allure imposée face à la capacité du
  // coureur médian) : groupé, il s'élargit ; étiré, il s'allonge ; en file indienne, deux de front au plus
  const form = G.form || (G.speed > 50 || G.riders.some(y => y.work >= 0.92) ? 'etire' : 'groupe');
  let wid = n <= 3 ? 1 : n <= 10 ? 2 : clamp(Math.ceil(Math.sqrt(n) * 0.75), 3, 8);
  if (form === 'file' && wid > 2) wid = 2;
  else if (form === 'etire' && wid > 2) wid = Math.max(2, Math.ceil(wid * 0.55));
  const hard = form !== 'groupe';
  const ech = sim.echelon && sim.echelon.T && G.expo && sim.P.wind && sim.t < sim.echelon.until;
  // ordre (affichage seulement) : ceux qui roulent devant, puis les autres selon leur placement, coéquipiers voisins
  // (ordre stable : seuls les vrais changements de placement font bouger un coureur dans le groupe)
  const bucket = x => Math.round(x.pos / 15);
  const tk = x => (x.team && x.team.short) || '';
  const byPlace = (a, b) => bucket(b) - bucket(a) || (tk(a) < tk(b) ? -1 : tk(a) > tk(b) ? 1 : 0) || a.id - b.id;
  const workers = xs0.filter(x => x.work > 0);
  let train, rest;
  if (n <= 10) {
    // petit groupe (échappée, contre) : les relayeurs tournent (un relais par minute de course), les autres
    // restent dans les roues, derrière
    train = workers.slice().sort((a, b) => a.id - b.id);
    if (train.length >= 2) {
      const k = Math.floor(sim.t || 0) % train.length;
      train = train.slice(k).concat(train.slice(0, k));
    }
    rest = xs0.filter(x => !(x.work > 0)).sort(byPlace);
  } else {
    // peloton : le train de l'équipe qui roule (ses hommes à la file, l'équipe la plus nombreuse en tête d'abord)
    const nT = new Map();
    for (const x of workers) nT.set(tk(x), (nT.get(tk(x)) || 0) + 1);
    train = workers
      .slice()
      .sort(
        (a, b) =>
          nT.get(tk(b)) - nT.get(tk(a)) ||
          (tk(a) < tk(b) ? -1 : tk(a) > tk(b) ? 1 : 0) ||
          b.work - a.work ||
          a.id - b.id
      );
    rest = xs0.filter(x => !(x.work > 0)).sort(byPlace);
  }
  const xs = train.concat(rest);
  // rangées : le train en file (deux de front s'il est long), puis, pour un peloton, une goutte : étroite derrière
  // le train, pleine au premier tiers, effilée vers la queue
  const slots = [];
  {
    const tw = n <= 10 ? Math.min(wid, train.length > 3 ? 2 : 1) : train.length > 8 ? 2 : 1;
    let row = 0,
      back = 0;
    for (let i = 0; i < train.length; i += tw, row++) {
      const w = Math.min(tw, train.length - i);
      for (let c = 0; c < w; c++) slots.push([back, (c - (w - 1) / 2) * 0.95, row]);
      back += tw === 1 ? 2.2 : 1.8;
    }
    const R = Math.max(1, Math.ceil(rest.length / Math.max(1, wid * 0.82)));
    let r = 0;
    for (let i = 0; i < rest.length; r++, row++) {
      const f = R > 1 ? r / (R - 1) : 0;
      const shape = n <= 10 || hard ? 1 : f < 0.3 ? 0.55 + (0.45 * f) / 0.3 : 1 - 0.45 * Math.max(0, (f - 0.6) / 0.4);
      const w = Math.min(rest.length - i, Math.max(1, Math.round(wid * shape)));
      for (let c = 0; c < w; c++) slots.push([back, (c - (w - 1) / 2) * 0.95, row]);
      back += wid === 1 ? 2.2 : 1.7;
      i += w;
    }
  }
  const pts = xs.map((x, k) => {
    const [b0, l0, row] = slots[k];
    const back = b0 + ((x.id * 37) % 7) * 0.08;
    let lat = l0 + (((x.id * 53) % 9) - 4) * 0.05;
    // éventail en diagonale contre le vent, sur la largeur de la route ; les suivants en file dans le caniveau
    if (ech) lat = row < 9 ? l0 * 0.3 + row * 0.75 - 3 : 3.3 + (((x.id * 53) % 9) - 4) * 0.03;
    const tOff = -back / 1000;
    let rp = st.rp.get(x.id);
    if (!rp || Math.abs(rp.abs - (gKm + tOff)) > 0.6) rp = { off: tOff, lat, G };
    else {
      if (rp.G !== G) rp.off = rp.abs - gKm; // il change de groupe : il part d'où il était
      // (un coureur qui recule dans le groupe, comme un relayeur qui a fini son relais, s'écarte sur le côté au lieu
      // de passer à travers les autres)
      const side = tOff - rp.off < -0.0015 ? 1.1 : 0;
      rp.off += (tOff - rp.off) * aEase * (side ? 0.5 : 1);
      rp.lat += (lat + side - rp.lat) * aEase;
    }
    rp.G = G;
    rp.abs = gKm + rp.off;
    rp.seen = nowT;
    st.rp.set(x.id, rp);
    return { x, rp };
  });
  return { xs, n, wid, pts };
}
export function replayOf(st) {
  const RM = st.repM;
  if (RM && RM.end != null && RM.tr && RM.tr.frames && RM.tr.frames.length > 1) {
    const tr = RM.tr;
    if (st.repKey !== st.repK) {
      st.repKey = st.repK;
      st.repT0 = performance.now();
    }
    const FROM = tr.from || 450,
      SP = tr.speed || 3.5,
      dt = tr.dt || 1;
    const start = Math.max(
      0,
      tr.frames.findIndex(f => Math.min(...f) <= FROM)
    );
    const endI = tr.frames.length - 1;
    const kk = Math.min(endI, start + (((performance.now() - st.repT0) / 1000) * SP) / dt);
    const i = Math.floor(kk),
      f = kk - i;
    const d = tr.riders.map((_, j) => {
      const a = tr.frames[i][j],
        b = tr.frames[Math.min(endI, i + 1)][j];
      return a + (b - a) * f;
    });
    // vitesse du premier (m/s entre deux images du rejeu → km/h)
    const jL = d.indexOf(Math.min(...d));
    const vL = i < endI ? ((tr.frames[i][jL] - tr.frames[i + 1][jL]) / dt) * 3.6 : 0;
    return {
      tr,
      dm: d,
      km: d.map(v => RM.end - v / 1000),
      t: kk * dt,
      done: kk >= endI,
      name: RM.name,
      kind: RM.kind,
      v: vL,
    };
  }
  return null;
}

// Bandeaux par-dessus l'image (communs aux vues 2D et 3D) : km restants, pente, vent, vitesse, caméra ; rejeu ou
// dernière action marquante en bas ; sons.
export function drawHud(c, W, H, sim, cam, st, fKm, G0, rep) {
  const P = sim.P;
  const iAt = km => clamp(Math.floor(km / STEP), 0, P.n - 1);
  const gF = P.g[iAt(fKm)] || 0;
  // bandeau du haut : km restants, pente (couleur selon la difficulté), vent (sens par rapport à la route, qui va
  // vers la droite de l'image), vitesse du groupe, caméra
  const kmL = Math.max(0, sim.dist - fKm);
  c.fillStyle = 'rgba(15,19,26,0.82)';
  c.fillRect(0, 0, W, 28);
  c.textBaseline = 'middle';
  let hx = 10;
  c.fillStyle = '#f5f7fa';
  c.font = '700 18px "Barlow Semi Condensed", sans-serif';
  const kmT = kmL < 10 ? kmL.toFixed(1).replace('.', ',') : String(Math.round(kmL));
  c.fillText(kmT, hx, 14);
  hx += c.measureText(kmT).width + 3;
  c.font = '11px "Barlow", sans-serif';
  c.fillStyle = '#95a1b3';
  c.fillText('km', hx, 15);
  hx += 26;
  const gcol = gF >= 6 ? '#f26b6f' : gF >= 3 ? '#ff9d52' : gF <= -3 ? '#7dd3fc' : '#d4dae2';
  c.fillStyle = gcol;
  c.font = '600 15px "Barlow Semi Condensed", sans-serif';
  const gT = (gF >= 0.5 ? '↗ ' : gF <= -0.5 ? '↘ ' : '→ ') + Math.abs(gF).toFixed(1).replace('.', ',') + ' %';
  c.fillText(gT, hx, 14);
  hx += c.measureText(gT).width + 22;
  // vent
  const hw = typeof headwindAt === 'function' ? headwindAt(sim, fKm) : 0;
  const cross = P.expo && P.expo[iAt(fKm)] && (P.wind || 0) >= 2;
  const wk = cross ? 'côté' : Math.abs(hw) < 1 ? 'faible' : hw > 0 ? 'face' : 'dos';
  if (W > 360) {
    c.save();
    c.translate(hx + 8, 14);
    c.rotate(wk === 'face' ? Math.PI : wk === 'côté' ? Math.PI / 2 : 0);
    c.strokeStyle = wk === 'côté' ? '#7dd3fc' : '#b9c2cf';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-7, 0);
    c.lineTo(6, 0);
    c.moveTo(2, -4);
    c.lineTo(6, 0);
    c.lineTo(2, 4);
    c.stroke();
    c.restore();
    c.fillStyle = wk === 'côté' ? '#7dd3fc' : '#d4dae2';
    c.font = '12px "Barlow", sans-serif';
    c.fillText(
      `vent ${wk === 'faible' ? 'faible' : 'de ' + wk}${wk !== 'faible' && wk !== 'côté' ? ' ' + Math.round(Math.abs(hw) * 3.6) + ' km/h' : ''}`,
      hx + 20,
      15
    );
  }
  const cl = (CAMS.find(a => a[0] === cam) || [cam, 'Groupe choisi'])[1].replace(/^\S+ /, '');
  c.font = '600 14px "Barlow Semi Condensed", sans-serif';
  const spT = `${rep ? Math.round(rep.v || 0) : G0.speed ? Math.round(G0.speed) : 0} km/h`;
  const spW = c.measureText(spT).width;
  c.fillStyle = '#f5f7fa';
  c.fillText(spT, W - spW - 10, 14);
  if (W > 520) {
    c.font = '11px "Barlow", sans-serif';
    const cw = c.measureText(cl).width;
    c.fillStyle = '#95a1b3';
    c.fillText(cl, W - spW - cw - 22, 15);
  }
  c.textBaseline = 'alphabetic';
  // bandeau d'événement (bas de l'image) : la dernière action marquante, pendant une minute et demie de course
  // (pendant un rejeu : son commentaire, au moment où il se produit, puis le verdict)
  if (rep) {
    const evR = (rep.tr.events || []).filter(e => e.t <= rep.t && rep.t - e.t < 12).slice(-1)[0];
    const lines = [`🎬 Rejeu au détail : ${rep.name}`];
    const txt = rep.done ? rep.tr.endLbl || 'Fin du moment' : evR ? evR.txt.replace(/<[^>]+>/g, '') : '';
    c.font = '600 13px "Barlow Semi Condensed", sans-serif';
    const w0 = c.measureText(lines[0]).width + 20;
    c.fillStyle = 'rgba(242,201,76,0.95)';
    c.beginPath();
    c.roundRect ? c.roundRect(10, 34, w0, 22, 5) : c.rect(10, 34, w0, 22);
    c.fill();
    c.fillStyle = '#0f131a';
    c.fillText(lines[0], 20, 50);
    if (txt) {
      c.font = '600 14px "Barlow Semi Condensed", sans-serif';
      const t2 = txt.length > 70 ? txt.slice(0, 68) + '…' : txt;
      const tw = Math.min(W - 20, c.measureText(t2).width + 24);
      c.fillStyle = 'rgba(15,19,26,0.92)';
      c.beginPath();
      c.roundRect ? c.roundRect(10, H - 40, tw, 28, 5) : c.rect(10, H - 40, tw, 28);
      c.fill();
      c.fillStyle = '#f2c94c';
      c.fillRect(10, H - 40, 4, 28);
      c.fillStyle = '#f5f7fa';
      c.fillText(t2, 22, H - 21);
    }
  }
  const evL = rep
    ? null
    : (sim.skyEv || []).filter(e => sim.t - e.t <= 1.5 && (e.mine || e.fav || e.kind !== 'attaque')).slice(-1)[0];
  if (evL) {
    const S1 = SKY_EV[evL.kind] || SKY_EV.moment;
    const who = evL.id != null ? sim.runners.find(z => z.id === evL.id) : null;
    const txt = `${S1[0]}  ${S1[2].charAt(0).toUpperCase() + S1[2].slice(1)}${who ? ' : ' + riderName(who.r) + ' (' + who.team.short + ')' : ''}`;
    c.font = '600 14px "Barlow Semi Condensed", sans-serif';
    const tw = c.measureText(txt).width + 24;
    c.fillStyle = evL.mine ? 'rgba(157,23,77,0.92)' : 'rgba(15,19,26,0.9)';
    c.beginPath();
    c.roundRect ? c.roundRect(10, H - 40, tw, 28, 5) : c.rect(10, H - 40, tw, 28);
    c.fill();
    c.fillStyle = S1[1].replace('A)', '1)');
    c.fillRect(10, H - 40, 4, 28);
    c.fillStyle = '#f5f7fa';
    c.fillText(txt, 22, H - 21);
  }
  // sons : cloche au dernier kilomètre et à l'arrivée de la tête, foule dans le final et en haut des cols
  if (UI.skySound) {
    const L = live(sim);
    const head = L.slice().sort((a, b) => b.pos - a.pos)[0];
    const hk = head ? sim.dist - head.pos : 99;
    if (hk <= 1 && !st.bell1) {
      st.bell1 = true;
      bell();
    }
    if (sim.finish.length && !st.bell2) {
      st.bell2 = true;
      bell();
    }
    const nearTop = (sim.klimbs || []).some(cl2 => fKm > cl2.end - 1.5 && fKm < cl2.end + 0.1);
    crowd(kmL < 3 ? 1 : nearTop ? 0.7 : gF >= 6 ? 0.35 : 0.05);
    if (sim.ask && sim.ask !== st.ask) {
      st.ask = sim.ask;
      beep();
    }
  } else if (AUD.gain) AUD.gain.gain.value = 0;
}

// Étiquettes des groupes à l'écran (sx, sy : leur tête) : rôle, effectif, écart annoncé ; liseré de couleur (jaune :
// tête ; blanc : peloton ; bleu : contre ; gris : retardataires) et bord rose s'il y a l'un de vos coureurs.
const KCOL = { tete: '#f2c94c', pel: '#e8ecf1', chasse: '#7dd3fc', retard: '#95a1b3' };
export function drawGroupTags(c, sim, tags, used, W, padR, H0, rpx) {
  for (const g of tags.sort((a, b) => b.focus - a.focus)) {
    const { sx, sy } = g;
    if (sx < -60 || sx > W + 60) continue;
    const xs0 = g.G.riders.filter(x => !x.fin && !x.dnf);
    const nm =
      g.kind === 'tete'
        ? g.n === 1
          ? riderName(xs0[0].r)
          : `Échappée · ${g.n}`
        : g.kind === 'pel'
          ? `Peloton · ${g.n}`
          : g.n === 1
            ? riderName(xs0[0].r)
            : `${g.kind === 'chasse' ? 'Contre' : 'Groupe'} · ${g.n}`;
    const gap = g.G === H0 ? '' : boardGapTxt(sim, H0, g.G);
    c.font = '600 12px "Barlow Semi Condensed", sans-serif';
    const w1 = c.measureText(nm).width;
    c.font = '12px "Barlow Semi Condensed", sans-serif';
    const w2 = gap ? c.measureText(gap).width + 8 : 0;
    const w = w1 + w2 + 16;
    let yy = sy - 18 - rpx * 1.4;
    if (yy < 30) yy = sy + 26 + rpx;
    const x0 = Math.max(4, Math.min(W - padR - w - 4, sx - w / 2));
    if (used.some(u => Math.abs(u[0] - (x0 + w / 2)) < (u[2] + w) / 2 && Math.abs(u[1] - yy) < 18)) continue;
    used.push([x0 + w / 2, yy, w]);
    c.fillStyle = 'rgba(15,19,26,0.88)';
    c.beginPath();
    c.roundRect ? c.roundRect(x0, yy - 13, w, 19, 4) : c.rect(x0, yy - 13, w, 19);
    c.fill();
    if (g.mine) {
      c.strokeStyle = '#f472b6';
      c.lineWidth = 1.2;
      c.stroke();
    }
    c.fillStyle = KCOL[g.kind];
    c.fillRect(x0, yy - 13, 4, 19);
    c.fillStyle = '#f5f7fa';
    c.font = '600 12px "Barlow Semi Condensed", sans-serif';
    c.fillText(nm, x0 + 10, yy + 1);
    if (gap) {
      c.fillStyle = g.kind === 'tete' ? '#f2c94c' : '#b9c2cf';
      c.font = '12px "Barlow Semi Condensed", sans-serif';
      c.fillText(gap, x0 + 10 + w1 + 6, yy + 1);
    }
  }
}
// Petites étiquettes à l'écran (noms, repères, icônes d'incident), sans chevauchement.
export function drawLabels(c, labels, used, W) {
  for (const [sx, sy, t, col, kind] of labels) {
    if (sx < -40 || sx > W + 40) continue;
    const yy =
      kind === 'grp' ? sy - 18 : kind === true ? sy - 8 : kind === 'mk' ? sy - 12 : kind === 'ev' ? sy + 26 : sy + 14;
    const wNear = kind === 'grp' || kind === 'ev' ? 90 : 60;
    if (used.some(u => Math.abs(u[0] - sx) < wNear && Math.abs(u[1] - yy) < 13)) continue;
    used.push([sx, yy]);
    c.font = kind === 'grp' ? 'bold 11px sans-serif' : kind === 'mk' ? 'bold 10px sans-serif' : '10px sans-serif';
    const w = c.measureText(t).width;
    if (kind === 'grp' || kind === 'ev') {
      c.fillStyle = kind === 'ev' ? 'rgba(127,29,29,0.8)' : 'rgba(15,23,42,0.75)';
      c.fillRect(sx - w / 2 - 4, yy - 11, w + 8, 15);
    }
    c.fillStyle = col;
    c.fillText(t, sx - w / 2, yy);
  }
}

// Cadrage commun aux vues 2D et 3D : longueur filmée (st.span, m) et milieu de l'image (st.mid, km), lissés ; plan
// élargi quand un autre groupe est tout proche ; rejeu : du dernier au premier des coureurs montrés.
export function frameCam(sim, G0, st, frac, fKm, rep, W) {
  // zoom : la caméra cadre le groupe suivi (sa longueur réelle, quelques rangs de coureurs) avec de la marge
  const nG = G0.riders.filter(x => !x.fin && !x.dnf).length;
  // (même largeur que layoutGroup : formation du moteur)
  const fG = G0.form || (G0.speed > 50 || G0.riders.some(y => y.work >= 0.92) ? 'etire' : 'groupe');
  let wG = nG <= 3 ? 1 : nG <= 10 ? 2 : clamp(Math.ceil(Math.sqrt(nG) * 0.75), 3, 8);
  if (fG === 'file' && wG > 2) wG = 2;
  else if (fG === 'etire' && wG > 2) wG = Math.max(2, Math.ceil(wG * 0.55));
  const len = Math.ceil(nG / wG) * (wG === 1 ? 2.2 : 1.7);
  // cadrage serré sur le groupe ; plan élargi quand un autre groupe est tout proche (jonction, échappée qui va être
  // reprise) : les deux groupes sont alors à l'image
  // zoom du joueur (boutons − / +) : par défaut plus serré sur téléphone, où l'image est étroite
  const zf = clamp(UI.skyZoom || (W < 600 ? 1.6 : 1.15), 0.5, 3.5);
  st.zf = zf;
  let span = clamp((len * 1.3 + 20) / zf, 16, 380);
  let mid = fKm - len / 2000;
  const near = live(sim)
    .filter(G => G !== G0)
    .map(G => [G, ipos(G, frac)])
    .filter(([, k]) => Math.abs(k - fKm) * 1000 < 320)
    .sort((a, b) => Math.abs(a[1] - fKm) - Math.abs(b[1] - fKm))[0];
  // (seulement si le joueur n'a pas choisi le gros plan)
  if (near && zf <= 1.2) {
    // plan élargi : de la queue du groupe le plus en arrière à la tête du plus en avant (un gros peloton est long)
    const nN = near[0].riders.filter(x => !x.fin && !x.dnf).length;
    const nLen = (Math.ceil(nN / clamp(Math.ceil(Math.sqrt(nN) * 0.75), 1, 8)) * 1.7) / 1000;
    const front = Math.max(fKm, near[1]);
    const rear = Math.min(fKm - len / 1000, near[1] - nLen);
    span = clamp(Math.max(span, (front - rear) * 1000 * 1.25 + 40), 40, 520);
    mid = (front + rear) / 2;
  }
  if (rep) {
    // cadrage : de dernier au premier des coureurs montrés, avec de la marge
    const lo = Math.min(...rep.km),
      hi = Math.max(...rep.km);
    span = clamp(((hi - lo) * 1000 * 1.3 + 50) / Math.min(zf, 1.6), 60, 420);
    mid = (hi + lo) / 2;
    st.lastG = G0;
    st.off = mid - fKm;
    st.span = span;
  }
  st.near = near && !rep ? near[0] : null;
  // (mouvement de caméra fluide ; saut direct si le groupe filmé change ou après une avance rapide)
  // la caméra est accrochée au groupe filmé (position exacte à chaque image) : seuls le zoom et le cadrage autour
  // de lui (plan élargi vers un groupe voisin) sont lissés. Avant, elle courait derrière le groupe avec un retard
  // qui grandissait avec la vitesse de lecture ; sur téléphone, le groupe sortait de l'image.
  const off = mid - fKm;
  if (rep) {
    // (cadrage déjà fixé par le rejeu)
  } else if (st.off == null || st.lastG !== G0) {
    st.off = off;
    st.span = span;
  } else {
    st.span = st.span ? st.span + (span - st.span) * 0.06 : span;
    st.off = st.off + (off - st.off) * 0.08;
  }
  st.lastG = G0;
  st.mid = fKm + st.off;
}

// Jauge au-dessus d'un de mes coureurs en gros plan : réserves (barre) et effort du moment (pastille).
export function drawGauge(c, x, bx, by) {
  const e = clamp(x.energy / 100, 0, 1);
  c.fillStyle = 'rgba(10,14,20,0.85)';
  c.fillRect(bx - 1, by - 1, 18, 5);
  c.fillStyle = e > 0.5 ? '#4ade80' : e > 0.25 ? '#facc15' : '#f43f5e';
  c.fillRect(bx, by, 16 * e, 3);
  const I = x.I || 0;
  c.fillStyle = I < 0.6 ? '#34d399' : I < 0.8 ? '#fde047' : I < 0.95 ? '#fb923c' : '#f43f5e';
  c.beginPath();
  c.arc(bx + 21, by + 1.5, 2.5, 0, Math.PI * 2);
  c.fill();
}

function draw(cv, sim, cam, st) {
  if (!cv || !sim || !sim.P) return;
  const dpr = window.devicePixelRatio || 1;
  const W = cv.clientWidth,
    H = cv.clientHeight;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
  }
  const c = cv.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const R = roadOf(sim);
  const frac = fracNow();
  const G0 = focusGroup(sim, cam, st);
  if (!G0) return;
  st.G0 = G0;
  let fKm = Math.min(sim.dist, ipos(G0, frac));
  // moment décisif ouvert (col, descente, secteur pavé, bordure) : on le rejoue ici, sur la route, coureur par
  // coureur et mètre par mètre (les dix premiers et vos coureurs), au rythme du rejeu du panneau ; sinon la vue ne
  // montrait qu'un groupe compact puis ses morceaux apparus d'un coup au sommet
  const rep = replayOf(st);
  if (rep) fKm = Math.min(sim.dist, Math.max(...rep.km));
  frameCam(sim, G0, st, frac, fKm, rep, W);
  // (sur grand écran, le classement des écarts occupe la droite de l'image : on cadre dans la partie libre)
  const padR = !st.compact && W >= 600 && !rep ? 200 : 0;
  const CX = (W - padR) / 2;
  const sc = (W - padR) / st.span; // pixels par mètre
  // (l'image est centrée sur le milieu du groupe, un peu en avant : on voit la route qui arrive)
  const [fx, fy, fh] = at(R, st.mid + (st.near ? 0 : (st.span * 0.06) / 1000));
  st.h = st.h == null ? fh : st.h + Math.atan2(Math.sin(fh - st.h), Math.cos(fh - st.h)) * 0.04;
  const P = sim.P;
  const iAt = km => clamp(Math.floor(km / STEP), 0, P.n - 1);
  // fond : la campagne (plus sombre en montagne)
  const gF = P.g[iAt(fKm)] || 0;
  c.fillStyle = gF >= 6 ? '#2a2f24' : gF >= 3 ? '#27352a' : gF <= -3 ? '#1d3530' : '#21392d';
  c.fillRect(0, 0, W, H);
  c.save();
  c.translate(CX, H * 0.55);
  c.scale(sc, sc);
  c.rotate(-st.h);
  c.translate(-fx, -fy);
  const k0 = Math.max(0, fKm - st.span / 1000),
    k1 = Math.min(sim.dist, fKm + st.span / 1000);
  // décor : arbres et champs le long de la route, maisons sur les routes étroites (villages), spectateurs dans le
  // dernier kilomètre des cols et dans le final (tout est tiré d'une empreinte : il ne bouge pas d'une image à l'autre)
  for (let m = Math.floor((k0 * 1000) / 22) * 22; m < k1 * 1000; m += 22) {
    const hsh = dsHash('d' + sim.rc.key + sim.rc.si + m);
    const [x, y, h] = at(R, m / 1000);
    const side = hsh & 1 ? 1 : -1;
    const i = iAt(m / 1000);
    const nx = Math.cos(h + 1.5708) * side,
      ny = Math.sin(h + 1.5708) * side;
    // champs en bandes le long de la route (texture discrète), quelques arbres
    if (hsh % 4 === 0) {
      c.save();
      c.translate(x + nx * 22, y + ny * 22);
      c.rotate(h);
      c.fillStyle = (hsh >>> 4) % 3 === 0 ? 'rgba(163,190,120,0.07)' : 'rgba(30,60,40,0.25)';
      c.fillRect(-11, -9, 22, 18);
      c.restore();
    }
    if (hsh % 9 < 2) {
      const d = 9 + ((hsh >>> 3) % 18);
      c.beginPath();
      c.arc(x + nx * d, y + ny * d, 1.2 + ((hsh >>> 8) % 2) * 0.6, 0, Math.PI * 2);
      c.fillStyle = (hsh >>> 5) % 3 ? '#1f4d2f' : '#245a36';
      c.fill();
    } else if (P.narrow && P.narrow[i] && hsh % 7 === 3) {
      c.fillStyle = (hsh >>> 6) % 2 ? '#78350f' : '#57534e';
      c.save();
      c.translate(x + nx * 12, y + ny * 12);
      c.rotate(h);
      c.fillRect(-4, -3, 8, 6);
      c.restore();
    }
    const nearTop = (sim.klimbs || []).some(cl => m / 1000 > cl.end - 1 && m / 1000 <= cl.end);
    if (nearTop || sim.dist - m / 1000 < 1) {
      for (let q = 0; q < 3; q++) {
        const hq = dsHash('s' + m + q);
        const sd = hq & 1 ? 1 : -1;
        c.fillStyle = ['#f87171', '#fbbf24', '#60a5fa', '#f8fafc', '#a3e635'][hq % 5];
        c.beginPath();
        c.arc(
          x + Math.cos(h + 1.5708) * sd * (6 + (hq % 3)) + Math.cos(h) * q * 6,
          y + Math.sin(h + 1.5708) * sd * (6 + (hq % 3)) + Math.sin(h) * q * 6,
          0.45,
          0,
          Math.PI * 2
        );
        c.fill();
      }
    }
  }
  // route : asphalte, pavés, portions exposées (vent), routes étroites, pente (bas-côtés colorés)
  const seg = (a, b, col, wid, dash) => {
    c.beginPath();
    // (points tous les 20 m, puis exactement le bout du tronçon : sinon les arrondis laissaient un trou)
    const nSteps = Math.max(1, Math.ceil((b - a) / 0.02));
    for (let q = 0; q <= nSteps; q++) {
      const [x, y] = at(R, a + ((b - a) * q) / nSteps);
      q ? c.lineTo(x, y) : c.moveTo(x, y);
    }
    c.strokeStyle = col;
    c.lineWidth = wid;
    c.setLineDash(dash || []);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.stroke();
    c.setLineDash([]);
  };
  // (par couches : tous les bas-côtés, puis tout l'asphalte, puis le marquage ; sinon les virages se recouvrent)
  const kStart = Math.floor(k0 / STEP) * STEP;
  for (let km = kStart; km < k1; km += STEP) {
    const i = iAt(km);
    const g = P.g[i] || 0;
    const edge = g >= 7 ? '#b91c1c' : g >= 4 ? '#c2410c' : g >= 2 ? '#a16207' : g <= -4 ? '#0e7490' : '#3f6212';
    seg(km, km + STEP, edge, P.narrow && P.narrow[i] ? 7 : 11);
  }
  for (let km = kStart; km < k1; km += STEP) {
    const i = iAt(km);
    seg(km, km + STEP, P.surf && P.surf[i] ? '#78716c' : '#3b3f46', P.narrow && P.narrow[i] ? 4.5 : 8);
  }
  for (let km = kStart; km < k1; km += STEP) {
    const i = iAt(km);
    if (P.surf && P.surf[i]) seg(km, km + STEP, '#a8a29e', 6, [1.2, 1.4]);
    else seg(km, km + STEP, '#cbd5e1', 0.25, [4, 6]);
    if (P.expo && P.expo[i] && P.wind) {
      // vent de côté : trois petits traits sur le bas-côté
      const [x, y, h] = at(R, km + STEP / 2);
      c.strokeStyle = 'rgba(103,232,249,0.6)';
      c.lineWidth = 0.6;
      for (let q = -1; q <= 1; q++) {
        const ox = x + Math.cos(h + 1.5708) * 11 + Math.cos(h) * q * 6,
          oy = y + Math.sin(h + 1.5708) * 11 + Math.sin(h) * q * 6;
        c.beginPath();
        c.moveTo(ox, oy);
        c.lineTo(ox + Math.cos(h + 1.5708) * 4, oy + Math.sin(h + 1.5708) * 4);
        c.stroke();
      }
    }
  }
  // repères : kilomètres, flamme rouge, arrivée, sommets, sprint intermédiaire
  const labels = [];
  const across = (km, col, w, lbl) => {
    if (km < k0 || km > k1) return;
    const [x, y, h] = at(R, km);
    c.save();
    c.translate(x, y);
    c.rotate(h);
    c.fillStyle = col;
    c.fillRect(-w / 2, -7, w, 14);
    c.restore();
    if (lbl) labels.push([x, y, lbl, '#f8fafc', 'mk']);
  };
  for (let k = Math.ceil(sim.dist - k1); k <= sim.dist - k0; k++) {
    const km = sim.dist - k;
    if (k === 1) across(km, '#dc2626', 2.5, '🚩 1 km');
    else if (k > 0 && k <= 10) across(km, 'rgba(248,250,252,0.5)', 0.8, `${k} km`);
    else if (k > 0 && k % 5 === 0) across(km, 'rgba(248,250,252,0.35)', 0.6, `${k} km`);
  }
  if (sim.dist <= k1) {
    const [x, y, h] = at(R, sim.dist);
    c.save();
    c.translate(x, y);
    c.rotate(h);
    for (let q = 0; q < 6; q++)
      for (let r = 0; r < 2; r++) {
        c.fillStyle = (q + r) % 2 ? '#0f172a' : '#f8fafc';
        c.fillRect(-1.5 + r * 1.5, -7 + q * 2.33, 1.5, 2.33);
      }
    c.restore();
  }
  for (const cl of sim.klimbs || []) across(cl.end, '#f8fafc', 1.2, `⛰️ ${cl.name}`);
  if (sim.isp) across(sim.isp.at, '#16a34a', 1.2, '🟢 sprint');
  // coureurs : rangs du groupe (placement), largeur selon la taille, éventail en bordure, file dans l'échappée
  const leaderId = sim.stageRace && sim.rc.gc ? gcCached(sim.rc).arr[0] : null;
  // (le coureur touché par un incident récent garde son icône au-dessus de lui)
  const posOf = new Map();
  const groups = []; // (capsules et étiquettes des groupes, dessinées à l'écran après la scène)
  const rpx = clamp(sc * 0.42, 3.2, 6.5); // rayon d'un coureur à l'écran (px)
  // gros plan (au moins 7 px par mètre) : de vrais petits cyclistes, leurs noms, les réserves de mes coureurs
  const det = sc >= 7;
  const allPts = []; // (coureurs à l'image, pour les toucher et pour les jauges)
  const H0 = live(sim)
    .slice()
    .sort((a, b) => b.pos - a.pos)[0];
  const pelG = sim.pel && live(sim).includes(sim.pel) ? sim.pel : H0;
  const evOf = new Map((sim.skyEv || []).filter(e => e.id != null && sim.t - e.t <= 3).map(e => [e.id, e]));
  // positions affichées des coureurs : elles suivent exactement leur groupe, mais glissent en douceur vers leur
  // place dans le groupe (≈ 0,5 s) ; une jonction se voit (les coureurs rejoignent l'autre groupe au lieu d'y être
  // téléportés) et les échanges de place dans le peloton ne sautent plus
  const { nowT, aEase } = layoutBegin(sim, st);
  for (const G of rep ? [] : live(sim)) {
    const gKm = ipos(G, frac);
    if (gKm < k0 - 0.3 || gKm > k1 + 0.3) continue;
    const { xs, n, wid, pts: lay } = layoutGroup(sim, G, gKm, st, nowT, aEase);
    let front = null,
      rear = null;
    const pts = [];
    lay.forEach(({ x, rp }) => {
      const [x0, y0, h] = at(R, rp.abs);
      const px = x0 + Math.cos(h + 1.5708) * rp.lat,
        py = y0 + Math.sin(h + 1.5708) * rp.lat;
      if (evOf.has(x.id)) posOf.set(x.id, [px, py]);
      if (!front || rp.abs > front[2]) front = [x0, y0, rp.abs];
      if (!rear || rp.abs < rear[2]) rear = [x0, y0, rp.abs];
      pts.push([x, px, py, h]);
    });
    // capsule du groupe (sous les coureurs) : couleur selon son rôle dans la course
    const kind = G === H0 && G !== pelG ? 'tete' : G === pelG ? 'pel' : G.pos > pelG.pos ? 'chasse' : 'retard';
    if (front) {
      const KC = { tete: '242,201,76', pel: '232,236,241', chasse: '125,211,252', retard: '149,161,179' };
      const wdt = (wid - 1) * 0.95 + (2 * rpx + 10) / sc;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(rear[0], rear[1]);
      c.lineTo(front[0] + 0.001, front[1]);
      c.strokeStyle = `rgba(${KC[kind]},${(G === G0 ? 0.55 : 0.3) * (det ? 0.45 : 1)})`;
      c.lineWidth = wdt + 2.4 / sc;
      c.stroke();
      c.strokeStyle = 'rgba(14,20,28,0.55)';
      c.lineWidth = wdt;
      c.stroke();
    }
    for (const [x, px, py, hh] of pts) {
      const me = x.player;
      allPts.push([x, px, py]);
      if (det) drawRider(c, x, px, py, hh, sc, x.id === leaderId, nowT / 1000);
      else {
        const rr = (rpx * (me ? 1.3 : 1)) / sc;
        c.beginPath();
        c.arc(px, py, rr, 0, Math.PI * 2);
        c.fillStyle = x.team.color || '#cbd5e1';
        c.fill();
        // contour : leader du général (jaune), vos coureurs (rose), coureur qui roule (blanc), sinon un liseré sombre
        c.lineWidth = (me || x.id === leaderId ? 2 : 1.2) / sc;
        c.strokeStyle =
          x.id === leaderId ? '#facc15' : me ? '#f472b6' : x.work > 0 ? 'rgba(248,250,252,0.95)' : 'rgba(10,14,20,0.8)';
        c.stroke();
      }
      // en gros plan, les coureurs des petits groupes sont nommés
      if (det && !me && !sim.favs.has(x.id) && n <= 12) labels.push([px, py, riderName(x.r), '#cbd5e1', false]);
      if (sim.favs.has(x.id) && !me && st.span < 170) labels.push([px, py, '★ ' + riderName(x.r), '#e2e8f0', false]);
      if (G.attacker === x && G.burst > 0) labels.push([px, py, '⚡', '#fde047', true]);
      else if (evOf.has(x.id) && evOf.get(x.id).kind !== 'reprise')
        labels.push([px, py, (SKY_EV[evOf.get(x.id).kind] || SKY_EV.moment)[0], '#fde68a', true]);
      if (me && st.span < 420) labels.push([px, py, riderName(x.r), '#fbcfe8', false]);
    }
    if (front) {
      groups.push({ front, rear, wid, n, kind, mine: xs.some(y => y.player), G, focus: G === G0 });
    }
  }
  // rejeu : chaque coureur à sa place sur la route (couleur de son équipe, vos coureurs cerclés de rose), son nom
  if (rep) {
    const rr = (rpx * 1.15) / sc;
    rep.tr.riders.forEach((r, j) => {
      const [x0, y0, h] = at(R, rep.km[j]);
      const lat = ((j % 3) - 1) * 0.9;
      const px = x0 + Math.cos(h + 1.5708) * lat,
        py = y0 + Math.sin(h + 1.5708) * lat;
      c.beginPath();
      c.arc(px, py, r.me ? rr * 1.25 : rr, 0, Math.PI * 2);
      c.fillStyle = r.c || '#cbd5e1';
      c.fill();
      c.lineWidth = (r.me ? 2.2 : 1.2) / sc;
      c.strokeStyle = r.me ? '#f472b6' : 'rgba(10,14,20,0.85)';
      c.stroke();
      labels.push([px, py, r.n, r.me ? '#fbcfe8' : '#e2e8f0', false]);
    });
  }
  // moments forts à l'endroit où ils se produisent (chute, crevaison, ennui mécanique, attaque, bordure, reprise) :
  // un cercle qui pulse sur la route pendant trois minutes de course, et le nom du coureur concerné
  const pulse = (performance.now() % 1200) / 1200;
  for (const e of rep ? [] : sim.skyEv || []) {
    const age = sim.t - e.t;
    // (le cercle suit le coureur concerné s'il est à l'image ; sinon il reste à l'endroit de l'incident)
    const onRider = e.id != null && posOf.get(e.id);
    if (age > 3 || (!onRider && (e.km < k0 || e.km > k1))) continue;
    const S0 = SKY_EV[e.kind] || SKY_EV.moment;
    const [x, y] = onRider || at(R, e.km);
    const fade = 1 - age / 3;
    c.beginPath();
    c.arc(x, y, (6 + pulse * 10) * Math.max(1, 3 / sc), 0, Math.PI * 2);
    c.lineWidth = Math.max(0.4, 2 / sc);
    c.strokeStyle = S0[1].replace('A)', (fade * (1 - pulse)).toFixed(2) + ')');
    c.stroke();
    const who =
      e.id != null &&
      ['chute', 'crevaison', 'meca', 'attaque'].includes(e.kind) &&
      sim.runners.find(z => z.id === e.id);
    labels.unshift([x, y, S0[0] + (who ? ' ' + riderName(who.r) : ' ' + S0[2]), e.mine ? '#f9a8d4' : '#fde68a', 'ev']);
  }
  // étiquettes, toujours horizontales à l'écran
  c.restore();
  const toScr = (x, y) => {
    const dx = x - fx,
      dy = y - fy;
    const cs = Math.cos(-st.h),
      sn = Math.sin(-st.h);
    return [CX + (dx * cs - dy * sn) * sc, H * 0.55 + (dx * sn + dy * cs) * sc];
  };
  // coureurs à toucher (fiche) ; en gros plan, jauge de réserves et effort du moment au-dessus de mes coureurs
  st.hits = [];
  for (const [x, px, py] of allPts) {
    const [sx, sy] = toScr(px, py);
    if (sx < -10 || sx > W + 10 || sy < -10 || sy > H + 10) continue;
    st.hits.push([sx, sy, x.id]);
    if (det && x.player) drawGauge(c, x, sx - 8, sy - 0.9 * sc - 6);
  }
  const used = [];
  // étiquettes des groupes : rôle, effectif, écart annoncé ; liseré de couleur (jaune : tête ; blanc : peloton ;
  // bleu : contre ; gris : retardataires) et bord rose s'il y a l'un de vos coureurs
  drawGroupTags(
    c,
    sim,
    groups.map(g => {
      const [sx, sy] = toScr(g.front[0], g.front[1]);
      return { ...g, sx, sy };
    }),
    used,
    W,
    padR,
    H0,
    rpx
  );
  drawLabels(
    c,
    labels.map(([x, y, ...r]) => [...toScr(x, y), ...r]),
    used,
    W
  );
  drawHud(c, W, H, sim, cam, st, fKm, G0, rep);
}

// Ce que montre la caméra, en clair : le groupe, son écart, qui roule, vos coureurs, les favoris, le terrain, le dernier
// incident.
function SkyCaption({ sim, G }) {
  const L = live(sim).sort((a, b) => b.pos - a.pos);
  if (!G || !L.includes(G)) return null;
  const H = L[0];
  const pel = sim.pel && L.includes(sim.pel) ? sim.pel : H;
  const xs = G.riders.filter(x => !x.fin && !x.dnf);
  const n = xs.length;
  const name =
    G === H && G !== pel
      ? n === 1
        ? `${riderName(xs[0].r)} seul en tête`
        : `Échappée de ${n}`
      : G === pel
        ? `Peloton (${n})`
        : n === 1
          ? riderName(xs[0].r)
          : `Groupe de ${n}`;
  const gap =
    G === H
      ? pel !== H
        ? ` · ${boardGapTxt(sim, H, pel)} d'avance sur le peloton`
        : ''
      : ` · à ${boardGapTxt(sim, H, G)}`;
  const work = [...new Set(xs.filter(x => x.work > 0).map(x => (x.team.player ? 'votre équipe' : x.team.short)))];
  const mine = xs.filter(x => x.player);
  const favs = xs.filter(x => !x.player && sim.favs.has(x.id)).slice(0, 3);
  const km = Math.max(0, sim.dist - G.pos);
  const g = G.g || 0;
  const cl = (sim.klimbs || []).find(c => c.end > G.pos && c.start <= G.pos + 0.05);
  const terrain = cl
    ? `${cl.name} : ${g.toFixed(1).replace('.', ',')} %, sommet dans ${fmtDec(cl.end - G.pos, 1)} km`
    : G.surf
      ? 'secteur pavé'
      : G.expo && (sim.P.wind || 0) >= 2
        ? 'vent de côté : une bordure peut se former'
        : g <= -3
          ? `descente (${g.toFixed(1).replace('.', ',')} %)`
          : '';
  const ev = (sim.skyEv || []).filter(e => sim.t - e.t < 3).slice(-1)[0];
  const evR = ev && ev.id != null ? sim.runners.find(z => z.id === ev.id) : null;
  return (
    <div className="border-t border-slate-800 px-3 py-2 text-sm" aria-live="polite">
      <div className="font-display text-base font-semibold text-slate-50">
        {name}
        <span className="font-normal text-slate-300">{gap}</span>
        <span className="float-right font-normal text-slate-400">{km < 10 ? fmtDec(km, 1) : Math.round(km)} km</span>
      </div>
      <div className="text-xs text-slate-300">
        {work.length ? `Roulent : ${work.join(', ')}` : 'Personne ne roule'}
        {terrain ? ` · ${terrain}` : ''}
      </div>
      {mine.length || favs.length ? (
        <div className="text-xs">
          {mine.length ? (
            <span className="text-pink-300">Vos coureurs : {mine.map(x => riderName(x.r)).join(', ')}</span>
          ) : null}
          {mine.length && favs.length ? <span className="text-slate-500"> · </span> : null}
          {favs.length ? (
            <span className="text-slate-300">Favoris : {favs.map(x => riderName(x.r)).join(', ')}</span>
          ) : null}
        </div>
      ) : null}
      {ev ? (
        <div className="text-xs text-amber-300">
          {(SKY_EV[ev.kind] || SKY_EV.moment)[0]} {evR ? riderName(evR.r) + ' : ' : ''}
          {(SKY_EV[ev.kind] || SKY_EV.moment)[2]}
        </div>
      ) : null}
    </div>
  );
}
// Rôle d'un groupe dans la course (tête, peloton, contre, retardataires) et son libellé.
function grpRole(sim, G, H, pel) {
  return G === H && G !== pel ? 'tete' : G === pel ? 'pel' : G.pos > pel.pos ? 'chasse' : 'retard';
}
const ROLE_COL = { tete: '#f2c94c', pel: '#e8ecf1', chasse: '#7dd3fc', retard: '#6b7686' };
function grpName(G, role, n) {
  const xs = G.riders.filter(x => !x.fin && !x.dnf);
  if (n === 1) return riderName(xs[0].r);
  return role === 'tete' ? 'Échappée' : role === 'pel' ? 'Peloton' : role === 'chasse' ? 'Contre' : 'Groupe';
}
// Échelle des écarts, comme à la télévision : tous les groupes de la tête au dernier, effectif, écart annoncé, vos
// coureurs. Un clic filme le groupe.
function GapLadder({ sim, G0, onPick, chips }) {
  const L = live(sim).sort((a, b) => b.pos - a.pos);
  if (!L.length) return null;
  const H = L[0];
  const pel = sim.pel && L.includes(sim.pel) ? sim.pel : H;
  const rows = L.slice(0, chips ? 8 : 6).map(G => {
    const n = G.riders.filter(x => !x.fin && !x.dnf).length;
    const role = grpRole(sim, G, H, pel);
    const mine = G.riders.filter(x => x.player && !x.fin && !x.dnf).length;
    return { G, n, role, mine, gap: G === H ? 'Tête' : boardGapTxt(sim, H, G), name: grpName(G, role, n) };
  });
  const more = L.length - rows.length;
  if (chips)
    return (
      <div
        className="flex gap-1.5 overflow-x-auto border-t border-slate-800 px-3 py-2"
        aria-label="Écarts entre les groupes"
      >
        {rows.map(r => (
          <button
            key={grpKey(r.G)}
            type="button"
            onClick={() => onPick(r.G)}
            className={
              'flex shrink-0 items-center gap-1.5 rounded-md bg-slate-800 px-2 py-1 text-xs ' +
              (r.G === G0 ? 'ring-2 ring-sky-400' : '') +
              (r.mine ? ' shadow-[inset_0_-2px_0_#e0457b]' : '')
            }
          >
            <i className="h-3 w-1 rounded-sm" style={{ background: ROLE_COL[r.role] }} />
            <b className="font-display">{r.name}</b>
            {r.n > 1 ? <span className="text-slate-400">{r.n}</span> : null}
            <span className={r.G === H ? 'text-sky-400' : 'text-slate-300'}>{r.gap}</span>
          </button>
        ))}
      </div>
    );
  return (
    <div
      className="pointer-events-auto absolute right-2 top-9 hidden w-48 overflow-hidden rounded-md bg-slate-950/80 text-xs shadow-lg ring-1 ring-slate-700 sm:block"
      aria-label="Écarts entre les groupes"
    >
      {rows.map(r => (
        <button
          key={grpKey(r.G)}
          type="button"
          onClick={() => onPick(r.G)}
          className={
            'flex w-full items-center gap-2 border-b border-slate-800/80 px-2 py-1.5 text-left last:border-0 hover:bg-slate-800 ' +
            (r.G === G0 ? 'bg-slate-800' : '')
          }
        >
          <i className="h-4 w-1 shrink-0 rounded-sm" style={{ background: ROLE_COL[r.role] }} />
          <span className="min-w-0 flex-1 truncate">
            <b className="font-display text-[13px] text-slate-50">{r.name}</b>
            {r.n > 1 ? <span className="text-slate-400"> {r.n}</span> : null}
            {r.mine ? <span className="ml-1 text-pink-300">● {r.mine}</span> : null}
          </span>
          <span className={'font-display text-[13px] ' + (r.G === H ? 'text-sky-400' : 'text-slate-200')}>{r.gap}</span>
        </button>
      ))}
      {more > 0 ? (
        <div className="px-2 py-1 text-[11px] text-slate-500">
          et {more} autre{more > 1 ? 's' : ''} groupe{more > 1 ? 's' : ''}
        </div>
      ) : null}
    </div>
  );
}
// Profil de l'étape (altitude réelle) : cols et sprint, kilomètres restants, et tous les groupes placés dessus (rose :
// vos coureurs ; anneau jaune : le groupe filmé). Un clic sur un groupe le filme.
function StageProfileLive({ sim, G0, onPick, lite }) {
  const P = sim.P;
  if (!P || !P.alt) return null;
  const D = sim.dist || 1;
  const n = P.n;
  const step = Math.max(1, Math.floor(n / 240));
  let lo = Infinity,
    hi = -Infinity;
  for (let i = 0; i < n; i++) {
    lo = Math.min(lo, P.alt[i]);
    hi = Math.max(hi, P.alt[i]);
  }
  if (hi - lo < 150) hi = lo + 150;
  const X = km => (Math.max(0, Math.min(D, km)) / D) * 1000;
  const Y = a => 52 - ((a - lo) / (hi - lo)) * 44;
  const altAt = km => P.alt[clamp(Math.floor(km / STEP), 0, n - 1)];
  let d = '';
  for (let i = 0; i < n; i += step) d += (i ? 'L' : 'M') + X(i * STEP).toFixed(1) + ' ' + Y(P.alt[i]).toFixed(1);
  d += 'L' + X(D) + ' ' + Y(P.alt[n - 1]).toFixed(1);
  const L = live(sim).sort((a, b) => b.pos - a.pos);
  const H = L[0];
  const pel = sim.pel && L.includes(sim.pel) ? sim.pel : H;
  // repères de kilomètres restants, sans chevauchement (ni entre eux, ni avec « arrivée »)
  const ticks = [];
  for (const k of [50, 20, 10, 5]) {
    const x = X(D - k) / 10;
    if (k < D - 5 && x < 90 && ticks.every(t => Math.abs(X(D - t) / 10 - x) > 9)) ticks.push(k);
  }
  return (
    <div className="border-t border-slate-800 px-3 pb-2 pt-1">
      <div className="relative">
        <svg
          viewBox="0 0 1000 62"
          preserveAspectRatio="none"
          className="block h-16 w-full"
          aria-label="Profil de l'étape"
        >
          <path d={d + `L${X(D)} 58 L0 58 Z`} fill="#262d3a" />
          <path d={d} fill="none" stroke="#6b7686" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          {(sim.klimbs || []).map((c, i) => {
            let p = '';
            const a = Math.floor(c.start / STEP),
              b = Math.min(n - 1, Math.ceil(c.end / STEP));
            for (let k = a; k <= b; k++)
              p += (k === a ? 'M' : 'L') + X(k * STEP).toFixed(1) + ' ' + Y(P.alt[k]).toFixed(1);
            return (
              <path key={i} d={p} fill="none" stroke="#e5484d" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
            );
          })}
          {ticks.map(k => (
            <line
              key={k}
              x1={X(D - k)}
              x2={X(D - k)}
              y1="0"
              y2="58"
              stroke="#2f3847"
              strokeDasharray="2 3"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {sim.isp ? (
            <line
              x1={X(sim.isp.at)}
              x2={X(sim.isp.at)}
              y1={Y(altAt(sim.isp.at)) - 6}
              y2="58"
              stroke="#3dbe7a"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
          ) : null}
        </svg>
        {/* (repères et groupes en HTML : nets à toutes les tailles, et cliquables) */}
        {(sim.klimbs || [])
          .filter(c => c.cat != null && c.cat !== 4)
          .map((c, i) => (
            <span
              key={i}
              title={c.name}
              className="absolute -translate-x-1/2 rounded-sm bg-rose-500/90 px-1 font-display text-[10px] font-semibold leading-4 text-white"
              style={{ left: X(c.end) / 10 + '%', top: Math.max(0, (Y(altAt(c.end)) / 62) * 64 - 18) + 'px' }}
            >
              {c.cat === 'HC' ? 'HC' : c.cat}
            </span>
          ))}
        {L.map(G => {
          const k = G.riders.filter(x => !x.fin && !x.dnf).length;
          const me = G.riders.some(x => x.player && !x.fin && !x.dnf);
          const role = grpRole(sim, G, H, pel);
          const sz = k >= 40 ? 13 : k >= 10 ? 11 : 8;
          return (
            <button
              key={grpKey(G)}
              type="button"
              title={`${grpName(G, role, k)}${k > 1 ? ' (' + k + ')' : ''} · km ${Math.round(G.pos)}${me ? ' · vos coureurs' : ''}`}
              aria-label={`Filmer : ${grpName(G, role, k)}, kilomètre ${Math.round(G.pos)}`}
              onClick={() => onPick(G)}
              className={
                'absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-slate-950 ' +
                (G === G0 ? 'ring-2 ring-sky-400' : '')
              }
              style={{
                left: X(G.pos) / 10 + '%',
                top: (Y(altAt(G.pos)) / 62) * 64 + 'px',
                width: sz,
                height: sz,
                background: me ? '#e0457b' : ROLE_COL[role],
              }}
            />
          );
        })}
      </div>
      <div className="relative mt-0.5 h-4 text-[10px] text-slate-500">
        {ticks.map(k => (
          <span key={k} className="absolute -translate-x-1/2" style={{ left: X(D - k) / 10 + '%' }}>
            {k} km
          </span>
        ))}
        <span className="absolute right-0">arrivée</span>
      </div>
      {/* (légende repliée sur téléphone : elle prenait trois lignes) */}
      <div className={'flex-wrap gap-x-3 text-[11px] text-slate-400 ' + (lite ? 'hidden sm:flex' : 'flex')}>
        <span>
          <i className="mr-1 inline-block h-2 w-2 rounded-full bg-[#e0457b] align-middle" />
          vos coureurs
        </span>
        <span>
          <i className="mr-1 inline-block h-2 w-2 rounded-full ring-2 ring-[#facc15] align-middle" />
          maillot de leader
        </span>
        <span>
          <i className="mr-1 inline-block h-2 w-2 rounded-full ring-1 ring-white align-middle" />
          coureur qui roule
        </span>
        <span>
          <i className="mr-1 inline-block h-1 w-3 bg-[#e5484d] align-middle" />
          col (catégorie)
        </span>
        <span>
          <i className="mr-1 inline-block h-2 w-1 bg-[#3dbe7a] align-middle" />
          sprint
        </span>
        <span>un clic sur un groupe le filme</span>
      </div>
    </div>
  );
}
// Un cycliste vu du dessus (mètres, orienté selon la route) : ombre, roues et cadre, jambes qui pédalent au rythme
// de la vitesse, maillot aux couleurs de l'équipe (jaune pour le leader du général), bras, casque. Liseré : jaune
// (leader), rose (mes coureurs), blanc (il roule en tête).
function drawRider(c, x, px, py, h, sc, yel, t) {
  const me = x.player;
  const col = yel ? '#facc15' : x.team.color || '#cbd5e1';
  c.save();
  c.translate(px, py);
  c.rotate(h);
  c.fillStyle = 'rgba(0,0,0,0.3)';
  c.beginPath();
  c.ellipse(0.15, 0.22, 0.95, 0.3, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#0b0f14';
  for (const wx of [-0.6, 0.6]) {
    c.beginPath();
    c.ellipse(wx, 0, 0.34, 0.06, 0, 0, Math.PI * 2);
    c.fill();
  }
  c.strokeStyle = '#475569';
  c.lineWidth = 0.07;
  c.beginPath();
  c.moveTo(-0.6, 0);
  c.lineTo(0.6, 0);
  c.stroke();
  // jambes : un pédalage qui suit la vitesse du groupe
  const ph = t * ((x.g && x.g.speed) || 38) * 0.16 + x.id;
  const lo = Math.sin(ph) * 0.17;
  c.fillStyle = '#1e293b';
  c.beginPath();
  c.ellipse(0.06 + lo, 0.16, 0.14, 0.06, 0, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.ellipse(0.06 - lo, -0.16, 0.14, 0.06, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = col;
  c.beginPath();
  c.ellipse(-0.08, 0, 0.42, 0.26, 0, 0, Math.PI * 2);
  c.fill();
  c.lineWidth = (me || yel ? 2.2 : 1) / sc;
  c.strokeStyle = me ? '#f472b6' : yel ? '#fef08a' : x.work > 0 ? '#f8fafc' : 'rgba(10,14,20,0.85)';
  c.stroke();
  c.strokeStyle = col;
  c.lineWidth = 0.09;
  c.beginPath();
  c.moveTo(0.12, 0.17);
  c.lineTo(0.48, 0.2);
  c.moveTo(0.12, -0.17);
  c.lineTo(0.48, -0.2);
  c.stroke();
  c.fillStyle = yel ? '#fde68a' : '#e5e7eb';
  c.beginPath();
  c.ellipse(0.33, 0, 0.14, 0.12, 0, 0, Math.PI * 2);
  c.fill();
  c.restore();
}
// Choix de la vue 3D (gardé dans le navigateur ; lecture seule sans argument).
// Sans choix enregistré, la 3D est la vue par défaut si l'appareil a WebGL et n'est pas trop modeste.
export function sky3dPref(on) {
  try {
    if (on === undefined) {
      if (UI.sky3dOff) return false;
      const v = localStorage.getItem('dsc_sky3d');
      return v === '1' || (v == null && webglOK() && autoTier() !== 'basse');
    }
    localStorage.setItem('dsc_sky3d', on ? '1' : '0');
  } catch (e) {
    // (stockage indisponible : le choix vaut pour cette session)
  }
  return !!on;
}
let WEBGL = null;
function webglOK() {
  if (WEBGL == null) {
    try {
      const c = document.createElement('canvas');
      WEBGL = !!(c.getContext('webgl2') || c.getContext('webgl'));
    } catch (e) {
      WEBGL = false;
    }
  }
  return WEBGL;
}
// Qualité de la 3D devinée d'après l'appareil (cœurs, mémoire, téléphone) ; ajustée ensuite si les images tardent.
export function autoTier() {
  const nav = typeof navigator !== 'undefined' ? navigator : {};
  const cores = nav.hardwareConcurrency || 4,
    mem = nav.deviceMemory || 4;
  const mobile = /Android|iPhone|iPad|Mobile/i.test(nav.userAgent || '');
  if (cores <= 2 || mem <= 2) return 'basse';
  if (mobile || cores <= 4 || mem <= 4) return 'moyenne';
  return 'haute';
}
// Qualité choisie : « auto » (par défaut) ou imposée ; UI.q3drop : crans retirés en cours de session (images lentes).
const Q3 = ['auto', 'basse', 'moyenne', 'haute'];
function q3Pref(v) {
  try {
    if (v === undefined) return localStorage.getItem('dsc_q3d') || 'auto';
    localStorage.setItem('dsc_q3d', v);
  } catch (e) {
    // (stockage indisponible)
  }
  return v;
}
function q3Eff(pref) {
  if (pref !== 'auto') return pref;
  const order = ['basse', 'moyenne', 'haute'];
  return order[clamp(order.indexOf(autoTier()) - (UI.q3drop || 0), 0, 2)];
}
const ZOOMS = [0.5, 0.75, 1, 1.15, 1.6, 2.3, 3.5];
export function Sky({ sim, compact, lite, short, tv }) {
  const ref = useRef(null);
  const [cam, setCam] = useState(UI.skyCam || 'auto');
  const [snd, setSnd] = useState(!!UI.skySound);
  const st = useRef({});
  // vue 3D (three.js) : choix gardé d'une course à l'autre ; sans WebGL, ou si elle échoue, la 2D reprend la main
  const [v3, setV3] = useState(sky3dPref);
  const [shotV, setShotV] = useState(UI.shot3 || 'auto');
  const [qp, setQp] = useState(q3Pref);
  const [qe, setQe] = useState(() => q3Eff(q3Pref()));
  const gl = useRef(null);
  const r3 = useRef(null);
  const box = useRef(null);
  // (vue hors de l'écran : on ne dessine plus, la batterie dit merci)
  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(es => (st.current.hidden = !es[0].isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!v3) return undefined;
    const r = gl.current && createSky3D(gl.current, qe);
    if (!r) {
      UI.sky3dOff = true;
      setV3(false);
      return undefined;
    }
    r3.current = r;
    return () => {
      r.dispose();
      r3.current = null;
    };
  }, [v3, qe]);
  useEffect(() => {
    let raf = 0,
      fails = 0,
      last = 0;
    // mesure des images (qualité automatique) : moyenne sur 4 s de lecture, vue visible
    const perf = { n: 0, sum: 0, t0: 0 };
    const loop = now => {
      raf = requestAnimationFrame(loop);
      if (st.current.hidden) return;
      // (qualité basse : 30 images par seconde suffisent)
      if (v3 && r3.current && r3.current.fps <= 30 && now - last < 30) return;
      if (v3 && r3.current && last && (SPEEDS[UI.speed] || 0) > 0 && !document.hidden) {
        const dt = now - last;
        if (dt < 500) {
          perf.n++;
          perf.sum += dt;
        }
        if (!perf.t0) perf.t0 = now;
        if (now - perf.t0 > 4000 && perf.n > 10) {
          const avg = perf.sum / perf.n;
          perf.n = perf.sum = 0;
          perf.t0 = now;
          // (moins de 22 images/s : un cran de qualité en moins ; déjà en basse et moins de 15 : retour à la 2D)
          // (au contraire, plus de 50 images/s en continu : un cran de plus, sauf si on a déjà dû baisser)
          if (q3Pref() === 'auto' && avg < 20 && qe !== 'haute' && !UI.q3down) {
            UI.q3drop = (UI.q3drop || 0) - 1;
            setQe(q3Eff('auto'));
          } else if (q3Pref() === 'auto' && avg > 45) {
            UI.q3down = true;
            if (qe !== 'basse') {
              UI.q3drop = (UI.q3drop || 0) + 1;
              setQe(q3Eff('auto'));
            } else if (avg > 66) {
              UI.flash = 'Vue 3D trop lourde pour cet appareil : retour à la 2D (le bouton « 3D » la remet).';
              sky3dPref(false);
              setV3(false);
            }
          }
        }
      }
      last = now;
      try {
        st.current.compact = compact;
        const S0 = UI.sim;
        st.current.repM = S0 && UI.momOpen != null && S0.momentTraces ? S0.momentTraces[UI.momOpen] : null;
        st.current.repK = UI.momOpen + ':' + (UI.momRe || 0);
        if (v3 && r3.current) r3.current.draw(UI.sim, cam, st.current, ref.current);
        else if (!v3) draw(ref.current, UI.sim, cam, st.current);
        fails = 0;
      } catch (e) {
        // (le dessin ne doit jamais casser l'écran de course ; une 3D qui échoue sans arrêt laisse la place à la 2D)
        if (v3 && ++fails > 20) {
          if (typeof errCapture === 'function') errCapture('vue 3D', e);
          UI.sky3dOff = true;
          setV3(false);
          cancelAnimationFrame(raf);
        }
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [cam, v3, qe]);
  useEffect(
    () => () => {
      if (AUD.gain) AUD.gain.gain.value = 0;
    },
    []
  );
  if (!sim) return null;
  const pick = G => ((st.current.pick = grpKey(G)), (UI.skyCam = 'grp'), setCam('grp'));
  return (
    <section ref={box} className={tv ? 'relative h-full w-full bg-black' : 'overflow-hidden rounded-lg bg-slate-900'}>
      <div className={tv ? 'relative h-full' : 'relative'}>
        {v3 ? (
          <canvas
            key={qe}
            ref={gl}
            className={
              // (en 3D, un peu plus haute qu'en 2D : sur téléphone, une image trop plate rend les coureurs minuscules)
              'block w-full ' +
              (tv ? 'h-full' : short ? 'h-56' : compact ? 'h-64' : lite ? 'h-56 sm:h-64' : 'h-80 xl:h-[26rem]')
            }
            aria-hidden="true"
          />
        ) : null}
        <canvas
          ref={ref}
          className={
            'w-full cursor-pointer ' +
            (v3
              ? 'absolute inset-0 h-full'
              : 'block ' +
                (tv ? 'h-full' : short ? 'h-40' : compact ? 'h-56' : lite ? 'h-48 sm:h-60' : 'h-80 xl:h-[26rem]'))
          }
          role="img"
          aria-label="Retransmission vue du ciel : touchez un coureur pour ouvrir sa fiche"
          onClick={e => {
            // le coureur le plus proche du doigt (à moins de 20 px) : sa fiche
            const b = e.currentTarget.getBoundingClientRect();
            const mx = e.clientX - b.left,
              my = e.clientY - b.top;
            let best = null,
              bd = 20 * 20;
            for (const [sx, sy, id] of st.current.hits || []) {
              const d = (sx - mx) ** 2 + (sy - my) ** 2;
              if (d < bd) {
                bd = d;
                best = id;
              }
            }
            if (best != null) openRider(best);
          }}
        />
        {/* (pendant le rejeu d'un moment, le classement des écarts du direct est masqué : il ne le concerne pas) */}
        {compact || tv || UI.momOpen != null ? null : <GapLadder sim={sim} G0={st.current.G0} onPick={pick} />}
      </div>
      {/* retransmission plein écran : l'habillage est posé par-dessus (TvMode, LiveRace.jsx) */}
      {tv ? null : (
        <>
          {/* pendant le final, l'encart du final donne déjà les groupes et la route jusqu'à la ligne */}
          {compact ? null : (
            <>
              {UI.momOpen != null ? null : (
                <div className="sm:hidden">
                  <GapLadder sim={sim} G0={st.current.G0} onPick={pick} chips />
                </div>
              )}
              {lite ? null : <SkyCaption sim={sim} G={st.current.G0} />}
              <StageProfileLive sim={sim} G0={st.current.G0} onPick={pick} lite={lite} />
            </>
          )}
          <div
            className={
              'flex items-center gap-1.5 px-2 py-1.5 ' +
              (short || lite ? 'flex-nowrap overflow-x-auto [scrollbar-width:none]' : 'flex-wrap')
            }
          >
            {CAMS.concat(cam === 'grp' ? [['grp', 'Groupe choisi']] : []).map(([k, l]) => (
              <button
                key={k}
                type="button"
                onClick={() => ((UI.skyCam = k), setCam(k))}
                className={
                  'min-h-8 shrink-0 rounded-full px-2.5 text-xs font-semibold ring-1 ' +
                  (cam === k ? 'bg-sky-500 text-slate-950 ring-sky-400' : 'bg-slate-800 text-slate-300 ring-slate-700')
                }
              >
                {l}
              </button>
            ))}
            <span className="ml-auto flex items-center gap-1">
              {[
                ['−', -1, 'Plan plus large'],
                ['+', 1, 'Plus près des coureurs'],
              ].map(([l, d, t]) => (
                <button
                  key={l}
                  type="button"
                  title={t}
                  aria-label={t}
                  onClick={() => {
                    const z = st.current.zf || 1;
                    let i = ZOOMS.findIndex(v => v >= z - 0.01);
                    if (i < 0) i = ZOOMS.length - 1;
                    UI.skyZoom = ZOOMS[clamp(i + d, 0, ZOOMS.length - 1)];
                  }}
                  className="flex h-8 w-9 items-center justify-center rounded-full bg-slate-800 text-base font-bold text-slate-100 ring-1 ring-slate-700"
                >
                  {l}
                </button>
              ))}
            </span>
            {v3 ? (
              <button
                type="button"
                onClick={() => {
                  const i = SHOTS.findIndex(a => a[0] === (UI.shot3 || 'auto'));
                  UI.shot3 = SHOTS[(i + 1) % SHOTS.length][0];
                  setShotV(UI.shot3);
                }}
                className="min-h-8 rounded-full bg-slate-800 px-2.5 text-xs text-slate-200 ring-1 ring-slate-700"
                title="Plan de la caméra 3D : automatique (le réalisateur choisit) ou imposé"
              >
                {(SHOTS.find(a => a[0] === (shotV || 'auto')) || SHOTS[0])[1]}
              </button>
            ) : null}
            {v3 ? (
              <button
                type="button"
                onClick={() => {
                  const nx = Q3[(Q3.indexOf(qp) + 1) % Q3.length];
                  q3Pref(nx);
                  UI.q3drop = 0;
                  setQp(nx);
                  setQe(q3Eff(nx));
                }}
                className="min-h-8 rounded-full bg-slate-800 px-2.5 text-xs text-slate-200 ring-1 ring-slate-700"
                title="Qualité de la 3D : automatique (selon l'appareil et la fluidité) ou imposée"
              >
                {'⚙️ ' + (qp === 'auto' ? 'Auto · ' + qe : qe.charAt(0).toUpperCase() + qe.slice(1))}
              </button>
            ) : null}
            {UI.sky3dOff && !v3 ? null : (
              <button
                type="button"
                onClick={() => {
                  sky3dPref(!v3);
                  setV3(!v3);
                }}
                className={
                  'min-h-8 rounded-full px-2.5 text-xs font-semibold ring-1 ' +
                  (v3 ? 'bg-sky-500 text-slate-950 ring-sky-400' : 'bg-slate-800 text-slate-200 ring-slate-700')
                }
                title={v3 ? 'Revenir à la vue du ciel en 2D' : 'Retransmission en 3D : la route sur son vrai relief'}
              >
                3D
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                UI.skySound = !snd;
                setSnd(!snd);
                if (!snd) {
                  const c = audio();
                  if (c && c.state === 'suspended') c.resume();
                }
              }}
              className="min-h-8 rounded-full bg-slate-800 px-2.5 text-xs text-slate-200 ring-1 ring-slate-700"
              title="Cloche du dernier kilomètre, foule, bip de la radio"
            >
              {snd ? '🔊 Son' : '🔇 Son'}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

// Sprint rejoué en 3D (écran d'arrivée, vue 3D choisie) : téléobjectif sur la ligne face aux sprinteurs, puis caméra
// de la ligne, de côté, au ralenti dans les 35 derniers mètres ; même trace que les couloirs du sprint.
export function Sprint3D({ sim, tr, line }) {
  const gl = useRef(null),
    ov = useRef(null);
  const [run, setRun] = useState(0);
  const [ok, setOk] = useState(true);
  useEffect(() => {
    const r = gl.current && createSky3D(gl.current, q3Eff(q3Pref()));
    if (!r) {
      setOk(false);
      return undefined;
    }
    const FROM = tr.from || 450,
      SPEED = tr.speed || 3.5,
      dt = tr.dt || 1;
    const start = Math.max(
      0,
      tr.frames.findIndex(f => Math.min(...f) <= FROM)
    );
    const end = tr.frames.length - 1;
    const st = { compact: true, sprint: { tr, k: start, shot: 'front', line } };
    let k = start,
      last = performance.now(),
      hold = 0,
      raf = 0;
    // (après l'arrivée, deux ralentis des 90 derniers mètres sous d'autres angles : vue du ciel, dans la roue)
    const again = Math.max(
      start,
      tr.frames.findIndex(f => Math.min(...f) <= 90)
    );
    let pass = 0;
    const loop = now => {
      // (l'heure donnée par le navigateur à l'image peut précéder la précédente mesure : jamais de temps négatif)
      const dts = clamp((now - last) / 1000, 0, 0.1);
      last = now;
      const lead = Math.min(...tr.frames[clamp(Math.floor(k), 0, end)]);
      const slow = pass > 0 || lead < 35;
      k = Math.min(end, k + (dts * SPEED * (pass ? 0.4 : slow ? 0.2 : 1)) / dt);
      if (k >= end) hold += dts;
      if (hold >= 1.2 && pass < 2 && again < end) {
        pass++;
        k = again;
        hold = 0;
      }
      st.sprint.k = k;
      st.sprint.slow = slow;
      st.sprint.pass = pass;
      st.sprint.shot = pass === 1 ? 'dessus' : pass === 2 ? 'dos' : slow ? 'ligne' : 'front';
      try {
        r.draw(sim, 'tete', st, ov.current);
      } catch (e) {
        // (le dessin ne doit jamais casser l'écran d'arrivée)
      }
      if (hold < 2) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      r.dispose();
    };
  }, [tr, run]);
  if (!ok) return null;
  return (
    <div className="relative mt-2 overflow-hidden rounded-lg bg-slate-950">
      <canvas ref={gl} className="block h-56 w-full sm:h-72" aria-hidden="true" />
      <canvas ref={ov} className="absolute inset-0 h-full w-full" aria-label="Sprint rejoué en 3D" role="img" />
      <button
        type="button"
        onClick={() => setRun(run + 1)}
        className="absolute bottom-9 right-2 rounded-full bg-slate-900/85 px-2.5 py-1 text-xs text-sky-300 ring-1 ring-slate-700"
      >
        ↺ Revoir en 3D
      </button>
    </div>
  );
}
// Résumé de l'étape en 3D, comme le résumé télévisé du soir : les moments décisifs (trois au plus, dans l'ordre de la
// course, ceux de votre équipe d'abord), puis l'arrivée, enchaînés dans une seule vue 3D. Un titre présente chaque
// séquence, des points montrent l'avancement ; « Passer » saute à la suivante. Lecture seule : rien ne change.
const SUM_ICO = { bord: '🌬️', pave: '🧱', desc: '⤵️', col: '⛰️', sprint: '🏁', seul: '🏁', bosse: '🏁' };
export function summaryClips(sim) {
  if (!sim) return [];
  const mts = (sim.momentTraces || []).filter(m => m.tr && m.tr.frames && m.tr.frames.length > 1);
  const mineFirst = mts
    .map((m, i) => ({ m, i, me: m.tr.riders.some(r => r.me) }))
    .sort((a, b) => b.me - a.me || a.i - b.i)
    .slice(0, 3)
    .sort((a, b) => a.m.km - b.m.km);
  const clips = mineFirst.map(({ m }) => ({
    tr: m.tr,
    end: m.end,
    kind: m.kind,
    title: `${SUM_ICO[m.kind] || '⚡'} ${m.name.charAt(0).toUpperCase() + m.name.slice(1)}`,
    sub: `km ${m.km}`,
  }));
  const ph = sim.photo;
  if (ph && ph.trace && ph.trace.frames && ph.trace.frames.length > 1)
    clips.push({
      tr: ph.trace,
      end: sim.dist,
      kind: ph.kind,
      title: '🏁 L’arrivée',
      sub: ph.kind === 'sprint' ? 'sprint' : 'final',
    });
  return clips;
}
export function StageSummary({ sim, outro }) {
  const clips = summaryClips(sim).map(c => ({ ...c, sim }));
  return <Reel3D clips={clips} outro={outro} label="Résumé de l’étape en 3D" />;
}
// Lecteur de séquences 3D : chaque séquence (rejeu d'un moment ou d'une arrivée) se joue là où elle s'est passée, sur
// le parcours de sa course (clip.sim : la course, ou un parcours rebâti par filmSim) ; titre, points d'avancement,
// « Passer », conclusion. Sert au résumé de l'étape et au film de la saison.
export function Reel3D({ clips, outro, label }) {
  const gl = useRef(null),
    ov = useRef(null);
  const [on, setOn] = useState(false);
  const [ci, setCi] = useState(0);
  const [ok, setOk] = useState(true);
  const [end, setEnd] = useState(false);
  const [showT, setShowT] = useState(true);
  const clip = clips[ci];
  const r3 = useRef(null);
  // (titre de chaque séquence : 3 s, puis il laisse voir l'action, l'arrivée surtout)
  useEffect(() => {
    if (!on) return undefined;
    setShowT(true);
    const h = setTimeout(() => setShowT(false), 3000);
    return () => clearTimeout(h);
  }, [on, ci]);
  // une seule vue 3D pour tout le résumé (recréer un contexte WebGL sur la même surface échoue souvent)
  useEffect(() => {
    if (!on) return undefined;
    const r = gl.current && createSky3D(gl.current, q3Eff(q3Pref()));
    if (!r) {
      setOk(false);
      return undefined;
    }
    r3.current = r;
    return () => {
      r3.current = null;
      r.dispose();
    };
  }, [on]);
  useEffect(() => {
    const r = r3.current;
    if (!on || end || !clip || !r) return undefined;
    const tr = clip.tr;
    const FROM = tr.from || 450,
      SPEED = tr.speed || 3.5,
      dt = tr.dt || 1;
    const start = Math.max(
      0,
      tr.frames.findIndex(f => Math.min(...f) <= FROM)
    );
    const last = tr.frames.length - 1;
    const sim = clip.sim;
    const fin = clip.end === sim.dist;
    const st = {
      compact: true,
      sprint: { tr, k: start, shot: fin ? 'front' : 'helico', end: clip.end, name: clip.title, kind: clip.kind },
    };
    let k = start,
      t0 = performance.now(),
      prev = t0,
      hold = 0,
      raf = 0;
    const loop = now => {
      const dts = clamp((now - prev) / 1000, 0, 0.1);
      prev = now;
      const lead = Math.min(...tr.frames[clamp(Math.floor(k), 0, last)]);
      // (arrivée : ralenti dans les 35 derniers mètres ; ailleurs, l'hélicoptère puis la moto)
      const slow = fin && lead < 35;
      k = Math.min(last, k + (dts * SPEED * (slow ? 0.2 : 1)) / dt);
      if (k >= last) hold += dts;
      st.sprint.k = k;
      st.sprint.slow = slow;
      st.sprint.shot = fin ? (slow ? 'ligne' : 'front') : now - t0 < 6000 ? 'helico' : 'moto';
      try {
        r.draw(sim, 'tete', st, ov.current);
      } catch (e) {
        // (le dessin ne doit jamais casser l'écran d'arrivée)
      }
      if (hold < 1.5) raf = requestAnimationFrame(loop);
      else if (ci < clips.length - 1) setCi(ci + 1);
      else setEnd(true);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [on, ci, end, r3.current]);
  if (!clips.length || !ok) return null;
  if (!on)
    return (
      <button
        type="button"
        onClick={() => (setCi(0), setEnd(false), setOn(true))}
        className="flex w-full items-center gap-3 rounded-xl bg-gradient-to-r from-sky-900/70 to-slate-900 p-3 text-left ring-1 ring-sky-700/50"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sky-500 text-xl text-slate-950">
          ▶
        </span>
        <span>
          <b className="block text-slate-50">{label}</b>
          <span className="text-xs text-slate-400">
            {clips.length} séquence{clips.length > 1 ? 's' : ''} : {clips.map(c => c.title.split(' ')[0]).join(' ')}
          </span>
        </span>
      </button>
    );
  return (
    <div className="relative overflow-hidden rounded-xl bg-slate-950 ring-1 ring-slate-800">
      <canvas ref={gl} className="block h-64 w-full sm:h-80" aria-hidden="true" />
      <canvas ref={ov} className="absolute inset-0 h-full w-full" role="img" aria-label={label.replace('’', "'")} />
      {/* titre de la séquence (il s'efface après quelques secondes) */}
      {!end && clip && showT ? (
        <div key={ci} className="pointer-events-none absolute inset-x-0 top-[4.25rem] flex justify-center">
          <div className="animate-[toastIn_.35s_ease-out] rounded-lg bg-slate-950/75 px-3 py-1.5 text-center backdrop-blur">
            <div className="font-display text-base font-bold text-slate-50">{clip.title}</div>
            <div className="text-[11px] text-slate-400">
              {ci + 1}/{clips.length} · {clip.sub}
            </div>
          </div>
        </div>
      ) : null}
      {end ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/80 p-4 text-center">
          <div className="font-display text-xl font-bold text-slate-50">{outro || 'Fin du résumé'}</div>
          <div className="flex gap-2">
            <button
              type="button"
              className="min-h-10 rounded-lg bg-sky-500 px-3 font-semibold text-slate-950"
              onClick={() => (setCi(0), setEnd(false))}
            >
              ↺ Revoir
            </button>
            <button
              type="button"
              className="min-h-10 rounded-lg bg-slate-800 px-3 text-slate-100"
              onClick={() => setOn(false)}
            >
              Fermer
            </button>
          </div>
        </div>
      ) : (
        <div className="absolute inset-x-0 bottom-2 flex items-center justify-between px-2">
          <div className="flex gap-1" aria-hidden="true">
            {clips.map((_, i) => (
              <span
                key={i}
                className={
                  'h-1.5 w-5 rounded-full ' + (i < ci ? 'bg-sky-400' : i === ci ? 'bg-slate-100' : 'bg-slate-600')
                }
              />
            ))}
          </div>
          <button
            type="button"
            className="rounded-full bg-slate-900/85 px-3 py-1 text-xs text-sky-300 ring-1 ring-slate-700"
            onClick={() => (ci < clips.length - 1 ? setCi(ci + 1) : setEnd(true))}
          >
            Passer ⏭
          </button>
        </div>
      )}
    </div>
  );
}

// Le parcours d'une course passée, rebâti pour la vue 3D (film de la saison, une du journal) : son profil et ses côtes,
// sans coureurs en course (les coureurs du rejeu sont dessinés d'après la trace). Rien n'est tiré au sort.
const FILM_SIMS = new Map();
export function filmSim(spec, key, name) {
  if (!spec) return null;
  const k = key + '|' + (spec.name || '') + '|' + spec.dist;
  if (FILM_SIMS.has(k)) return FILM_SIMS.get(k);
  const P = buildProfile(spec);
  const sim = {
    P,
    dist: spec.dist,
    spec,
    rc: { key: 'film:' + k, si: 0, specs: [spec], name: name || '', gc: null },
    runners: [],
    groups: [],
    favs: new Set(),
    klimbs: (P.climbs || []).map(c => ({ ...c, order: [], done: true })),
    t: 0,
    stageRace: false,
    skyEv: [],
    log: [],
    hls: [],
    finish: [],
    wx: spec.wx || 'sec',
    pel: null,
  };
  FILM_SIMS.set(k, sim);
  return sim;
}
// Image fixe en 3D : la dernière image d'une trace d'arrivée, vue depuis la ligne (photo de la une)
export function Still3D({ sim, tr, className = 'h-48' }) {
  const gl = useRef(null),
    ov = useRef(null);
  const [ok, setOk] = useState(true);
  useEffect(() => {
    const r = gl.current && createSky3D(gl.current, q3Eff(q3Pref()));
    if (!r) {
      setOk(false);
      return undefined;
    }
    const last = tr.frames.length - 1;
    // (un peu avant la ligne : le vainqueur, bras levés ou non, et ses poursuivants dans l'image)
    const k = Math.max(0, last - Math.max(1, Math.round(2 / (tr.dt || 1))));
    const st = { compact: true, sprint: { tr, k, shot: 'ligne', slow: true, end: sim.dist, name: '', kind: 'sprint' } };
    let raf = 0,
      n = 0;
    const loop = () => {
      try {
        r.draw(sim, 'tete', st, ov.current);
      } catch (e) {
        // (une photo qui ne se dessine pas ne doit pas casser la page)
      }
      // (quelques images, le temps que le décor se bâtisse, puis l'image reste)
      if (++n < 20) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      r.dispose();
    };
  }, [sim, tr]);
  if (!ok) return null;
  return (
    <div className={'relative overflow-hidden bg-slate-900 ' + className}>
      <canvas ref={gl} className="block h-full w-full" aria-hidden="true" />
      <canvas ref={ov} className="pointer-events-none absolute inset-0 hidden h-full w-full" aria-hidden="true" />
    </div>
  );
}
