// Retransmission en 3D (three.js) : la route de l'étape posée sur son vrai relief (profil du moteur, mètre par mètre),
// le terrain autour (collines, montagnes, forêts, champs), les repères (kilomètres, flamme rouge, sommets, sprint,
// arrivée), le public, et les coureurs de chaque groupe à la place exacte qu'ils ont dans la vue 2D (placement
// commun : layoutGroup). Une caméra « hélicoptère » suit le groupe filmé, avec le même cadrage que la 2D.
// Rien ici ne touche à la simulation ni à son hasard : le décor est tiré d'empreintes de l'étape (dsHash).
// Style « low-poly » : facettes, couleurs unies, pas de textures lourdes ; un seul appel de dessin par type d'objet
// (InstancedMesh), pour tenir 60 images par seconde avec 180 coureurs, téléphones compris.
// Grandes coordonnées : la route d'une étape fait jusqu'à 250 km ; la scène est reconstruite par tronçons de
// quelques kilomètres autour de la caméra, avec une origine locale (sinon la précision des flottants tremble).
import {
  WebGLRenderer,
  Scene,
  PerspectiveCamera,
  Color,
  Fog,
  HemisphereLight,
  DirectionalLight,
  BufferGeometry,
  BufferAttribute,
  Float32BufferAttribute,
  Mesh,
  MeshLambertMaterial,
  MeshPhongMaterial,
  MeshBasicMaterial,
  InstancedMesh,
  InstancedBufferAttribute,
  Object3D,
  Matrix4,
  Vector3,
  Quaternion,
  Euler,
  TorusGeometry,
  BoxGeometry,
  CapsuleGeometry,
  SphereGeometry,
  CylinderGeometry,
  ConeGeometry,
  CircleGeometry,
  IcosahedronGeometry,
  RingGeometry,
  PlaneGeometry,
  CanvasTexture,
  RepeatWrapping,
  LinearFilter,
  BackSide,
  PCFShadowMap,
  ACESFilmicToneMapping,
  LineSegments,
  LineBasicMaterial,
  DoubleSide,
  Group,
  SRGBColorSpace,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  roadOf,
  live,
  fracNow,
  focusGroup,
  layoutBegin,
  layoutGroup,
  replayOf,
  frameCam,
  drawHud,
  drawGroupTags,
  drawLabels,
  drawGauge,
  SKY_EV,
} from './Sky.jsx';

const DS = 5; // pas de la route échantillonnée (m)
const CH_BACK = 1.6,
  CH_FWD = 2.6; // tronçon construit autour de la caméra (km)
const SKY = new Color('#b9d3e6');
const WHITE = new Color('#ffffff');

// ---------- route en 3D : spline passant par les points du tracé 2D et du profil d'altitude ----------
function cr(p0, p1, p2, p3, t) {
  const t2 = t * t,
    t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}
export function road3(sim) {
  if (sim._road3) return sim._road3;
  const R = roadOf(sim),
    P = sim.P,
    n = R.n;
  const altP = k => {
    if (k <= 0) return P.alt[0] || 0;
    if (k >= n) return (P.alt[n - 1] || 0) + (P.g[n - 1] || 0) * STEP * 10;
    return P.alt[k] || 0;
  };
  // (la route continue 500 m après la ligne, tout droit : caméras de l'arrivée, décor après l'arche)
  const N = Math.floor((n * STEP * 1000 + 500) / DS) + 1;
  const hEnd = Math.atan2(R.ys[n] - R.ys[n - 1], R.xs[n] - R.xs[n - 1]);
  const x = new Float64Array(N),
    z = new Float64Array(N),
    y = new Float64Array(N),
    h = new Float32Array(N);
  const cl = k => clamp(k, 0, n);
  for (let k = 0; k < N; k++) {
    const fr = (k * DS) / (STEP * 1000);
    if (fr > n) {
      const e = (fr - n) * STEP * 1000;
      x[k] = R.xs[n] + Math.cos(hEnd) * e;
      z[k] = R.ys[n] + Math.sin(hEnd) * e;
      y[k] = altP(n);
      continue;
    }
    const f = Math.min(n - 1e-6, fr),
      i = Math.floor(f),
      t = f - i;
    x[k] = cr(R.xs[cl(i - 1)], R.xs[i], R.xs[cl(i + 1)], R.xs[cl(i + 2)], t);
    z[k] = cr(R.ys[cl(i - 1)], R.ys[i], R.ys[cl(i + 1)], R.ys[cl(i + 2)], t);
    // (altitude : interpolation douce, sans dépasser les points du profil)
    const a1 = altP(i),
      a2 = altP(i + 1),
      s = t * t * (3 - 2 * t);
    y[k] = a1 + (a2 - a1) * (0.5 * t + 0.5 * s);
  }
  for (let k = 0; k < N; k++) {
    const a = Math.max(0, k - 1),
      b = Math.min(N - 1, k + 1);
    h[k] = Math.atan2(z[b] - z[a], x[b] - x[a]);
  }
  sim._road3 = { x, z, y, h, N };
  return sim._road3;
}
// Point de la route au kilomètre km, décalé de lat mètres sur le côté : x, y, z (monde), cap, pente.
function at3(R3, km, lat = 0) {
  const f = clamp((km * 1000) / DS, 0, R3.N - 1.001),
    i = Math.floor(f),
    t = f - i;
  const x = R3.x[i] + (R3.x[i + 1] - R3.x[i]) * t,
    z = R3.z[i] + (R3.z[i + 1] - R3.z[i]) * t,
    y = R3.y[i] + (R3.y[i + 1] - R3.y[i]) * t;
  let h = R3.h[i];
  const dh = Math.atan2(Math.sin(R3.h[i + 1] - h), Math.cos(R3.h[i + 1] - h));
  h += dh * t;
  const gr = (R3.y[i + 1] - R3.y[i]) / DS;
  return { x: x - Math.sin(h) * lat, y, z: z + Math.cos(h) * lat, h, gr };
}

// ---------- terrain ----------
// bruit de valeur lissé (déterministe, à partir d'une graine d'étape)
function noise2(seed, x, y) {
  const xi = Math.floor(x),
    yi = Math.floor(y),
    xf = x - xi,
    yf = y - yi;
  const r = (a, b) => (((Math.imul(a * 374761393 + b * 668265263 + seed, 1274126177) >>> 0) % 10000) / 10000) * 2 - 1;
  const u = xf * xf * (3 - 2 * xf),
    v = yf * yf * (3 - 2 * yf);
  const a = r(xi, yi),
    b = r(xi + 1, yi),
    c = r(xi, yi + 1),
    d = r(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const sstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
// Relief à côté de la route : d (m, signé) depuis l'axe, au kilomètre km. En montagne, un versant monte d'un côté et
// la vallée tombe de l'autre (le côté change d'un lacet à l'autre) ; ailleurs, des collines douces.
function terrainH(T, km, d) {
  const P = T.sim.P;
  const i = clamp(Math.floor(km / STEP), 0, P.n - 1);
  const g = Math.abs(P.g[i] || 0);
  // (une côte courte hors montagne ne fait pas une vallée alpine : relief modéré)
  const mt = Math.max(T.mount, sstep(3, 8, g) * (T.mount < 0.3 ? 0.3 : 0.8));
  const ad = Math.abs(d);
  // bord de mer (course côtière) : du côté opposé à la caméra, la plage descend vers l'eau au-delà de 50 m
  if (T.coast && Math.sign(d) === -camSide(T, km) && ad > 45) return -0.25 - Math.min(9, (ad - 45) * 0.07);
  const far = sstep(T.wRoad + 2, 70, ad);
  const sideSeed = dsHash(T.key + 'side' + Math.floor(km / 1.5));
  const up = (sideSeed & 1 ? 1 : -1) * Math.sign(d);
  const wall = mt * (up > 0 ? ad * 0.42 : -ad * 0.22) * far;
  const hills =
    (noise2(T.seed, km * 9, d / 70) * (4 + 30 * mt) + noise2(T.seed + 7, km * 30, d / 25) * (1 + 6 * mt)) * far;
  return -0.25 * sstep(T.wRoad, T.wRoad + 3, ad) + wall + hills;
}

// Côté de la route où se tient la caméra (+1 : à gauche du sens de la course) : celui de la vallée en montagne et
// dans les côtes (le versant ne cache pas la route), sinon toujours le même.
function camSide(T, km) {
  const P = T.sim.P;
  const g = Math.abs(P.g[clamp(Math.floor(km / STEP), 0, P.n - 1)] || 0);
  if (T.mount <= 0.15 && g < 3) return 1;
  return dsHash(T.key + 'side' + Math.floor(km / 1.5)) & 1 ? -1 : 1;
}

// ---------- géométries des coureurs (mètres ; x : vers l'avant, y : en haut, z : à gauche) ----------
function seg(a, b, r, geo) {
  // cylindre/capsule de a à b
  const A = new Vector3(...a),
    B = new Vector3(...b);
  const len = A.distanceTo(B);
  const g = geo || new CylinderGeometry(r, r, len, 5, 1);
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), B.clone().sub(A).normalize());
  g.applyMatrix4(new Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), q, new Vector3(1, 1, 1)));
  return g;
}
// Points du coureur, repère du vélo (m) : roues, boîtier de pédalier, selle, cocottes du guidon ; repère du buste
// (assis) : hanche, épaules. Le buste pivote autour de la hanche (assis, en danseuse, recroquevillé en descente).
const HIP = [-0.11, 0.95],
  SHO = [0.29, 1.28],
  BB = [0.02, 0.3],
  HAND = [0.47, 0.95];
function riderGeos(lod = 2) {
  // (finesse : nombre de facettes des roues, des membres et des têtes selon la qualité)
  const F = [0.55, 0.8, 1][lod];
  const nS = k => Math.max(3, Math.round(k * F));
  const wheel = x => {
    const g = new TorusGeometry(0.33, 0.026, 3 + (lod > 0 ? 1 : 0), nS(18));
    g.translate(x, 0.34, 0);
    return g;
  };
  const hub = x => {
    const g = new CylinderGeometry(0.05, 0.05, 0.08, 6);
    g.rotateX(Math.PI / 2);
    g.translate(x, 0.34, 0);
    return g;
  };
  // roues, guidon, selle, tige de selle (gris très foncé)
  const wheels = mergeGeometries([
    wheel(-0.5),
    wheel(0.5),
    hub(-0.5),
    hub(0.5),
    seg([0.42, 0.93, -0.21], [0.42, 0.93, 0.21], 0.018),
    seg([0.42, 0.93, 0.21], [0.5, 0.86, 0.21], 0.016),
    seg([0.42, 0.93, -0.21], [0.5, 0.86, -0.21], 0.016),
    seg([-0.2, 0.93, 0], [0.0, 0.93, 0], 0.035),
    seg([-0.1, 0.8, 0], [-0.1, 0.92, 0], 0.014),
  ]);
  // cadre et fourche (couleur du vélo de l'équipe)
  const frame = mergeGeometries([
    seg([-0.5, 0.34, 0], [0.02, 0.3, 0], 0.022),
    seg([0.02, 0.3, 0], [-0.1, 0.82, 0], 0.028),
    seg([-0.1, 0.8, 0], [0.38, 0.84, 0], 0.026),
    seg([0.02, 0.3, 0], [0.38, 0.8, 0], 0.033),
    seg([0.5, 0.34, 0], [0.38, 0.86, 0], 0.022),
    seg([-0.5, 0.34, 0], [-0.1, 0.8, 0], 0.016),
    seg([0.38, 0.8, 0], [0.42, 0.93, 0], 0.024),
  ]);
  // buste (maillot) de la hanche aux épaules
  const torso = seg([HIP[0] + 0.02, HIP[1] + 0.04, 0], SHO, 0, new CapsuleGeometry(0.15, 0.3, lod ? 3 : 2, nS(8)));
  torso.scale(1, 1, 1);
  const tz = new BufferGeometry().copy(torso);
  tz.scale(1, 1, 0.92);
  // bandes latérales du maillot, d'une autre couleur
  const accent = mergeGeometries(
    [-1, 1].map(z => seg([HIP[0] + 0.03, HIP[1] + 0.06, 0.125 * z], [SHO[0] - 0.03, SHO[1] - 0.02, 0.13 * z], 0.045))
  );
  const shorts = new SphereGeometry(0.16, 8, 6);
  shorts.scale(1.15, 0.85, 1);
  shorts.translate(HIP[0], HIP[1], 0);
  const head = new SphereGeometry(0.1, nS(8), nS(6));
  head.translate(SHO[0] + 0.12, SHO[1] + 0.13, 0);
  const helmet = new SphereGeometry(0.125, nS(9), nS(6), 0, Math.PI * 2, 0, Math.PI * 0.55);
  helmet.scale(1.3, 0.95, 1);
  helmet.translate(SHO[0] + 0.1, SHO[1] + 0.16, 0);
  // segment unitaire (de 0 à 1 sur y), orienté à chaque image : bras, avant-bras, cuisse, jambe
  const limb = (r1, r2) => {
    const g = new CylinderGeometry(r2, r1, 1, nS(6), 1);
    g.translate(0, 0.5, 0);
    return g;
  };
  const shoe = new BoxGeometry(0.2, 0.05, 0.065);
  // lunettes de soleil, sous le casque
  const glasses = new BoxGeometry(0.05, 0.045, 0.21);
  glasses.translate(SHO[0] + 0.21, SHO[1] + 0.14, 0);
  // dossard : au bas du dos, à plat sur le maillot (le texte se lit de derrière)
  const bib = new PlaneGeometry(0.15, 0.1);
  {
    const ax = new Vector3(SHO[0] - HIP[0] - 0.02, SHO[1] - HIP[1] - 0.04, 0).normalize();
    const nrm = new Vector3(-ax.y, ax.x, 0);
    const o = new Vector3(HIP[0] + 0.02, HIP[1] + 0.04, 0).addScaledVector(ax, 0.3).addScaledVector(nrm, 0.153);
    bib.applyMatrix4(new Matrix4().makeBasis(new Vector3(0, 0, 1), ax, nrm).setPosition(o));
  }
  const shadow = new CircleGeometry(0.5, 14);
  shadow.rotateX(-Math.PI / 2);
  shadow.scale(1.9, 1, 0.75);
  const ring = new RingGeometry(0.85, 1.05, 24);
  ring.rotateX(-Math.PI / 2);
  ring.scale(1.4, 1, 1);
  return {
    wheels,
    frame,
    torso: tz,
    accent,
    shorts,
    head,
    helmet,
    arm: limb(0.055, 0.05),
    fore: limb(0.045, 0.038),
    thigh: limb(0.08, 0.06),
    shin: limb(0.055, 0.04),
    shoe,
    glasses,
    bib,
    shadow,
    ring,
  };
}
// Tenue d'une équipe (tirée de son nom : toujours la même) : maillot, empiècement, cuissard, casque, vélo.
const KITS = new Map();
const BIKES = ['#1f2937', '#e5e7eb', '#111827', '#7f1d1d', '#1e3a8a', '#374151', '#f8fafc'];
// Maillots dessinés : une planche de 8 × 4 cases (une par équipe, plus le maillot jaune), motif tiré du nom de
// l'équipe : uni avec bande, cerceaux, rayures, moitiés, écharpe, chevron ; épaules et nom de l'équipe en couleur
// d'accent. Le buste du coureur lit sa case (décalage de texture par instance).
const ATLAS = { cv: null, tex: null, n: 0, tiles: new Map() };
const AT_C = 8,
  AT_R = 4,
  AT_W = 128;
function atlasTile(key, k, label, yel) {
  if (ATLAS.tiles.has(key)) return ATLAS.tiles.get(key);
  if (!ATLAS.cv) {
    ATLAS.cv = document.createElement('canvas');
    ATLAS.cv.width = AT_C * AT_W;
    ATLAS.cv.height = AT_R * AT_W;
  }
  const i = ATLAS.n++ % (AT_C * AT_R);
  const cx = (i % AT_C) * AT_W,
    cy = Math.floor(i / AT_C) * AT_W;
  const c = ATLAS.cv.getContext('2d');
  const M = '#' + k.main.getHexString(),
    A = '#' + k.accent.getHexString();
  const h = dsHash('motif' + key);
  c.save();
  c.beginPath();
  c.rect(cx, cy, AT_W, AT_W);
  c.clip();
  c.fillStyle = M;
  c.fillRect(cx, cy, AT_W, AT_W);
  c.fillStyle = A;
  // (dans la case : x = tour du buste, y = du haut (épaules) vers le bas (hanches))
  const m = yel ? -1 : h % 6;
  if (m === 0) c.fillRect(cx, cy + AT_W * 0.42, AT_W, AT_W * 0.14);
  else if (m === 1) for (let y = 0; y < 5; y++) c.fillRect(cx, cy + AT_W * (0.2 + y * 0.16), AT_W, AT_W * 0.07);
  else if (m === 2) for (let x = 0; x < 8; x++) c.fillRect(cx + x * (AT_W / 8), cy, AT_W / 20, AT_W);
  else if (m === 3) c.fillRect(cx + AT_W / 2, cy, AT_W / 2, AT_W);
  else if (m === 4 || m === 5) {
    c.beginPath();
    if (m === 4) {
      c.moveTo(cx, cy + AT_W * 0.2);
      c.lineTo(cx + AT_W, cy + AT_W * 0.7);
      c.lineTo(cx + AT_W, cy + AT_W * 0.88);
      c.lineTo(cx, cy + AT_W * 0.38);
    } else {
      for (const o of [0, AT_W / 2]) {
        c.moveTo(cx + o, cy + AT_W * 0.3);
        c.lineTo(cx + o + AT_W / 4, cy + AT_W * 0.55);
        c.lineTo(cx + o + AT_W / 2, cy + AT_W * 0.3);
        c.lineTo(cx + o + AT_W / 2, cy + AT_W * 0.42);
        c.lineTo(cx + o + AT_W / 4, cy + AT_W * 0.67);
        c.lineTo(cx + o, cy + AT_W * 0.42);
      }
    }
    c.fill();
  }
  // épaules et col
  c.fillRect(cx, cy, AT_W, AT_W * 0.12);
  // nom de l'équipe, devant et dans le dos (le tour du buste se répète)
  c.fillStyle = m === 3 ? '#f5f7fa' : A;
  c.font = `800 ${AT_W * 0.13}px "Barlow Semi Condensed", sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const u of [0.25, 0.75])
    c.fillText(yel ? 'LEADER' : label.slice(0, 5).toUpperCase(), cx + AT_W * u, cy + AT_W * 0.28);
  c.restore();
  if (ATLAS.tex) ATLAS.tex.needsUpdate = true;
  const t = [(i % AT_C) / AT_C, 1 - (Math.floor(i / AT_C) + 1) / AT_R];
  ATLAS.tiles.set(key, t);
  return t;
}
function atlasTex() {
  if (!ATLAS.cv) atlasTile('?', { main: new Color('#cbd5e1'), accent: new Color('#f5f7fa') }, '', false);
  if (!ATLAS.tex) {
    ATLAS.tex = new CanvasTexture(ATLAS.cv);
    ATLAS.tex.colorSpace = SRGBColorSpace;
    ATLAS.tex.generateMipmaps = false;
    ATLAS.tex.minFilter = LinearFilter;
  }
  return ATLAS.tex;
}
// buste : lit sa case de la planche (attribut aTile par instance)
function jerseyMat() {
  const m = new MeshLambertMaterial({ map: atlasTex() });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aTile;')
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv = clamp(vMapUv, 0.01, 0.99) * vec2(${(1 / AT_C).toFixed(4)}, ${(1 / AT_R).toFixed(4)}) + aTile;\n#endif`
      );
  };
  m.customProgramCacheKey = () => 'maillot';
  return m;
}
// Planche des dossards : 200 numéros (20 × 10 cases), lue par instance comme les maillots (attribut aBib)
const BIB = { cv: null, tex: null };
const BIB_C = 20,
  BIB_R = 10;
function bibTex() {
  if (BIB.tex) return BIB.tex;
  const W = 64,
    H = 40;
  const cv = document.createElement('canvas');
  cv.width = BIB_C * W;
  cv.height = BIB_R * H;
  const c = cv.getContext('2d');
  c.fillStyle = '#f8fafc';
  c.fillRect(0, 0, cv.width, cv.height);
  c.fillStyle = '#111827';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `800 ${H * 0.72}px "Barlow Semi Condensed", sans-serif`;
  for (let i = 0; i < BIB_C * BIB_R; i++) {
    const cx = (i % BIB_C) * W,
      cy = Math.floor(i / BIB_C) * H;
    c.strokeStyle = '#cbd5e1';
    c.strokeRect(cx + 1.5, cy + 1.5, W - 3, H - 3);
    c.fillText(String(i + 1), cx + W / 2, cy + H / 2 + 1);
  }
  BIB.cv = cv;
  BIB.tex = new CanvasTexture(cv);
  BIB.tex.colorSpace = SRGBColorSpace;
  BIB.tex.anisotropy = 4;
  return BIB.tex;
}
function bibMat() {
  const m = new MeshLambertMaterial({ map: bibTex() });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aBib;')
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv = vMapUv * vec2(${(1 / BIB_C).toFixed(4)}, ${(1 / BIB_R).toFixed(4)}) + aBib;\n#endif`
      );
  };
  m.customProgramCacheKey = () => 'dossard';
  return m;
}
// Numéro de dossard : par équipe et ordre de sélection (11 à 19, 21 à 29…), comme sur une course ; ailleurs (film de
// la saison), tiré du numéro du coureur
// (table des numéros gardée hors de la course : la course fait partie de la sauvegarde)
const BIBS = new WeakMap();
function bibNum(sim, x) {
  if (!x || x.id == null || x.id < 0) return 1;
  const rc = sim.rc;
  if (rc && rc.sel) {
    let m = BIBS.get(rc);
    if (!m) {
      m = new Map();
      S.teams.forEach((T, ti) => (rc.sel[T.id] || []).forEach((id, k) => m.set(id, (ti + 1) * 10 + k + 1)));
      BIBS.set(rc, m);
    }
    const b = m.get(x.id);
    if (b) return Math.min(200, b);
  }
  return (x.id % 199) + 1;
}
function kitOf(team, yel) {
  const key = (team && (team.short || team.name)) || '?';
  const kk = key + (yel ? '/j' : '');
  let k = KITS.get(kk);
  if (k) return k;
  const h = dsHash('kit' + key);
  const main = new Color(yel ? '#facc15' : (team && team.color) || '#cbd5e1');
  const hsl = {};
  main.getHSL(hsl);
  const dark = main.clone().offsetHSL(0, 0, -0.28);
  const accent =
    h % 3 === 0
      ? new Color('#f5f7fa')
      : h % 3 === 1
        ? new Color('#15181d')
        : main.clone().offsetHSL(0.08, 0, hsl.l > 0.5 ? -0.25 : 0.25);
  k = {
    main,
    accent: yel ? new Color('#fef3c7') : accent,
    shorts: (h >>> 3) % 2 && !yel ? dark : new Color('#15181d'),
    helmet:
      (h >>> 5) % 3 === 0 ? new Color('#f5f7fa') : yel ? new Color('#facc15') : main.clone().offsetHSL(0, 0, 0.08),
    frame: new Color(BIKES[(h >>> 7) % BIKES.length]),
  };
  k.tile = atlasTile(kk, k, (team && team.short) || '', yel);
  KITS.set(kk, k);
  return k;
}

// ---------- textures de texte (banderoles, panneaux) ----------
function textTex(lines, bg, fg, w = 256, h = 64, deco) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const c = cv.getContext('2d');
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);
  if (deco) deco(c, w, h);
  c.fillStyle = fg;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `700 ${Math.round(h * 0.52)}px "Barlow Semi Condensed", sans-serif`;
  c.fillText(lines, w / 2, h / 2 + 2);
  const t = new CanvasTexture(cv);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Textures de grain : herbe (brins, nuances) et bitume (gravillons), proches du blanc pour ne faire que moduler
// les couleurs du décor (chaque tronçon a les siennes : elles sont libérées avec lui).
const TEX = {
  grass() {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const c = cv.getContext('2d');
    c.fillStyle = '#e8e8e8';
    c.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 1400; i++) {
      const h = dsHash('g' + i);
      const x = h % 128,
        y = (h >>> 7) % 128,
        l = 72 + ((h >>> 14) % 34);
      c.strokeStyle = `hsl(${80 + ((h >>> 20) % 30)},${20 + ((h >>> 3) % 25)}%,${l}%)`;
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + (((h >>> 9) % 5) - 2), y - 2 - ((h >>> 12) % 4));
      c.stroke();
    }
    const t = new CanvasTexture(cv);
    t.wrapS = t.wrapT = RepeatWrapping;
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  },
  asphalt() {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const c = cv.getContext('2d');
    c.fillStyle = '#ededed';
    c.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 2600; i++) {
      const h = dsHash('a' + i);
      const l = 70 + ((h >>> 14) % 40);
      c.fillStyle = `hsl(220,4%,${l}%)`;
      c.fillRect(h % 128, (h >>> 7) % 128, 1 + ((h >>> 21) % 2), 1);
    }
    const t = new CanvasTexture(cv);
    t.wrapS = t.wrapT = RepeatWrapping;
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  },
};
// pavés : pierres irrégulières (plus sombres et luisantes sous la pluie) ; une texture répétée
function cobbleTex(wet) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const c = cv.getContext('2d');
  c.fillStyle = wet ? '#3e3a36' : '#6d655b';
  c.fillRect(0, 0, 128, 128);
  for (let r = 0; r < 8; r++)
    for (let k = 0; k < 6; k++) {
      const h = dsHash('pv' + r + '/' + k);
      const x = k * 22 + (r % 2) * 11 - 4,
        y = r * 16 + 1;
      const l = 48 + (h % 22);
      c.fillStyle = wet ? `hsl(30,6%,${l - 22}%)` : `hsl(32,10%,${l}%)`;
      c.beginPath();
      c.roundRect ? c.roundRect(x, y, 19, 13, 4) : c.rect(x, y, 19, 13);
      c.fill();
    }
  const t = new CanvasTexture(cv);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  return t;
}
// noms peints sur la route : une ligne par mot, peinture blanche un peu passée
function paintTex(words) {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 96 * words.length;
  const c = cv.getContext('2d');
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  words.forEach((w, i) => {
    c.font = `700 ${w.length > 12 ? 54 : 72}px "Barlow Semi Condensed", sans-serif`;
    c.fillStyle = i % 3 === 2 ? 'rgba(250,204,21,0.85)' : 'rgba(245,247,250,0.85)';
    c.fillText(w, 256, i * 96 + 50);
  });
  const t = new CanvasTexture(cv);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
// bâches des barrières : bandes de couleur et « ALLEZ », répétées tous les 8 m
function bannerTex() {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 64;
  const c = cv.getContext('2d');
  const C = ['#1d4ed8', '#f2c94c', '#dc2626', '#16a34a'];
  for (let k = 0; k < 4; k++) {
    c.fillStyle = C[k];
    c.fillRect(k * 128, 0, 128, 64);
    c.fillStyle = k === 1 ? '#111827' : '#f8fafc';
    c.font = '700 34px "Barlow Semi Condensed", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(k % 2 ? 'ALLEZ !' : 'ALLEZ', k * 128 + 64, 34);
  }
  const t = new CanvasTexture(cv);
  t.wrapS = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  return t;
}

// ---------- réalisation ----------
// Plans que le joueur peut imposer (bouton « Plan ») ; « auto » : le réalisateur choisit.
export const SHOTS = [
  ['auto', '🎬 Plan auto'],
  ['helico', '🚁 Hélico'],
  ['moto', '🏍️ Moto'],
  ['cote', '🎥 Bord de route'],
  ['large', '🚁 Plan large'],
  ['peloton', '🏍️ Dans le peloton'],
];
// Le réalisateur : un plan dure 7 à 14 s ; la moto sur une attaque, la caméra fixe au sommet d'un col, la moto
// devant le groupe dans le dernier kilomètre ; sinon une alternance (hélico, bord de route, plan large, moto ;
// hélico et moto dans les montées). Nouveau groupe filmé : nouveau plan.
function pickShot(sim, st, G0, fKm, rep, now, gr) {
  if (st.sprint) return st.sprint.shot;
  if (rep) return 'helico';
  if (UI.shot3 && UI.shot3 !== 'auto') return UI.shot3;
  if (st.shot === 'fixe' && fKm > st.fixKm + 0.025) st.shotUntil = 0;
  const att = G0.attacker && G0.burst > 0;
  if (att && st.shot !== 'moto') st.shotUntil = 0;
  if (st.shot && now < st.shotUntil && st.shotG === G0) return st.shot;
  const top = (sim.klimbs || []).find(cl => cl.end - fKm > 0.04 && cl.end - fKm < 0.4);
  const top2 = (sim.klimbs || []).find(cl => cl.end - fKm > 0.45 && cl.end - fKm < 0.9 && ['HC', '1', '2'].includes(cl.cat));
  const toFin = sim.dist - fKm;
  let pick,
    dur = 9000;
  if (att) {
    pick = 'moto';
    dur = 7000;
  } else if (top && st.fixKm !== top.end) {
    pick = 'fixe';
    dur = 15000;
    st.fixKm = top.end;
  } else if (top2 && st.somKm !== top2.end) {
    // (avant la caméra fixe : le plan d'en haut, depuis le sommet, sur les derniers lacets)
    pick = 'sommet';
    dur = 8000;
    st.somKm = top2.end;
  } else if (toFin < 3) {
    // (final : l'hélicoptère pour voir les trains se placer, la moto pour voir les sprinteurs de face)
    pick = st.shot === 'helico' ? 'moto' : 'helico';
    dur = pick === 'moto' ? 7000 : 11000;
  } else {
    // (surtout l'hélicoptère, qui montre tout le groupe ; de temps en temps un plan rapproché, court)
    // (au cœur d'un gros peloton, la moto se glisse parfois entre les coureurs)
    const big = G0.riders && G0.riders.length >= 20;
    const seq =
      Math.abs(gr) >= 0.05
        ? ['helico', 'helico', 'moto']
        : big
          ? ['helico', 'large', 'helico', 'peloton', 'helico', 'cote']
          : ['helico', 'large', 'helico', 'cote'];
    st.shotN = (st.shotN || 0) + 1;
    pick = seq[(st.shotN - 1) % seq.length];
    dur = pick === 'helico' ? 20000 : pick === 'large' ? 10000 : pick === 'peloton' ? 7000 : 6000;
  }
  st.shot = pick;
  st.shotUntil = now + dur;
  st.shotG = G0;
  return pick;
}
// Rejeu du sprint (trace du moteur, 09-stage-finish.js) : chaque coureur dans son couloir, en km ; le temps (st.sprint.k,
// en images de la trace) est donné par le composant qui joue le sprint.
function sprintRep(st, sim) {
  const S0 = st.sprint,
    tr = S0.tr;
  if (!S0.lat) {
    const main = tr.riders.map((r, j) => j).filter(j => !tr.riders[j].lo);
    const st0 = Math.max(
      0,
      tr.frames.findIndex(f => Math.min(...f) <= (tr.from || 450))
    );
    const order = tr.lanes || main.sort((a, b) => tr.frames[st0][a] - tr.frames[st0][b]);
    const laneOf = new Map(order.map((j, q) => [j, q]));
    tr.riders.forEach((r, j) => {
      if (r.lo) laneOf.set(j, laneOf.get(tr.riders.findIndex(y => y.id === r.of)) ?? 0);
    });
    const n = order.length,
      sp = Math.min(1.05, 6.4 / Math.max(1, n - 1));
    S0.lat = tr.riders.map((r, j) => ((laneOf.get(j) ?? 0) - (n - 1) / 2) * sp + (r.lo ? 0.35 : 0));
    S0.tr2 = { ...tr, events: (tr.events || []).map(e => ({ t: e.t, txt: (S0.line && S0.line(e)) || e.txt || '' })) };
  }
  const end = tr.frames.length - 1,
    k = clamp(S0.k || 0, 0, end),
    i = Math.floor(k),
    f = k - i;
  const d = tr.riders.map((_, j) => tr.frames[i][j] + (tr.frames[Math.min(end, i + 1)][j] - tr.frames[i][j]) * f);
  const jL = d.indexOf(Math.min(...d));
  const v = i < end ? ((tr.frames[i][jL] - tr.frames[i + 1][jL]) / (tr.dt || 1)) * 3.6 : 0;
  return {
    tr: S0.tr2,
    dm: d, // (mètres jusqu'à la fin du rejeu : la ligne, pour un sprint)
    km: d.map(x => (S0.end || sim.dist) - x / 1000),
    t: k * (tr.dt || 1),
    done: k >= end,
    name: S0.name || 'Sprint',
    kind: S0.kind || 'sprint',
    v,
    lat: S0.lat,
  };
}

// ---------- la vue ----------
// Dégradé rond, blanc au centre et transparent au bord (halo du soleil, brume, fumée, poussière)
function softTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(32, 32, 2, 32, 32, 31);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr;
  x.fillRect(0, 0, 64, 64);
  const tx = new CanvasTexture(c);
  tx.colorSpace = SRGBColorSpace;
  return tx;
}
// Niveaux de qualité : finesse de l'image (pixels, lissage des bords), détail des coureurs, densité du décor,
// cadence. « basse » pour les appareils modestes (30 images/s), « haute » pour un ordinateur.
export const QUAL = {
  basse: {
    name: 'basse',
    shadow: 0,
    grain: false,
    pr: 1,
    aa: false,
    lod: 0,
    ext: 9,
    ts: 4,
    trees: 0.5,
    fans: 0.5,
    flags: false,
    horizon: false,
    fog: 0.75,
    fps: 30,
  },
  moyenne: {
    name: 'moyenne',
    shadow: 1024,
    grain: true,
    pr: 1.5,
    aa: true,
    lod: 1,
    ext: 11,
    ts: 3,
    trees: 0.8,
    fans: 0.8,
    flags: true,
    horizon: true,
    fog: 0.9,
    fps: 60,
  },
  haute: {
    name: 'haute',
    shadow: 2048,
    grain: true,
    pr: 2.5,
    aa: true,
    lod: 2,
    ext: 13,
    ts: 3,
    trees: 1,
    fans: 1,
    flags: true,
    horizon: true,
    fog: 1,
    fps: 60,
  },
};
export function createSky3D(canvas, quality = 'haute') {
  const QL = QUAL[quality] || QUAL.haute;
  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: QL.aa, powerPreference: 'high-performance' });
  } catch (e) {
    return null; // (pas de WebGL : la vue 2D reste)
  }
  if (!renderer.getContext()) return null;
  renderer.outputColorSpace = SRGBColorSpace;
  // (rendu des couleurs façon télévision : contrastes doux, ciel et maillots qui ne « brûlent » pas)
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  // (vraies ombres portées par le soleil, en qualité moyenne et haute)
  if (QL.shadow) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
  }
  const scene = new Scene();
  scene.background = SKY.clone();
  scene.fog = new Fog(SKY.clone(), 260, 1500);
  const camera = new PerspectiveCamera(38, 1, 0.5, 9000);
  const hemi = new HemisphereLight('#e8f1ff', '#4a5a3a', 1.6);
  scene.add(hemi);
  const sun = new DirectionalLight('#fff3dd', 1.9);
  sun.position.set(-0.5, 1, 0.35);
  if (QL.shadow) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(QL.shadow, QL.shadow);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    scene.add(sun.target);
  }
  scene.add(sun);
  // ---- ciel : dôme en dégradé (zénith → horizon, halo autour du soleil), soleil, nuages ----
  const dome = (() => {
    const g = new SphereGeometry(4200, 32, 16);
    g.setAttribute('color', new BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
    const m = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false, depthWrite: false }));
    m.renderOrder = -10;
    m.frustumCulled = false;
    scene.add(m);
    return m;
  })();
  const sunDisc = new Mesh(
    new CircleGeometry(70, 28),
    new MeshBasicMaterial({ color: '#fff6dc', fog: false, depthWrite: false, toneMapped: false })
  );
  // (halo : dégradé doux autour du soleil ; en qualité haute, un voile plus large quand on filme face au soleil)
  const SOFT = softTex();
  const sunHalo = new Mesh(
    new PlaneGeometry(900, 900),
    new MeshBasicMaterial({ map: SOFT, color: '#fff0c8', fog: false, depthWrite: false, transparent: true, opacity: 0.5 })
  );
  const sunGlare = new Mesh(
    new PlaneGeometry(3400, 3400),
    new MeshBasicMaterial({ map: SOFT, color: '#fff3d6', fog: false, depthWrite: false, transparent: true, opacity: 0 })
  );
  sunGlare.visible = QL.name === 'haute';
  sunDisc.renderOrder = sunHalo.renderOrder = sunGlare.renderOrder = -9;
  scene.add(sunGlare, sunHalo, sunDisc);
  // brume de vallée (montagne) : nappes horizontales sous la route, qui ne se voient qu'au-dessus du fond des vallées
  const mist = new Group();
  const mistM = new MeshBasicMaterial({ map: SOFT, color: '#ffffff', depthWrite: false, transparent: true, opacity: 0.3 });
  for (let q = 0; q < 6; q++) {
    const pl = new Mesh(new PlaneGeometry(1, 1), mistM);
    pl.rotation.x = -Math.PI / 2;
    const h = dsHash('brume' + q);
    pl.userData = { a: (q / 6) * Math.PI * 2, r: 250 + (h % 400), s: 700 + ((h >>> 4) % 600), dy: 40 + q * 14 };
    mist.add(pl);
  }
  mist.visible = false;
  mist.renderOrder = 1;
  scene.add(mist);
  const clouds = new Group();
  scene.add(clouds);
  const cloudM = new MeshLambertMaterial({ color: '#ffffff', flatShading: true, fog: false, emissive: '#6b7480' });
  for (let q = 0; q < 16; q++) {
    const parts = [];
    for (let b = 0; b < 5; b++) {
      const h = dsHash('nuage' + q + '/' + b);
      const g = new IcosahedronGeometry(60 + (h % 50), 1);
      g.scale(1.6, 0.55, 1);
      g.translate((b - 2) * 70 + (h % 40), (h >>> 6) % 25, ((h >>> 3) % 60) - 30);
      parts.push(g);
    }
    const cm = new Mesh(mergeGeometries(parts), cloudM);
    const h = dsHash('nuageP' + q);
    cm.userData = { a: (q / 16) * Math.PI * 2 + (h % 100) / 100, r: 1300 + (h % 1400), y: 170 + ((h >>> 5) % 190) };
    clouds.add(cm);
  }
  const SKYC = { zen: new Color(), hor: new Color(), sun: new Color(), key: '' };
  // couleurs du ciel peintes sur le dôme (seulement quand elles changent)
  function paintSky(sunDir, glow) {
    const key = SKYC.zen.getHexString() + SKYC.hor.getHexString() + sunDir.x.toFixed(2) + sunDir.y.toFixed(2) + glow;
    if (key === SKYC.key) return;
    SKYC.key = key;
    const pos = dome.geometry.attributes.position,
      col = dome.geometry.attributes.color;
    const c = new Color(),
      n = new Vector3();
    for (let i = 0; i < pos.count; i++) {
      n.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
      c.copy(SKYC.hor).lerp(SKYC.zen, Math.pow(clamp(n.y, 0, 1), 0.35));
      if (glow) c.lerp(SKYC.sun, glow * Math.pow(Math.max(0, n.dot(sunDir)), 18));
      col.setXYZ(i, c.r, c.g, c.b);
    }
    col.needsUpdate = true;
  }
  // fumée et poussière : bouffées face à la caméra (texture douce), couleur et opacité propres à chacune
  const PUFF_N = 160;
  const puffs = (() => {
    const g = new PlaneGeometry(1, 1);
    const aA = new InstancedBufferAttribute(new Float32Array(PUFF_N), 1);
    g.setAttribute('aA', aA);
    const m = new MeshBasicMaterial({ map: SOFT, transparent: true, depthWrite: false });
    m.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aA;\nvarying float vA;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvA = aA;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vA;')
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a *= vA;');
    };
    m.customProgramCacheKey = () => 'bouffee';
    const im = new InstancedMesh(g, m, PUFF_N);
    im.instanceColor = new InstancedBufferAttribute(new Float32Array(PUFF_N * 3), 3);
    im.frustumCulled = false;
    im.count = 0;
    im.renderOrder = 2;
    scene.add(im);
    return { im, aA, n: 0 };
  })();
  const DUST = new Color('#b9a47e');
  function puff(x, y, z, sz, col, a) {
    if (puffs.n >= PUFF_N || a <= 0.01) return;
    const i = puffs.n++;
    dummy.position.set(x, y, z);
    dummy.quaternion.copy(camera.quaternion);
    dummy.scale.set(sz, sz, sz);
    dummy.updateMatrix();
    puffs.im.setMatrixAt(i, dummy.matrix);
    puffs.im.setColorAt(i, col);
    puffs.aA.array[i] = a;
  }
  // pluie : traits qui tombent autour de la caméra
  const rain = (() => {
    const N = 1400,
      v = new Float32Array(N * 6);
    for (let i = 0; i < N; i++) {
      const x = ((i * 7919) % 1000) / 1000,
        y = ((i * 104729) % 1000) / 1000,
        z = ((i * 1299709) % 1000) / 1000;
      v.set([x, y, z, x - 0.004, y - 0.035, z], i * 6);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(v, 3));
    const m = new LineSegments(g, new LineBasicMaterial({ color: '#d3dbe4', transparent: true, opacity: 0.3 }));
    m.frustumCulled = false;
    m.visible = false;
    scene.add(m);
    return m;
  })();
  // (textures de grain créées une fois par vue et partagées par tous les tronçons : jamais libérées avec eux)
  const TXS = QL.grain ? { grass: TEX.grass(), asphalt: TEX.asphalt() } : { grass: null, asphalt: null };
  for (const t of Object.values(TXS)) if (t) t.userData.shared = true;
  let world = new Group(); // (décor du tronçon, à l'origine locale)
  scene.add(world);
  const geos = riderGeos(QL.lod);
  const mat = c => new MeshLambertMaterial({ color: c });
  const CAP = 260;
  const mk = (g, m, cap = CAP) => {
    const im = new InstancedMesh(g, m, cap);
    im.frustumCulled = false;
    im.count = 0;
    scene.add(im);
    return im;
  };
  const shadowM = new MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.2, depthWrite: false });
  const ringM = new MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.9, depthWrite: false });
  const I = {
    shadow: mk(geos.shadow, shadowM),
    ring: mk(geos.ring, ringM, 60),
    wheels: mk(geos.wheels, mat('#16191f')),
    frame: mk(geos.frame, mat('#ffffff')),
    torso: mk(geos.torso, jerseyMat()),
    accent: mk(geos.accent, mat('#ffffff')),
    shorts: mk(geos.shorts, mat('#ffffff')),
    head: mk(geos.head, mat('#d9a882')),
    helmet: mk(geos.helmet, mat('#ffffff')),
    arm: mk(geos.arm, mat('#ffffff'), CAP * 2),
    fore: mk(geos.fore, mat('#d9a882'), CAP * 2),
    thigh: mk(geos.thigh, mat('#ffffff'), CAP * 2),
    shin: mk(geos.shin, mat('#d9a882'), CAP * 2),
    shoe: mk(geos.shoe, mat('#f1f3f5'), CAP * 2),
    glasses: mk(geos.glasses, mat('#101418')),
    bib: mk(geos.bib, bibMat()),
  };
  I.shadow.renderOrder = 1;
  I.ring.renderOrder = 2;
  const aTile = new InstancedBufferAttribute(new Float32Array(CAP * 2), 2);
  geos.torso.setAttribute('aTile', aTile);
  const aBib = new InstancedBufferAttribute(new Float32Array(CAP * 2), 2);
  geos.bib.setAttribute('aBib', aBib);
  // (dossards : à partir de la qualité moyenne, on ne les distingue pas de loin)
  I.bib.visible = QL.lod >= 1;
  // reflets sur route mouillée : les mêmes coureurs, retournés sous la chaussée (créés à la première pluie)
  const MIRROR = ['wheels', 'frame', 'torso', 'shorts', 'head', 'helmet', 'arm', 'fore', 'thigh', 'shin'];
  let MI = null;
  const mirrors = () => {
    if (MI) return MI;
    MI = {};
    for (const k of MIRROR) {
      const m0 = I[k].material;
      const m = k === 'torso' ? jerseyMat() : m0.clone();
      m.side = DoubleSide;
      const im = new InstancedMesh(I[k].geometry, m, I[k].instanceMatrix.count);
      im.frustumCulled = false;
      im.count = 0;
      if (I[k].instanceColor) im.instanceColor = I[k].instanceColor;
      scene.add(im);
      MI[k] = im;
    }
    return MI;
  };
  // gerbes d'eau derrière la roue arrière
  const spray = (() => {
    const g = new SphereGeometry(0.2, 7, 4);
    g.scale(1.8, 0.55, 0.9);
    const im = new InstancedMesh(
      g,
      new MeshBasicMaterial({ color: '#e6edf3', transparent: true, opacity: 0.3, depthWrite: false }),
      CAP
    );
    im.frustumCulled = false;
    im.count = 0;
    scene.add(im);
    return im;
  })();
  const baseY = new Float32Array(CAP);
  // (avec les vraies ombres, les coureurs les projettent ; sinon une tache sombre sous chaque vélo)
  for (const k of Object.keys(I)) if (k !== 'shadow' && k !== 'ring') I[k].castShadow = !!QL.shadow;
  I.shadow.visible = !QL.shadow;
  for (const k of ['frame', 'torso', 'accent', 'shorts', 'helmet', 'arm', 'thigh', 'ring']) {
    I[k].instanceColor = new InstancedBufferAttribute(new Float32Array(I[k].instanceMatrix.count * 3), 3);
  }
  // état d'affichage de chaque coureur (position du buste, phase du pédalage) : lissé d'une image à l'autre
  const RS = new Map();
  // voitures (carrosserie aux couleurs de l'équipe ; vitres, pneus et vélos de rechange sur le toit) et motos
  const vcol = (g, c2) => {
    const n = g.attributes.position.count,
      a = new Float32Array(n * 3);
    const cc = new Color(c2);
    for (let i = 0; i < n; i++) a.set([cc.r, cc.g, cc.b], i * 3);
    g.setAttribute('color', new BufferAttribute(a, 3));
    return g;
  };
  const bx = (w, h, d, x, y, z) => {
    const g = new BoxGeometry(w, h, d).toNonIndexed();
    g.translate(x, y, z);
    return g;
  };
  const carPaint = mergeGeometries([bx(4.4, 0.72, 1.82, 0, 0.62, 0), bx(2.1, 0.08, 1.58, -0.45, 1.58, 0)]);
  const tire = (x, z) => {
    const g = new CylinderGeometry(0.33, 0.33, 0.24, 10).toNonIndexed();
    g.rotateX(Math.PI / 2);
    g.translate(x, 0.33, z);
    return g;
  };
  const rackBike = z => {
    const w1 = new TorusGeometry(0.3, 0.025, 4, 12).toNonIndexed();
    w1.translate(-0.95, 2.05, z);
    const w2 = new TorusGeometry(0.3, 0.025, 4, 12).toNonIndexed();
    w2.translate(0.05, 2.05, z);
    const fr = bx(1.0, 0.04, 0.04, -0.45, 2.2, z);
    return mergeGeometries([w1, w2, fr]);
  };
  const carDark = mergeGeometries([
    vcol(bx(2.2, 0.56, 1.66, -0.4, 1.26, 0), '#1c2733'),
    vcol(tire(1.4, 0.82), '#111'),
    vcol(tire(1.4, -0.82), '#111'),
    vcol(tire(-1.4, 0.82), '#111'),
    vcol(tire(-1.4, -0.82), '#111'),
    vcol(bx(0.06, 0.4, 1.4, -0.45, 1.8, 0), '#2b2f36'),
    vcol(rackBike(0.45), '#222'),
    vcol(rackBike(0), '#222'),
    vcol(rackBike(-0.45), '#222'),
  ]);
  const motoG = (() => {
    const w = x => {
      const g = new TorusGeometry(0.3, 0.07, 5, 14).toNonIndexed();
      g.translate(x, 0.32, 0);
      return vcol(g, '#141414');
    };
    const pilot = new CapsuleGeometry(0.2, 0.45, 2, 6).toNonIndexed();
    pilot.rotateZ(-0.3);
    pilot.translate(0.05, 1.15, 0);
    const cam = new CapsuleGeometry(0.2, 0.42, 2, 6).toNonIndexed();
    cam.rotateZ(0.25);
    cam.translate(-0.55, 1.25, 0);
    const helm = x => {
      const g = new SphereGeometry(0.15, 7, 5).toNonIndexed();
      g.translate(x, 1.62, 0);
      return vcol(g, '#f5f5f5');
    };
    return mergeGeometries([
      w(0.75),
      w(-0.75),
      vcol(bx(1.6, 0.42, 0.4, 0, 0.62, 0), '#2a2f38'),
      vcol(pilot, '#e8edf2'),
      vcol(cam, '#e8edf2'),
      helm(0.12),
      helm(-0.5),
      vcol(bx(0.42, 0.3, 0.26, -0.3, 1.55, 0.25), '#111'),
    ]);
  })();
  const V = {
    body: mk(carPaint, mat('#ffffff'), 60),
    dark: mk(carDark, new MeshLambertMaterial({ vertexColors: true }), 60),
    moto: mk(motoG, new MeshLambertMaterial({ vertexColors: true, flatShading: true }), 20),
  };
  V.body.instanceColor = new InstancedBufferAttribute(new Float32Array(60 * 3), 3);
  function placeVehicles(sim, ext) {
    const R3 = T.R3,
      P = sim.P;
    let nc = 0,
      nm = 0;
    const at = (im, k, km, lat) => {
      const q = at3(R3, km, lat);
      dummy.position.set(q.x - T.ox, q.y - T.oy + 0.02, q.z - T.oz);
      dummy.rotation.set(0, -q.h, Math.atan(q.gr));
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      im.setMatrixAt(k, dummy.matrix);
    };
    const car = (km, lat, col) => {
      if (nc >= 60 || km < 0.05) return;
      at(V.body, nc, km, lat);
      at(V.dark, nc, km, lat);
      V.body.setColorAt(nc, tmpC.set(col || '#cbd5e1'));
      nc++;
    };
    const moto = (km, lat) => {
      if (nm >= 20 || km > sim.dist - 0.03) return;
      at(V.moto, nm++, km, lat);
    };
    for (const e of ext) {
      const hw = P.narrow && P.narrow[clamp(Math.floor(e.rear / STEP), 0, P.n - 1)] ? 2.4 : 4;
      const side = -(camSide(T, e.rear) || 1) * hw * 0.4;
      // (plus de voitures dans le dernier kilomètre : elles sont déviées avant la ligne)
      const noCars = sim.dist - e.rear < 1.1;
      if (e.n >= 12) {
        // peloton : voiture rouge de la direction de course, puis les voitures des équipes les plus représentées
        const cnt = new Map();
        for (const x of e.xs) cnt.set(x.team, (cnt.get(x.team) || 0) + 1);
        const teams = [...cnt.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 6)
          .map(a => a[0]);
        if (!noCars) {
          car(e.rear - 0.028, side, '#c62828');
          teams.forEach((tm, i) => car(e.rear - 0.042 - i * 0.012, side, tm.color));
        }
        // motos des photographes près de la tête
        moto(e.front + 0.004, -side * 1.9);
      } else {
        // petit groupe : voiture neutre jaune et voiture de l'équipe du premier ; moto de la télévision devant
        if (!noCars) {
          car(e.rear - 0.022, side, '#f2c94c');
          car(e.rear - 0.036, side, e.xs[0] && e.xs[0].team.color);
        }
        if (T.shot !== 'moto') moto(e.front + 0.022, side * 0.6);
      }
    }
    V.body.count = V.dark.count = nc;
    V.moto.count = nm;
    for (const im of [V.body, V.dark, V.moto]) im.instanceMatrix.needsUpdate = true;
    V.body.instanceColor.needsUpdate = true;
  }
  const T = { sim: null, ch: null };
  const tmpC = new Color();
  const dummy = new Object3D();
  dummy.rotation.order = 'YZX';
  const M = new Matrix4(),
    L = new Matrix4(),
    Q = new Quaternion(),
    V1 = new Vector3(),
    V2 = new Vector3(),
    UP = new Vector3(0, 1, 0),
    ONE = new Vector3(1, 1, 1);

  // --- tronçon de décor autour du kilomètre c ---
  // Construit par étapes (générateur) : le tronçon suivant se prépare pendant quelques images, quelques
  // millisecondes à chaque fois, puis remplace l'ancien d'un coup (plus d'à-coup tous les 700 m). Son origine
  // locale (O) n'est adoptée qu'au remplacement.
  function* chunkGen(sim, c) {
    const world = new Group();
    const res = { world, rotors: [], flags: null, fans: null, smokes: null };
    const R3 = T.R3;
    const k0 = Math.max(0, c - CH_BACK),
      k1 = Math.min(sim.dist + 0.4, c + CH_FWD);
    const o = at3(R3, c);
    const O = { x: o.x, y: o.y, z: o.z };
    res.O = O;
    res.ch = { c, k0, k1 };
    const P = sim.P;
    const iAt = km => clamp(Math.floor(km / STEP), 0, P.n - 1);
    const kms = [];
    for (let m = Math.ceil((k0 * 1000) / DS) * DS; m <= k1 * 1000; m += DS) kms.push(m / 1000);
    // largeur de la route (m, demi-largeur) : route normale, route étroite
    const halfW = km => (P.narrow && P.narrow[iAt(km)] ? 2.4 : 4);
    // courbure : le terrain du côté intérieur d'un virage serré est raccourci (sinon il passerait sur la route)
    const curv = kms.map(km => {
      const a = at3(R3, km - 0.01),
        b = at3(R3, km + 0.01);
      return Math.atan2(Math.sin(b.h - a.h), Math.cos(b.h - a.h)) / 20;
    });
    // (point de l'axe calculé une fois par kilomètre utilisé ; le décalage latéral se fait ensuite à la main)
    const base = new Map();
    const pt = (km, lat, dy) => {
      let b = base.get(km);
      if (!b) base.set(km, (b = at3(R3, km)));
      return [b.x - Math.sin(b.h) * lat - O.x, b.y - O.y + dy, b.z + Math.cos(b.h) * lat - O.z];
    };
    // ---- terrain : bandes de part et d'autre de la route ----
    const OFF = [0, 1.5, 3.5, 7, 13, 22, 36, 56, 85, 125, 180, 260, 360].slice(0, QL.ext);
    const tv = [],
      tc = [];
    const col = new Color();
    const grassA = new Color('#5f8f45'),
      grassB = new Color('#7aa257'),
      field = new Color('#b9b067'),
      rock = new Color('#8a8478'),
      snow = new Color('#eef2f5'),
      forest = new Color('#3e6b38');
    const sand = new Color('#d8c89a'),
      straw = new Color('#c9b46a'),
      frost = new Color('#c9d3d8');
    // (portions exposées : plaines ouvertes, sans arbres ; le vent n'y souffle pas forcément)
    const expoAt = km => P.expo && P.expo[iAt(km)];
    const colorAt = (km, d, yAbs, slope) => {
      const nz = noise2(T.seed + 3, km * 14, d / 40);
      col.copy(grassA).lerp(grassB, 0.5 + nz * 0.5);
      // plage (bord de mer), grandes plaines ventées, givre par temps froid
      if (T.coast && Math.sign(d) === -camSide(T, km) && Math.abs(d) > 35) return col.copy(sand);
      if (expoAt(km) && Math.abs(d) > 10) col.lerp(straw, 0.45 + nz * 0.2);
      if (T.wx === 'froid') col.lerp(frost, 0.3);
      if (T.mount < 0.4 && Math.abs(d) > 15 && noise2(T.seed + 9, km * 6, d / 90) > 0.25) col.lerp(field, 0.75);
      if (T.mount > 0.3 && Math.abs(d) > 20 && yAbs < 1900) col.lerp(forest, 0.35);
      if (slope > 0.7 || yAbs > 2000) col.lerp(rock, clamp((yAbs - 1700) / 500, slope > 0.7 ? 0.6 : 0, 1));
      if (yAbs > 2550) col.lerp(snow, clamp((yAbs - 2550) / 250, 0, 0.9));
      return col;
    };
    // (grille calculée une fois : un point tous les 15 m et par distance à la route, de chaque côté)
    const TS = QL.ts;
    for (const side of [-1, 1]) {
      const grid = [];
      for (let a = 0; a < kms.length; a += TS) {
        if (a % (TS * 70) === TS * 69) yield;
        const km = kms[a];
        const w = halfW(km);
        const inner = Math.sign(curv[a]) === side && Math.abs(curv[a]) > 1e-5;
        const lim = inner ? Math.max(8, 0.85 / Math.abs(curv[a])) : 1e9;
        grid.push(
          OFF.map((o, q) => {
            const d = side * Math.min(w + o, lim + o * 0.05);
            const hh = q === 0 ? -0.12 : terrainH(T, km, d);
            return { km, d, hh, p: pt(km, d, hh) };
          })
        );
      }
      yield;
      for (let a = 0; a < grid.length - 1; a++) {
        for (let q = 0; q < OFF.length - 1; q++) {
          const A = grid[a][q],
            B = grid[a][q + 1],
            C = grid[a + 1][q],
            D = grid[a + 1][q + 1];
          // (sens des triangles : face visible vers le haut)
          const tri = side > 0 ? [A.p, B.p, C.p, B.p, D.p, C.p] : [A.p, C.p, B.p, B.p, C.p, D.p];
          const slope = Math.abs(B.hh - A.hh) / Math.max(1, Math.abs(B.d - A.d));
          const cc = colorAt(A.km, (A.d + B.d) / 2, O.y + (A.p[1] + B.p[1]) / 2, slope);
          for (const v of tri) {
            tv.push(v[0], v[1], v[2]);
            tc.push(cc.r, cc.g, cc.b);
          }
        }
      }
    }
    yield;
    const tg = new BufferGeometry();
    tg.setAttribute('position', new Float32BufferAttribute(tv, 3));
    tg.setAttribute('color', new Float32BufferAttribute(tc, 3));
    tg.computeVertexNormals();
    if (QL.grain) {
      // (grain de l'herbe : texture répétée tous les 6 m, multipliée par les couleurs du terrain)
      const pa = tg.attributes.position.array,
        uvA = new Float32Array((pa.length / 3) * 2);
      for (let i = 0, j = 0; i < pa.length; i += 3, j += 2) {
        uvA[j] = ((pa[i] + O.x) / 6) % 1000;
        uvA[j + 1] = ((pa[i + 2] + O.z) / 6) % 1000;
      }
      tg.setAttribute('uv', new BufferAttribute(uvA, 2));
    }
    const terr = new Mesh(tg, new MeshLambertMaterial({ vertexColors: true, flatShading: true, map: TXS.grass }));
    terr.receiveShadow = !!QL.shadow;
    world.add(terr);
    // sol lointain (sous le terrain, jusqu'à l'horizon)
    const ground = new Mesh(
      new PlaneGeometry(8000, 8000),
      new MeshLambertMaterial({ color: T.mount > 0.4 ? '#56784a' : '#6a9150' })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -40 - T.mount * 120;
    world.add(ground);
    if (T.coast) {
      const sea = new Mesh(
        new PlaneGeometry(9000, 9000),
        new MeshLambertMaterial({ color: T.wx === 'pluie' ? '#4d6475' : '#3f7fa6', emissive: '#0d2738' })
      );
      sea.rotation.x = -Math.PI / 2;
      sea.position.y = -3.2;
      world.add(sea);
    }
    // montagnes à l'horizon (étapes de montagne) : couleur déjà mêlée au ciel, hors brouillard
    if (T.mount > 0.25 && QL.horizon) {
      const mg = [];
      // (perspective aérienne : les sommets lointains prennent la couleur de l'horizon ; neige sur les plus hauts,
      // moins haut quand il fait froid, seulement les géants par la canicule)
      const skyC = new Color(T.atm ? T.atm.sky : '#cfe0ec');
      const rock = new Color('#7f97a8').lerp(skyC, 0.45),
        snowC = new Color('#f4f7fa').lerp(skyC, 0.22);
      const snowH = T.wx === 'chaleur' ? 1050 : T.wx === 'froid' ? 560 : 720;
      for (let q = 0; q < 26; q++) {
        const hq = dsHash(T.key + 'mt' + q + Math.floor(c / 4));
        const ang = (q / 26) * Math.PI * 2 + ((hq % 100) / 100) * 0.2;
        const r = 2200 + (hq % 1400);
        const hgt = (400 + ((hq >>> 7) % 900)) * (0.6 + T.mount * 0.6);
        const g = new ConeGeometry(500 + ((hq >>> 3) % 500), hgt, 5 + (hq % 3), 4);
        const pos = g.attributes.position,
          ca = new Float32Array(pos.count * 3);
        for (let i = 0; i < pos.count; i++) {
          const rel = pos.getY(i) / hgt + 0.5;
          const sn = hgt > snowH ? sstep(0.5, 0.75, rel) * clamp((hgt - snowH) / 250, 0.35, 1) : 0;
          tmpC.copy(rock).lerp(snowC, sn);
          ca.set([tmpC.r, tmpC.g, tmpC.b], i * 3);
        }
        g.setAttribute('color', new BufferAttribute(ca, 3));
        g.rotateY((hq % 360) * 0.0174);
        g.translate(Math.cos(ang) * r, hgt / 2 - 120, Math.sin(ang) * r);
        mg.push(g);
      }
      const mm = new Mesh(
        mergeGeometries(mg),
        new MeshLambertMaterial({
          vertexColors: true,
          flatShading: true,
          fog: false,
          emissive: '#3c4b57',
        })
      );
      world.add(mm);
    }
    yield;
    // ---- route : bas-côtés, asphalte (ou pavés), lignes ----
    const ribbon = (lo, hi, dy, colF, from = 0, to = kms.length - 1, step = 1) => {
      const v = [],
        cc = [],
        uvs = [];
      for (let a = from; a < to; a += step) {
        const b = Math.min(to, a + step);
        const ka = kms[a],
          kb = kms[b];
        const ca = colF(ka);
        if (!ca) continue;
        const p1 = pt(ka, lo(ka), dy),
          p2 = pt(ka, hi(ka), dy),
          p3 = pt(kb, lo(kb), dy),
          p4 = pt(kb, hi(kb), dy);
        const U = [
          [lo(ka) / 3, ((ka * 1000) / 3) % 1000],
          [hi(ka) / 3, ((ka * 1000) / 3) % 1000],
          [lo(kb) / 3, ((kb * 1000) / 3) % 1000],
          [hi(kb) / 3, ((kb * 1000) / 3) % 1000],
        ];
        // (pas de couture quand la coordonnée repart à 0 : le segment garde la même origine)
        if (U[2][1] < U[0][1]) U[2][1] = U[3][1] = U[0][1] + ((kb - ka) * 1000) / 3;
        [p1, p2, p3, p2, p4, p3].forEach((q, n) => {
          v.push(q[0], q[1], q[2]);
          cc.push(ca.r, ca.g, ca.b);
          const u = U[[0, 1, 2, 1, 3, 2][n]];
          uvs.push(u[0], u[1]);
        });
      }
      const g = new BufferGeometry();
      g.setAttribute('position', new Float32BufferAttribute(v, 3));
      g.setAttribute('color', new Float32BufferAttribute(cc, 3));
      g.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
      g.computeVertexNormals();
      return g;
    };
    const asphalt = new Color(T.wx === 'pluie' ? '#33383f' : '#4a4e55'),
      cobble = new Color('#8b857c'),
      gravel = new Color('#8f8a7a'),
      white = new Color('#eef2f5');
    // (une bande par étape : la route se construit en plusieurs images)
    const roadParts = [];
    roadParts.push(
      ribbon(
        km => -halfW(km) - 1.2,
        km => -halfW(km),
        0.02,
        () => gravel
      )
    );
    yield;
    roadParts.push(
      ribbon(
        km => halfW(km),
        km => halfW(km) + 1.2,
        0.02,
        () => gravel
      )
    );
    yield;
    roadParts.push(
      ribbon(
        km => -halfW(km),
        km => halfW(km),
        0.06,
        km => (P.surf && P.surf[iAt(km)] ? cobble : asphalt)
      )
    );
    yield;
    roadParts
      .push
      // lignes de rive et ligne médiane en pointillés (pas sur les pavés ni les routes étroites)
      ();
    yield;
    roadParts.push(
      ribbon(
        km => -halfW(km) + 0.25,
        km => -halfW(km) + 0.4,
        0.08,
        km => (P.surf && P.surf[iAt(km)] ? null : white)
      )
    );
    yield;
    roadParts.push(
      ribbon(
        km => halfW(km) - 0.4,
        km => halfW(km) - 0.25,
        0.08,
        km => (P.surf && P.surf[iAt(km)] ? null : white)
      )
    );
    yield;
    roadParts.push(
      ribbon(
        () => -0.07,
        () => 0.07,
        0.08,
        km =>
          (P.surf && P.surf[iAt(km)]) || (P.narrow && P.narrow[iAt(km)]) || Math.round(km * 1000) % 10 >= 4
            ? null
            : white
      )
    );
    yield;
    const roadGeo = mergeGeometries(roadParts);
    // route mouillée (pluie, qualité moyenne ou haute) : brillante et un peu transparente ; dessous, le reflet du ciel
    // et celui des coureurs (dessinés à l'envers sous la chaussée)
    const wetRoad = T.wx === 'pluie' && QL.lod >= 1;
    const roadM = new Mesh(
      roadGeo,
      wetRoad
        ? new MeshPhongMaterial({
            vertexColors: true,
            map: TXS.asphalt,
            transparent: true,
            opacity: 0.74,
            shininess: 70,
            specular: '#59636f',
          })
        : new MeshLambertMaterial({ vertexColors: true, map: TXS.asphalt })
    );
    roadM.receiveShadow = !!QL.shadow;
    world.add(roadM);
    if (wetRoad) {
      const sk = new Color('#6f7a86');
      const under = new Mesh(
        ribbon(
          km => -halfW(km) - 0.2,
          km => halfW(km) + 0.2,
          -2.6,
          () => sk
        ),
        new MeshBasicMaterial({ vertexColors: true })
      );
      world.add(under);
    }
    // secteurs pavés : pierres dessinées une à une (texture répétée tous les 2 m), par-dessus la chaussée
    if (P.surf) {
      const v = [],
        uv = [];
      for (let a = 0; a < kms.length - 1; a++) {
        const ka = kms[a],
          kb = kms[a + 1];
        if (!P.surf[iAt(ka)]) continue;
        const wa = halfW(ka),
          wb = halfW(kb);
        const q = [pt(ka, -wa, 0.07), pt(ka, wa, 0.07), pt(kb, -wb, 0.07), pt(kb, wb, 0.07)];
        const va = (ka * 1000) / 2,
          vb = (kb * 1000) / 2;
        const U = [
          [0, va],
          [wa, va],
          [0, vb],
          [wb, vb],
        ];
        for (const k of [0, 1, 2, 1, 3, 2]) {
          v.push(...q[k]);
          uv.push(U[k][0], U[k][1]);
        }
      }
      if (v.length) {
        const g = new BufferGeometry();
        g.setAttribute('position', new Float32BufferAttribute(v, 3));
        g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
        g.computeVertexNormals();
        world.add(new Mesh(g, new MeshLambertMaterial({ map: cobbleTex(T.wx === 'pluie') })));
      }
    }
    yield;
    // ---- arbres, maisons, public ----
    const trees = [],
      houses = [],
      fans = [],
      smokes = [];
    for (let a = 0; a < kms.length; a += 2) {
      const km = kms[a];
      const yAbs = R3.y[Math.round((km * 1000) / DS)] || 0;
      for (const side of [-1, 1]) {
        const hs = dsHash(T.key + 't' + Math.round(km * 1000) + side);
        // (pas d'arbres dans les plaines ventées ni dans les villages ; les forêts en montagne, sous 2 000 m)
        const village = P.narrow && P.narrow[iAt(km)];
        const dens =
          expoAt(km) || village ? 0.01 : T.mount > 0.3 ? (yAbs < 1800 ? 0.55 : yAbs < 2100 ? 0.15 : 0) : 0.18;
        const sea = T.coast && side === -camSide(T, km);
        if ((hs % 1000) / 1000 < dens * QL.trees) {
          const d = side * (halfW(km) + 4 + ((hs >>> 10) % 170));
          const inner = Math.sign(curv[a]) === side && Math.abs(curv[a]) > 1e-5;
          // (pas d'arbre entre la caméra et la route : son côté reste dégagé sur 60 m)
          const camClear = side === camSide(T, km) && Math.abs(d) < 60;
          if (!camClear && !(sea && Math.abs(d) > 30) && (!inner || Math.abs(d) < 0.7 / Math.abs(curv[a])))
            trees.push([km, d, hs]);
        }
        // villages (routes étroites) : maisons serrées des deux côtés ; ville d'arrivée derrière les barrières
        const toEnd0 = sim.dist - km;
        const town = toEnd0 > 0.02 && toEnd0 < 1.6 && T.mount < 0.5 && Math.abs(P.g[iAt(sim.dist - 0.1)] || 0) < 4;
        if ((village || town) && a % 3 === 0 && hs % 5 !== 0)
          houses.push([km, side * (halfW(km) + (town ? 7 : 3.5) + (hs % 4)), hs]);
      }
      // public : dernier kilomètre (barrières), haut des cols, sprint intermédiaire
      const toEnd = sim.dist - km;
      // (dans les cols, le public grossit jusqu'au sommet sur les trois derniers kilomètres)
      const cl0 = (sim.klimbs || []).find(cl => km > cl.end - 3 && km <= cl.end + 0.05);
      const nearTop = cl0 ? 1 - (cl0.end - km) / 3 : 0;
      const dens =
        (toEnd < 0 ? 0 : toEnd < 0.3 ? 4 : toEnd < 1 ? 2 : nearTop ? 0.4 + nearTop * 2.2 : toEnd < 3 ? 0.4 : 0) *
        QL.fans;
      for (let q = 0; q < Math.floor(dens + ((dsHash('f' + km) % 10) / 10 < dens % 1 ? 1 : 0)); q++) {
        const hq = dsHash(T.key + 'fan' + Math.round(km * 1000) + q);
        const side = hq & 1 ? 1 : -1;
        const dOut = side * (halfW(km) + (toEnd < 1 ? 1.8 : 0.9) + ((hq >>> 8) % 25) / 10);
        // (près du sommet d'un col, un spectateur sur trois déborde sur la route et s'écarte au passage des coureurs)
        if (nearTop > 0.35 && toEnd > 1 && hq % 3 === 0)
          fans.push([
            km + ((hq >>> 4) % 10) / 1000,
            side * halfW(km) * (0.3 + ((hq >>> 8) % 45) / 100),
            hq,
            side * (halfW(km) + 0.35 + ((hq >>> 12) % 8) / 10),
          ]);
        else fans.push([km + ((hq >>> 4) % 10) / 1000, dOut, hq]);
      }
      // fumigènes colorés dans les derniers hectomètres d'un col
      if (nearTop > 0.45 && toEnd > 1 && QL.flags) {
        const hk = dsHash(T.key + 'smk' + Math.round(km * 1000));
        if (hk % 10 === 0) smokes.push([km, (hk & 2 ? 1 : -1) * (halfW(km) + 1.5 + ((hk >>> 4) % 3)), hk]);
      }
    }
    if (trees.length) {
      // (en montagne, des sapins à deux étages ; ailleurs, un cône)
      const fir = T.mount > 0.3;
      let cone = new ConeGeometry(1, 1, 6, 1);
      cone.translate(0, 0.62, 0);
      if (fir) {
        const c1 = new ConeGeometry(1, 0.62, 7, 1);
        c1.translate(0, 0.55, 0);
        const c2 = new ConeGeometry(0.68, 0.55, 7, 1);
        c2.translate(0, 0.98, 0);
        cone = mergeGeometries([c1.toNonIndexed(), c2.toNonIndexed()]);
      }
      const trunk = new CylinderGeometry(0.12, 0.15, 0.3, 5);
      trunk.translate(0, 0.15, 0);
      const tcol = (g, c2) => {
        const n = g.attributes.position.count,
          a = new Float32Array(n * 3);
        const cc = new Color(c2);
        for (let i = 0; i < n; i++) a.set([cc.r, cc.g, cc.b], i * 3);
        g.setAttribute('color', new BufferAttribute(a, 3));
        return g;
      };
      const tg2 = mergeGeometries([tcol(cone, '#ffffff'), tcol(fir ? trunk.toNonIndexed() : trunk, '#6b4f35')]);
      const im = new InstancedMesh(
        tg2,
        new MeshLambertMaterial({ vertexColors: true, flatShading: true }),
        trees.length
      );
      im.instanceColor = new InstancedBufferAttribute(new Float32Array(trees.length * 3), 3);
      trees.forEach(([km, d, hs], i) => {
        const p = pt(km, d, terrainH(T, km, d));
        const s = 5 + ((hs >>> 3) % 60) / 10;
        dummy.position.set(p[0], p[1], p[2]);
        dummy.rotation.set(0, (hs % 628) / 100, 0);
        dummy.scale.set(s * 0.32, s * (fir ? 1.35 : 1.1), s * 0.32);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
        tmpC
          .set(T.mount > 0.3 ? '#2f5a34' : (hs >>> 5) % 3 ? '#3f7a3c' : '#5a8a3a')
          .offsetHSL(0, 0, ((hs % 20) - 10) / 200);
        im.setColorAt(i, tmpC);
      });
      world.add(im);
    }
    yield;
    if (houses.length) {
      const body = new BoxGeometry(1, 1, 1);
      body.translate(0, 0.5, 0);
      const roof = new ConeGeometry(0.8, 0.5, 4, 1);
      roof.rotateY(Math.PI / 4);
      roof.translate(0, 1.25, 0);
      const hc = (g, c2) => {
        const n = g.attributes.position.count,
          a = new Float32Array(n * 3);
        const cc = new Color(c2);
        for (let i = 0; i < n; i++) a.set([cc.r, cc.g, cc.b], i * 3);
        g.setAttribute('color', new BufferAttribute(a, 3));
        return g;
      };
      // (murs blancs, toits blancs : teintes données maison par maison)
      const hg = mergeGeometries([hc(body.toNonIndexed(), '#ffffff'), hc(roof.toNonIndexed(), '#9a8f86')]);
      const im = new InstancedMesh(
        hg,
        new MeshLambertMaterial({ vertexColors: true, flatShading: true }),
        houses.length
      );
      im.instanceColor = new InstancedBufferAttribute(new Float32Array(houses.length * 3), 3);
      const WALL = ['#efe6d6', '#e8d9bf', '#f3efe8', '#d9c7a8', '#e6d3c3', '#cfc6b8', '#f0e2c4'];
      houses.forEach(([km, d, hs], i) => {
        const p = pt(km, d + Math.sign(d) * 3, -0.2);
        const q = at3(R3, km);
        dummy.position.set(p[0], p[1], p[2]);
        dummy.rotation.set(0, -q.h, 0);
        dummy.scale.set(7 + (hs % 5), 5 + (hs % 4) + ((hs >>> 6) % 3 === 0 ? 3 : 0), 6);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
        im.setColorAt(i, tmpC.set(WALL[(hs >>> 3) % WALL.length]));
      });
      world.add(im);
      // une église par village : nef et clocher pointu
      const seen = new Set();
      for (const [km, d, hs] of houses) {
        const vk = Math.floor(km / 0.8);
        if (seen.has(vk) || hs % 7 !== 1) continue;
        seen.add(vk);
        const q = at3(R3, km);
        const g = new Group();
        const nave = new Mesh(new BoxGeometry(16, 9, 9), new MeshLambertMaterial({ color: '#d8ccb4' }));
        nave.position.set(0, 4.5, 0);
        const tower = new Mesh(new BoxGeometry(5, 17, 5), new MeshLambertMaterial({ color: '#cfc2a8' }));
        tower.position.set(-9, 8.5, 0);
        const spire = new Mesh(
          new ConeGeometry(3.6, 10, 4),
          new MeshLambertMaterial({ color: '#5b6573', flatShading: true })
        );
        spire.position.set(-9, 22, 0);
        spire.rotation.y = Math.PI / 4;
        g.add(nave, tower, spire);
        const pp = pt(km, d + Math.sign(d) * 18, -0.2);
        g.position.set(pp[0], pp[1], pp[2]);
        g.rotation.y = -q.h;
        world.add(g);
      }
    }
    yield;
    if (fans.length) {
      // (corps aux couleurs vives, tête à part)
      const fg = new CapsuleGeometry(0.22, 0.8, 2, 6);
      fg.translate(0, 0.62, 0);
      const im = new InstancedMesh(fg, new MeshLambertMaterial({ color: '#fff' }), fans.length);
      const hg = new SphereGeometry(0.14, 7, 5);
      hg.translate(0, 1.4, 0);
      const head = new InstancedMesh(hg, new MeshLambertMaterial({ color: '#d6a882' }), fans.length);
      im.instanceColor = new InstancedBufferAttribute(new Float32Array(fans.length * 3), 3);
      const FC = ['#e5484d', '#f2c94c', '#3b82f6', '#f5f7fa', '#a3e635', '#f97316', '#111827', '#ec4899'];
      fans.forEach(([km, d, hs], i) => {
        const p = pt(km, d, 0);
        dummy.position.set(p[0], p[1], p[2]);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 0.9 + (hs % 30) / 100, 1);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
        head.setMatrixAt(i, dummy.matrix);
        im.setColorAt(i, tmpC.set(FC[(hs >>> 3) % FC.length]));
      });
      world.add(im, head);
      res.fans = { im, head, list: fans, cur: Float32Array.from(fans, f => f[1]) };
    }
    // drapeaux : un spectateur sur quatre en agite un (couleurs vives)
    if (fans.length && QL.flags) {
      const fl = fans.filter(f => f[2] % 4 === 0 && f[3] == null);
      if (fl.length) {
        const fgeo = new PlaneGeometry(0.9, 0.6);
        fgeo.translate(0.45, 1.95, 0);
        const im = new InstancedMesh(fgeo, new MeshLambertMaterial({ color: '#fff', side: DoubleSide }), fl.length);
        im.instanceColor = new InstancedBufferAttribute(new Float32Array(fl.length * 3), 3);
        const FL = ['#e5484d', '#f2c94c', '#2563eb', '#16a34a', '#f97316', '#f5f7fa', '#111827', '#db2777'];
        const list = fl.map(([km, d, hs], i) => {
          const p = pt(km, d, 0);
          const q = [p[0], p[1], p[2], (hs % 628) / 100];
          dummy.position.set(q[0], q[1], q[2]);
          dummy.rotation.set(0, q[3], 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          im.setMatrixAt(i, dummy.matrix);
          im.setColorAt(i, tmpC.set(FL[(hs >>> 6) % FL.length]));
          return [q, hs];
        });
        world.add(im);
        res.flags = { im, list };
      }
    }
    if (smokes.length) res.smokes = smokes;
    yield;
    // noms peints sur la route dans les cols (les favoris, « ALLEZ »), tous les 20 à 40 m
    {
      const words = [...sim.favs]
        .slice(0, 6)
        .map(id => sim.runners.find(x => x.id === id))
        .filter(Boolean)
        .map(x => riderName(x.r).toUpperCase());
      words.push(
        'ALLEZ !',
        'ALLEZ ' + ((sim.runners.find(x => x.player) || { team: { short: 'DS' } }).team.short || 'DS')
      );
      const v = [],
        uv = [];
      for (const cl of sim.klimbs || []) {
        for (let km = cl.end - 3; km < cl.end - 0.05; km += 0.02) {
          if (km < k0 || km > k1) continue;
          const hs = dsHash(T.key + 'paint' + Math.round(km * 1000));
          if (hs % 3 === 0) continue;
          const w = hs % words.length;
          const lat = (((hs >>> 4) % 3) - 1) * (P.narrow && P.narrow[iAt(km)] ? 0 : 0.8);
          // (lisible pour les coureurs qui arrivent : le texte s'écrit en travers, dans le sens de la marche)
          const q = [
            pt(km, lat + 3, 0.075),
            pt(km, lat - 3, 0.075),
            pt(km + 0.0013, lat + 3, 0.075),
            pt(km + 0.0013, lat - 3, 0.075),
          ];
          // (texture retournée : le mot i occupe le haut 1 − i/n ; le bas du mot vers les coureurs qui arrivent)
          const vt = 1 - w / words.length,
            vb = 1 - (w + 1) / words.length;
          const U = [
            [0, vb],
            [1, vb],
            [0, vt],
            [1, vt],
          ];
          for (const k of [0, 2, 1, 1, 2, 3]) {
            v.push(...q[k]);
            uv.push(U[k][0], U[k][1]);
          }
        }
      }

      if (v.length) {
        const g = new BufferGeometry();
        g.setAttribute('position', new Float32BufferAttribute(v, 3));
        g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
        g.computeVertexNormals();
        world.add(
          new Mesh(
            g,
            new MeshLambertMaterial({
              map: paintTex(words),
              transparent: true,
              depthWrite: false,
              polygonOffset: true,
              polygonOffsetFactor: -2,
            })
          )
        );
      }
    }
    yield;
    // éoliennes dans les plaines ventées (loin de la route, du côté opposé à la caméra)
    for (let a = 0; a < kms.length; a += 40) {
      const km = kms[a];
      if (!expoAt(km)) continue;
      const hs = dsHash(T.key + 'eol' + Math.round(km * 100));
      if (hs % 3 === 0) continue;
      const d = -camSide(T, km) * (60 + (hs % 110));
      if (T.coast && Math.abs(d) > 40) continue;
      const q = at3(R3, km);
      const g = new Group();
      const wm = new MeshLambertMaterial({ color: '#eef1f4' });
      const mast = new Mesh(new CylinderGeometry(1.2, 2.2, 70, 8), wm);
      mast.position.y = 35;
      const nac = new Mesh(new BoxGeometry(7, 3.2, 3.2), wm);
      nac.position.set(0, 71, 0);
      const rotor = new Group();
      for (let b = 0; b < 3; b++) {
        const bl = new Mesh(new BoxGeometry(0.5, 30, 1.6), wm);
        bl.position.y = 15;
        const arm = new Group();
        arm.rotation.x = (b * Math.PI * 2) / 3;
        arm.add(bl);
        rotor.add(arm);
      }
      rotor.position.set(4, 71, 0);
      rotor.userData.ph = hs % 7;
      g.add(mast, nac, rotor);
      const pp = pt(km, d, terrainH(T, km, d));
      g.position.set(pp[0], pp[1], pp[2]);
      // (face au vent, en travers de la route)
      g.rotation.y = -q.h + Math.PI / 2;
      world.add(g);
      res.rotors.push(rotor);
    }
    yield;
    // barrières du dernier kilomètre : bâches de couleur et « ALLEZ », rampe métallique
    const fin = sim.dist;
    if (fin - 1 < k1 && fin > k0) {
      const v = [],
        uv = [],
        rails = [];
      for (const side of [-1, 1]) {
        const lo = Math.max(k0, fin - 1),
          hi = Math.min(k1, fin + 0.1);
        for (let km = lo; km < hi - 1e-6; km += 0.005) {
          const kb = Math.min(hi, km + 0.005);
          const w = halfW(km) + 0.9;
          const q = [pt(km, side * w, 0.1), pt(km, side * w, 1.15), pt(kb, side * w, 0.1), pt(kb, side * w, 1.15)];
          const u0 = (km * 1000) / 8,
            u1 = (kb * 1000) / 8;
          const U = [
            [u0, 0],
            [u0, 1],
            [u1, 0],
            [u1, 1],
          ];
          for (const k of side > 0 ? [0, 2, 1, 1, 2, 3] : [0, 1, 2, 1, 3, 2]) {
            v.push(...q[k]);
            uv.push(U[k][0], U[k][1]);
          }
          const r4 = [pt(km, side * w, 1.15), pt(km, side * w, 1.24), pt(kb, side * w, 1.15), pt(kb, side * w, 1.24)];
          for (const k of [0, 2, 1, 1, 2, 3]) rails.push(...r4[k]);
        }
      }
      const g = new BufferGeometry();
      g.setAttribute('position', new Float32BufferAttribute(v, 3));
      g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      world.add(new Mesh(g, new MeshLambertMaterial({ map: bannerTex(), side: DoubleSide })));
      if (rails.length) {
        // (rampe métallique : une simple bande, vue des deux côtés)
        const rg = new BufferGeometry();
        rg.setAttribute('position', new Float32BufferAttribute(rails, 3));
        rg.computeVertexNormals();
        world.add(new Mesh(rg, new MeshLambertMaterial({ color: '#c9ced6', side: DoubleSide })));
      }
    }
    yield;
    // ---- repères : arches et panneaux ----
    const arch = (km, tex, color, w = 1.0) => {
      if (km < k0 || km > k1) return;
      const q = at3(R3, km);
      const half = halfW(km) + 1.6;
      const grp = new Group();
      const pm = new MeshLambertMaterial({ color });
      for (const s of [-1, 1]) {
        const post = new Mesh(new BoxGeometry(0.35, 5.6, 0.35), pm);
        post.position.set(0, 2.8, s * half);
        grp.add(post);
      }
      // (la banderole barre la route : ses grandes faces regardent vers l'avant et l'arrière)
      const tm = new MeshBasicMaterial({ map: tex });
      const ban = new Mesh(new BoxGeometry(0.3, 1.3 * w, half * 2 + 0.4), [tm, tm, pm, pm, pm, pm]);
      ban.position.set(0, 5.3, 0);
      grp.add(ban);
      grp.position.set(q.x - O.x, q.y - O.y, q.z - O.z);
      grp.rotation.y = -q.h;
      world.add(grp);
    };
    const checker = (c2, w, h) => {
      const s = h / 4;
      for (let x = 0; x < w / s; x++)
        for (let y = 0; y < 4; y++) {
          c2.fillStyle = (x + y) % 2 ? '#111' : '#fff';
          c2.fillRect(x * s, y * s, s, s);
        }
    };
    const dots = (c2, w, h) => {
      c2.fillStyle = '#d42a2a';
      for (let x = 8; x < w; x += 22)
        for (let y = 8; y < h; y += 22) {
          c2.beginPath();
          c2.arc(x + ((y / 22) % 2) * 11, y, 6, 0, Math.PI * 2);
          c2.fill();
        }
    };
    arch(fin, textTex('', '#fff', '#111', 256, 64, checker), '#1d2430', 1.2);
    arch(fin - 1, textTex('1 KM', '#d42a2a', '#fff'), '#b91c1c');
    for (const cl of sim.klimbs || []) arch(cl.end, textTex('', '#fff', '#d42a2a', 256, 64, dots), '#f5f5f5');
    if (sim.isp) arch(sim.isp.at, textTex('SPRINT', '#16a34a', '#fff'), '#15803d');
    // panneaux kilométriques (10 derniers km, puis tous les 5 km)
    for (let k = Math.ceil(fin - k1); k <= fin - k0; k++) {
      if (k <= 1 || (k > 10 && k % 5)) continue;
      const km = fin - k;
      const q = at3(R3, km, halfW(km) + 1.5);
      const sm = new MeshBasicMaterial({ map: textTex(`${k} km`, '#f5f7fa', '#111', 128, 64) }),
        gm = mat('#ddd');
      const sign = new Mesh(new BoxGeometry(0.1, 0.9, 1.6), [sm, sm, gm, gm, gm, gm]);
      sign.position.set(q.x - O.x, q.y - O.y + 2.1, q.z - O.z);
      sign.rotation.y = -q.h;
      const post = new Mesh(new CylinderGeometry(0.05, 0.05, 2, 5), mat('#888'));
      post.position.set(q.x - O.x, q.y - O.y + 1, q.z - O.z);
      world.add(sign, post);
    }
    return res;
  }
  function disposeTree(g) {
    g.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      // (un objet peut avoir plusieurs matériaux : banderoles, panneaux)
      for (const m of [].concat(o.material || [])) {
        if (m.map && !m.map.userData.shared) m.map.dispose();
        m.dispose();
      }
    });
  }
  // adopte un tronçon construit : nouvelle origine (la caméra est décalée d'autant), ancien décor libéré
  function swapChunk(res) {
    if (T.camP && T.ox != null) T.camP.add(V1.set(T.ox - res.O.x, T.oy - res.O.y, T.oz - res.O.z));
    scene.remove(world);
    disposeTree(world);
    world = res.world;
    scene.add(world);
    T.ox = res.O.x;
    T.oy = res.O.y;
    T.oz = res.O.z;
    T.ch = res.ch;
    T.fans = res.fans;
    T.flags = res.flags;
    T.smokes = res.smokes;
    T.rotors = res.rotors;
  }
  function buildNow(sim, c) {
    const g = chunkGen(sim, c);
    let r;
    do r = g.next();
    while (!r.done);
    swapChunk(r.value);
  }

  function setupSim(sim) {
    T.sim = sim;
    T.R3 = road3(sim);
    T.key = sim.rc.key + '/' + sim.rc.si;
    T.seed = dsHash(T.key + 'terrain');
    const maxAlt = Math.max(...Array.from(sim.P.alt.slice(0, sim.P.n)));
    const steep = Array.from(sim.P.g.slice(0, sim.P.n)).filter(g => g >= 6).length / Math.max(1, sim.P.n);
    T.mount = clamp(Math.max((maxAlt - 600) / 1200, steep * 6), 0, 1);
    T.wRoad = 4;
    const spec = (sim.rc.specs && sim.rc.specs[sim.rc.si]) || {};
    T.wx = spec.wx || '';
    // course côtière (nom de la course ou de l'étape) : la mer longe la route, du côté opposé à la caméra
    T.coast =
      T.mount < 0.3 &&
      /c[ôo]te|mers?\b|digues|polders|bah[ií]a|littoral|plage|lacs?\b/i.test(sim.rc.name + ' ' + (spec.name || ''));
    // ciel, brume et lumière selon la météo
    const A = {
      pluie: { sky: '#a3adb6', zen: '#77838f', fog: 0.55, sun: 0.55, sunC: '#dfe6ee', hemi: 1.25 },
      chaleur: { sky: '#e3dac6', zen: '#86acd2', fog: 0.8, sun: 2.3, sunC: '#ffe2a8', hemi: 1.6 },
      froid: { sky: '#d3dbe4', zen: '#8eb0d2', fog: 0.85, sun: 1.4, sunC: '#e8f0ff', hemi: 1.5 },
    }[T.wx] || { sky: '#b4cfe6', zen: '#3f7fc8', fog: 1, sun: 1.9, sunC: '#fff3dd', hemi: 1.6 };
    T.atm = A;
    scene.background.set(A.sky);
    scene.fog.color.set(A.sky);
    sun.color.set(A.sunC);
    sun.intensity = A.sun;
    hemi.intensity = A.hemi;
    rain.visible = T.wx === 'pluie';
    T.ch = null;
    T.pend = null;
    T.camP = null;
  }

  // --- une image ---
  function draw(sim, cam, st, ov) {
    if (!sim || !sim.P) return;
    if (T.sim !== sim) setupSim(sim);
    const R3 = T.R3;
    const dpr = Math.min(window.devicePixelRatio || 1, QL.pr);
    const W = canvas.clientWidth,
      H = canvas.clientHeight;
    if (!W || !H) return;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(W, H, false);
    }
    const frac = fracNow();
    let G0 = focusGroup(sim, cam, st);
    // (rejeu du sprint : la course est finie, plus aucun groupe en route ; un groupe fictif sur la ligne)
    // (résumé de l'étape : un moment décisif rejoué là où il s'est passé, st.sprint.end)
    const repEnd = (st.sprint && st.sprint.end) || sim.dist;
    if (!G0 && st.sprint) G0 = { riders: [], speed: 0, pos: repEnd, fake: true };
    if (!G0) return;
    st.G0 = G0;
    let fKm = G0.fake ? repEnd : Math.min(sim.dist, ipos(G0, frac));
    const rep = st.sprint ? sprintRep(st, sim) : replayOf(st);
    if (rep) fKm = Math.min(sim.dist, Math.max(...rep.km));
    frameCam(sim, G0, st, frac, fKm, rep, W);
    // tronçon de décor
    // (saut de caméra hors du tronçon : construit tout de suite ; sinon le suivant se prépare à l'avance, par
    // petites étapes, et le remplace quand il est prêt)
    if (!T.ch || st.mid < T.ch.k0 + 0.25 || st.mid > T.ch.k1 - 0.4) {
      const t0 = performance.now();
      T.pend = null;
      buildNow(sim, st.mid);
      T.buildMs = performance.now() - t0;
    } else {
      // (le tronçon suivant est centré un peu devant la caméra : après l'échange, elle est bien à l'intérieur)
      const dc = st.mid - T.ch.c;
      if (!T.pend && (dc > 0.5 || dc < -0.6)) T.pend = { gen: chunkGen(sim, st.mid + (dc > 0 ? 0.25 : -0.25)), max: 0 };
      if (T.pend) {
        const t0 = performance.now();
        let r;
        // (au moins une étape par image, plusieurs si elles sont rapides : 6 ms au plus)
        do {
          const t1 = performance.now();
          r = T.pend.gen.next();
          T.pend.max = Math.max(T.pend.max, performance.now() - t1);
        } while (!r.done && performance.now() - t0 < 6);
        if (r.done) {
          swapChunk(r.value);
          T.stepMs = T.pend.max;
          T.pend = null;
        }
      }
    }
    // ---- coureurs ----
    const { nowT, aEase } = layoutBegin(sim, st);
    const leaderId = sim.stageRace && sim.rc.gc ? gcCached(sim.rc).arr[0] : null;
    const k0 = st.mid - 1.4,
      k1 = st.mid + 1.4;
    const placed = []; // [coureur, point de la route, groupe, maillot jaune, coureur du rejeu]
    const ext = []; // (étendue de chaque groupe à l'image : pour les voitures et les motos)
    const wp = []; // (position à l'image, alignée sur placed)
    const groups = [];
    const H0 = live(sim)
      .slice()
      .sort((a, b) => b.pos - a.pos)[0];
    const pelG = sim.pel && live(sim).includes(sim.pel) ? sim.pel : H0;
    for (const G of rep ? [] : live(sim)) {
      const gKm = ipos(G, frac);
      if (gKm < k0 - 0.3 || gKm > k1 + 0.3) continue;
      const { xs, n, wid, pts } = layoutGroup(sim, G, gKm, st, nowT, aEase);
      let front = null,
        rear = Infinity;
      for (const { x, rp } of pts) {
        const p = at3(R3, rp.abs, rp.lat);
        placed.push([x, p, G, x.id === leaderId]);
        if (!front || rp.abs > front.abs) front = { abs: rp.abs, p };
        rear = Math.min(rear, rp.abs);
      }
      if (front) ext.push({ G, n, front: front.abs, rear, xs });
      const kind = G === H0 && G !== pelG ? 'tete' : G === pelG ? 'pel' : G.pos > pelG.pos ? 'chasse' : 'retard';
      if (front) groups.push({ front, wid, n, kind, mine: xs.some(y => y.player), G, focus: G === G0 });
    }
    // (rejeu d'une arrivée : le vainqueur, premier sur la ligne à la dernière image de la trace)
    let jWin = -1;
    if (rep && rep.dm && (rep.kind === 'sprint' || rep.kind === 'seul' || rep.kind === 'bosse')) {
      const lastF = rep.tr.frames[rep.tr.frames.length - 1];
      jWin = lastF.indexOf(Math.min(...lastF));
    }
    if (rep) {
      const ids = new Map(sim.runners.map(x => [x.id, x]));
      rep.tr.riders.forEach((r, j) => {
        const x = (r.id != null && ids.get(r.id)) || {
          id: -1 - j,
          team: { color: r.c },
          player: r.me,
          r: null,
          _n: r.n,
        };
        const p = at3(R3, rep.km[j], rep.lat ? rep.lat[j] : ((j % 3) - 1) * 0.9);
        placed.push([x, p, null, false, r, j]);
      });
    }
    const play = (SPEEDS[UI.speed] || 0) > 0;
    const t = nowT / 1000;
    const dt = T.lastT ? clamp((nowT - T.lastT) / 1000, 0, 0.1) : 0;
    T.lastT = nowT;
    const toFin = km => sim.dist - km;
    let nr = 0,
      nRing = 0;
    const SCR =
      T.scr ||
      (T.scr = {
        a: new Vector3(),
        b: new Vector3(),
        c: new Vector3(),
        d: new Vector3(),
        s: new Vector3(),
        m: new Matrix4(),
        bm: new Matrix4(),
        e: new Euler(0, 0, 0, 'YZX'),
      });
    // segment de A à B (repère du vélo) pour l'objet im, instance k
    const limb = (im, k, A, B) => {
      const len = A.distanceTo(B);
      SCR.c
        .copy(B)
        .sub(A)
        .divideScalar(len || 1);
      Q.setFromUnitVectors(UP, SCR.c);
      L.compose(A, Q, SCR.s.set(1, len, 1));
      im.setMatrixAt(k, L.premultiply(M));
    };
    // genou ou coude : milieu de A–B poussé du côté voulu (sx, sy) pour que les deux segments fassent len chacun
    const joint = (A, B, len, sx, sy, out) => {
      const d = A.distanceTo(B);
      const off = Math.sqrt(Math.max(0, len * len - (d / 2) * (d / 2)));
      const dx = (B.x - A.x) / (d || 1),
        dy = (B.y - A.y) / (d || 1);
      let px = -dy,
        py = dx;
      if (px * sx + py * sy < 0) {
        px = -px;
        py = -py;
      }
      return out.set((A.x + B.x) / 2 + px * off, (A.y + B.y) / 2 + py * off, (A.z + B.z) / 2);
    };
    for (const [x, p, G, yel, rr, rj] of placed) {
      if (nr >= CAP) break;
      const px = p.x - T.ox,
        py = p.y - T.oy + 0.06,
        pz = p.z - T.oz;
      const sp = (G && G.speed) || 38;
      // posture visée : en danseuse (pente raide et gros effort, attaque, sprint final ; les grimpeurs se lèvent
      // de temps en temps), recroquevillé dans les descentes rapides, assis sinon
      const kmX = G ? ipos(G, frac) : sim.dist;
      const I0 = x.I || 0;
      const att = G && G.attacker === x && G.burst > 0;
      const climbStand = p.gr >= 0.075 && dsHash('st' + x.id + Math.floor(t / 7)) % 4 === 0;
      // rejeu d'arrivée : mètres jusqu'à la ligne ; le vainqueur lève les bras dans les derniers mètres
      const dLine = rep && rj != null && rep.dm ? rep.dm[rj] : null;
      const saluteT = rj != null && rj === jWin && dLine != null && dLine < 6 ? 1 : 0;
      // sprint : dans les 300 derniers mètres d'un sprint (direct ou rejeu), le vélo balance fort, buste plongé
      const sprintT =
        !saluteT &&
        ((dLine != null && rep.kind === 'sprint' && dLine < 300) || (G && toFin(kmX) < 0.3 && I0 >= 0.9 && sp > 45))
          ? 1
          : 0;
      // à bout de forces : réserves vides, ou lâché qui s'accroche dans le rouge ; tête basse, épaules qui roulent
      const sufferT = G && (x.energy < 12 || (G.dropped && I0 >= 0.97)) ? 1 : 0;
      const danceT =
        !saluteT && (att || (p.gr >= 0.055 && I0 >= 0.88) || climbStand || (toFin(kmX) < 0.3 && I0 >= 0.9) || sprintT)
          ? 1
          : 0;
      const tuckT = p.gr <= -0.035 && sp > 48 ? 1 : 0;
      let rs = RS.get(x.id);
      if (!rs) RS.set(x.id, (rs = { d: danceT, k: tuckT, s: 0, w: 0, v: 0, ph: x.id * 1.7, seen: 0 }));
      rs.d += (danceT - rs.d) * Math.min(1, dt * 4);
      rs.k += (tuckT - rs.k) * Math.min(1, dt * 3);
      rs.s += (sprintT - rs.s) * Math.min(1, dt * 5);
      rs.w += (sufferT - rs.w) * Math.min(1, dt * 2);
      rs.v += (saluteT - rs.v) * Math.min(1, dt * 6);
      rs.seen = nowT;
      // cadence : ≈ 90 tours/min, un peu moins en montée, en danseuse plus lente ; roue libre recroquevillé
      const rpm =
        clamp(84 + (sp - 38) * 0.35, 70, 105) *
        (1 - rs.d * 0.18 + rs.s * 0.3) *
        (1 - rs.k) *
        (1 - 0.15 * rs.w) *
        (1 - rs.v);
      if (play) rs.ph += (rpm / 60) * Math.PI * 2 * dt;
      // inclinaison dans les virages (rayon de la route, vitesse) et balancement du vélo en danseuse
      const ha = at3(R3, kmX - 0.004),
        hb = at3(R3, kmX + 0.004);
      const curv = Math.atan2(Math.sin(hb.h - ha.h), Math.cos(hb.h - ha.h)) / 8;
      const v = sp / 3.6;
      const lean =
        clamp((v * v * curv) / 9.81, -0.45, 0.45) +
        Math.sin(rs.ph) * (0.13 * rs.d + 0.16 * rs.s) +
        Math.sin(rs.ph * 0.5) * 0.06 * rs.w;
      SCR.e.set(lean, -p.h, Math.atan(p.gr));
      M.compose(SCR.a.set(px, py, pz), Q.setFromEuler(SCR.e), SCR.s.set(1, 1, 1));
      I.wheels.setMatrixAt(nr, M);
      I.frame.setMatrixAt(nr, M);
      // buste : pivote autour de la hanche ; en danseuse la hanche avance et monte, recroquevillé elle descend
      const hx = HIP[0] + 0.17 * rs.d + 0.04 * rs.k + 0.05 * rs.s - 0.04 * rs.v,
        hy = HIP[1] + 0.1 * rs.d - 0.06 * rs.k - 0.04 * rs.s + 0.05 * rs.v;
      const rot =
        0.22 * rs.d -
        0.22 * rs.k -
        0.14 * rs.s -
        0.12 * rs.w +
        0.32 * rs.v +
        Math.sin(rs.ph * 2) * (0.015 + 0.03 * rs.w);
      SCR.bm.makeTranslation(-HIP[0], -HIP[1], 0);
      SCR.m.makeRotationZ(rot);
      SCR.bm.premultiply(SCR.m);
      SCR.m.makeTranslation(hx, hy, 0);
      SCR.bm.premultiply(SCR.m);
      const Mb = SCR.m.copy(M).multiply(SCR.bm);
      for (const k of ['torso', 'accent', 'shorts', 'head', 'helmet', 'glasses', 'bib']) I[k].setMatrixAt(nr, Mb);
      {
        const b = bibNum(sim, rr && x.id < 0 ? { id: rr.id } : x) - 1;
        aBib.setXY(nr, (b % BIB_C) / BIB_C, 1 - (Math.floor(b / BIB_C) + 1) / BIB_R);
      }
      const kit = kitOf(x.team, yel);
      I.torso.setColorAt(nr, WHITE);
      aTile.setXY(nr, kit.tile[0], kit.tile[1]);
      I.accent.setColorAt(nr, kit.accent);
      I.shorts.setColorAt(nr, kit.shorts);
      I.helmet.setColorAt(nr, kit.helmet);
      I.frame.setColorAt(nr, kit.frame);
      // ombre portée (à plat sur la route)
      dummy.rotation.set(0, -p.h, 0);
      dummy.position.set(px, py - 0.03, pz);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      I.shadow.setMatrixAt(nr, dummy.matrix);
      if ((x.player || yel) && nRing < 60) {
        dummy.position.set(px, py - 0.02, pz);
        dummy.updateMatrix();
        I.ring.setMatrixAt(nRing, dummy.matrix);
        I.ring.setColorAt(nRing, tmpC.set(x.player ? '#f472b6' : '#facc15'));
        nRing++;
      }
      // (épaules dans le repère du vélo, après le pivot du buste)
      const shoV = SCR.d.set(SHO[0], SHO[1] - 0.02, 0).applyMatrix4(SCR.bm);
      for (const sd of [0, 1]) {
        const z = sd ? -1 : 1;
        const k2 = nr * 2 + sd;
        // jambe : pédalier (manivelle de 17 cm), genou trouvé par deux segments de 46 cm
        // (vu du côté gauche, le vélo va vers la droite : la pédale tourne dans le sens des aiguilles d'une montre,
        // l'angle décroît ; avant, il croissait et tout le peloton pédalait en arrière)
        const a = -rs.ph + sd * Math.PI;
        const hip = SCR.a.set(hx, hy - 0.02, 0.1 * z);
        const foot = SCR.b.set(BB[0] + Math.cos(a) * 0.17, BB[1] + Math.sin(a) * 0.17, 0.13 * z);
        const knee = joint(hip, foot, 0.46, 1, 0.3, V1);
        limb(I.thigh, k2, hip, knee);
        limb(I.shin, k2, knee, foot);
        I.thigh.setColorAt(k2, kit.shorts);
        L.makeTranslation(foot.x + 0.04, foot.y - 0.02, foot.z);
        I.shoe.setMatrixAt(k2, L.premultiply(M));
        // bras : de l'épaule aux cocottes, coude plié vers le bas ; le vainqueur les lève au-dessus de la tête
        const sh = SCR.a.set(shoV.x, shoV.y, 0.17 * z);
        const hand = SCR.b.set(
          HAND[0] + (shoV.x + 0.02 - HAND[0]) * rs.v,
          HAND[1] + (shoV.y + 0.56 - HAND[1]) * rs.v,
          (0.21 + 0.1 * rs.v) * z
        );
        const elbow = joint(sh, hand, 0.31, -0.2 + 0.4 * rs.v, -1 + 1.6 * rs.v, V2);
        elbow.z = (0.2 + 0.12 * rs.v) * z;
        limb(I.arm, k2, sh, elbow);
        limb(I.fore, k2, elbow, hand);
        I.arm.setColorAt(k2, kit.main);
      }
      wp[nr] = [px, py, pz];
      baseY[nr] = py - 0.06;
      // gerbe d'eau (pluie) : derrière la roue arrière, qui palpite
      if (T.wx === 'pluie' && sp > 15) {
        const pul = 0.75 + 0.35 * Math.sin(t * 23 + x.id * 1.3);
        L.compose(SCR.a.set(-0.95, 0.12, 0), Q.identity(), SCR.s.set(pul, pul, pul));
        spray.setMatrixAt(nr, L.premultiply(M));
      } else {
        L.makeScale(0, 0, 0);
        spray.setMatrixAt(nr, L);
      }
      nr++;
    }
    // (états des coureurs qui ne sont plus à l'image : oubliés)
    if (RS.size > 400) for (const [id, r] of RS) if (nowT - r.seen > 5000) RS.delete(id);
    aTile.needsUpdate = true;
    aBib.needsUpdate = true;
    spray.count = T.wx === 'pluie' ? nr : 0;
    spray.instanceMatrix.needsUpdate = true;
    // reflets : chaque matrice retournée autour de la route (plan horizontal sous la roue)
    const wetR = T.wx === 'pluie' && QL.lod >= 1;
    if (wetR || MI) {
      const mi = mirrors();
      for (const k of MIRROR) {
        const per = I[k].instanceMatrix.count > CAP ? 2 : 1;
        const n2 = wetR ? nr * per : 0;
        mi[k].count = n2;
        mi[k].visible = wetR;
        for (let i = 0; i < n2; i++) {
          I[k].getMatrixAt(i, L);
          const by = baseY[Math.floor(i / per)];
          M.set(1, 0, 0, 0, 0, -1, 0, 2 * by, 0, 0, 1, 0, 0, 0, 0, 1);
          mi[k].setMatrixAt(i, L.premultiply(M));
        }
        mi[k].instanceMatrix.needsUpdate = true;
      }
    }
    for (const k of ['wheels', 'frame', 'torso', 'accent', 'shorts', 'head', 'helmet', 'shadow', 'glasses', 'bib']) {
      I[k].count = nr;
      I[k].instanceMatrix.needsUpdate = true;
      if (I[k].instanceColor) I[k].instanceColor.needsUpdate = true;
    }
    for (const k of ['arm', 'fore', 'thigh', 'shin', 'shoe']) {
      I[k].count = k === 'shoe' && !QL.lod ? 0 : nr * 2;
      I[k].instanceMatrix.needsUpdate = true;
      if (I[k].instanceColor) I[k].instanceColor.needsUpdate = true;
    }
    I.ring.count = nRing;
    I.ring.instanceMatrix.needsUpdate = true;
    I.ring.instanceColor.needsUpdate = true;
    // public qui s'agite quand la course passe ; au sommet des cols, ceux qui débordent sur la route s'écartent
    // devant les coureurs puis reviennent derrière eux
    if (T.fans) {
      const F = T.fans;
      const spans = ext.map(e => [e.rear - 0.03, e.front + 0.07]);
      if (rep) spans.push([Math.min(...rep.km) - 0.03, Math.max(...rep.km) + 0.07]);
      const kf = 1 - Math.exp(-dt * 5);
      let dirty = false;
      F.list.forEach(([km, d, hs, dS], i) => {
        if (Math.abs(km - fKm) > 0.3) return;
        if (dS != null) {
          const busy = spans.some(([a, b]) => km > a && km < b);
          const tgt = busy ? dS : d;
          // (au premier passage ou au saut de rejeu, ils sont déjà rangés)
          F.cur[i] = dt ? F.cur[i] + (tgt - F.cur[i]) * kf : tgt;
        } else if (!play || Math.abs(km - fKm) > 0.15) return;
        const q = at3(R3, km, F.cur[i]);
        const hop = play && Math.abs(km - fKm) < 0.15 ? Math.abs(Math.sin(t * 9 + hs)) * 0.25 : 0;
        dummy.position.set(q.x - T.ox, q.y - T.oy + hop, q.z - T.oz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 0.9 + (hs % 30) / 100, 1);
        dummy.updateMatrix();
        F.im.setMatrixAt(i, dummy.matrix);
        F.head.setMatrixAt(i, dummy.matrix);
        dirty = true;
      });
      if (dirty) {
        F.im.instanceMatrix.needsUpdate = true;
        F.head.instanceMatrix.needsUpdate = true;
      }
    }
    // fumigènes (sommets de cols) et poussière des pavés par temps sec : bouffées qui montent, grossissent, s'effacent
    puffs.n = 0;
    if (T.smokes) {
      const SMK = ['#ff3b30', '#ffcc00', '#34c759', '#ff2d92', '#2f80ff', '#ff8a00'];
      const near = T.smokes.filter(([km]) => Math.abs(km - fKm) < 0.4).slice(0, 12);
      for (const [km, d, hk] of near) {
        const q = at3(R3, km, d);
        const col = tmpC.set(SMK[(hk >>> 6) % SMK.length]);
        const dir = ((hk >>> 9) % 628) / 100;
        for (let j = 0; j < 11; j++) {
          const ph = (t * 0.28 + j / 11 + (hk % 100) / 100) % 1;
          puff(
            q.x - T.ox + Math.cos(dir) * ph * 7,
            q.y - T.oy + 1 + ph * 7 + Math.sqrt(ph) * 2,
            q.z - T.oz + Math.sin(dir) * ph * 7,
            1.2 + ph * 7,
            col,
            (1 - ph * ph) * 0.85 * Math.min(1, ph * 10 + 0.3)
          );
        }
      }
    }
    if (!rep && T.wx !== 'pluie' && sim.P.surf) {
      const dust = DUST;
      const nw = k => (sim.P.narrow && sim.P.narrow[clamp(Math.floor(k / STEP), 0, sim.P.n - 1)] ? 2.4 : 4);
      for (const e of ext) {
        if (!sim.P.surf[clamp(Math.floor(e.rear / STEP), 0, sim.P.n - 1)]) continue;
        const nP = Math.min(40, 12 + e.n * 2);
        for (let j = 0; j < nP; j++) {
          const hj = dsHash('dust' + j);
          const ph = (t * 0.55 + j / nP) % 1;
          const u = (hj % 100) / 100;
          const km = e.rear + (e.front - e.rear) * u - ph * 0.045;
          const q = at3(R3, km, (((hj >>> 7) % 100) / 100 - 0.5) * 2 * nw(km));
          puff(
            q.x - T.ox,
            q.y - T.oy + 0.4 + ph * 3,
            q.z - T.oz,
            1.8 + ph * 6.5,
            dust,
            (1 - ph) * 0.55 * Math.min(1, ph * 6 + 0.2)
          );
        }
      }
    }
    puffs.im.count = puffs.n;
    if (puffs.n) {
      puffs.im.instanceMatrix.needsUpdate = true;
      puffs.im.instanceColor.needsUpdate = true;
      puffs.aA.needsUpdate = true;
    }
    // ---- voitures des directeurs sportifs et motos ----
    placeVehicles(sim, ext);
    // ---- caméra hélicoptère ----
    // (point visé : le milieu du cadrage 2D ; en plan trop large, le groupe filmé lui-même)
    // (sans rejeu : le milieu du groupe filmé, qu'on voit en entier)
    const g0e = ext.find(e => e.G === G0);
    const want3 = rep || !g0e ? st.mid : (g0e.front + g0e.rear) / 2;
    // (lissage du point visé RELATIF au groupe filmé : la caméra ne décroche jamais, même quand le groupe file à
    // l'écran et que l'appareil dessine peu d'images ; avant, elle visait jusqu'à 160 m derrière le peloton)
    const fdt = T.prevF ? clamp((performance.now() - T.prevF) / 1000, 0, 0.25) : 0;
    T.prevF = performance.now();
    const kS = 1 - Math.exp(-fdt * 3);
    const offW = want3 - fKm;
    if (st.tk3Off == null || st.lastG3 !== G0 || Math.abs(st.tk3Off - offW) > 0.5) st.tk3Off = offW;
    else st.tk3Off += (offW - st.tk3Off) * kS;
    st.lastG3 = G0;
    st.tk3 = fKm + st.tk3Off;
    const tgt = at3(R3, st.tk3);
    st.h3 = st.h3 == null ? tgt.h : st.h3 + Math.atan2(Math.sin(tgt.h - st.h3), Math.cos(tgt.h - st.h3)) * 0.03;
    const zf = st.zf || 1;
    // (plan large limité : au-delà, les coureurs ne seraient plus que des points ; la 2D montre mieux les grands écarts)
    // Cadrage 3D : tout le groupe filmé (sa longueur réelle) avec de la marge, quelle que soit sa taille ; les
    // boutons − / + règlent le zoom (sans zoom serré par défaut sur téléphone, contrairement à la 2D).
    const lenG = g0e ? (g0e.front - g0e.rear) * 1000 : 10;
    const span3 = rep ? Math.min(st.span, 200) : clamp((lenG * 1.25 + 16) / (UI.skyZoom || 1), 18, 240);
    // (comme en 2D, la largeur de l'image couvre la longueur filmée : distance selon l'objectif et le format)
    const aspect = W / H;
    // (st.dist3 : distance imposée, pour les gros plans des tests)
    const dist =
      st.dist3 ||
      clamp((span3 / (2 * Math.tan((camera.fov * Math.PI) / 360) * Math.min(aspect, 1.8))) * 1.1 + 8, 14, 280);
    const el = clamp(0.5 + span3 / 1200 + T.mount * 0.1, 0.45, 0.85); // angle de plongée (rad)
    // (de trois quarts avant, d'un côté puis de l'autre, en glissant lentement autour du groupe)
    // côté de la caméra : celui de la vallée en montagne (le versant ne cache pas la route), sinon à gauche
    const want = camSide(T, st.tk3);
    st.cs = st.cs == null ? want : st.cs + (want - st.cs) * 0.02;
    const az = st.h3 + st.cs * (0.95 + Math.sin(t / 23) * 0.35);
    const lookY = tgt.y + 1;
    const cx = tgt.x + Math.cos(az) * Math.cos(el) * dist,
      cz = tgt.z + Math.sin(az) * Math.cos(el) * dist;
    let cy = lookY + Math.sin(el) * dist;
    // jamais sous le relief (versant d'une montagne entre la caméra et la route)
    {
      const dx = cx - tgt.x,
        dz = cz - tgt.z;
      const along = (dx * Math.cos(tgt.h) + dz * Math.sin(tgt.h)) / 1000,
        lat = -dx * Math.sin(tgt.h) + dz * Math.cos(tgt.h);
      const ground = at3(R3, st.tk3 + along).y + terrainH(T, st.tk3 + along, lat);
      cy = Math.max(cy, ground + Math.min(12, 2 + dist * 0.25));
    }
    // ---- réalisation : le plan du moment (hélicoptère, moto, côté, plan large, caméra fixe ; sprint) ----
    const shot = pickShot(sim, st, G0, fKm, rep, nowT, tgt.gr);
    let cpos = [cx, cy, cz],
      look = [tgt.x, lookY, tgt.z],
      fov = 38,
      ease = 0.12;
    const S = st.cs >= 0 ? 1 : -1;
    const ground = (km, lat) => at3(R3, km).y + (Math.abs(lat) > 5 ? terrainH(T, km, lat) : 0);
    const onRoad = (km, lat, hgt) => {
      const q = at3(R3, km, lat);
      return [q.x, Math.max(q.y, ground(km, lat)) + hgt, q.z];
    };
    if (shot === 'moto') {
      // moto devant le groupe, sur le côté, qui filme les coureurs de face
      const ahead = clamp(0.012 + span3 / 9000, 0.012, 0.03);
      cpos = onRoad(fKm + ahead, S * 3, 2.1);
      const q = at3(R3, fKm - 0.006);
      look = [q.x, q.y + 1.0, q.z];
      fov = 30;
      ease = 0.3;
    } else if (shot === 'cote') {
      // travelling latéral, à hauteur d'homme, le long du groupe
      cpos = onRoad(st.tk3, S * 15, 3.2);
      look = [tgt.x, tgt.y + 1, tgt.z];
      fov = 34;
      ease = 0.2;
    } else if (shot === 'large') {
      const d2 = clamp(dist * 1.8, 45, 260);
      cpos = [
        tgt.x + Math.cos(az) * Math.cos(0.6) * d2,
        lookY + Math.sin(0.6) * d2,
        tgt.z + Math.sin(az) * Math.cos(0.6) * d2,
      ];
      cpos[1] = Math.max(cpos[1], ground(st.tk3, S * 30) + 30);
    } else if (shot === 'fixe') {
      // caméra posée au sommet (ou dans un virage), en léger contrebas du bord de la route : le groupe arrive vers elle
      cpos = onRoad(st.fixKm, S * 7, 3.4);
      const q = at3(R3, fKm - 0.004);
      look = [q.x, q.y + 1, q.z];
      fov = 24;
      ease = 1;
    } else if (shot === 'front') {
      // sprint : téléobjectif sur la ligne, face aux coureurs (sous la banderole de l'arche)
      cpos = onRoad(sim.dist + 0.06, 0, 3.2);
      const q = at3(R3, fKm - 0.01);
      look = [q.x, q.y + 1, q.z];
      // (téléobjectif : l'image couvre une dizaine de mètres de haut à la distance du premier, comme à la télévision)
      const D = Math.max(8, (sim.dist + 0.06 - fKm) * 1000);
      fov = clamp((2 * Math.atan(5 / D) * 180) / Math.PI, 2.5, 34);
      ease = 1;
    } else if (shot === 'peloton') {
      // moto au bord de la route, au milieu du groupe, à hauteur de selle : les coureurs tout autour
      const mid = g0e ? g0e.rear + (g0e.front - g0e.rear) * 0.45 : fKm - 0.01;
      cpos = onRoad(mid, S * (T.wRoad - 0.3), 2.3);
      const q = at3(R3, mid + 0.05, -S * 0.8);
      look = [q.x, q.y + 0.9, q.z];
      fov = 46;
      ease = 0.35;
    } else if (shot === 'sommet') {
      // depuis le sommet, en hauteur : la route qui monte vers la caméra et le groupe dans les lacets
      const top = (sim.klimbs || []).find(cl => cl.end === st.somKm);
      const kT = top ? top.end : fKm + 0.6;
      cpos = onRoad(kT + 0.03, S * 20, 38);
      look = [tgt.x, tgt.y + 1, tgt.z];
      fov = 30;
      ease = 1;
    } else if (shot === 'dessus') {
      // ralenti : en surplomb des derniers mètres, avant l'arche (qui cacherait la ligne), les coureurs passent dessous
      cpos = onRoad(sim.dist - 0.022, S * 2, 16);
      const q = at3(R3, Math.min(fKm, sim.dist) - 0.006);
      look = [q.x, q.y, q.z];
      fov = 46;
      ease = 1;
    } else if (shot === 'dos') {
      // ralenti : derrière le vainqueur, au ras de la route, la ligne en face
      cpos = onRoad(fKm - 0.016, S * 1.6, 1.6);
      const q = at3(R3, fKm + 0.04);
      look = [q.x, q.y + 1.1, q.z];
      fov = 40;
      ease = 1;
    } else if (shot === 'ligne') {
      // sprint : caméra de la ligne d'arrivée, de côté, au ras du sol
      // (juste après la ligne, au-dessus des barrières et à côté du poteau de l'arche)
      cpos = onRoad(sim.dist + 0.004, S * (T.wRoad + 2.2), 2.4);
      const q = at3(R3, sim.dist);
      look = [q.x, q.y + 0.9, q.z];
      fov = 34;
      ease = 1;
    }
    // (position lissée par rapport au point visé, pas dans l'absolu : même raison ; changement de plan : coupe franche)
    const off = new Vector3(cpos[0] - look[0], cpos[1] - look[1], cpos[2] - look[2]);
    const kC = ease >= 1 ? 1 : 1 - Math.exp(-fdt * ease * 50);
    if (!T.camOff || T.shot !== shot || T.camOff.distanceTo(off) > 400) T.camOff = off.clone();
    else T.camOff.lerp(off, kC);
    T.camP = new Vector3(look[0] - T.ox, look[1] - T.oy, look[2] - T.oz).add(T.camOff);
    // (caméra fixe : sa position ne suit pas le groupe)
    if (ease >= 1) T.camP.set(cpos[0] - T.ox, cpos[1] - T.oy, cpos[2] - T.oz);
    T.shot = shot;
    camera.fov = fov;
    camera.position.copy(T.camP);
    camera.lookAt(look[0] - T.ox, look[1] - T.oy, look[2] - T.oz);
    camera.aspect = W / H;
    // (sur grand écran, le classement des écarts occupe la droite : le groupe est cadré dans la partie libre)
    const padR = !st.compact && W >= 600 && !rep && shot === 'helico' ? 200 : 0;
    if (padR) camera.setViewOffset(W, H, padR / 2, 0, W, H);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    // ---- heure de la journée : le soleil baisse et se dore au fil de l'étape (départ vers 13 h, arrivée vers 17 h) ----
    {
      const hour = 13 + (sim.t || 0) / 60;
      const el = (clamp(60 - Math.max(0, hour - 13.3) * 14, 10, 60) * Math.PI) / 180;
      const az = ((200 + (hour - 13) * 16) * Math.PI) / 180;
      T.sunDir = (T.sunDir || new Vector3()).set(
        Math.cos(el) * Math.sin(az),
        Math.sin(el),
        Math.cos(el) * Math.cos(az)
      );
      const A = T.atm;
      const gold = clamp((0.45 - el) / 0.3, 0, 1) * (T.wx === 'pluie' ? 0.2 : 1);
      SKYC.zen.set(A.zen);
      SKYC.hor.set(A.sky).lerp(tmpC.set('#f2c48d'), gold * 0.55);
      SKYC.sun.set('#fff1cf').lerp(tmpC.set('#ffb46a'), gold);
      sun.color.set(A.sunC).lerp(tmpC.set('#ffb46a'), gold * 0.75);
      sun.intensity = A.sun * (1 - gold * 0.15);
      hemi.color.set('#e8f1ff').lerp(tmpC.set('#ffe2bd'), gold * 0.6);
      paintSky(T.sunDir, T.wx === 'pluie' ? 0 : 0.6 + gold * 0.4);
      scene.fog.color.copy(SKYC.hor);
      scene.background.copy(SKYC.hor);
      const cp0 = T.camP;
      dome.position.copy(cp0);
      const sd = V2.copy(T.sunDir).multiplyScalar(3800).add(cp0);
      sunDisc.position.copy(sd);
      sunHalo.position.copy(V2.copy(T.sunDir).multiplyScalar(3900).add(cp0));
      sunDisc.lookAt(cp0);
      sunHalo.lookAt(cp0);
      sunDisc.visible = sunHalo.visible = T.wx !== 'pluie';
      sunHalo.material.color.copy(SKYC.sun);
      if (QL.name === 'haute') {
        // (voile de lumière quand la caméra regarde vers le soleil, plus fort le soir)
        camera.getWorldDirection(V1);
        const face = Math.pow(Math.max(0, V1.dot(T.sunDir)), 6);
        sunGlare.position.copy(V2.copy(T.sunDir).multiplyScalar(3950).add(cp0));
        sunGlare.lookAt(cp0);
        sunGlare.material.color.copy(SKYC.sun);
        sunGlare.material.opacity = T.wx === 'pluie' ? 0 : (0.12 + gold * 0.22) * (0.35 + face * 0.65);
      }
      // brume de vallée : en montagne, plus dense par temps froid ou humide, presque rien par la canicule
      mist.visible = T.mount > 0.3 && QL.horizon;
      if (mist.visible) {
        mistM.color.copy(SKYC.hor).lerp(tmpC.set('#ffffff'), 0.35);
        mistM.opacity = { pluie: 0.42, froid: 0.38, chaleur: 0.1 }[T.wx] ?? 0.26;
        const ly = look[1] - T.oy;
        mist.children.forEach(pl => {
          const u = pl.userData;
          const a = u.a + t * 0.006;
          pl.position.set(look[0] - T.ox + Math.cos(a) * u.r, ly - u.dy, look[2] - T.oz + Math.sin(a) * u.r);
          pl.scale.set(u.s, u.s * 0.7, 1);
        });
      }
      sunDisc.material.color.copy(SKYC.sun);
      // nuages : dérivent lentement autour de la caméra ; sous la pluie, plus bas et gris
      const wet = T.wx === 'pluie';
      cloudM.color.set(wet ? '#9aa3ad' : '#ffffff').lerp(tmpC.set('#ffd2a0'), gold * 0.5);
      clouds.position.set(cp0.x, cp0.y, cp0.z);
      clouds.children.forEach((cm, q) => {
        const u = cm.userData;
        const a = u.a + t * 0.004;
        cm.position.set(Math.cos(a) * u.r, wet ? u.y * 0.55 : u.y, Math.sin(a) * u.r);
        cm.visible = wet || q % 2 === 0 || T.wx === 'froid';
      });
    }
    const fk = ((T.atm && T.atm.fog) || 1) * QL.fog;
    const camD = T.camP.distanceTo(V2.set(look[0] - T.ox, look[1] - T.oy, look[2] - T.oz));
    scene.fog.near = (200 + camD) * fk;
    scene.fog.far = (1300 + camD * 2) * fk;
    // pluie : un bloc de 60 m autour du point visé, qui descend (et revient en haut)
    // (devant la caméra, sur 30 m : de loin, les gouttes formaient une grille)
    if (rain.visible) {
      camera.getWorldDirection(V1);
      rain.position.set(T.camP.x + V1.x * 18 - 15, T.camP.y + V1.y * 18 - 12, T.camP.z + V1.z * 18 - 15);
      rain.scale.set(30, 24, 30);
      if (play) rain.position.y -= ((t * 0.9) % 1) * 24 - 12;
    }
    // éoliennes qui tournent, drapeaux du public qui s'agitent
    for (const r of T.rotors || []) r.rotation.x = t * 1.3 + r.userData.ph;
    if (T.flags && play) {
      const F = T.flags;
      F.list.forEach(([q, hs], i) => {
        dummy.position.set(q[0], q[1], q[2]);
        dummy.rotation.set(0, q[3] + Math.sin(t * 6 + hs) * 0.5, Math.sin(t * 9 + hs) * 0.15);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        F.im.setMatrixAt(i, dummy.matrix);
      });
      F.im.instanceMatrix.needsUpdate = true;
    }
    if (QL.shadow) {
      // (ombres : la zone couverte suit le point visé, à la taille du plan)
      const L0 = V2.set(look[0] - T.ox, look[1] - T.oy, look[2] - T.oz);
      sun.target.position.copy(L0);
      sun.position.copy(T.sunDir).multiplyScalar(140).add(L0);
      const ext2 = clamp(span3 * 0.75 + 12, 20, 160);
      const sc2 = sun.shadow.camera;
      if (sc2.right !== ext2) {
        sc2.left = sc2.bottom = -ext2;
        sc2.right = sc2.top = ext2;
        sc2.near = 1;
        sc2.far = 400;
        sc2.updateProjectionMatrix();
      }
    }
    renderer.render(scene, camera);
    // ---- surimpression : étiquettes, jauges, bandeaux (mêmes dessins que la 2D) ----
    if (!ov) return;
    if (ov.width !== Math.round(W * dpr) || ov.height !== Math.round(H * dpr)) {
      ov.width = Math.round(W * dpr);
      ov.height = Math.round(H * dpr);
    }
    const c = ov.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    const V = new Vector3();
    const toScr = (x, y, z) => {
      V.set(x, y, z).project(camera);
      if (V.z > 1) return null;
      return [(V.x * 0.5 + 0.5) * W, (-V.y * 0.5 + 0.5) * H];
    };
    const pxPerM = (() => {
      const a = toScr(tgt.x - T.ox, lookY - T.oy, tgt.z - T.oz),
        b = toScr(tgt.x - T.ox, lookY - T.oy + 1, tgt.z - T.oz);
      return a && b ? Math.abs(a[1] - b[1]) : 4;
    })();
    const det = pxPerM >= 9;
    const labels = [];
    st.hits = [];
    const evOf = new Map((sim.skyEv || []).filter(e => e.id != null && sim.t - e.t <= 3).map(e => [e.id, e]));
    placed.forEach(([x, , G, , rr], i) => {
      if (!wp[i]) return;
      const s = toScr(wp[i][0], wp[i][1] + 1.0, wp[i][2]);
      if (!s || s[0] < -10 || s[0] > W + 10 || s[1] < -10 || s[1] > H + 10) return;
      if (x.id >= 0) st.hits.push([s[0], s[1], x.id]);
      // (noms au-dessus du casque : drawLabels écrit 14 px sous le point donné)
      const sh = toScr(wp[i][0], wp[i][1] + 1.75, wp[i][2]) || s;
      const ly = Math.min(s[1] - 6, sh[1] - 22);
      const me = x.player;
      const nm = rr ? rr.n : x.r ? riderName(x.r) : '';
      if (rr) labels.push([s[0], ly, nm, me ? '#fbcfe8' : '#e2e8f0', false]);
      else {
        if (det && me) drawGauge(c, x, s[0] - 8, ly - 4);
        if (me && st.span < 420) labels.push([s[0], ly, nm, '#fbcfe8', false]);
        else if (sim.favs.has(x.id) && st.span < 170) labels.push([s[0], ly, '★ ' + nm, '#e2e8f0', false]);
        else if (det && G && G.riders.length <= 12) labels.push([s[0], ly, nm, '#cbd5e1', false]);
        if (G && G.attacker === x && G.burst > 0) labels.push([s[0], ly - 6, '⚡', '#fde047', true]);
        else if (evOf.has(x.id) && evOf.get(x.id).kind !== 'reprise')
          labels.push([s[0], ly - 6, (SKY_EV[evOf.get(x.id).kind] || SKY_EV.moment)[0], '#fde68a', true]);
      }
    });
    const used = [];
    drawGroupTags(
      c,
      sim,
      groups
        .map(g => {
          const p = g.front.p;
          const s = toScr(p.x - T.ox, p.y - T.oy + 2.2, p.z - T.oz);
          return s ? { ...g, sx: s[0], sy: s[1] } : null;
        })
        .filter(Boolean),
      used,
      W,
      padR,
      H0,
      4
    );
    drawLabels(c, labels, used, W);
    drawHud(c, W, H, sim, cam, st, fKm, G0, rep);
    // (« habillage » télé : le plan en cours, en bas à droite ; RALENTI pendant le ralenti du sprint)
    const TAG = {
      helico: '🚁 HÉLICO',
      moto: '🏍️ MOTO',
      cote: '🎥 BORD DE ROUTE',
      large: '🚁 PLAN LARGE',
      fixe: '📷 CAMÉRA FIXE',
      front: "📷 LIGNE D'ARRIVÉE",
      ligne: '⏱️ RALENTI',
      dessus: '⏱️ RALENTI · VUE DU CIEL',
      dos: '⏱️ RALENTI · DANS LA ROUE',
      peloton: '🏍️ DANS LE PELOTON',
      sommet: '📷 SOMMET DU COL',
    };
    const tg = st.sprint && st.sprint.slow && !st.sprint.pass ? '⏱️ RALENTI' : TAG[shot];
    if (tg) {
      c.font = '700 11px "Barlow Semi Condensed", sans-serif';
      const tw = c.measureText(tg).width + 14;
      c.fillStyle = st.sprint && st.sprint.slow ? 'rgba(220,38,38,0.9)' : 'rgba(15,19,26,0.75)';
      c.fillRect(W - tw - 8, H - 26, tw, 18);
      c.fillStyle = '#f5f7fa';
      c.textBaseline = 'middle';
      c.fillText(tg, W - tw - 1, H - 16.5);
      c.textBaseline = 'alphabetic';
    }
  }
  return {
    draw,
    fps: QL.fps,
    stats: () => ({
      buildMs: T.buildMs,
      stepMs: T.stepMs,
      rotors: (T.rotors || []).length,
      flags: T.flags ? T.flags.list.length : 0,
      smokes: T.smokes ? T.smokes.length : 0,
      puffs: puffs.n,
      quality: QL.name,
    }),

    dispose() {
      renderer.dispose();
      renderer.forceContextLoss && renderer.forceContextLoss();
    },
  };
}
// (pour les tests : mesure du temps de calcul d'une image, tests/ui_3d.py)
if (typeof window !== 'undefined') window.createSky3DForTest = createSky3D;
