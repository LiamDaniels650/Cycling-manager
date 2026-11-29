// Modules du moteur (src/engine/modules/*.js) : vrais modules ES (exports explicites, fonctions internes privées),
// regroupés par esbuild en un bloc ajouté après le moteur classique (src/engine/*.js). Le bloc expose les exports
// comme des globales : le reste du moteur, la couche d'application, le Web Worker et les tests les utilisent sans
// changement. Un module peut importer un autre module ; pour le reste du moteur (pas encore converti), il utilise
// les globales, résolues à l'appel (jamais au chargement : un module ne doit rien appeler du moteur classique à
// son chargement).
// Usage : node tools/bundle_modules.mjs   (écrit le bloc sur la sortie standard) ; import { bundleModules }.
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const MOD = path.join(ROOT, 'src/engine/modules');
const NM = fs.existsSync(path.join(ROOT, 'node_modules', 'esbuild'))
  ? path.join(ROOT, 'node_modules')
  : process.env.NODE_MODULES || '/opt/npm-tools/node_modules';
const esbuild = createRequire(NM + '/')('esbuild');

export function moduleFiles() {
  return fs.existsSync(MOD)
    ? fs
        .readdirSync(MOD)
        .filter(f => f.endsWith('.js'))
        .sort()
    : [];
}
export function bundleModules() {
  const fl = moduleFiles();
  if (!fl.length) return '';
  const entry =
    fl.map((f, i) => `import * as m${i} from './${f}';`).join('\n') +
    `\nObject.assign(globalThis, ${fl.map((_, i) => `m${i}`).join(', ')});\n`;
  const out = esbuild.buildSync({
    stdin: { contents: entry, resolveDir: MOD, sourcefile: 'modules-entree.js', loader: 'js' },
    bundle: true,
    write: false,
    format: 'iife',
    target: 'es2020',
    legalComments: 'none',
    logLevel: 'warning',
  });
  return `\n// ---- modules du moteur (src/engine/modules, tools/bundle_modules.mjs) ----\n${out.outputFiles[0].text}`;
}
// Sources des modules lues comme des scripts (exports et imports retirés) : pour la vérification des types et le
// lint, qui analysent le moteur d'un seul tenant.
export function modulesAsScript() {
  return moduleFiles()
    .map(f =>
      fs
        .readFileSync(path.join(MOD, f), 'utf8')
        .replace(/^import\s[^;]*;\s*$/gm, '')
        .replace(/^export\s+(?=(?:async\s+)?function|const|let|class)/gm, '')
    )
    .join('\n');
}
if (process.argv[1] && process.argv[1].endsWith('bundle_modules.mjs'))
  process.stdout.write(process.argv[2] === '--script' ? modulesAsScript() : bundleModules());
