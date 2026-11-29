// Calibrage automatique du moteur : cherche des réglages (objet R de src/engine/00-params.js) qui mettent toutes les
// mesures du banc (tests/calibrate.js) dans leurs fourchettes réelles, et le plus près possible de leur centre.
//
// Usage :
//   node tools/autocalib.js --sens [--seasons 8] [--params a,b,c]
//       sensibilité : chaque réglage est poussé de ±15 % ; on note quelles mesures bougent, et de combien (en largeurs
//       de fourchette réelle). Résultat : docs/SENSIBILITE.md (quel levier pour quelle mesure).
//   node tools/autocalib.js --tune [--seasons 8] [--iters 3] [--params a,b,c]
//       recherche coordonnée par coordonnée : chaque réglage est essayé un cran plus haut et plus bas ; on garde ce
//       qui fait baisser la perte (mesures hors du réel, puis éloignement du centre), puis le cran est divisé par deux.
//       Les mêmes saisons (mêmes graines) servent à toutes les évaluations : les écarts viennent des réglages, pas du
//       hasard. Résultat : tests/out/autocalib.json (meilleurs réglages, perte, mesures) ; rien n'est modifié.
//   node tools/autocalib.js --apply tests/out/autocalib.json
//       écrit les réglages retenus dans src/engine/00-params.js (à vérifier ensuite par ./dev.sh calib 60).
// Coût : une évaluation de 8 saisons ≈ 2,5 min sur 4 cœurs. --sens sur 15 réglages ≈ 75 min ; --tune ≈ 2 à 3 h.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf('--' + k);
  return i >= 0 ? args[i + 1] : d;
};
const NSEAS = +opt('seasons', 8),
  SEED = +opt('seed', 400),
  ITERS = +opt('iters', 3);
// Réglages de course qui pèsent sur les mesures du banc (tactique de poursuite, échappées, sprints, classiques)
const DEFAULT = [
  'sprintNoise',
  'breakTry',
  'flatChaseK',
  'favChaseK',
  'punchChaseK',
  'hillyChaseK',
  'hillyFavK',
  'hillyControlK',
  'mtnChaseK',
  'summitChaseK',
  'classicMarking',
  'classicChaseMax',
  'leaderFollow',
  'climbFinK',
  'foodDrain',
];
const PARAMS = opt('params', DEFAULT.join(',')).split(',');
// (bornes des réglages qui sont des probabilités ou des pourcentages ; entiers arrondis)
const BOUND = { leaderFollow: [0, 1], classicMarking: [0, 100], hunterShare: [0, 100] };
const INT = new Set(['classicChaseMax', 'classicMarking', 'hunterShare', 'hunterMon', 'cobbleBlowN', 'rivalGap']);

// valeurs actuelles des réglages, lues dans le moteur assemblé
function current() {
  const src = fs.readFileSync(path.join(ROOT, 'dist/engine.js'), 'utf8');
  const ctx = {};
  require('vm').runInNewContext(src.replace("'use strict';", '') + '\n;this.__R = R;', ctx);
  return ctx.__R;
}
// une évaluation : le banc sur NSEAS saisons, réglages remplacés, résumé JSON
const cache = new Map();
function evaluate(over) {
  const key = JSON.stringify(over);
  if (cache.has(key)) return cache.get(key);
  const t0 = Date.now();
  const r = spawnSync('node', [path.join(ROOT, 'tests/calibrate.js'), String(NSEAS), String(SEED)], {
    env: { ...process.env, CAL_PARAMS: key, CAL_JSON: '1' },
    maxBuffer: 1 << 28,
    encoding: 'utf8',
  });
  if (r.status !== 0) throw new Error('banc en échec : ' + (r.stderr || '').slice(-400));
  const line = r.stdout.trim().split('\n').pop();
  const res = JSON.parse(line);
  res.sec = Math.round((Date.now() - t0) / 1000);
  cache.set(key, res);
  return res;
}
// perte : mesures hors du réel (lourd), puis éloignement du centre de la fourchette (léger), en largeurs de fourchette
function loss(res) {
  let L = 0,
    out = 0;
  for (const [k, v] of Object.entries(res.measures)) {
    if (!v.real) continue;
    const [a, b] = v.real,
      w = Math.max(1e-9, b - a);
    const x = v.m,
      mid = (a + b) / 2;
    const o = x < a ? (a - x) / w : x > b ? (x - b) / w : 0;
    if (o > 0) out++;
    L += 5 * o + 0.5 * ((x - mid) / w) ** 2;
  }
  return { L, out };
}
const fmt = v => (Math.abs(v) >= 10 ? v.toFixed(0) : Math.abs(v) >= 1 ? v.toFixed(2) : v.toFixed(3));
function bump(name, v, f) {
  let x = v * f;
  if (BOUND[name]) x = Math.min(BOUND[name][1], Math.max(BOUND[name][0], x));
  if (INT.has(name)) x = Math.round(x) === Math.round(v) ? Math.round(v) + (f > 1 ? 1 : -1) : Math.round(x);
  return x;
}

if (args.includes('--sens')) {
  const R0 = current();
  console.log(`Sensibilité : ${PARAMS.length} réglages, ${NSEAS} saisons par évaluation (graine ${SEED})`);
  const base = evaluate({});
  console.log(`référence : ${base.sec} s, perte ${loss(base).L.toFixed(2)}, hors du réel ${loss(base).out}`);
  const rows = [];
  for (const p of PARAMS) {
    if (!(p in R0) || typeof R0[p] !== 'number') {
      console.log(`  (${p} : réglage absent ou non numérique, ignoré)`);
      continue;
    }
    const hi = bump(p, R0[p], 1.15),
      lo = bump(p, R0[p], 0.85);
    const rh = evaluate({ [p]: hi }),
      rl = evaluate({ [p]: lo });
    const eff = [];
    for (const [k, v] of Object.entries(base.measures)) {
      if (!v.real) continue;
      const w = v.real[1] - v.real[0];
      const d = (rh.measures[k].m - rl.measures[k].m) / w; // (en largeurs de fourchette, pour ±15 %)
      // (on ne garde que ce qui dépasse nettement le bruit : 2 erreurs types de la différence)
      const noise = (2 * Math.hypot(rh.measures[k].se, rl.measures[k].se)) / w;
      if (Math.abs(d) > Math.max(0.15, noise)) eff.push([k, d]);
    }
    eff.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
    rows.push({ p, v: R0[p], lo, hi, eff });
    console.log(
      `  ${p} (${fmt(R0[p])}) : ${eff.map(([k, d]) => `${k} ${d > 0 ? '+' : ''}${d.toFixed(2)}`).join(', ') || 'aucun effet net'}`
    );
  }
  const md = [
    '# Sensibilité du moteur',
    '',
    'Fichier généré par `node tools/autocalib.js --sens` (ne pas modifier à la main). Chaque réglage est poussé de',
    `−15 % puis +15 % sur ${NSEAS} saisons (mêmes graines) ; l'effet est la variation de la mesure, en largeurs de sa`,
    "fourchette réelle (1 = toute la fourchette). Seuls les effets nettement au-dessus du bruit sont notés. C'est la carte",
    'des leviers : quel réglage bouger pour ramener une mesure dans le réel.',
    '',
    '| Réglage | Valeur | Essais | Effets (mesure : variation) |',
    '|---|---|---|---|',
    ...rows.map(
      r =>
        `| \`R.${r.p}\` | ${fmt(r.v)} | ${fmt(r.lo)} / ${fmt(r.hi)} | ${r.eff.map(([k, d]) => `${k} : ${d > 0 ? '+' : ''}${d.toFixed(2)}`).join(' · ') || '—'} |`
    ),
    '',
  ];
  fs.writeFileSync(path.join(ROOT, 'docs/SENSIBILITE.md'), md.join('\n'));
  console.log('→ docs/SENSIBILITE.md');
} else if (args.includes('--tune')) {
  const R0 = current();
  const cur = {};
  let best = evaluate({}),
    bl = loss(best);
  console.log(`Calibrage automatique : ${PARAMS.length} réglages, ${NSEAS} saisons, ${ITERS} passes`);
  console.log(`départ : perte ${bl.L.toFixed(2)}, hors du réel ${bl.out} (${best.sec} s par évaluation)`);
  let step = 0.2;
  for (let it = 0; it < ITERS; it++) {
    let moved = false;
    for (const p of PARAMS) {
      if (!(p in R0) || typeof R0[p] !== 'number') continue;
      const v = p in cur ? cur[p] : R0[p];
      for (const f of [1 + step, 1 - step]) {
        const nv = bump(p, v, f);
        if (nv === v) continue;
        const res = evaluate({ ...cur, [p]: nv });
        const l = loss(res);
        // (on ne garde un pas que s'il améliore nettement : moins de mesures hors du réel, ou 3 % de perte en moins)
        if (l.out < bl.out || (l.out === bl.out && l.L < bl.L * 0.97)) {
          cur[p] = nv;
          best = res;
          bl = l;
          moved = true;
          console.log(
            `  passe ${it + 1} : ${p} ${fmt(v)} → ${fmt(nv)}  perte ${l.L.toFixed(2)}, hors du réel ${l.out}`
          );
          break;
        }
      }
    }
    step /= 2;
    if (!moved && step < 0.04) break;
  }
  const out = { params: cur, loss: bl, seasons: NSEAS, seed: SEED, measures: best.measures };
  fs.mkdirSync(path.join(ROOT, 'tests/out'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'tests/out/autocalib.json'), JSON.stringify(out, null, 1));
  console.log(`fin : perte ${bl.L.toFixed(2)}, hors du réel ${bl.out} ; réglages proposés :`, JSON.stringify(cur));
  console.log('→ tests/out/autocalib.json (à vérifier par ./dev.sh calib 60 avant de les garder : --apply)');
} else if (args.includes('--apply')) {
  const f = opt('apply');
  const { params } = JSON.parse(fs.readFileSync(f, 'utf8'));
  const P = path.join(ROOT, 'src/engine/00-params.js');
  let src = fs.readFileSync(P, 'utf8');
  for (const [k, v] of Object.entries(params)) {
    const re = new RegExp(`(\\n  ${k}: )([-0-9.e]+)`);
    if (!re.test(src)) throw new Error('réglage introuvable dans 00-params.js : ' + k);
    src = src.replace(re, `$1${+v.toPrecision(4)}`);
    console.log(`R.${k} = ${+v.toPrecision(4)}`);
  }
  fs.writeFileSync(P, src);
  console.log('Réglages écrits. Ensuite : python3 build.py && ./dev.sh calib 60 && ./dev.sh accept');
} else {
  console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(0, 17).join('\n'));
}
