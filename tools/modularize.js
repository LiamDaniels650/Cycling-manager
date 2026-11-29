// Conversion progressive du moteur classique (src/engine/*.js) en modules ES (src/engine/modules).
// Analyse chaque fichier avec l'analyseur de TypeScript et dit lesquels peuvent devenir des modules sans risque :
//  1. aucun nom qu'il déclare n'est utilisé au chargement (hors du corps d'une fonction) par le moteur classique
//     restant : le bloc des modules est exécuté après lui, ces noms n'existeraient pas encore ;
//  2. il ne déclare aucune variable réaffectée dans un autre fichier (un module ne voit pas ces affectations) ;
//  3. il n'exporte aucune variable (let/var) : le reste du moteur ne verrait que sa valeur au chargement.
// Usage : node tools/modularize.js              liste des fichiers convertibles (dans l'ordre)
//         node tools/modularize.js --apply [n]  convertit les n premiers (tous par défaut) : déplacement dans
//           modules/, export de ce qui sert ailleurs, import de ce qui vient d'autres modules, le reste privé
const fs = require('fs');
const path = require('path');
const ts = require(path.join(__dirname, '../node_modules/typescript'));
const ROOT = path.join(__dirname, '..');
const ENG = path.join(ROOT, 'src/engine');
const MOD = path.join(ENG, 'modules');

const classic = fs
  .readdirSync(ENG)
  .filter(f => f.endsWith('.js'))
  .sort()
  .map(f => path.join(ENG, f));
const mods = fs.existsSync(MOD)
  ? fs
      .readdirSync(MOD)
      .filter(f => f.endsWith('.js'))
      .sort()
      .map(f => path.join(MOD, f))
  : [];
const all = [...classic, ...mods];
// Analyse d'un fichier : déclarations de premier niveau (et leur nature), identifiants utilisés au chargement,
// identifiants utilisés tout court, variables affectées.
function analyse(file) {
  const src = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.ES2022, true, ts.ScriptKind.JS);
  const decls = new Map(); // nom → 'function' | 'const' | 'let' | 'class'
  const load = new Set(),
    used = new Set(),
    assigned = new Set();
  const isFnBody = n =>
    ts.isFunctionDeclaration(n) ||
    ts.isFunctionExpression(n) ||
    ts.isArrowFunction(n) ||
    ts.isMethodDeclaration(n) ||
    ts.isGetAccessor(n) ||
    ts.isSetAccessor(n);
  const visit = (n, atLoad) => {
    if (ts.isIdentifier(n)) {
      const p = n.parent;
      // (un nom de propriété « a.b » ou « { b: … } » n'est pas une utilisation de b)
      const prop =
        (p && ts.isPropertyAccessExpression(p) && p.name === n) ||
        (p && ts.isPropertyAssignment(p) && p.name === n) ||
        (p && ts.isMethodDeclaration(p) && p.name === n);
      if (!prop) {
        used.add(n.text);
        if (atLoad) load.add(n.text);
      }
    }
    if (
      ts.isBinaryExpression(n) &&
      n.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
      n.operatorToken.kind <= ts.SyntaxKind.LastAssignment &&
      ts.isIdentifier(n.left)
    )
      assigned.add(n.left.text);
    if (
      (ts.isPrefixUnaryExpression(n) || ts.isPostfixUnaryExpression(n)) &&
      ts.isIdentifier(n.operand) &&
      (n.operator === ts.SyntaxKind.PlusPlusToken || n.operator === ts.SyntaxKind.MinusMinusToken)
    )
      assigned.add(n.operand.text);
    ts.forEachChild(n, c => visit(c, atLoad && !isFnBody(n)));
  };
  for (const st of sf.statements) {
    if (ts.isImportDeclaration(st)) continue; // (les imports existants ne sont pas des utilisations)
    if (ts.isFunctionDeclaration(st) && st.name) decls.set(st.name.text, 'function');
    else if (ts.isClassDeclaration(st) && st.name) decls.set(st.name.text, 'class');
    else if (ts.isVariableStatement(st)) {
      const k = st.declarationList.flags & ts.NodeFlags.Const ? 'const' : 'let';
      for (const d of st.declarationList.declarations) if (ts.isIdentifier(d.name)) decls.set(d.name.text, k);
    }
    visit(st, !ts.isFunctionDeclaration(st));
  }
  return { file, src, sf, decls, load, used, assigned };
}
const A = new Map(all.map(f => [f, analyse(f)]));
const owner = new Map();
for (const [f, a] of A) for (const n of a.decls.keys()) owner.set(n, f);
const isMod = f => f.startsWith(MOD + path.sep);
// fichiers classiques convertibles : itératif (convertir un fichier peut en libérer un autre)
function convertible() {
  const out = [];
  const asMod = new Set(mods);
  let again = true;
  while (again) {
    again = false;
    for (const f of classic) {
      if (asMod.has(f)) continue;
      const a = A.get(f);
      const names = [...a.decls.keys()];
      // 1. personne du moteur classique restant ne l'utilise au chargement
      const loadUsers = classic.filter(g => g !== f && !asMod.has(g) && names.some(n => A.get(g).load.has(n)));
      if (loadUsers.length) continue;
      // 2. aucune de ses variables n'est réaffectée ailleurs ; 3. il n'exporte pas de variable (let)
      const bad = names.some(
        n => a.decls.get(n) === 'let' && all.some(g => g !== f && (A.get(g).assigned.has(n) || A.get(g).used.has(n)))
      );
      if (bad) continue;
      // (un fichier qui utilise au chargement un module pas encore converti avant lui : l'import règle l'ordre)
      asMod.add(f);
      out.push(f);
      again = true;
    }
  }
  return out;
}
const conv = convertible();
const args = process.argv.slice(2);
if (!args.includes('--apply')) {
  console.log(`${conv.length} fichier(s) convertible(s) sur ${classic.length} :`);
  for (const f of conv) console.log('  ' + path.basename(f));
  const rest = classic.filter(f => !conv.includes(f));
  console.log(`restent classiques (${rest.length}) :`);
  for (const f of rest) {
    const a = A.get(f);
    const names = [...a.decls.keys()];
    const users = classic.filter(g => g !== f && !conv.includes(g) && names.some(n => A.get(g).load.has(n)));
    const lets = names.filter(n => a.decls.get(n) === 'let' && all.some(g => g !== f && A.get(g).used.has(n)));
    console.log(
      `  ${path.basename(f)}${users.length ? ' · utilisé au chargement par ' + users.map(g => path.basename(g)).join(', ') : ''}${lets.length ? ' · variables partagées : ' + lets.join(', ') : ''}`
    );
  }
  process.exit(0);
}
// conversion
const n = +(args[args.indexOf('--apply') + 1] || conv.length) || conv.length;
const todo = conv.slice(0, n);
const willBeMod = new Set([...mods, ...todo]);
const modName = f => path.basename(f); // (le numéro est gardé : ordre de lecture du moteur)
const target = f => (isMod(f) ? f : path.join(MOD, modName(f)));
for (const f of todo) if (fs.existsSync(target(f))) throw new Error('module déjà présent : ' + target(f));
// noms utilisés hors de leur fichier (dans tout le dépôt : moteur, interface, React, tests, outils)
const extSrc = [];
const walk = d => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) {
      if (!['node_modules', 'out', 'fixtures', 'baseline', 'visual'].includes(e.name)) walk(p);
    } else if (/\.(js|jsx|mjs|py)$/.test(e.name) && !p.startsWith(ENG + path.sep))
      extSrc.push(fs.readFileSync(p, 'utf8'));
  }
};
for (const d of ['src', 'tests', 'tools']) walk(path.join(ROOT, d));
const ext = extSrc.join('\n');
const usedOutside = (f, nm) =>
  all.some(g => g !== f && A.get(g).used.has(nm)) ||
  new RegExp(`(?<![\\w$])${nm.replace(/\$/g, '\\$')}(?![\\w$])`).test(ext);
for (const f of [...todo, ...mods]) {
  const a = A.get(f);
  let src = a.src;
  if (todo.includes(f)) {
    // export de ce qui sert ailleurs, de premier niveau seulement
    const edits = [];
    for (const st of a.sf.statements) {
      let nm = null;
      if ((ts.isFunctionDeclaration(st) || ts.isClassDeclaration(st)) && st.name) nm = st.name.text;
      else if (
        ts.isVariableStatement(st) &&
        st.declarationList.declarations.length === 1 &&
        ts.isIdentifier(st.declarationList.declarations[0].name)
      )
        nm = st.declarationList.declarations[0].name.text;
      else if (ts.isVariableStatement(st))
        nm = st.declarationList.declarations.map(d => d.name.getText()).find(x => usedOutside(f, x));
      if (nm && usedOutside(f, nm) && !(st.modifiers || []).some(m => m.kind === ts.SyntaxKind.ExportKeyword))
        edits.push(st.getStart(a.sf));
    }
    for (const p of edits.sort((x, y) => y - x)) src = src.slice(0, p) + 'export ' + src.slice(p);
  }
  // imports : seulement ce que le fichier utilise À SON CHARGEMENT et qui vient d'un autre module (ces liens-là
  // ne forment jamais de cycle : l'ancien ordre du moteur les respectait déjà). Ce qui ne sert qu'à l'appel passe
  // par les globales exposées une fois tout chargé (un import créerait des cycles et un ordre d'évaluation faux) ;
  // ces dépendances-là sont listées en tête du module, pour rester lisibles.
  const imp = new Map(),
    late = new Map();
  for (const nm of a.used) {
    const o = owner.get(nm);
    if (o && o !== f && willBeMod.has(o) && !a.decls.has(nm)) {
      const t = './' + path.basename(target(o));
      const M = a.load.has(nm) ? imp : late;
      (M.get(t) || M.set(t, new Set()).get(t)).add(nm);
    }
  }
  src = src.replace(/^import \{[^}]*\} from '\.\/[^']+';\n/gm, ''); // (imports régénérés)
  src = src.replace(/^\/\/ À l'appel, depuis d'autres modules :.*\n(?:\/\/   .*\n)*/m, '');
  const lateTxt = [...late.entries()]
    .sort((x, y) => (x[0] < y[0] ? -1 : 1))
    .map(([t, s]) => `//   ${t.slice(2)} : ${[...s].sort().join(', ')}`)
    .join('\n');
  const head = [
    ...[...imp.entries()]
      .sort((x, y) => (x[0] < y[0] ? -1 : 1))
      .map(([t, s]) => `import { ${[...s].sort().join(', ')} } from '${t}';`),
    ...(lateTxt ? ["// À l'appel, depuis d'autres modules :", lateTxt] : []),
  ].join('\n');
  if (head) {
    // après le commentaire d'en-tête du fichier, s'il y en a un
    const m = src.match(/^(\/\*[\s\S]*?\*\/\n|(?:\/\/[^\n]*\n)+)/);
    src = m ? m[0] + head + '\n' + src.slice(m[0].length) : head + '\n' + src;
  }
  fs.mkdirSync(MOD, { recursive: true });
  fs.writeFileSync(target(f), src);
  if (target(f) !== f) fs.unlinkSync(f);
}
console.log(`${todo.length} fichier(s) converti(s) : ${todo.map(f => path.basename(f)).join(', ')}`);
