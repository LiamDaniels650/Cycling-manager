// Carte des dépendances du moteur (src/engine) : déclarations de chaque fichier, qui utilise quoi, cycles entre
// fichiers, code mort (déclaré, jamais utilisé nulle part dans le dépôt), fuites de couche (le moteur ne doit pas
// toucher à l'interface ni à la page) et variables partagées modifiées depuis plusieurs fichiers (ce qui empêche
// de passer tel quel à des modules ES : un module ne peut pas réaffecter la variable d'un autre).
// Usage : node tools/deps.js [--detail fichier] [--dead] [--check]
//   --check : code de sortie 1 si une fuite de couche apparaît ou si le code mort dépasse le niveau enregistré
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'src/engine');
// (fichiers du moteur classique, puis modules : src/engine/modules, tools/bundle_modules.mjs)
const files = [
  ...fs
    .readdirSync(DIR)
    .filter(f => f.endsWith('.js'))
    .sort(),
  ...(fs.existsSync(path.join(DIR, 'modules'))
    ? fs
        .readdirSync(path.join(DIR, 'modules'))
        .filter(f => f.endsWith('.js'))
        .sort()
        .map(f => 'modules/' + f)
    : []),
];
// texte sans commentaires (les chaînes sont gardées : un nom cité dans un texte compte comme une utilisation, ce qui
// est prudent pour le code mort)
const strip = src => src.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"\\])\/\/[^\n]*/g, '$1');
const decl = new Map(); // nom → fichier
const declsOf = {};
const lets = new Set(); // variables (let/var) de premier niveau : susceptibles d'être réaffectées
const code = {};
for (const f of files) {
  const src = fs.readFileSync(path.join(DIR, f), 'utf8');
  code[f] = strip(src);
  declsOf[f] = [];
  for (const m of src.matchAll(
    /^(?:export\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)|^(?:export\s+)?(const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm
  )) {
    const name = m[1] || m[3];
    decl.set(name, f);
    declsOf[f].push(name);
    if (m[2] === 'let' || m[2] === 'var') lets.add(name);
  }
}
const names = [...decl.keys()];
const re = new RegExp(
  '(?<![\\w$])(?<![^.]\\.)(' + names.sort((a, b) => b.length - a.length).join('|') + ')(?![\\w$])',
  'g'
);
// dépendances entre fichiers du moteur, et affectations des variables partagées
const deps = {};
const assigns = new Map(); // variable → fichiers qui l'affectent
for (const f of files) {
  deps[f] = new Map();
  for (const m of code[f].matchAll(re)) {
    const g = decl.get(m[1]);
    if (g && g !== f) deps[f].set(g, (deps[f].get(g) || 0) + 1);
  }
  for (const v of lets)
    if (new RegExp(`(?<![\\w$])(?<![^.]\\.)${v.replace(/\$/g, '\\$')}\\s*(?:[-+*/]?=(?!=)|\\+\\+|--)`).test(code[f]))
      (assigns.get(v) || assigns.set(v, new Set()).get(v)).add(f);
}
// cycles : composantes fortement connexes (Tarjan)
const sccs = [];
{
  let idx = 0;
  const st = [],
    on = new Set(),
    I = new Map(),
    low = new Map();
  const visit = v => {
    I.set(v, idx);
    low.set(v, idx++);
    st.push(v);
    on.add(v);
    for (const w of deps[v].keys()) {
      if (!I.has(w)) {
        visit(w);
        low.set(v, Math.min(low.get(v), low.get(w)));
      } else if (on.has(w)) low.set(v, Math.min(low.get(v), I.get(w)));
    }
    if (low.get(v) === I.get(v)) {
      const c = [];
      let w;
      do {
        w = st.pop();
        on.delete(w);
        c.push(w);
      } while (w !== v);
      if (c.length > 1) sccs.push(c.sort());
    }
  };
  for (const f of files) if (!I.has(f)) visit(f);
}
// code mort : déclaré dans le moteur, jamais cité ailleurs (moteur, interface, React, tests, outils)
const others = [];
const walk = d => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) {
      if (!['node_modules', 'out', 'fixtures', 'baseline', 'visual'].includes(e.name)) walk(p);
    } else if (/\.(js|jsx|mjs|py)$/.test(e.name) && !p.startsWith(DIR + path.sep)) others.push(p);
  }
};
for (const d of ['src', 'tests', 'tools']) walk(path.join(ROOT, d));
const ext = others.map(p => fs.readFileSync(p, 'utf8')).join('\n');
const dead = names.filter(n => {
  const f = decl.get(n);
  let uses = 0;
  for (const g of files) {
    const n2 = (code[g].match(new RegExp(`(?<![\\w$])(?<![^.]\\.)${n.replace(/\$/g, '\\$')}(?![\\w$])`, 'g')) || [])
      .length;
    uses += g === f ? n2 - 1 : n2; // (sa propre déclaration ne compte pas)
  }
  if (uses > 0) return false;
  return !new RegExp(`(?<![\\w$])${n.replace(/\$/g, '\\$')}(?![\\w$])`).test(ext);
});
// fuites de couche : le moteur ne touche ni à l'interface (UI, render…), ni à la page (window, document…)
const LEAK = /(?<![\w$])(?<![^.]\.)(window|document|localStorage|indexedDB|navigator|UI|render|renderLive)(?![\w$])/g;
const leaks = {};
for (const f of files) {
  const hits = [...new Set([...code[f].matchAll(LEAK)].map(m => m[1]))];
  if (hits.length) leaks[f] = hits;
}
const shared = [...assigns.entries()].filter(
  ([, fs2]) => fs2.size > 1 || ![...fs2].includes(decl.get(fs2.values().next().value))
);
const multi = [...assigns.entries()].filter(([v, fs2]) => [...fs2].some(f => f !== decl.get(v)));

const args = process.argv.slice(2);
if (args[0] === '--detail') {
  const f = files.find(x => x.includes(args[1]));
  console.log(`${f} : ${declsOf[f].length} déclarations`);
  console.log(
    'utilise :',
    [...deps[f].entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([g, n]) => `${g} (${n})`)
      .join(', ')
  );
  console.log('utilisé par :', files.filter(g => deps[g].has(f)).join(', '));
  process.exit(0);
}
const nDeps = files.reduce((a, f) => a + deps[f].size, 0);
console.log(
  `Moteur : ${files.length} fichiers, ${names.length} déclarations de premier niveau, ${nDeps} liens entre fichiers`
);
console.log(
  `Cycles : ${sccs.length} groupe(s) de fichiers interdépendants${sccs.length ? ` ; le plus grand : ${Math.max(...sccs.map(c => c.length))} fichiers` : ''}`
);
console.log(
  `Variables partagées réaffectées hors de leur fichier : ${multi.map(([v, s]) => `${v} (${s.size})`).join(', ') || 'aucune'}`
);
console.log(
  `Fuites de couche : ${
    Object.keys(leaks).length
      ? Object.entries(leaks)
          .map(([f, h]) => `${f} → ${h.join(', ')}`)
          .join(' ; ')
      : 'aucune'
  }`
);
console.log(
  `Code mort : ${dead.length} déclaration(s)${args.includes('--dead') ? ' : ' + dead.map(n => `${n} (${decl.get(n)})`).join(', ') : ''}`
);
if (args.includes('--check')) {
  const B = path.join(ROOT, 'tests/baseline/deps.json');
  const base = fs.existsSync(B) ? JSON.parse(fs.readFileSync(B, 'utf8')) : { dead: Infinity, leaks: [] };
  let bad = 0;
  for (const f of Object.keys(leaks))
    if (!base.leaks.includes(f)) {
      console.log(`✖ nouvelle fuite de couche : ${f} → ${leaks[f].join(', ')}`);
      bad++;
    }
  if (dead.length > base.dead) {
    console.log(`✖ code mort en hausse : ${dead.length} (référence ${base.dead})`);
    bad++;
  }
  if (args.includes('--update')) {
    fs.writeFileSync(B, JSON.stringify({ dead: dead.length, leaks: Object.keys(leaks).sort() }, null, 1) + '\n');
    console.log('Référence mise à jour.');
  } else console.log(bad ? `${bad} problème(s)` : '✔ dépendances : pas de nouvelle fuite, pas de code mort en plus');
  process.exit(bad && !args.includes('--update') ? 1 : 0);
}
