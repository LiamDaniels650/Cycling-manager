// Bilan de réalisme : lance le banc de calibrage (tests/calibrate.js) sur de nombreuses saisons, compare chaque mesure
// à sa fourchette réelle (sources : docs/SOURCES.md) et écrit un bilan lisible : docs/REALISME.md.
// Pour chaque mesure : la valeur du jeu, la fourchette réelle, le verdict et sa solidité (à combien d'erreurs types
// du bord elle se trouve : sous 2, le verdict peut changer avec d'autres saisons).
// Usage : node tools/realism.js [--seasons 30] [--seed 200]     (ou --json fichier : un résumé déjà calculé)
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf('--' + k);
  return i >= 0 ? args[i + 1] : d;
};
const NS = +opt('seasons', 30),
  SEED = +opt('seed', 200);
let res;
if (opt('json')) res = JSON.parse(fs.readFileSync(opt('json'), 'utf8'));
else {
  const t0 = Date.now();
  const r = spawnSync('node', [path.join(ROOT, 'tests/calibrate.js'), String(NS), String(SEED)], {
    env: { ...process.env, CAL_JSON: '1' },
    maxBuffer: 1 << 28,
    encoding: 'utf8',
  });
  if (r.status !== 0) throw new Error(r.stderr.slice(-500));
  res = JSON.parse(r.stdout.trim().split('\n').pop());
  res.sec = Math.round((Date.now() - t0) / 1000);
}
// familles et libellés (unités : km/h, secondes, minutes, taux)
const FAM = [
  [
    'Vitesses',
    {
      v_plat: 'vitesse moyenne du vainqueur, étape de plaine (km/h)',
      v_vallonne: '… étape vallonnée',
      v_punch: '… arrivée en côte',
      v_sommet: '… arrivée au sommet',
      v_montagne: '… étape de montagne',
      v_paves: '… pavés',
      v_clm: '… contre-la-montre individuel',
      v_clmeq: '… contre-la-montre par équipes',
      GT_vitesse: 'vitesse moyenne du vainqueur d’un grand tour',
    },
  ],
  [
    'Échappées',
    {
      echap_plat: 'part des étapes de plaine gagnées par l’échappée',
      echap_vallonne: '… étapes vallonnées',
      echap_punch: '… arrivées en côte',
      echap_sommet: '… arrivées au sommet',
      echap_montagne: '… étapes de montagne',
      taille_echap_plat: 'taille de l’échappée en plaine (coureurs)',
      taille_echap_montagne_GT: 'taille de l’échappée en montagne, grand tour',
      ecart_max_echap_plat_min: 'avance maximale de l’échappée en plaine (min)',
      reprise_echap_plat_km: 'reprise de l’échappée en plaine (km de l’arrivée)',
    },
  ],
  [
    'Écarts à l’arrivée et au général',
    {
      '10e_plat_et': 'écart du 10e, étape de plaine (s)',
      '10e_sommet_et': '… arrivée au sommet (s)',
      '10e_montagne_et': '… étape de montagne (s)',
      gc2_GT: 'écart du 2e au général d’un grand tour (min)',
      gc3_GT: '… du 3e (min)',
      gc10_GT: '… du 10e (min)',
      gc2_1sem: 'écart du 2e au général d’une course d’une semaine (min)',
      gc3_1sem: '… du 3e (min)',
      gc10_1sem: '… du 10e (min)',
    },
  ],
  [
    'Vie d’un grand tour',
    {
      GT_finishers_pct: 'part des partants à l’arrivée (%)',
      GT_abandons_etape: 'abandons par étape',
      GT_porteurs_maillot: 'porteurs différents du maillot de leader',
      GT_equipes_etapes: 'équipes qui gagnent au moins une étape',
      GT_fringales: 'fringales dans le peloton',
      hors_delais: 'coureurs hors délais par étape',
      kom_vainqueur_top10_gc: 'meilleur grimpeur dans le top 10 du général (part)',
      watts_vainqueur_col: 'puissance du vainqueur dans un col (W/kg)',
    },
  ],
  [
    'Classiques et sprints',
    {
      solo_flandres_1j: 'classiques flandriennes gagnées en solitaire (part)',
      solo_ardennes_1j: 'classiques ardennaises gagnées en solitaire',
      solo_paves_1j: 'classiques pavées gagnées en solitaire',
      favori_flandres_1j: 'flandriennes gagnées par un des 10 favoris',
      favori_paves_1j: 'pavées gagnées par un des 10 favoris',
      favori_ardennes_1j: 'ardennaises gagnées par un des 10 favoris',
      sprint_meilleur: 'sprints massifs gagnés par le meilleur sprinteur présent',
    },
  ],
  [
    'Saisons',
    {
      jours_course_p90: 'jours de course (90e centile des coureurs)',
      jours_course_max: 'jours de course du plus chargé',
      saison_victoires_n1: 'victoires du meilleur coureur de la saison',
    },
  ],
];
const M = res.measures;
const rows = [];
let nIn = 0,
  nAll = 0,
  nFrag = 0,
  center = 0;
const fv = v => (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2));
const seen = new Set();
const lineOf = (k, label) => {
  const v = M[k];
  if (!v || !v.real) return null;
  seen.add(k);
  const [a, b] = v.real;
  const inR = v.m >= a && v.m <= b;
  // (solidité : distance au bord le plus proche en erreurs types ; une borne basse à 0 ne peut pas être franchie)
  const d = Math.min(a <= 0 ? Infinity : v.m - a, b - v.m);
  const z = v.se > 0 ? d / v.se : Infinity;
  const pos = (v.m - a) / (b - a); // 0 : bord bas, 1 : bord haut
  nAll++;
  if (inR) nIn++;
  if (inR && z < 2) nFrag++;
  center += inR ? 1 - Math.abs(pos - 0.5) * 2 : 0;
  const bar = '▁▂▃▄▅▆▇'
    .split('')
    .map((c, i) => (Math.round(Math.max(0, Math.min(1, pos)) * 6) === i ? '●' : '·'))
    .join('');
  const verdict = !inR ? '✖ hors du réel' : z < 2 ? '✔ dans le réel, près du bord' : '✔ dans le réel';
  return `| ${label} | **${fv(v.m)}** | ${a} – ${b} | \`${inR ? bar : pos < 0 ? '◀' + bar.slice(1) : bar.slice(0, -1) + '▶'}\` | ${verdict} |`;
};
const body = [];
for (const [fam, ks] of FAM) {
  body.push('', `## ${fam}`, '', '| Mesure | Jeu | Réel | Position | Verdict |', '|---|---|---|---|---|');
  for (const [k, l] of Object.entries(ks)) {
    const r = lineOf(k, l);
    if (r) body.push(r);
  }
}
// mesures du banc pas encore classées dans une famille
const rest = Object.keys(M).filter(k => M[k].real && !seen.has(k));
if (rest.length) {
  body.push('', '## Autres', '', '| Mesure | Jeu | Réel | Position | Verdict |', '|---|---|---|---|---|');
  for (const k of rest) body.push(lineOf(k, k));
}
// profils des vainqueurs (pas de fourchette réelle : pour information)
const A = res.archs || {};
const arch = Object.keys(A)
  .sort()
  .map(k => {
    const n = Object.values(A[k]).reduce((x, y) => x + y, 0);
    return `| ${k} | ${n} | ${Object.entries(A[k])
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([a, c]) => `${a} ${Math.round((c / n) * 100)} %`)
      .join(', ')} |`;
  });
const md = [
  '# Bilan de réalisme du moteur',
  '',
  'Fichier généré par `node tools/realism.js` (ne pas modifier à la main). Chaque mesure du banc de calibrage',
  `(\`tests/calibrate.js\`, ${opt('json') ? 'plusieurs' : NS} saisons simulées, toutes les équipes à l'ordinateur) est comparée à une fourchette`,
  'tirée du cyclisme professionnel réel (sources : `docs/SOURCES.md`). « Près du bord » : à moins de deux erreurs types',
  'de la limite, le verdict pourrait changer avec d’autres saisons.',
  '',
  `**${nIn} mesures sur ${nAll} dans le réel**${nFrag ? ` (dont ${nFrag} près du bord)` : ''} · centrage moyen ${Math.round(
    (center / Math.max(1, nAll)) * 100
  )} % (100 % : toutes au centre de leur fourchette).`,
  '',
  'Position : la fourchette réelle de gauche à droite, ● la valeur du jeu (◀ ▶ : en dehors).',
  ...body,
  '',
  '## Profils des vainqueurs (pour information)',
  '',
  '| Type de course | Victoires | Profils les plus fréquents |',
  '|---|---|---|',
  ...arch,
  '',
];
fs.writeFileSync(path.join(ROOT, 'docs/REALISME.md'), md.join('\n'));
console.log(`${nIn}/${nAll} mesures dans le réel (${nFrag} près du bord) → docs/REALISME.md`);
