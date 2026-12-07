/* ==========================================================================
   Générateur des textures et fonds de carte (Node, sans dépendance).

   Usage :  node tools/generer-textures.mjs <dossier de sortie> [nom ...]
   Sort des PNG ; voir README.md pour la conversion en JPEG.

   Chaque image part de deux couches : une couleur (albédo) et une HAUTEUR.
   De la hauteur on déduit la normale (relief), l'occlusion ambiante (creux
   sombres) et les ombres portées, puis on éclaire le tout depuis le haut-gauche.
   Le rendu est calculé en double résolution, puis fini dans le style des cartes
   de livres de jeu de rôle : contours à l'encre, aplats peints, teintes sépia et
   page de parchemin (roche hachurée autour des souterrains).
   Unité de distance : la case de jeu.   Essai rapide :  PPC=40 node tools/…
   ========================================================================== */
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import { join } from 'node:path';

const OUT = process.argv[2] || 'sortie';
const ONLY = process.argv.slice(3);
mkdirSync(OUT, { recursive: true });

/* ---------- Bruits (périodiques : PER cases) ---------- */
let PER = 4096;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const mod = (a, n) => ((a % n) + n) % n;
function hash(x, y, s) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h = Math.imul(h ^ (h >>> 15), 1911520717);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vn(x, y, p, s) {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const xa = mod(x0, p), xb = mod(x0 + 1, p), ya = mod(y0, p), yb = mod(y0 + 1, p);
  const a = hash(xa, ya, s), b = hash(xb, ya, s), c = hash(xa, yb, s), d = hash(xb, yb, s);
  return mix(mix(a, b, ux), mix(c, d, ux), uy);
}
/** Bruit fractal : f = fréquence par case. */
function fbm(x, y, f, oct, s) {
  let v = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { v += a * vn(x * f, y * f, PER * f, s + i * 17); n += a; a *= 0.5; f *= 2; }
  return v / n;
}
/** Cellules de Worley : [distance 1, distance 2, identifiant]. */
const _w = [0, 0, 0];
function worley(x, y, f, s) {
  x *= f; y *= f; const p = PER * f, ix = Math.floor(x), iy = Math.floor(y);
  let d1 = 9, d2 = 9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = mod(ix + i, p), cy = mod(iy + j, p);
    const dx = ix + i + hash(cx, cy, s) - x, dy = iy + j + hash(cx, cy, s + 1) - y, d = Math.hypot(dx, dy);
    if (d < d1) { d2 = d1; d1 = d; id = hash(cx, cy, s + 2); } else if (d < d2) d2 = d;
  }
  _w[0] = d1; _w[1] = d2; _w[2] = id; return _w;
}

/* ---------- Matières : renvoient [hauteur, r, g, b] ---------- */
const o = [0, 0, 0, 0];
const ret = (h, r, g, b, k = 1) => { o[0] = h; o[1] = r * k; o[2] = g * k; o[3] = b * k; return o; };

const M = {
  /** Dalles calées sur la grille : entières, coupées en deux ou en quatre ; fêlures et mousse. */
  dalles(x, y) {
    const wx = x + (fbm(x, y, 4, 2, 3) - 0.5) * 0.035, wy = y + (fbm(x, y, 4, 2, 9) - 0.5) * 0.035, cx = Math.floor(wx), cy = Math.floor(wy), v = hash(mod(cx, PER), mod(cy, PER), 5);
    let u = wx - cx, t = wy - cy, w = 1, h = 1, sub = 0;
    if (v > 0.8 || (v > 0.3 && v < 0.55)) { h = 0.5; if (t >= 0.5) { t -= 0.5; sub = 1; } }
    if (v >= 0.55) { w = 0.5; if (u >= 0.5) { u -= 0.5; sub += 2; } }
    const id = hash(mod(cx, PER), mod(cy, PER), 50 + sub), g = fbm(x, y, 8, 4, 21), st = fbm(x, y, 1, 3, 40), d = Math.min(u, w - u, t, h - t) + (fbm(x, y, 8, 2, 23) - 0.5) * 0.02;
    const wl = worley(x + g * 0.15, y + st * 0.2, 1, 27), crack = id > 0.62 ? sstep(0, 0.022, wl[1] - wl[0]) : 1, e = sstep(0.006, 0.04, d) * mix(0.45, 1, crack);
    const moss = sstep(0.56, 0.7, st) * (1 - sstep(0.0, 0.14, d)) * 0.7, k = (0.82 + 0.24 * id) * mix(0.4, 1, e) * (0.74 + 0.46 * g) * (0.82 + 0.34 * st);
    return ret(0.045 * e * (0.75 + 0.4 * id) + 0.018 * g, mix(0.60 + 0.04 * id, 0.36, moss), mix(0.56, 0.42, moss), mix(0.50 - 0.04 * id, 0.22, moss), k);
  },
  pierres(x, y) {
    const w = worley(x + (fbm(x, y, 3, 2, 8) - 0.5) * 0.2, y, 2, 30), e = sstep(0.02, 0.2, w[1] - w[0]), id = w[2], g = fbm(x, y, 8, 4, 11);
    return ret(0.13 * e * (0.6 + 0.4 * id) + 0.03 * g, 0.50, 0.44, 0.39, (0.65 + 0.4 * id) * mix(0.3, 1, e) * (0.65 + 0.6 * g));
  },
  briques(x, y) {
    const row = Math.floor(y * 4), u = x * 2 + (row & 1) * 0.5 + (fbm(x, y, 4, 2, 2) - 0.5) * 0.06, col = Math.floor(u), id = hash(mod(col, PER * 2), mod(row, PER * 4), 7);
    const fx = (u - col) / 2, fy = y - row / 4, d = Math.min(fx, 0.5 - fx, fy, 0.25 - fy) + (fbm(x, y, 8, 2, 90) - 0.5) * 0.02;
    const e = sstep(0.006, 0.035, d), g = fbm(x, y, 8, 4, 33);
    return ret(0.07 * e * (0.6 + 0.5 * id) + 0.03 * g, 0.50 + 0.06 * id, 0.42, 0.36, (0.65 + 0.45 * id) * mix(0.35, 1, e) * (0.65 + 0.6 * g));
  },
  planches(x, y) {
    const row = Math.floor(y * 3), off = hash(0, mod(row, PER * 3), 3) * 4, u = (x + off) / 4, col = Math.floor(u), id = hash(col, mod(row, PER * 3), 14);
    const fx = (u - col) * 4, fy = y - row / 3, d = Math.min(fx, 4 - fx, fy, 1 / 3 - fy), e = sstep(0.004, 0.022, d);
    const grain = fbm(x * 0.5 + id * 9, y * 8 + fbm(x, y, 1, 2, 77) * 2, 2, 4, 50 + Math.floor(id * 9));
    const nail = Math.hypot(Math.min(fx, 4 - fx) - 0.07, Math.abs(fy - 1 / 6) - 0.09) < 0.014 ? 0.4 : 1;
    return ret(0.03 * e + 0.014 * grain, 0.54, 0.385, 0.25, (0.68 + 0.36 * id) * mix(0.35, 1, e) * (0.62 + 0.66 * grain) * nail);
  },
  herbe(x, y) {
    const a = fbm(x, y, 0.5, 4, 4), b = fbm(x * 1.6, y * 0.8, 16, 3, 6), c = fbm(x, y, 4, 3, 19);
    const t = sstep(0.3, 0.7, a * 0.6 + c * 0.4);
    return ret(0.05 * b + 0.05 * c, mix(0.20, 0.38, t), mix(0.34, 0.47, t), mix(0.13, 0.17, t), 0.55 + 0.8 * b);
  },
  terre(x, y) {
    const a = fbm(x, y, 1, 4, 61), g = fbm(x, y, 8, 3, 62), w = worley(x, y, 4, 63);
    const sz = 0.14 + 1.1 * (w[2] - 0.72), stone = w[2] > 0.72 ? sstep(sz, sz * 0.55, w[0] + (g - 0.5) * 0.3) : 0, k = (0.65 + 0.4 * a) * (0.68 + 0.55 * g);
    return ret(0.03 * g + 0.04 * a + 0.05 * stone, mix(0.52, 0.56, stone), mix(0.39, 0.51, stone), mix(0.25, 0.44, stone), k);
  },
  roche(x, y) {
    const n = fbm(x, y, 1, 5, 70), w = worley(x + n * 0.9, y + n * 0.8, 0.5, 71), crack = mix(1, sstep(0.0, 0.03, w[1] - w[0]), sstep(0.42, 0.56, fbm(x, y, 1, 2, 75))), g = fbm(x, y, 8, 3, 72);
    return ret(0.14 * n + 0.025 * crack + 0.025 * g, 0.47, 0.44, 0.44, (0.5 + 0.6 * n) * mix(0.6, 1, crack) * (0.75 + 0.45 * g));
  },
  eau(x, y) {
    // rides peintes : crêtes d'un bruit déformé, interrompues par endroits
    const q = fbm(x, y, 1, 3, 80), n = fbm(x, y, 2, 4, 83), f = fbm(x, y * 2, 4, 3, 86);
    const c = Math.pow(1 - Math.abs(2 * fbm(x + q * 0.8, y * 2 + q * 0.6, 1, 3, 81) - 1), 14) * sstep(0.35, 0.65, fbm(x, y, 2, 2, 85));
    return ret(0.03 * n + 0.02 * c, 0.15 + 0.2 * c + 0.07 * n, 0.31 + 0.22 * c + 0.12 * n + 0.05 * f, 0.35 + 0.2 * c + 0.12 * n + 0.06 * f);
  },
  neige(x, y) {
    const n = fbm(x, y, 0.5, 4, 110), d = fbm(x, y * 2, 2, 3, 111), g = fbm(x, y, 16, 2, 112);
    return ret(0.2 * n + 0.045 * d + 0.01 * g, 0.83, 0.87, 0.93, 0.62 + 0.26 * n + 0.16 * d + 0.07 * g);
  },
  glace(x, y) {
    const n = fbm(x, y, 1, 4, 115), w = worley(x + n * 0.7, y + n * 0.6, 0.75, 116), c = sstep(0.03, 0, w[1] - w[0]) * sstep(0.36, 0.5, fbm(x, y, 1, 2, 117)), m = sstep(0.5, 0.75, fbm(x, y, 2, 3, 118));
    return ret(0.012 * n, mix(0.30 + 0.16 * n, 0.85, Math.max(c, m * 0.35)), mix(0.50 + 0.14 * n, 0.92, Math.max(c, m * 0.35)), mix(0.60 + 0.12 * n, 0.96, Math.max(c, m * 0.35)), 0.95);
  },
  /** Croûte noire fendue : la roche fondue luit dans les fentes. */
  lave(x, y) {
    const n = fbm(x, y, 1, 4, 120), w = worley(x + n * 0.9, y + n * 0.8, 1.5, 121), e = w[1] - w[0], f = fbm(x, y, 4, 4, 122), k = clamp(1.12 - e * 3.1 + (f - 0.5) * 1.5 + (w[2] > 0.7 ? 0.35 : 0));
    return ret(0.07 * (1 - k) * (0.5 + f), mix(0.17 + 0.12 * f, 2.3, k ** 1.3), mix(0.10 + 0.07 * f, 1.25, k ** 2.4), mix(0.09 + 0.05 * f, 0.34, k ** 5));
  },
  sable(x, y) {
    const q = fbm(x, y, 1, 3, 130), a = fbm(x, y, 0.5, 3, 131), r = 0.5 + 0.5 * Math.sin((y * 3 + q * 2.2) * 2 * Math.PI), g = fbm(x, y, 16, 2, 132), s = r * sstep(0.35, 0.6, a);
    return ret(0.03 * s + 0.05 * a + 0.012 * g, 0.74, 0.60, 0.40, (0.72 + 0.28 * a) * (0.88 + 0.12 * s) * (0.82 + 0.34 * g));
  },
  /** Comme les planches, mais répétable. */
  parquet(x, y) {
    const row = Math.floor(y * 3), id = hash(0, mod(row, PER * 3), 14), fx = mod(x + Math.floor(id * 8) / 2, 4), fy = y - row / 3, e = sstep(0.004, 0.022, Math.min(fx, 4 - fx, fy, 1 / 3 - fy));
    const g = fbm(x + id * 9, y * 8 + fbm(x, y, 1, 2, 77) * 2, 1, 5, 50 + Math.floor(id * 9));
    return ret(0.03 * e + 0.014 * g, 0.54, 0.385, 0.25, (0.68 + 0.36 * id) * mix(0.35, 1, e) * (0.55 + 0.8 * g));
  },
  /** Cuir sombre des panneaux de l'interface. */
  cuir(x, y) {
    const b = fbm(x, y, 1, 4, 151), w = worley(x + b * 0.2, y + fbm(x, y, 2, 2, 152) * 0.1, 16, 153), e = sstep(0.02, 0.34, w[1] - w[0]), wear = sstep(0.56, 0.75, fbm(x, y, 2, 4, 154));
    const c = worley(x + fbm(x, y, 2, 3, 155) * 0.5, y, 1, 156), fold = sstep(0, 0.05, c[1] - c[0]);
    return ret(0.016 * e + 0.012 * fold + 0.02 * b, 0.215 + 0.07 * wear, 0.135 + 0.05 * wear, 0.08 + 0.03 * wear, (0.72 + 0.5 * b) * mix(0.62, 1, e) * mix(0.72, 1, fold));
  },
  basalte(x, y) { const n = fbm(x, y, 1, 3, 73); M.roche(x, y); for (let c = 1; c < 4; c++) o[c] *= 0.5 + 0.2 * n; o[1] *= 1.04; return o; },
  paves(x, y) {
    const w = worley(x + (fbm(x, y, 3, 2, 8) - 0.5) * 0.15, y, 4, 140), e = sstep(0.04, 0.3, w[1] - w[0]), id = w[2], g = fbm(x, y, 8, 3, 141), a = fbm(x, y, 1, 3, 142);
    return ret(0.07 * e + 0.02 * g, 0.55 + 0.05 * id, 0.50, 0.44, (0.68 + 0.36 * id) * mix(0.34, 1, e) * (0.66 + 0.5 * g) * (0.8 + 0.35 * a));
  }
};

/* ==========================================================================
   Matières des tuiles de la carte (4 × 4 cases répétables, 256 px par case).
   Bruit plus doux que fbm : interpolation quintique et une octave sur deux
   en diagonale, ce qui efface l'aspect « pixels carrés ». Toujours périodique.
   ========================================================================== */
function vq(x, y, p, s) {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10), uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const xa = mod(x0, p), xb = mod(x0 + 1, p), ya = mod(y0, p), yb = mod(y0 + 1, p);
  return mix(mix(hash(xa, ya, s), hash(xb, ya, s), ux), mix(hash(xa, yb, s), hash(xb, yb, s), ux), uy);
}
/** Comme fbm, sans grille visible. Les entrées doivent rester des multiples entiers de x et y. */
function nz(x, y, f, oct, s) {
  let v = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) {
    const p = PER * f;
    v += a * (i & 1 ? vq((x + y) * f * 0.5, (y - x) * f * 0.5 + 0.37, Math.max(1, Math.round(p * 0.5)), s + i * 17) : vq(x * f, y * f, p, s + i * 17));
    n += a; a *= 0.5; f *= 2;
  }
  return v / n;
}
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const ret3 = (h, c, k = 1) => ret(h, c[0], c[1], c[2], k);

const T = {
  /** Mur vu de dessus : gros blocs de pierre taillée, longueurs variées, arêtes usées et ébréchées. */
  mur(x, y) {
    const row = Math.floor(y * 3), ry = mod(row, 12), K = 1.5, lx = x * K + hash(1, ry, 401) * 6, c = Math.floor(lx);
    const jit = (i) => 0.36 * (hash(mod(i, 6), ry, 402) - 0.5);
    let cc = c, a = c + jit(c);
    if (lx < a) { cc = c - 1; a = cc + jit(cc); }
    const b = cc + 1 + jit(cc + 1), id = hash(mod(cc, 6), ry, 403), id2 = hash(mod(cc, 6), ry, 404);
    const rough = (nz(x, y, 6, 3, 405) - 0.5) * 0.05 + (nz(x, y, 24, 2, 406) - 0.5) * 0.014;
    const d = Math.min((lx - a) / K, (b - lx) / K, y - row / 3, (row + 1) / 3 - y) + rough;
    const chip = sstep(0.6, 0.72, nz(x, y, 4, 3, 407)) * (1 - sstep(0.015, 0.08, d));
    const bevel = sstep(0, 0.06, d) * (1 - 0.85 * chip), surf = nz(x + id * 3, y, 3, 5, 408), pw = worley(x, y, 12, 409), pit = sstep(0.1, 0.04, pw[0]) * (pw[2] > 0.85 ? 1 : 0);
    const stone = lerp3(lerp3([0.40, 0.40, 0.40], [0.49, 0.43, 0.36], id), [0.29, 0.27, 0.25], id2 * 0.55);      // plus sombre que le sol : le mur se lit tout de suite
    const soot = sstep(0.55, 0.78, nz(x, y, 0.75, 3, 410)) * 0.4, moss = sstep(0.68, 0.8, nz(x, y, 1, 4, 411)) * (1 - sstep(0.02, 0.12, d));
    const col = lerp3(lerp3([0.22, 0.2, 0.18], stone, sstep(0, 0.025, d)), [0.3, 0.36, 0.18], moss * 0.8);
    return ret3(0.07 * bevel + 0.014 * surf - 0.012 * pit + 0.01 * id, col, 0.74 * (0.78 + 0.4 * surf) * (1 - soot) * mix(0.5, 1, bevel) * (1 - 0.35 * pit));
  },
  /** Dalles calées sur la grille, chacune de sa teinte ; joints salis, arêtes usées, fêlures, mousse. */
  dalles(x, y) {
    const wx = x + (nz(x, y, 4, 2, 3) - 0.5) * 0.03, wy = y + (nz(x, y, 4, 2, 9) - 0.5) * 0.03, cx = Math.floor(wx), cy = Math.floor(wy), v = hash(mod(cx, PER), mod(cy, PER), 5);
    let u = wx - cx, t = wy - cy, w = 1, h = 1, sub = 0;
    if (v > 0.8 || (v > 0.3 && v < 0.55)) { h = 0.5; if (t >= 0.5) { t -= 0.5; sub = 1; } }
    if (v >= 0.55) { w = 0.5; if (u >= 0.5) { u -= 0.5; sub += 2; } }
    const id = hash(mod(cx, PER), mod(cy, PER), 50 + sub), id2 = hash(mod(cx, PER), mod(cy, PER), 60 + sub);
    const g = nz(x, y, 6, 5, 21), st = nz(x, y, 1, 3, 40), big = nz(x, y, 0.5, 3, 41);
    const d = Math.min(u, w - u, t, h - t) + (nz(x, y, 10, 2, 23) - 0.5) * 0.022;
    const wl = worley(x + g * 0.15, y + st * 0.2, 1, 27), crack = id > 0.64 ? sstep(0, 0.02, wl[1] - wl[0]) : 1;
    const bevel = sstep(0.004, 0.07, d), pw = worley(x, y, 16, 24), pit = sstep(0.09, 0.03, pw[0]) * (pw[2] > 0.6 ? 1 : 0);
    const seam = 1 - sstep(0, 0.09, d), moss = sstep(0.6, 0.74, st) * seam;
    let col = lerp3([0.63, 0.59, 0.53], [0.52, 0.53, 0.55], id2);
    col = lerp3(col, [0.44, 0.40, 0.35], sstep(0.55, 0.85, nz(x, y, 2, 3, 42)) * 0.6);      // usure, taches
    col = lerp3(lerp3(col, [0.3, 0.25, 0.19], seam * 0.6), [0.33, 0.41, 0.19], moss * 0.85);
    return ret3(0.05 * bevel * crack + 0.016 * g - 0.01 * pit, col, (0.84 + 0.2 * id) * (0.78 + 0.4 * g) * (0.86 + 0.28 * big) * mix(0.42, 1, bevel * crack) * (1 - 0.3 * pit));
  },
  /** Plancher : lames de deux cases, fil du bois, nœuds rares, clous aux extrémités, usure au milieu. */
  planches(x, y) {
    const row = Math.floor(y * 3), ry = mod(row, 12), u = (x + hash(0, ry, 3) * 4) / 2, col = Math.floor(u), id = hash(mod(col, 2), ry, 14), id2 = hash(mod(col, 2), ry, 15);
    const fx = (u - col) * 2, fy = y - row / 3, d = Math.min(fx, 2 - fx, fy, 1 / 3 - fy), gap = sstep(0.003, 0.02, d);
    const warp = nz(x, y * 6, 1, 4, 60 + Math.floor(id * 9)), lines = Math.abs(Math.sin((y * 21 + warp * 5 + id * 7) * Math.PI));
    const grain = 0.5 + 0.5 * nz(x, y * 12, 2, 3, 70 + Math.floor(id * 9)), streak = lines ** 0.35;
    const kx = 0.4 + id2 * 1.2, knot = id2 > 0.7 ? Math.hypot((fx - kx) * 3, (fy - 1 / 6) * 9) : 9, ring = knot < 1 ? 0.55 + 0.45 * Math.abs(Math.sin(knot * 9)) : 1;
    const nail = [0.08, 1.92].some((n) => [1 / 12, 3 / 12].some((m) => Math.hypot(fx - n, fy - m) < 0.017)) ? 1 : 0;
    const tone = lerp3([0.64, 0.45, 0.27], [0.42, 0.27, 0.15], id * 0.8), wear = nz(x, y, 0.5, 3, 75);
    const c = nail ? [0.25, 0.24, 0.24] : lerp3(lerp3(tone, [0.34, 0.21, 0.12], 1 - streak * 0.7), [0.24, 0.14, 0.08], knot < 0.35 ? 0.7 : 0);
    return ret3(0.035 * gap + 0.01 * grain + (nail ? 0.012 : 0), c, (0.78 + 0.3 * grain) * (0.88 + 0.24 * wear) * mix(0.25, 1, gap) * ring * (1 - 0.15 * sstep(0.02, 0.0, d)));
  },
  /** Herbe : touffes serrées, éclairées par-dessus ; zones sèches, terre qui affleure, petites fleurs. */
  herbe(x, y) {
    const patch = nz(x, y, 0.5, 4, 5), mott = nz(x, y, 2, 4, 6), dry = sstep(0.6, 0.8, nz(x, y, 1, 3, 7)), soil = sstep(0.3, 0.17, patch + (nz(x, y, 8, 2, 8) - 0.5) * 0.25);
    const wx = (nz(x, y, 4, 2, 9) - 0.5) * 0.06, a = worley(x + wx, y, 9, 31), ta = sstep(0.62, 0.05, a[0]) * (0.6 + 0.6 * a[2]);
    const b = worley(x - wx, y + 0.31, 17, 32), tb = sstep(0.6, 0.05, b[0]) * (0.5 + 0.7 * b[2]), c2 = worley(x, y, 36, 35), tc = sstep(0.55, 0.1, c2[0]);
    const tuft = Math.max(ta, tb * 0.9) * 0.75 + tc * 0.25, lit = sstep(0.3, 0.95, tuft);
    let c = lerp3([0.12, 0.22, 0.07], [0.38, 0.52, 0.17], lit);
    c = lerp3(c, [0.27, 0.38, 0.12], mott * 0.35);
    c = lerp3(c, lerp3([0.38, 0.38, 0.16], [0.66, 0.6, 0.3], lit), dry * 0.65);
    c = lerp3(c, [0.36, 0.27, 0.17], soil * 0.8);
    const fw = worley(x, y, 5, 34), flower = fw[2] > 0.9 && fw[0] < 0.06 ? sstep(0.06, 0.03, fw[0]) : 0, pal = [[0.96, 0.94, 0.86], [0.97, 0.82, 0.25], [0.72, 0.56, 0.92]][Math.floor(fw[2] * 30) % 3];
    if (flower && soil < 0.5) c = lerp3(c, pal, flower);
    return ret3(0.07 * tuft + 0.03 * patch + 0.02 * flower, c, (0.72 + 0.42 * tuft) * (0.86 + 0.28 * mott));
  },
  /** Chemin de terre battue : fentes sèches, cailloux de tailles et couleurs variées, à moitié enfoncés. */
  terre(x, y) {
    const a = nz(x, y, 1, 4, 61), g = nz(x, y, 8, 3, 62), cr = worley(x + a * 0.3, y, 1.5, 64), crack = 0.5 * sstep(0.02, 0, cr[1] - cr[0]) * sstep(0.55, 0.7, nz(x, y, 1, 2, 65));
    let h = 0.03 * g + 0.04 * a - 0.02 * crack, c = lerp3([0.52, 0.39, 0.25], [0.42, 0.31, 0.2], sstep(0.35, 0.7, a)), k = (0.8 + 0.3 * g) * (1 - 0.45 * crack);
    for (const [f, s, p] of [[3, 63, 0.9], [7, 66, 0.88], [16, 67, 0.86]]) {
      const w = worley(x + (g - 0.5) * 0.08, y, f, s);
      if (w[2] < p) continue;
      const r = 0.22 + 0.25 * hash(Math.floor(w[2] * 1e6), f, s), q = sstep(r, r * 0.65, w[0]);
      if (q <= 0) continue;
      const pc = lerp3([0.6, 0.56, 0.5], [0.5, 0.42, 0.34], hash(Math.floor(w[2] * 1e6), 2, s));
      h = mix(h, 0.04 + 0.05 * (1 - w[0] / r) * (3 / f), q); c = lerp3(c, pc, q); k = mix(k, 0.75 + 0.35 * g, q);
    }
    return ret3(h, c, k);
  },
  /** Eau profonde : fonds plus ou moins sombres et réseau de reflets lumineux. */
  eau(x, y) {
    const q = nz(x, y, 1, 3, 80), depth = nz(x, y, 0.5, 4, 81);
    const c1 = worley(x + q * 0.5, y + q * 0.4, 2, 82), e1 = c1[1] - c1[0], c2 = worley(x - q * 0.3, y + q * 0.5, 4, 83);      // worley rend toujours le même tableau
    const wid = 0.03 + 0.06 * nz(x, y, 2, 2, 86), caus = Math.max(sstep(wid, 0, e1), 0.35 * sstep(wid * 0.6, 0, c2[1] - c2[0])) * sstep(0.3, 0.75, nz(x, y, 1, 3, 84));
    const c = lerp3([0.04, 0.15, 0.22], [0.13, 0.35, 0.38], sstep(0.25, 0.8, depth)), sp = worley(x, y, 22, 85), spark = sp[2] > 0.92 ? sstep(0.06, 0.01, sp[0]) : 0;
    return ret3(0.02 * q + 0.01 * caus, [c[0] + 0.22 * caus + 0.5 * spark, c[1] + 0.32 * caus + 0.5 * spark, c[2] + 0.3 * caus + 0.45 * spark]);
  },
  /** Lave : croûte noire fendue ; la roche en fusion luit dans les fentes et les mares. */
  lave(x, y) {
    const n = nz(x, y, 1, 4, 120), w = worley(x + n * 0.8, y + n * 0.7, 1.5, 121), f = nz(x, y, 4, 4, 122), e = w[1] - w[0] + (f - 0.5) * 0.07;
    const crack = sstep(0.075, 0.0, e), glow = sstep(0.2, 0.0, e), pool = sstep(0.68, 0.8, nz(x, y, 0.5, 3, 123)), hot = Math.max(crack, pool);
    const crust = lerp3([0.12, 0.09, 0.08], [0.3, 0.27, 0.25], sstep(0.55, 0.85, nz(x, y, 8, 3, 124)) * 0.7);
    const fire = lerp3([1.4, 0.38, 0.06], [2.6, 1.7, 0.55], hot ** 1.6), t = Math.max(hot, glow * 0.45 * (0.6 + 0.6 * f));
    return ret3(0.06 * (1 - t) * (0.6 + 0.6 * f), lerp3(crust, fire, t), 1);
  },
  /** Neige : congères et rides de vent ; quelques cristaux qui brillent. */
  neige(x, y) {
    const n = nz(x, y, 0.5, 5, 110), r = nz(x, y * 3, 2, 3, 111), g = nz(x, y, 16, 2, 112), sp = worley(x, y, 26, 113), spark = sp[2] > 0.88 ? sstep(0.05, 0.01, sp[0]) : 0;
    return ret3(0.55 * n + 0.07 * r + 0.01 * g, [0.88 + 0.4 * spark, 0.91 + 0.4 * spark, 0.96 + 0.4 * spark], 0.84 + 0.08 * g + 0.08 * r);
  },
  /** Sable : rides, grain fin, coquillages et graviers rares. */
  sable(x, y) {
    const q = nz(x, y, 1, 3, 130), a = nz(x, y, 0.5, 3, 131), r = 0.5 + 0.5 * Math.sin((y * 3 + q * 2.2) * 2 * Math.PI), g = nz(x, y, 24, 2, 132), s = r * sstep(0.35, 0.6, a);
    const c = lerp3([0.78, 0.64, 0.43], [0.68, 0.53, 0.34], sstep(0.3, 0.7, a));
    const w = worley(x, y, 4, 133), peb = w[2] > 0.85 ? sstep(0.09, 0.05, w[0]) : 0;
    return ret3(0.035 * s + 0.05 * a + 0.01 * g + 0.02 * peb, peb ? lerp3(c, [0.85, 0.8, 0.72], peb) : c, (0.78 + 0.22 * a) * (0.86 + 0.14 * s) * (0.88 + 0.24 * g));
  },
  /** Paroi rocheuse : couches inclinées, fractures, lichen. */
  roche(x, y) {
    const n = nz(x, y, 1, 5, 70), s = y * 3 + x * 0.5 + n * 1.6, layer = Math.floor(s), fl = s - layer, id = hash(mod(layer, 14), 0, 71);
    const w = worley(x + n * 0.5, y, 1, 72), frac = sstep(0.03, 0, w[1] - w[0]) * sstep(0.45, 0.6, nz(x, y, 1, 2, 73));
    const g = nz(x, y, 8, 3, 74), lich = sstep(0.68, 0.78, nz(x, y, 2, 3, 75));
    let c = lerp3([0.44, 0.42, 0.40], [0.52, 0.45, 0.37], id);
    c = lerp3(c, [0.55, 0.56, 0.34], lich * 0.7);
    return ret3(0.12 * n + 0.04 * sstep(0, 0.15, fl) * sstep(1, 0.8, fl) - 0.03 * frac + 0.015 * g, c, (0.72 + 0.4 * g) * (0.75 + 0.35 * id) * (1 - 0.6 * frac) * mix(0.7, 1, sstep(0, 0.08, fl)));
  },
  /** Cuir des panneaux : grain fin et discret, plis doux, parties plus usées. */
  cuir(x, y) {
    const b = nz(x, y, 1, 4, 151), w = worley(x + b * 0.1, y, 48, 153), wear = sstep(0.55, 0.78, nz(x, y, 1, 4, 154));
    const e = sstep(0.0, 0.3, w[1] - w[0]), fw = worley(x + nz(x, y, 2, 3, 155) * 0.5, y, 1, 156), fold = sstep(0, 0.04, fw[1] - fw[0]);
    return ret3(0.006 * e + 0.01 * fold + 0.02 * b, [0.22 + 0.07 * wear, 0.14 + 0.05 * wear, 0.08 + 0.03 * wear], (0.8 + 0.35 * b) * mix(0.86, 1, e) * mix(0.8, 1, fold));
  }
};

/* ---------- Toile : hauteur + couleur + alpha + lumières ---------- */
const SS = 2;                              // suréchantillonnage : bords lisses
function canvas(cw, ch, ppc, wrap = false) {
  ppc *= SS;
  const w = Math.round(cw * ppc), h = Math.round(ch * ppc), n = w * h;
  return { w, h, ppc, wrap, H: new Float32Array(n), C: new Float32Array(n * 3), A: new Float32Array(n).fill(1), lights: [] };
}
function paint(m, fn) {
  for (let j = 0, i = 0; j < m.h; j++) for (let k = 0; k < m.w; k++, i++) {
    const r = fn((k + 0.5) / m.ppc, (j + 0.5) / m.ppc);
    if (r) { m.H[i] = r[0]; m.C[i * 3] = r[1]; m.C[i * 3 + 1] = r[2]; m.C[i * 3 + 2] = r[3]; }
  }
}
/** Objet posé : fn(dx, dy) → couverture 0–1 (et remplit `o`), dans un rayon R autour de (cx, cy). */
function stamp(m, cx, cy, R, fn, base = null) {
  const p = m.ppc, x0 = Math.max(0, Math.floor((cx - R) * p)), x1 = Math.min(m.w, Math.ceil((cx + R) * p));
  const y0 = Math.max(0, Math.floor((cy - R) * p)), y1 = Math.min(m.h, Math.ceil((cy + R) * p));
  for (let j = y0; j < y1; j++) for (let k = x0; k < x1; k++) {
    const i = j * m.w + k, a = fn((k + 0.5) / p - cx, (j + 0.5) / p - cy);
    if (!(a > 0)) continue;
    m.H[i] = base === null ? mix(m.H[i], o[0], a) : Math.max(m.H[i], mix(m.H[i], o[0], a));
    for (let c = 0; c < 3; c++) m.C[i * 3 + c] = mix(m.C[i * 3 + c], o[c + 1], a);
    m.A[i] = Math.max(m.A[i], a);
  }
}
function blur(m, r) {
  let a = m.H, b = new Float32Array(a.length); const { w, h } = m;
  const at = m.wrap ? (v, n) => mod(v, n) : (v, n) => (v < 0 ? 0 : v >= n ? n - 1 : v);
  for (let pass = 0; pass < 2; pass++) {
    const t = new Float32Array(a.length);
    for (let j = 0; j < h; j++) { let s = 0; for (let k = -r; k <= r; k++) s += a[j * w + at(k, w)]; for (let k = 0; k < w; k++) { t[j * w + k] = s / (2 * r + 1); s += a[j * w + at(k + r + 1, w)] - a[j * w + at(k - r, w)]; } }
    b = new Float32Array(a.length);
    for (let k = 0; k < w; k++) { let s = 0; for (let j = -r; j <= r; j++) s += t[at(j, h) * w + k]; for (let j = 0; j < h; j++) { b[j * w + k] = s / (2 * r + 1); s += t[at(j + r + 1, h) * w + k] - t[at(j - r, h) * w + k]; } }
    a = b;
  }
  return a;
}
/** Éclaire la toile et l'écrit en PNG. */
function render(m, name, { amb = [0.5, 0.5, 0.56], sun = [0.85, 0.8, 0.7], relief = 1, shadow = true, ink = 1, page = false, outside = null, net = false, look = null } = {}) {      // look : [touche peinte, sépia]
  const { w, h, ppc, H, C, A } = m, sm = blur(m, Math.max(1, Math.round(ppc * 0.07)));
  const at = m.wrap ? (v, n) => mod(v, n) : (v, n) => (v < 0 ? 0 : v >= n ? n - 1 : v);
  const L = [-0.5, -0.58, 0.64], slope = 0.95, W = w / SS, HH = h / SS, out = new Float32Array(W * HH * 3), cover = new Float32Array(W * HH);
  for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) {
    const i = j * w + k, z = H[i];
    let nx = (H[j * w + at(k - 1, w)] - H[j * w + at(k + 1, w)]) * ppc * 0.5 * relief, ny = (H[at(j - 1, h) * w + k] - H[at(j + 1, h) * w + k]) * ppc * 0.5 * relief;
    const nl = 1 / Math.sqrt(nx * nx + ny * ny + 1); nx *= nl; ny *= nl;
    const ndl = Math.max(0, nx * L[0] + ny * L[1] + nl * L[2]) / L[2];
    let sh = 0;
    if (shadow) for (let d = 0.04; d < 1.3; d *= 1.1) {
      const kx = at(Math.round(k - 0.653 * d * ppc), w); if (net && Math.floor(kx / h) !== Math.floor(k / h)) break;      // chaque case garde son ombre
      const q = H[at(Math.round(j - 0.757 * d * ppc), h) * w + kx] - z - d * slope;
      if (q > sh) sh = q;
    }
    const lit = 1 - (net ? 0.5 : 0.85) * sstep(0, net ? 0.3 : 0.16, sh), ao = clamp(1 - (sm[i] - z) * 5, 0.35, 1.12);
    const px = (k + 0.5) / ppc, py = (j + 0.5) / ppc;
    let r = amb[0] * ao + sun[0] * ndl * lit, g = amb[1] * ao + sun[1] * ndl * lit, b = amb[2] * ao + sun[2] * ndl * lit;
    for (const q of m.lights) {
      const dx = q.x - px, dy = q.y - py, d2 = dx * dx + dy * dy; if (d2 > q.r * q.r) continue;
      const fall = (1 - d2 / (q.r * q.r)) ** 2, dl = 1 / Math.sqrt(d2 + 0.6), s = fall * (0.35 + 0.65 * Math.max(0, (nx * dx + ny * dy + nl * 0.775) * dl)) * q.k;
      r += q.c[0] * s; g += q.c[1] * s; b += q.c[2] * s;
    }
    // Contour à l'encre là où la hauteur change brusquement, d'épaisseur irrégulière
    let line = 0;
    if (ink) {
      const q = Math.max(1, Math.round(ppc * 0.017 * (0.55 + 0.9 * vn(px * 3 + 50, py * 3 + 50, 1e6, 77)))), a1 = H[j * w + at(k - q, w)], a2 = H[j * w + at(k + q, w)], a3 = H[at(j - q, h) * w + k], a4 = H[at(j + q, h) * w + k];
      line = 0.85 * ink * sstep(0.09, 0.2, Math.max(a1, a2, a3, a4, z) - Math.min(a1, a2, a3, a4, z));
    }
    const tone = (c) => { const x = Math.max(0, c); return x < 0.7 ? x : 0.7 + 0.3 * (1 - Math.exp(-(x - 0.7) / 0.3)); };
    const t = Math.floor(j / SS) * W + Math.floor(k / SS), al = clamp(A[i]);
    cover[t] += al;
    out[t * 3] += al * mix(tone(C[i * 3] * r), 0.11, line); out[t * 3 + 1] += al * mix(tone(C[i * 3 + 1] * g), 0.065, line); out[t * 3 + 2] += al * mix(tone(C[i * 3 + 2] * b), 0.035, line);
  }
  for (let t = 0; t < cover.length; t++) { const q = cover[t] || 1; out[t * 3] /= q; out[t * 3 + 1] /= q; out[t * 3 + 2] /= q; cover[t] /= SS * SS; }
  writePng(finish(out, cover, W, HH, ppc / SS, m.wrap, page, outside, net, look), cover, W, HH, name);
}

/** Papier vieilli : couleur en un point. */
const paper = (x, y) => { const k = 0.82 + 0.26 * fbm(x, y, 0.5, 5, 901) + 0.07 * fbm(x, y, 16, 2, 902); return [0.76 * k, 0.655 * k, 0.475 * k]; };

/** Hachures à l'encre : paquets de traits parallèles, chacun dans sa direction. */
function hatch(x, y) {
  const w = worley(x, y, 2.5, 930), a = w[2] * Math.PI, u = (x * Math.cos(a) + y * Math.sin(a)) * 9 + (fbm(x, y, 4, 2, 931) - 0.5) * 0.5;
  return w[1] - w[0] < 0.05 ? 0 : sstep(0.2, 0.1, Math.abs(mod(u, 1) - 0.5));
}

/** Finition « livre » : touche de peinture (filtre de Kuwahara), teinte sépia, grain, page. */
function finish(src, cover, W, H, ppc, wrap, page, outside, net, look) {
  const dst = new Float32Array(src.length), R = Math.max(1, Math.round(ppc / 45)), G = [];
  for (let y = 0; y <= R; y++) for (let x = 0; x <= R; x++) if (x * x + y * y <= R * R + 1) G.push([x, y, Math.exp(-(x * x + y * y) / (R * R))]);
  const at = wrap ? mod : (v, n) => (v < 0 ? 0 : v >= n ? n - 1 : v);
  for (let j = 0; j < H; j++) for (let k = 0; k < W; k++) {
    let sum = 0, br = 0, bg = 0, bb = 0;
    for (let q = 0; q < 4; q++) {                          // le plus uni des 4 voisinages domine
      let r = 0, g = 0, b = 0, l2 = 0, n = 0;
      for (const [x, y, e] of G) {
        const i = at(j + (q & 1 ? y : -y), H) * W + at(k + (q & 2 ? x : -x), W); if (!cover[i]) continue;
        const cr = src[i * 3], cg = src[i * 3 + 1], cb = src[i * 3 + 2], l = cr + cg + cb; r += cr * e; g += cg * e; b += cb * e; l2 += l * l * e; n += e;
      }
      if (!n) continue;
      const v = l2 / n - ((r + g + b) / n) ** 2; const p = 1 / (1e-4 + Math.max(0, v)) ** 2; sum += p; br += p * r / n; bg += p * g / n; bb += p * b / n;
    }
    sum = sum || 1; br /= sum; bg /= sum; bb /= sum;
    const i = (j * W + k) * 3, x = (k + 0.5) / ppc, y = (j + 0.5) / ppc;
    const [kw, ds] = look || (net ? [0.15, 0.14] : [0.65, 0.34]);      // net : objets détourés, plus piqués et plus colorés
    let r = mix(src[i], br, kw), g = mix(src[i + 1], bg, kw), b = mix(src[i + 2], bb, kw);
    const l = 0.3 * r + 0.55 * g + 0.15 * b, grain = 0.95 + 0.1 * fbm(x, y, 16, 2, 940);
    r = mix(r, l * 1.1, ds) * grain + 0.012; g = mix(g, l, ds) * grain + 0.008; b = mix(b, l * 0.84, ds) * grain + 0.004;
    if (net) {                                               // bord assombri : jamais de liseré clair autour de l'objet
      let c = 1; for (let q = 1; q < 6; q++) c = Math.min(c, 1 - (1 - Math.min(cover[at(j - q, H) * W + k], cover[at(j + q, H) * W + k], cover[j * W + at(k - q, W)], cover[j * W + at(k + q, W)])) * (1.17 - q * 0.17));
      c = Math.min(c, cover[j * W + k] ** 2); r = mix(0.07, r, c); g = mix(0.04, g, c); b = mix(0.025, b, c);
    }
    if (page) {
      const CW = W / ppc, CH = H / ppc, rim = Math.min(x, y, CW - x, CH - y), rough = rim + (fbm(x, y, 2, 4, 910) - 0.5) * 0.5, d = outside ? outside(x, y) : -1;
      const wash = sstep(0.1, 0.3, rough), cov = wash * sstep(0.7 / ppc, -0.7 / ppc, d);
      if (cov < 1) {
        const p = paper(x, y), near = d > -0.1 ? sstep(1.15, 0.15, d + (fbm(x, y, 2, 3, 920) - 0.5) * 0.9) : 0;
        const ink = Math.max(near > 0.02 ? hatch(x, y) * sstep(0.05, 0.4, near) * 0.8 : 0, d > -0.1 ? sstep(0.05, 0.025, Math.abs(d)) * 0.95 : 0) * wash, k = mix(1, 0.62, near);
        r = mix(mix(p[0] * k, 0.13, ink), r, cov); g = mix(mix(p[1] * k, 0.08, ink), g, cov); b = mix(mix(p[2] * k, 0.045, ink), b, cov);
      }
      const burn = mix(0.3, 1, sstep(-0.08, 0.16, rim + (fbm(x, y, 4, 3, 950) - 0.5) * 0.14)) * (1 - 0.16 * sstep(0.15, 0.1, Math.abs(rough - 0.22)) * (d < 0 ? 1 : 0));
      r *= burn; g *= burn * burn ** 0.1; b *= burn ** 1.2;
    }
    dst[i] = r; dst[i + 1] = g; dst[i + 2] = b;
  }
  return dst;
}

function writePng(px, cover, w, h, name) {
  const alpha = cover.some((v) => v < 0.999), ch = alpha ? 4 : 3, raw = Buffer.alloc((w * ch + 1) * h);
  for (let j = 0, i = 0; j < h; j++) for (let k = 0; k < w; k++, i++) {
    const t = j * (w * ch + 1) + 1 + k * ch;
    for (let c = 0; c < 3; c++) raw[t + c] = Math.round(255 * clamp(px[i * 3 + c]));
    if (alpha) raw[t + 3] = Math.round(255 * clamp(cover[i]));
  }
  const chunk = (type, data) => { const b = Buffer.concat([Buffer.from(type), data]), len = Buffer.alloc(4), c = Buffer.alloc(4); len.writeUInt32BE(data.length); c.writeUInt32BE(crc32(b) >>> 0); return Buffer.concat([len, b, c]); };
  const hd = Buffer.alloc(13); hd.writeUInt32BE(w, 0); hd.writeUInt32BE(h, 4); hd[8] = 8; hd[9] = alpha ? 6 : 2;
  writeFileSync(join(OUT, name + '.png'), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
  console.log(`${name} ${w}x${h}`);
}

/* ---------- Objets ---------- */
const rot = (dx, dy, a) => [dx * Math.cos(a) + dy * Math.sin(a), -dx * Math.sin(a) + dy * Math.cos(a)];
const FIRE = [0.8, 0.5, 0.26];

function tree(m, cx, cy, R, s, tint = [0.25, 0.42, 0.16]) {
  stamp(m, cx, cy, R * 1.3, (dx, dy) => {
    const a = Math.atan2(dy, dx), d = Math.hypot(dx, dy) / R;
    const edge = 0.86 + 0.16 * vn(Math.cos(a) * 3 + 9, Math.sin(a) * 3 + 9, 999, s) + 0.14 * vn(Math.cos(a) * 9 + 20, Math.sin(a) * 9 + 20, 999, s + 1);
    if (d > edge) return 0;
    // masses de feuillage arrondies, couvertes de feuilles de taille constante
    const dome = Math.sqrt(Math.max(0, 1 - (d / edge) ** 2)), lobe = clamp(1.05 - 1.3 * worley(dx / R + 50 + s, dy / R + 50, 2, s)[0] ** 2);
    const w = worley(dx + 50 + s, dy * 1.3 + 50, 12, s + 5), leaf = clamp(1 - w[0] * 1.25), id = w[2];
    ret(R * (0.3 + 0.5 * dome + 0.2 * lobe) + 0.035 * leaf, tint[0] + 0.05 * id, tint[1], tint[2], (0.55 + 0.45 * lobe) * (0.62 + 0.4 * id + 0.3 * leaf) * (0.75 + 0.35 * dome));
    return sstep(0, 0.05, edge - d);
  }, 0);
}
function boulder(m, cx, cy, R, s, col = [0.55, 0.52, 0.49]) {
  stamp(m, cx, cy, R * 1.3, (dx, dy) => {
    const a = Math.atan2(dy, dx), edge = R * (0.78 + 0.34 * vn(Math.cos(a) * 1.6 + 9, Math.sin(a) * 1.6 + 9, 999, s)), d = Math.hypot(dx, dy) / edge;
    if (d > 1) return 0;
    const w = worley(dx / R + 60, dy / R + 60, 1.6, s), g = fbm(dx + 40, dy + 40, 7, 4, s), facet = 0.3 * (1 - Math.abs(2 * fbm(dx / R + 60, dy / R + 60, 1, 2, s + 9) - 1)) + 0.05 * w[2];
    ret(R * (0.16 + 0.62 * Math.pow(1 - d ** 2.4, 0.6) + facet) + 0.05 * g, col[0], col[1], col[2], 0.55 + 0.75 * g);
    return sstep(0, 0.07, 1 - d);
  }, 0);
}
function wood(dx, dy, h, k = 1) { const g = fbm(dx * 1 + 70, dy * 9 + 70, 2, 4, 8); return ret(h + 0.012 * g, 0.48, 0.32, 0.195, k * (0.6 + 0.7 * g)); }
function box(m, cx, cy, hw, hh, z, ang = 0, k = 1) {
  stamp(m, cx, cy, Math.hypot(hw, hh) + 0.1, (dx, dy) => {
    const [u, v] = rot(dx, dy, ang), d = Math.min(hw - Math.abs(u), hh - Math.abs(v)); if (d < 0) return 0;
    if (hw > hh) wood(u, v, z * sstep(-0.03, 0.04, d), k); else wood(v, u, z * sstep(-0.03, 0.04, d), k);
    return sstep(0, 0.02, d);
  });
}
function table(m, cx, cy, R) {
  stamp(m, cx, cy, R + 0.1, (dx, dy) => { const d = R - Math.hypot(dx, dy); if (d < 0) return 0; wood(dx, dy, 0.4 * sstep(-0.02, 0.05, d), d < 0.07 ? 0.75 : 1.05); return sstep(0, 0.02, d); });
  for (const [a, r] of [[1, 0.35], [3.4, 0.4]]) stamp(m, cx + Math.cos(a) * R * r, cy + Math.sin(a) * R * r, 0.1, (dx, dy) => { const d = Math.hypot(dx, dy); if (d > 0.075) return 0; d > 0.052 ? ret(0.5, 0.6, 0.52, 0.4) : ret(0.45, 0.75, 0.48, 0.14); return 1; });
}
const chair = (m, cx, cy, a) => { box(m, cx, cy, 0.19, 0.19, 0.2, a, 0.95); box(m, cx - Math.sin(a) * -0.18, cy + Math.cos(a) * -0.18, 0.2, 0.045, 0.4, a, 0.7); };
function barrel(m, cx, cy, R = 0.38) {
  stamp(m, cx, cy, R, (dx, dy) => { const d = Math.hypot(dx, dy) / R; if (d > 1) return 0; if (d > 0.84) ret(0.55, 0.36, 0.35, 0.35); else { wood(dx, dy, 0.5, 0.9); if (mod(dx, 0.13) < 0.012) { o[0] -= 0.03; o[1] *= 0.5; o[2] *= 0.5; o[3] *= 0.5; } } return sstep(0, 0.04, 1 - d); });
}
function rug(m, cx, cy, hw, hh, a, c = [0.50, 0.13, 0.10]) {
  stamp(m, cx, cy, Math.hypot(hw, hh), (dx, dy) => {
    const [u, v] = rot(dx, dy, a), d = Math.min(hw - Math.abs(u), hh - Math.abs(v)); if (d < 0) return 0;
    const t = (0.7 + 0.3 * vn(u * 60 + 900, v * 60 + 900, 9999, 2)) * (0.8 + 0.4 * fbm(u + 60, v + 60, 1, 3, 15)), P = 0.36, lz = (p, q, n) => Math.abs(mod(p / n + 0.5, 1) - 0.5) + Math.abs(mod(q / n + 0.5, 1) - 0.5);
    if (d < 0.025) return ret(0.06, 0.16, 0.09, 0.05), 1;
    if (d < 0.06 || (d > 0.2 && d < 0.23)) ret(0.07, 0.68, 0.52, 0.27, t);                              // galons
    else if (d < 0.2) { const along = hw - Math.abs(u) < hh - Math.abs(v) ? v : u; Math.abs(mod(along / 0.16, 1) - 0.5) * 0.16 + Math.abs(d - 0.13) < 0.055 ? ret(0.07, 0.66, 0.50, 0.27, t) : ret(0.065, 0.14, 0.17, 0.22, t); }
    else {
      const q = Math.hypot(u, v) / (Math.min(hw, hh) - 0.23), star = q * (1 + 0.16 * Math.cos(8 * Math.atan2(v, u))), k = lz(u, v, P);   // médaillon central sur semis de losanges
      if (star < 0.78) star > 0.7 || (star > 0.3 && star < 0.36) ? ret(0.07, 0.68, 0.52, 0.27, t) : star < 0.3 ? ret(0.065, c[0], c[1], c[2], t) : ret(0.065, 0.15, 0.18, 0.23, t);
      else k < 0.14 || (k > 0.46 && k < 0.53) ? ret(0.07, 0.60, 0.42, 0.22, t * 0.85) : ret(0.065, c[0], c[1], c[2], t);
    }
    return 1;
  });
}
function torch(m, x, y, r = 5, k = 1) {
  // brasero de fer vu de dessus
  stamp(m, x, y, 0.24, (dx, dy) => {
    const d = Math.hypot(dx, dy) / 0.21; if (d > 1) return 0;
    if (d > 0.72) return ret(1, 0.2, 0.18, 0.17), 1;
    const f = fbm(dx + 20 + x, dy + 20 + y, 12, 2, 4), q = clamp(d * 1.1 + (f - 0.5) * 0.9); ret(1, mix(2.2, 0.7, q), mix(1.5, 0.16, q), mix(0.55, 0.04, q)); return 1;
  });
  m.lights.push({ x, y, r, k, c: FIRE });
}
function pool(m, cx, cy, rx, ry, s) {
  stamp(m, cx, cy, Math.max(rx, ry) * 1.4, (dx, dy) => {
    const a = Math.atan2(dy / ry, dx / rx), d = Math.hypot(dx / rx, dy / ry) / (0.85 + 0.3 * vn(Math.cos(a) * 1.5 + 5, Math.sin(a) * 1.5 + 5, 999, s)); if (d > 1.12) return 0;
    if (d > 1) { M.terre(cx + dx, cy + dy); o[0] = -0.02; for (let c = 1; c < 4; c++) o[c] *= 0.65; return sstep(1.12, 1.03, d) * 0.9; }
    M.eau((cx + dx) * 0.5, (cy + dy) * 0.5); o[0] = o[0] * 0.4 - 0.12; const rip = d > 0.45 && Math.abs(mod(d * 9 + fbm(cx + dx, cy + dy, 2, 2, 6) * 1.6, 1) - 0.5) < 0.07 ? 1.3 : 1, k = mix(0.72, 1.3, d * d) * rip; o[1] *= k; o[2] *= k; o[3] *= k; return 1;
  });
}
/** Recolore le sol sans changer le relief (taches, sang, suie). `col` multiplie la couleur. */
function stain(m, cx, cy, R, s, col) {
  const p = m.ppc;
  for (let j = Math.max(0, Math.floor((cy - R) * p)); j < Math.min(m.h, (cy + R) * p); j++) for (let k = Math.max(0, Math.floor((cx - R) * p)); k < Math.min(m.w, (cx + R) * p); k++) {
    const x = k / p, y = j / p, a = sstep(0.1, 0.45, 1 - Math.hypot(x - cx, y - cy) / R + (fbm(x, y, 2, 4, s) - 0.55) * 1.5), i = (j * m.w + k) * 3;
    for (let c = 0; c < 3; c++) m.C[i + c] *= mix(1, col[c], a);
  }
}
/** Distance au segment a → b. */
const seg = (x, y, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)); return Math.hypot(x - ax - dx * t, y - ay - dy * t); };
let SLAB = 1;                              // échelle des pavés : un lit de deux cases tient dans une seule
/** Pavé d'une matière donnée : fn(u, v, distance au bord) remplit `o`. */
function slab(m, cx, cy, hw, hh, ang, fn) {
  stamp(m, cx, cy, (Math.hypot(hw, hh) + 0.05) * SLAB, (dx, dy) => { const [u, v] = rot(dx / SLAB, dy / SLAB, ang), d = Math.min(hw - Math.abs(u), hh - Math.abs(v)); if (d < 0) return 0; fn(u, v, d); return sstep(0, 0.02, d); });
}
const stone = (x, y, h, k = 1) => { const g = fbm(x + 40, y + 40, 8, 4, 21); return ret(h + 0.02 * g, 0.60, 0.56, 0.51, k * (0.55 + 0.65 * g)); };
const column = (m, x, y) => stamp(m, x, y, 0.5, (dx, dy) => { const d = Math.hypot(dx, dy), q = 0.42 - Math.max(Math.abs(dx), Math.abs(dy)); if (q < 0) return 0; const a = Math.atan2(dy, dx); stone(x + dx, y + dy, d < 0.33 ? 0.8 - (d > 0.26 && Math.cos(a * 12) > 0.2 ? 0.1 : 0) : 0.16, d < 0.2 ? 1.1 : 1); return 1; });
function chest(m, x, y, a = 0, open = false) {
  slab(m, x, y, 0.36, 0.25, a, (u, v, d) => {
    const metal = d < 0.04 || Math.abs(Math.abs(u) - 0.2) < 0.035;
    if (open && v > -0.1 && d > 0.05) { const f = worley(u + 9, v + 9, 14, 3); return f[0] < 0.42 ? ret(0.2, 1.05, 0.78, 0.24, 0.7 + 0.5 * f[2]) : ret(0.12, 0.28, 0.17, 0.06); }
    if (metal) ret(0.44, 0.44, 0.38, 0.28, 0.75 + 0.5 * fbm(u + 9, v + 9, 12, 2, 5)); else wood(u, v, 0.4 + 0.08 * (1 - (v / 0.25) ** 2), 0.95);
    if (!open && Math.hypot(u, v - 0.17) < 0.055) ret(0.5, 0.95, 0.74, 0.3);
  });
}
const crate = (m, x, y, a = 0, R = 0.32) => slab(m, x, y, R, R, a, (u, v, d) => { const x1 = Math.min(Math.abs(u - v), Math.abs(u + v)) < 0.05; d < 0.065 || x1 ? wood(u, v, 0.5, 0.85) : wood(v, u, 0.42, mod(u, 0.14) < 0.012 ? 0.5 : 1.05); });
const bed = (m, x, y, a = 0, c = [0.38, 0.12, 0.12]) => slab(m, x, y, 0.42, 0.85, a, (u, v, d) => {
  const f = fbm(u + 30, v + 30, 3, 3, 4);
  if (d < 0.05) return wood(v, u, 0.42, 0.7);
  if (v < -0.48 && Math.abs(u) < 0.3 && v > -0.75) return ret(0.4 + 0.06 * f, 0.86, 0.82, 0.72, 0.8 + 0.3 * f);
  v < -0.3 ? ret(0.3 + 0.03 * f, 0.78, 0.74, 0.64, 0.75 + 0.35 * f) : ret(0.34 + 0.07 * f, c[0], c[1], c[2], (0.6 + 0.8 * f) * (Math.abs(v + 0.18) < 0.035 ? 1.9 : 1));
});
const shelf = (m, x, y, hw, a = 0) => slab(m, x, y, hw, 0.2, a, (u, v, d) => { const i = Math.floor((u + 9) / 0.06), h = hash(i, 4, 3); if (d < 0.035 || h > 0.9) return wood(u, v, 0.75, 0.6); ret(0.66 + 0.06 * h, [0.5, 0.2, 0.18, 0.48][i & 3], [0.16, 0.28, 0.32, 0.38][i & 3], [0.12, 0.38, 0.2, 0.18][i & 3], (0.7 + 0.5 * h) * (mod(u + 9, 0.06) < 0.01 ? 0.4 : 1)); });
const tomb = (m, x, y, a = 0) => slab(m, x, y, 0.46, 0.95, a, (u, v, d) => {
  const gis = Math.hypot(u, (v + 0.5) * 1.1) < 0.13 || (Math.abs(u) < 0.16 - 0.06 * Math.abs(v) && v > -0.36 && v < 0.65), arm = Math.abs(v + 0.08) < 0.05 && Math.abs(u) < 0.18;
  stone(x + u, y + v, d < 0.09 ? 0.42 : gis ? 0.64 : 0.5, (d > 0.09 && d < 0.12 ? 0.5 : 1) * (gis ? 1.12 : 0.92)); if (arm) o[0] += 0.05;
});
function bones(m, x, y, a = 0, k = 1) {
  stamp(m, x, y, 0.5 * k, (dx, dy) => {
    const [u, v] = rot(dx / k, dy / k, a), sk = Math.hypot(u * 1.1, v + 0.12), b = Math.min(seg(u, v, -0.26, 0.05, 0.24, 0.22), seg(u, v, -0.22, 0.24, 0.26, 0.04), seg(u, v, 0.1, -0.2, 0.36, -0.1)), knob = Math.min(...[[-0.26, 0.05], [0.24, 0.22], [-0.22, 0.24], [0.26, 0.04], [0.36, -0.1]].map(([p, q]) => Math.hypot(u - p, v - q)));
    if (sk < 0.13) { const eye = Math.min(Math.hypot(u - 0.05, v + 0.09), Math.hypot(u + 0.05, v + 0.09)) < 0.033; ret(0.2 * (1 - (sk / 0.13) ** 2) + 0.06, 0.82, 0.76, 0.62, eye ? 0.2 : 1); return 1; }
    if (b < 0.022 || knob < 0.04) { ret(0.09, 0.78, 0.71, 0.56); return 1; }
    return 0;
  });
}
function web(m, x, y, R, a0) {
  stamp(m, x, y, R, (dx, dy) => { const a = mod(Math.atan2(dy, dx) - a0, 2 * Math.PI), d = Math.hypot(dx, dy) / R; if (a > Math.PI / 2 || d > 1) return 0; const s = mod(a / (Math.PI / 12), 1), sag = d + 0.05 * Math.sin(s * Math.PI), t = Math.min(Math.min(s, 1 - s) * d * 0.5, Math.abs(mod(sag * 5, 1) - 0.5) / 5); ret(0.3, 0.85, 0.85, 0.82); return t < 0.012 ? 0.5 : 0.04; });
}
function mushroom(m, x, y, R, c = [0.72, 0.16, 0.1], glow) {
  stamp(m, x, y, R, (dx, dy) => { const d = Math.hypot(dx, dy) / R; if (d > 1) return 0; const w = worley(dx / R + 20 + x, dy / R + 20 + y, 2, 5); w[0] < 0.24 ? ret(R * 0.9, 0.9, 0.86, 0.74) : ret(R * (0.4 + 0.5 * Math.sqrt(1 - d * d)), c[0], c[1], c[2], 1.1 - 0.3 * d); return sstep(0, 0.1, 1 - d); }, 0);
  if (glow) m.lights.push({ x, y, r: 2.2, k: 0.45, c: glow });
}
const log = (m, x, y, L, R, a, snow) => stamp(m, x, y, L + R, (dx, dy) => {
  const [u, v] = rot(dx, dy, a), w = R * (0.92 + 0.12 * fbm(u + 20, 5, 2, 2, 9)); if (Math.abs(u) > L || Math.abs(v) > w) return 0;
  const end = Math.abs(u) > L - 0.05, t = fbm(u + 20, v * 4 + 20, 3, 4, 12); if (end) ret(R * 1.2, 0.68, 0.5, 0.32); else if (snow && v < w * 0.3 - 0.1 * t) ret(R * 1.8, 0.85, 0.88, 0.94); else ret(R * 1.6 * Math.sqrt(1 - (v / w) ** 2) + 0.04 * t, 0.36, 0.26, 0.17, 0.5 + 0.9 * t); return 1;
}, 0);
const stump = (m, x, y, R) => stamp(m, x, y, R * 1.4, (dx, dy) => { const a = Math.atan2(dy, dx), d = Math.hypot(dx, dy) / (R * (0.9 + 0.2 * vn(Math.cos(a) * 2 + 5, Math.sin(a) * 2 + 5, 99, 8))); if (d > 1) return 0; d > 0.82 ? ret(0.2, 0.32, 0.23, 0.15) : ret(0.28, 0.68, 0.5, 0.32, Math.abs(mod(d * 6 + fbm(dx + 9, dy + 9, 3, 2, 3), 1) - 0.5) < 0.12 ? 0.72 : 1); return 1; });
function campfire(m, x, y, r = 5) {
  stain(m, x, y, 0.9, 7, [0.4, 0.36, 0.34]);
  for (let i = 0; i < 9; i++) boulder(m, x + Math.cos(i * 0.7) * 0.36, y + Math.sin(i * 0.7) * 0.36, 0.09, i + 5);
  stamp(m, x, y, 0.28, (dx, dy) => { const d = Math.hypot(dx, dy) / 0.27, f = fbm(dx + 20 + x, dy + 20 + y, 10, 3, 4), q = clamp(d * 1.15 + (f - 0.5) * 1.1); if (d > 1) return 0; const lg = Math.min(Math.abs(dx - dy), Math.abs(dx + dy)) < 0.04 && f < 0.55; lg ? ret(0.2, 0.2, 0.1, 0.05) : ret(0.15, mix(2.3, 0.3, q), mix(1.5, 0.07, Math.sqrt(q)), mix(0.5, 0.03, Math.sqrt(q))); return 1; });
  m.lights.push({ x, y, r, k: 1, c: FIRE });
}
/** Toit à deux pans couvert de tuiles (ou de chaume, ou de neige) avec sa cheminée. */
function house(m, cx, cy, hw, hh, a, c, { thatch = false, snow = false } = {}) {
  stamp(m, cx, cy, Math.hypot(hw, hh) + 0.1, (dx, dy) => {
    const [u, v] = rot(dx, dy, a), d = Math.min(hw - Math.abs(u), hh - Math.abs(v)); if (d < 0) return 0;
    const q = Math.abs(v) / hh, z = 0.7 + 0.85 * (1 - q), row = Math.floor(Math.abs(v) * 5.5), f = mod(Math.abs(v) * 5.5, 1), col = Math.floor(u * 4.5 + (row & 1) * 0.5 + 50), gap = mod(u * 4.5 + (row & 1) * 0.5 + 50, 1), id = hash(col, row + (v > 0 ? 40 : 0), 9), g = fbm(u + 30 + cx, v + 30 + cy, 6, 3, 8);
    if (thatch) { const s = fbm(u * 5 + 40, v + 40, 4, 4, 15); ret(z + 0.08 * s - (f < 0.12 ? 0.05 : 0), c[0], c[1], c[2], (0.55 + 0.8 * s) * (f < 0.12 ? 0.7 : 1)); }
    else ret(z + 0.05 * f * (gap < 0.08 ? 0 : 1) + 0.02 * id, c[0], c[1], c[2], (0.62 + 0.45 * id) * (0.7 + 0.5 * g) * (f > 0.88 || gap < 0.07 ? 0.5 : 1));
    if (Math.abs(v) < 0.07) ret(z + 0.08, c[0] * 0.8, c[1] * 0.8, c[2] * 0.8, 0.8 + 0.4 * g);
    if (snow && g + 0.35 * fbm(u + 9, v + 9, 1, 3, 3) > 0.42) ret(z + 0.12 + 0.05 * g, 0.84, 0.88, 0.94, 0.8 + 0.3 * g);
    return 1;
  });
  const [px, py] = rot(hw * 0.55, hh * 0.3, -a);
  slab(m, cx + px, cy + py, 0.2, 0.2, a, (u, v, d) => (d > 0.07 ? ret(1.4, 0.06, 0.05, 0.05) : (M.briques(u + 5, v + 5), o[0] += 1.75)));
}
const stall = (m, x, y, a, c) => slab(m, x, y, 0.95, 0.55, a, (u, v, d) => { const s = mod(u + 9, 0.38) < 0.19, f = fbm(u + 20, v + 20, 3, 3, 6); ret(0.95 - 0.25 * Math.abs(v) + 0.05 * f, s ? c[0] : 0.82, s ? c[1] : 0.77, s ? c[2] : 0.65, (0.72 + 0.5 * f) * (d < 0.04 ? 0.6 : 1)); });
const tent = (m, x, y, a, c = [0.62, 0.52, 0.36]) => slab(m, x, y, 1.05, 0.8, a, (u, v, d) => { const f = fbm(u * 2 + 20, v + 20, 2, 3, 6), q = Math.abs(v) / 0.8; ret(0.1 + 1.05 * (1 - q) ** 1.2 + 0.05 * f, c[0], c[1], c[2], (0.66 + 0.55 * f) * (Math.abs(v) < 0.03 ? 0.6 : 1) * (u > 0.85 && q < 0.45 ? 0.3 : 1)); });
function pine(m, cx, cy, R, s, snow) {
  stamp(m, cx, cy, R * 1.1, (dx, dy) => {
    const a = Math.atan2(dy, dx), d = Math.hypot(dx, dy) / R, t = 6.5, k = Math.abs(mod(a * t / Math.PI + s * 0.37 + d * 0.5, 1) - 0.5) * 2, ring = mod(d * 3.2 + 0.2 * k, 1), edge = 0.78 + 0.22 * k; if (d > edge) return 0;
    const g = fbm(dx + 50 + s, dy + 50, 10, 3, s), w = snow ? sstep(0.5, 0.68, g + 0.3 * k + 0.35 * (1 - ring) - 0.25) : 0; ret(R * (0.25 + 0.9 * (1 - d)) + 0.05 * (1 - ring) + 0.05 * g, mix(0.19, 0.84, w), mix(0.33, 0.88, w), mix(0.21, 0.94, w), mix((0.6 + 0.8 * g) * (0.65 + 0.5 * (1 - ring)), 0.8 + 0.3 * g, w));
    return sstep(0, 0.05, edge - d);
  }, 0);
}
const fence = (m, pts) => { for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = Math.atan2(b[1] - a[1], b[0] - a[0]); box(m, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, L / 2, 0.035, 0.3, t, 0.85); for (let k = 0; k <= L; k += 0.7) box(m, a[0] + Math.cos(t) * k, a[1] + Math.sin(t) * k, 0.07, 0.06, 0.42, t, 0.75); } };
function statue(m, x, y) {
  stamp(m, x, y, 0.5, (dx, dy) => { const d = Math.hypot(dx, dy), sh = Math.hypot(dx / 0.3, dy / 0.15), hd = Math.hypot(dx, dy + 0.02), sw = seg(dx, dy, 0.24, -0.1, 0.2, 0.36); if (d > 0.46) return 0; stone(x + dx, y + dy, hd < 0.1 ? 1.25 : sh < 1 ? 0.95 : sw < 0.035 ? 0.7 : d > 0.4 ? 0.18 : 0.26, sh < 1 || hd < 0.1 || sw < 0.035 ? 1.1 : 0.85); return 1; });
}
const stairs = (m, x, y, hw, hh, a) => slab(m, x, y, hw, hh, a, (u, v, d) => { const t = clamp((v + hh) / (2 * hh)), i = Math.floor(t * 6), f = t * 6 - i; if (d < 0.06) return stone(x + u, y + v, 0.16, 0.9); stone(x + u, y + v, -0.05 - i * 0.09, (1 - i * 0.14) * (f > 0.86 ? 0.45 : 1)); });

/** Distance signée à une union de rectangles (négative à l'intérieur). */
const sdRects = (rs, x, y, square) => { let m = 99; for (const [a, b, c, d] of rs) { const dx = Math.max(a - x, x - c), dy = Math.max(b - y, y - d), v = dx > 0 && dy > 0 && !square ? Math.hypot(dx, dy) : Math.max(dx, dy); if (v < m) m = v; } return m; };

/* ---------- Fonds de carte : 24 × 16 cases ---------- */
const BW = 24, BH = 16, PPC = +process.env.PPC || 128;
const jobs = {
  dungeon() {
    const m = canvas(BW, BH, PPC), R = [[2, 2, 22, 9], [-1, 5, 2.01, 8], [15, 8.9, 22, 14], [2, 8.9, 8, 15], [10, 10, 13, 15], [7.9, 12, 10.1, 14], [11, 8.9, 12, 10.1]];
    paint(m, (x, y) => {
      if (sdRects(R, x, y, true) <= 0) return M.dalles(x, y);
      M.briques(x, y); o[0] += 0.75; for (let c = 1; c < 4; c++) o[c] *= 1.1; return o;
    });
    rug(m, 12, 5.5, 5, 0.95, 0);
    for (const [x, y] of [[6, 3.5], [10, 3.5], [14, 3.5], [18, 3.5], [6, 7.5], [10, 7.5], [14, 7.5], [18, 7.5]])
      column(m, x, y);
    for (const [x, y, R, s, c] of [[3.6, 11.4, 1.3, 3, [0.62, 0.6, 0.55]], [20.6, 5.2, 1.5, 4, [0.6, 0.62, 0.5]], [14, 8.2, 0.9, 5, [0.62, 0.3, 0.26]], [5.2, 2.8, 1, 6, [0.6, 0.58, 0.55]], [11.6, 13.4, 1.2, 8, [0.6, 0.6, 0.52]]]) stain(m, x, y, R, s, c);
    for (const [x, y, R, a] of [[2.02, 2.02, 1, 0], [21.98, 2.02, 0.9, Math.PI / 2], [15.02, 9.6, 0.8, 0], [2.02, 14.98, 0.8, -Math.PI / 2]]) web(m, x, y, R, a);
    bones(m, 13.7, 8.3, 0.6); bones(m, 5.4, 13.2, 2.4, 0.8); chest(m, 21, 9.5); chest(m, 2.7, 9.4, -0.1); tomb(m, 20.5, 3.4, Math.PI / 2); shelf(m, 4.6, 9.25, 0.8); crate(m, 17.7, 13.5, 0.2); crate(m, 17.5, 12.8, -0.3, 0.24); stairs(m, 5, 14.1, 0.55, 0.8, 0);
    for (const [x, y] of [[4, 1.75], [12, 1.75], [20, 1.75], [8.25, 10.5], [22.25, 11.5], [11.5, 15.25], [4.5, 15.25], [1.2, 4.75]]) torch(m, x, y, 5.5, 0.95);
    for (const [x, y, r, s] of [[3, 14.2, 0.35, 3], [3.6, 14.5, 0.2, 4], [21.3, 13.2, 0.4, 5], [20.6, 13.6, 0.22, 6], [12.5, 10.5, 0.25, 7]]) boulder(m, x, y, r, s);
    barrel(m, 16, 13.4); barrel(m, 16.8, 13.5); box(m, 7.2, 9.6, 0.42, 0.28, 0.4, 0); pool(m, 19, 11.4, 1.1, 0.8, 4);
    render(m, 'dungeon', { amb: [0.56, 0.54, 0.56], sun: [0.6, 0.58, 0.56], page: true, outside: (x, y) => sdRects(R, x, y, true) - 0.5 });
  },
  taverne() {
    const m = canvas(BW, BH, PPC), R = [[1, 1, 23, 13], [18, 12.9, 22, 15]];
    paint(m, (x, y) => {
      const d = sdRects(R, x, y, true); if (d <= 0) return M.planches(x, y);
      if (d < 0.4) { const u = y < 1 || y > 13; u ? wood(x, y, 0.8, 0.62) : wood(y, x, 0.8, 0.62); o[0] += mod(u ? x : y, 2) < 0.06 ? -0.08 : 0; return o; }
      M.pierres(x, y); for (let c = 1; c < 4; c++) o[c] *= 0.85; return o;
    });
    rug(m, 9.5, 4, 1.1, 1.1, 0.35); rug(m, 12, 9.6, 2, 1, -0.5); rug(m, 19.9, 7, 1.15, 1.6, 0); rug(m, 20, 13.4, 1.2, 0.7, 0, [0.2, 0.28, 0.18]);
    for (const [x, y, a] of [[4.5, 3.5, 0.3], [4.5, 7, 1.2], [4.5, 10.8, 2.2], [8.5, 11, 0.8], [9.2, 7, 2]]) { table(m, x, y, 0.72); for (let i = 0; i < 3; i++) { const t = a + i * 2.09; chair(m, x + Math.cos(t) * 1.08, y + Math.sin(t) * 1.08, t + Math.PI / 2); } }
    box(m, 16, 5, 0.42, 3, 0.5, 0, 1.05); for (let i = 0; i < 5; i++) stamp(m, 15, 2.8 + i * 1.1, 0.25, (dx, dy) => { const d = Math.hypot(dx, dy); if (d > 0.21) return 0; wood(dx, dy, 0.28, 0.9); return 1; });
    for (let i = 0; i < 4; i++) { barrel(m, 18.5 + i * 0.95, 1.55); if (i > 1) barrel(m, 18.5 + i * 0.95, 2.45); } box(m, 22.55, 8.5, 0.35, 1.8, 0.7, 0, 0.8);
    stamp(m, 12, 1.5, 1.6, (dx, dy) => { const q = Math.min(1.25 - Math.abs(dx), 0.5 - Math.abs(dy)); if (q < 0) return 0; M.briques(12 + dx, 1.5 + dy); const inn = Math.abs(dx) < 0.85 && dy > -0.25; o[0] = inn ? 0.08 : 0.75; if (inn) {
      const f = fbm(dx + 9, dy + 9, 4, 4, 3), q = clamp(Math.hypot(dx / 0.75, (dy - 0.08) / 0.3) * 0.85 + (f - 0.5) * 1.3), log = Math.min(Math.abs(dy - 0.02 - dx * 0.25), Math.abs(dy - 0.16 + dx * 0.3)) < 0.06 && Math.abs(dx) < 0.55;
      if (log && f < 0.56) { wood(dx, dy, 0.3, 0.45); } else ret(0.1, mix(2.1, 0.12, q), mix(1.35, 0.07, Math.sqrt(q)), mix(0.45, 0.05, Math.sqrt(q)));
    } return 1; });
    shelf(m, 7, 1.25, 1.1); shelf(m, 5.2, 12.75, 0.9, Math.PI); crate(m, 21.9, 11.6, 0.1); crate(m, 21.2, 12.3, 0.5, 0.26); barrel(m, 22.3, 12.4, 0.32); chest(m, 22.2, 3.6, Math.PI / 2);
    for (const [x, y] of [[4.35, 3.4], [4.6, 7.1], [4.5, 10.7], [8.4, 11], [9.3, 6.9], [16, 3], [16, 6.6]]) {       // chandelles
      stamp(m, x, y, 0.1, (dx, dy) => { const d = Math.hypot(dx, dy); if (d > 0.09) return 0; d < 0.032 ? ret(0.62, 2.3, 1.7, 0.7) : d < 0.055 ? ret(0.6, 0.9, 0.84, 0.66) : ret(0.52, 0.5, 0.4, 0.2); return 1; }); m.lights.push({ x, y, r: 1.9, k: 0.45, c: FIRE });
    }
    for (const [x, y, R, s] of [[6.5, 5.3, 0.8, 3], [13.6, 7.4, 0.9, 4], [10.5, 12, 0.7, 5], [18.4, 4.6, 1, 6]]) stain(m, x, y, R, s, [0.62, 0.56, 0.5]);
    m.lights.push({ x: 12, y: 2, r: 8, k: 1.15, c: FIRE });
    for (const [x, y] of [[4.5, 0.8], [0.8, 8.5], [23.2, 5], [8.5, 13.2], [15, 13.2], [22.2, 14]]) torch(m, x, y, 5, 0.65);
    render(m, 'taverne', { amb: [0.6, 0.56, 0.52], sun: [0.6, 0.55, 0.48], page: true });
  },
  foret() {
    const m = canvas(BW, BH, PPC), path = (x) => 8 + 1.6 * Math.sin(x * 0.33 + 0.6) + 0.5 * Math.sin(x * 0.9);
    paint(m, (x, y) => {
      const d = Math.abs(y - path(x)) + (fbm(x, y, 2, 3, 5) - 0.5) * 1.1, t = sstep(1.05, 0.6, d);
      M.terre(x, y); const a = o.slice(); M.herbe(x, y); const lf = fbm(x, y, 8, 2, 99) > 0.66 ? 1 : 0;
      const g = [o[0] + 0.06, o[1] * 0.82 + lf * 0.1, o[2] * 0.82 + lf * 0.03, o[3] * 0.85];
      for (let c = 0; c < 4; c++) o[c] = mix(g[c], a[c] * (c ? 0.85 : 1), t); return o;
    });
    pool(m, 18.5, 12.6, 1.8, 1.1, 6);
    for (const [x, y, r, s] of [[7, 4.4, 0.45, 2], [7.7, 4.9, 0.25, 9], [15.5, 11, 0.4, 5], [11, 12, 0.55, 7], [20.8, 4.6, 0.4, 8]]) boulder(m, x, y, r, s, [0.46, 0.48, 0.42]);
    campfire(m, 4, 3.9, 4.5); log(m, 3, 4.2, 0.55, 0.15, 1.3); log(m, 4.2, 2.9, 0.6, 0.15, 0.1); log(m, 13.4, 5.2, 1.1, 0.2, 0.5); stump(m, 20.2, 10.2, 0.32); stump(m, 9.6, 4.4, 0.26);
    for (let i = 0; i < 9; i++) mushroom(m, 10.4 + Math.cos(i * 0.7) * 0.6, 4.9 + Math.sin(i * 0.7) * 0.5, 0.07 + 0.05 * hash(i, 3, 3));
    for (let i = 0; i < 46; i++) { const x = hash(i, 1, 5) * BW, y = hash(i, 2, 5) * BH; if (Math.abs(y - path(x)) > 1.2) tree(m, x, y, 0.2 + 0.14 * hash(i, 3, 5), i + 300, [0.26, 0.40, 0.15]); }
    const T = [];
    for (let i = 0; i < 900 && T.length < 46; i++) {
      const x = hash(i, 7, 1) * (BW + 1) - 0.5, y = hash(i, 8, 1) * (BH + 1) - 0.5, r = 0.85 + 0.65 * hash(i, 9, 1), edge = Math.min(x, y, BW - x, BH - y);
      if (Math.abs(y - path(x)) < r + 1.2 || (x < 1 && Math.abs(y - path(0)) < 2) || Math.hypot((x - 18.5) / 1.5, y - 12.6) < r + 1) continue;
      if (edge > 1.6 && hash(i, 10, 1) > 0.10) continue;
      if (Math.hypot(x - 4, y - 4) < r + 1.4) continue;
      if (T.some((t) => Math.hypot(t[0] - x, t[1] - y) < (t[2] + r) * 0.72)) continue; T.push([x, y, r, i]);
    }
    T.sort((a, b) => a[2] - b[2]).forEach(([x, y, r, s]) => tree(m, x, y, r, s, [0.27 + 0.12 * hash(s, 1, 2), 0.36 + 0.05 * hash(s, 2, 2), 0.17]));
    render(m, 'foret', { amb: [0.44, 0.5, 0.5], sun: [0.86, 0.8, 0.58], page: true });
  },
  plaine() {
    const m = canvas(BW, BH, PPC), path = (x) => 11.2 - 0.22 * x + 1.1 * Math.sin(x * 0.4);
    paint(m, (x, y) => {
      const t = sstep(1, 0.55, Math.abs(y - path(x)) + (fbm(x, y, 2, 3, 5) - 0.5) * 0.9); M.terre(x, y); const a = o.slice(); M.herbe(x, y);
      const f = hash(Math.floor(x * 9), Math.floor(y * 9), 8), fl = f > 0.992 && fbm(x, y, 0.5, 2, 31) > 0.45 && Math.hypot(mod(x * 9, 1) - 0.5, mod(y * 9, 1) - 0.5) < 0.36;
      const g = fl ? [0.12, 0.95, f > 0.996 ? 0.85 : 0.4, f > 0.996 ? 0.6 : 0.2] : [o[0] + 0.05, o[1] * 1.14 + 0.02, o[2] * 1.02, o[3] * 1.1];
      for (let c = 0; c < 4; c++) o[c] = mix(g[c], a[c] * (c ? 1.05 : 1), t); return o;
    });
    pool(m, 17.5, 12.2, 2.4, 1.4, 3);
    for (const [x, y, r, s] of [[15, 13.4, 0.35, 1], [14.5, 12.8, 0.2, 2], [6.5, 3, 0.55, 3], [7.3, 3.6, 0.3, 4], [19.5, 2.5, 0.6, 5], [10.6, 12.4, 0.4, 6]]) boulder(m, x, y, r, s);
    for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.2, x = 5.4 + Math.cos(a) * 1.9, y = 5.6 + Math.sin(a) * 1.5; slab(m, x, y, 0.3, 0.16, a + Math.PI / 2 + 0.2 * hash(i, 1, 2), (u, v) => stone(x + u, y + v, i === 4 ? 0.2 : 0.9, 0.95)); }     // cercle de pierres levées
    stain(m, 5.4, 5.6, 1.3, 4, [0.8, 0.76, 0.62]); fence(m, [[17.3, 6.1], [17.5, 4.3], [20.5, 4.2], [20.7, 5.9]]); log(m, 11.4, 13.6, 0.8, 0.16, 0.3); stump(m, 12.6, 13.2, 0.25);
    for (const [x, y] of [[18.3, 5.1], [19.3, 5.3]]) stamp(m, x, y, 0.42, (dx, dy) => { const d = Math.hypot(dx, dy) / 0.4, f = fbm(dx * 3 + 20, dy + 20, 4, 4, 3); if (d > 0.9 + 0.2 * f) return 0; ret(0.75 * Math.sqrt(Math.max(0, 1.1 - d * d)) + 0.06 * f, 0.80, 0.63, 0.28, 0.55 + 0.75 * f); return 1; }, 0);
    for (const [x, y] of [[9.5, 4.3], [10.2, 4.8], [10.7, 4.2], [3.5, 13], [4.2, 13.4], [21, 9], [21.6, 9.5], [13, 1.8], [16.6, 5.2]]) tree(m, x, y, 0.5 + 0.15 * hash(x * 10, y * 10, 1), x * 31 + y * 7, [0.37, 0.44, 0.21]);
    for (const [x, y, r] of [[1, 1, 1.5], [22.8, 14.8, 1.7], [0.6, 14.6, 1.2], [22.6, 0.7, 1.3], [12.6, 15.6, 1.1]]) tree(m, x, y, r, x * 13 + y, [0.35, 0.42, 0.2]);
    render(m, 'plaine', { amb: [0.5, 0.52, 0.54], sun: [0.86, 0.78, 0.58], page: true });
  },
  cave() {
    const m = canvas(BW, BH, PPC);
    const sd = (x, y) => { const r = sdRects([[2.4, 2.4, 21.6, 13.6]], x, y); return Math.min(r + (fbm(x, y, 0.5, 4, 12) - 0.5) * 3.2, Math.max(Math.abs(y - 8) - 1.5, x - 5) + (fbm(x, y, 1, 3, 13) - 0.5) * 0.9); };
    paint(m, (x, y) => {
      const d = sd(x, y); M.roche(x, y); for (let c = 1; c < 4; c++) o[c] *= 1.1; if (d <= 0) return o;
      const hgt = o[0]; M.pierres(x * 0.8, y * 0.8); const up = sstep(0, 0.35, d), k = 0.95; o[0] = hgt + up * 0.85 + o[0]; for (let c = 1; c < 4; c++) o[c] *= k; return o;
    });
    stamp(m, 14.5, 7.4, 3.4, (dx, dy) => { const [u, v] = rot(dx, dy, 0.5), q = (Math.abs(v) + (fbm(u + 40, v + 40, 2, 3, 6) - 0.5) * 0.5) / (0.75 * (1 - (u / 2.9) ** 2) + 0.001); if (Math.abs(u) > 2.9 || q > 1) return 0; M.roche(u + 9, v + 9); const k = mix(0.1, 0.85, q ** 2.5); o[0] = -0.8 * (1 - q ** 3); for (let c = 1; c < 4; c++) o[c] *= k; return sstep(1, 0.9, q); });
    pool(m, 6.3, 11.4, 1.9, 1.1, 8); m.lights.push({ x: 6.3, y: 11.4, r: 4, k: 0.3, c: [0.2, 0.75, 1] });
    for (const [x, y, r, s] of [[6.3, 4.2, 0.6, 1], [7, 4.8, 0.3, 2], [9.4, 6.4, 0.75, 3], [19, 4.3, 0.75, 4], [19.8, 5, 0.3, 5], [18.6, 10.6, 0.65, 6], [11.6, 12.3, 0.6, 7], [12.4, 11.9, 0.28, 8], [16, 12.3, 0.4, 9]]) boulder(m, x, y, r, s, [0.5, 0.47, 0.47]);
    for (const [x, y, c] of [[10.9, 3.4, [0.55, 0.3, 1.3]], [20.3, 8.2, [0.55, 0.3, 1.3]], [4.6, 5.8, [0.2, 0.9, 0.7]]]) {
      for (let i = 0; i < 6; i++) { const a = i * 1.1, r = i ? 0.28 : 0; stamp(m, x + Math.cos(a) * r, y + Math.sin(a) * r, 0.2, (dx, dy) => { const [u, v] = rot(dx, dy, a), d = Math.abs(u) / 0.17 + Math.abs(v) / 0.08; if (d > 1) return 0; ret(0.1 + 0.4 * (1 - d), c[0] + 0.3, c[1] + 0.3, c[2] * 0.6 + 0.3); return 1; }); }
      m.lights.push({ x, y, r: 3.6, k: 0.5, c });
    }
    for (let i = 0; i < 26; i++) { const a = hash(i, 1, 9) * 6.28, q = 0.2 + hash(i, 2, 9) * 0.35, x = [4.6, 20.4, 12][i % 3] + Math.cos(a) * q * 2, y = [12.9, 11.8, 12.9][i % 3] + Math.sin(a) * q; if (sd(x, y) < 0) mushroom(m, x, y, 0.07 + 0.09 * hash(i, 3, 9), [0.25, 0.6, 0.72], i % 9 < 3 ? [0.15, 0.6, 0.8] : null); }
    for (let i = 0; i < 16; i++) { const x = 3.5 + hash(i, 5, 9) * 17, y = 3 + hash(i, 6, 9) * 10, R = 0.12 + 0.16 * hash(i, 7, 9); if (sd(x, y) < -0.4) stamp(m, x, y, R, (dx, dy) => { const d = Math.hypot(dx, dy) / R; if (d > 1) return 0; stone(x + dx, y + dy, R * 4.5 * (1 - d) ** 0.8, 0.85); return sstep(0, 0.15, 1 - d); }, 0); }
    stamp(m, 17.6, 7.8, 1.1, (dx, dy) => { const d = Math.hypot(dx, dy * 1.3), w = worley(dx + 30, dy + 30, 11, 5), q = d + (fbm(dx + 9, dy + 9, 2, 3, 3) - 0.5) * 0.6; if (q > 0.85 || (q > 0.5 && w[2] > 0.5)) return 0; ret(0.3 * sstep(0.95, 0, q) + 0.04 * (1 - w[0]), 0.98, 0.74, 0.26, 0.45 + 0.75 * w[2]); return w[0] < 0.6 ? 1 : 0.6; }, 0);
    chest(m, 18.4, 7.1, 0.4, true); bones(m, 16.5, 8.7, 1, 0.9); bones(m, 8.2, 8.8, 4, 0.8); crate(m, 4.4, 9.3, 0.3); barrel(m, 5, 9.2, 0.3);
    torch(m, 2.6, 6.3, 6, 0.9); torch(m, 16.4, 3.4, 5, 0.7);
    render(m, 'cave', { amb: [0.6, 0.58, 0.64], sun: [0.62, 0.6, 0.62], page: true, outside: (x, y) => sd(x, y) - 0.65 });
  },

  village() {
    const m = canvas(BW, BH, PPC), road = (x, y) => Math.min(Math.abs(y - 8.2 - 0.5 * Math.sin(x * 0.5)) - 0.95, Math.abs(x - 12 - 0.5 * Math.sin(y * 0.6)) - 0.85, Math.hypot((x - 12) / 1.25, y - 8) - 3);
    paint(m, (x, y) => {
      const d = road(x, y) + (fbm(x, y, 2, 3, 5) - 0.5) * 0.5, t = sstep(0.12, -0.12, d), e = sstep(0.8, 0.1, d); M.herbe(x, y); const h = o.slice(); M.terre(x, y); const q = o.slice(); M.paves(x, y);
      for (let c = 0; c < 4; c++) o[c] = mix(mix(h[c] * (c ? 1.02 : 1) + (c ? 0 : 0.04), q[c] * (c ? 0.95 : 1), e), o[c], t); return o;
    });
    for (const [x, y, a, b, t, c, k] of [[4.2, 3.2, 1.9, 1.35, 0.04, [0.62, 0.27, 0.18], {}], [8.2, 3, 1.35, 1.2, -0.08, [0.70, 0.57, 0.32], { thatch: true }], [17.2, 2.9, 2.1, 1.4, 0.06, [0.36, 0.40, 0.48], {}], [21.4, 4.4, 1.4, 1.2, 1.5, [0.60, 0.29, 0.2], {}], [3.8, 12.6, 1.8, 1.4, -0.05, [0.68, 0.55, 0.31], { thatch: true }], [8, 13.4, 1.4, 1.2, 0.1, [0.60, 0.26, 0.17], {}], [17, 13.2, 1.7, 1.3, 0, [0.62, 0.30, 0.2], {}], [21.3, 12.2, 1.5, 1.2, 1.6, [0.38, 0.42, 0.48], {}]]) house(m, x, y, a, b, t, c, k);
    stamp(m, 12, 8, 0.9, (dx, dy) => { const d = Math.hypot(dx, dy); if (d > 0.75) return 0; if (d > 0.45) { M.briques(Math.atan2(dy, dx) * 0.64 + 9, d + 9); o[0] += 0.5; for (let c = 1; c < 4; c++) o[c] *= 1.25; } else { M.eau(dx + 9, dy + 9); o[0] = -0.1; for (let c = 1; c < 4; c++) o[c] *= 0.6; } return 1; });
    box(m, 12, 8, 0.85, 0.07, 1, 0.5, 0.8); stall(m, 9.4, 6.6, 0.4, [0.62, 0.16, 0.13]); stall(m, 14.7, 6.5, -0.4, [0.16, 0.3, 0.5]); stall(m, 14.6, 9.7, 0.4, [0.25, 0.42, 0.2]);
    for (const [x, y, q] of [[9.4, 7.5, 0.1], [9.9, 7.4, 0.5], [14.9, 7.4, 0.2], [13.6, 10.2, 0.4], [19, 10.9, 0]]) crate(m, x, y, q, 0.2); barrel(m, 10.2, 10, 0.26); barrel(m, 10.6, 9.6, 0.26); barrel(m, 19.2, 4.1, 0.28);
    slab(m, 7, 8.3, 0.75, 0.42, 0.12, (u, v, d) => { if (d < 0.05) return wood(u, v, 0.55, 0.8); const f = fbm(u * 3 + 20, v + 20, 4, 4, 3); ret(0.5 + 0.1 * f, 0.80, 0.64, 0.3, 0.6 + 0.7 * f); }); for (const q of [-1, 1]) box(m, 6.8, 8.3 + q * 0.5, 0.2, 0.04, 0.4, 0.12, 0.6); box(m, 8.1, 8.43, 0.45, 0.03, 0.3, 0.12, 0.8);
    fence(m, [[1.2, 10.4], [1.2, 15], [5.9, 15.2]]); fence(m, [[19.4, 15.2], [23, 15], [23.1, 10.4]]); statue(m, 12, 4.6);
    for (const [x, y, q] of [[1, 6, 0.7], [1.3, 1, 0.9], [11, 1.3, 0.8], [14, 1.1, 0.6], [23, 1.2, 0.9], [23, 7, 0.55], [6, 10.6, 0.5], [11, 14.8, 0.7], [14.1, 14.6, 0.8], [5.9, 5.9, 0.4], [18.9, 6.2, 0.45]]) tree(m, x, y, q, x * 13 + y, [0.34, 0.43, 0.19]);
    for (const [x, y] of [[10.2, 5.4], [13.8, 5.4], [10.2, 11], [13.8, 11]]) torch(m, x, y, 3, 0.35);
    render(m, 'village', { amb: [0.52, 0.52, 0.54], sun: [0.86, 0.78, 0.6], page: true });
  },
  neige() {
    const m = canvas(BW, BH, PPC), path = (x) => 8.6 + 1.5 * Math.sin(x * 0.36 + 2) + 0.4 * Math.sin(x), lake = (x, y) => Math.hypot((x - 17.4) / 1.7, (y - 12)) - 1.9 + (fbm(x, y, 1, 3, 9) - 0.5) * 1.1, cliff = (x, y) => y - 1.7 - 0.9 * Math.sin(x * 0.5) - (fbm(x, y, 1, 4, 44) - 0.5) * 2;
    paint(m, (x, y) => {
      const l = lake(x, y), c = cliff(x, y); if (l < 0) return M.glace(x, y), o[0] -= 0.12, o;
      M.neige(x, y); if (l < 0.25) { const k = sstep(0, 0.25, l); for (let q = 1; q < 4; q++) o[q] *= mix(0.72, 1, k); }
      if (c < 0) { const h = o.slice(), up = sstep(0, -0.5, c); M.roche(x, y); const sn = sstep(0.44, 0.54, fbm(x, y, 2, 4, 47)) * up; o[0] = o[0] * 1.6 + up * 1; for (let q = 1; q < 4; q++) o[q] = mix(o[q] * 0.95, h[q], sn); return o; }
      const t = sstep(0.75, 0.35, Math.abs(y - path(x)) + (fbm(x, y, 2, 3, 5) - 0.5) * 0.7), g = fbm(x, y, 4, 3, 6); o[0] -= 0.1 * t; o[1] *= 1 - t * (0.2 + 0.2 * g); o[2] *= 1 - t * (0.25 + 0.2 * g); o[3] *= 1 - t * (0.32 + 0.2 * g); return o;
    });
    for (let i = 0; i < 46; i++) { const x = i * 0.5 + 0.5, y = path(x) + (i & 1 ? 0.13 : -0.13) + 0.1 * hash(i, 1, 1); stamp(m, x, y, 0.1, (dx, dy) => { if (Math.hypot(dx, dy * 1.9) > 0.095) return 0; M.neige(x, y); o[0] -= 0.2; for (let c = 1; c < 4; c++) o[c] *= 0.6; return 0.9; }); }
    for (const [x, y, r, s] of [[8, 4.9, 0.5, 2], [8.7, 5.3, 0.28, 9], [14.4, 11.3, 0.45, 5], [4.3, 13.6, 0.6, 7], [21.8, 9.4, 0.4, 8]]) { boulder(m, x, y, r, s, [0.46, 0.47, 0.5]); stamp(m, x - r * 0.1, y - r * 0.12, r, (dx, dy) => { const d = Math.hypot(dx, dy) / r + (fbm(x + dx, y + dy, 3, 3, 5) - 0.5) * 0.9; if (d > 0.62) return 0; ret(r * 1.25, 0.84, 0.88, 0.94); return sstep(0.62, 0.5, d); }, 0); }
    tent(m, 6, 11.7, 0.35); tent(m, 9.4, 12.6, -0.3, [0.5, 0.3, 0.24]); campfire(m, 7.7, 11, 5); log(m, 8.4, 10.3, 0.5, 0.14, 0.4, true); log(m, 12.6, 5.4, 1, 0.2, -0.3, true); crate(m, 5, 10.6, 0.3, 0.22); barrel(m, 10.6, 11.6, 0.26);
    const T = []; for (let i = 0; i < 700 && T.length < 34; i++) { const x = hash(i, 7, 2) * BW, y = 2 + hash(i, 8, 2) * 14, r = 0.65 + 0.5 * hash(i, 9, 2); if (Math.abs(y - path(x)) < r + 1 || lake(x, y) < r + 0.4 || Math.hypot(x - 7.6, y - 11.8) < 3.6 || cliff(x, y) < 0.8 || (Math.min(x, BW - x, BH - y) > 2 && hash(i, 10, 2) > 0.2) || T.some((t) => Math.hypot(t[0] - x, t[1] - y) < (t[2] + r) * 0.78)) continue; T.push([x, y, r, i]); }
    T.sort((a, b) => a[2] - b[2]).forEach(([x, y, r, s]) => pine(m, x, y, r, s, true));
    render(m, 'neige', { amb: [0.46, 0.52, 0.64], sun: [0.64, 0.58, 0.47], page: true });
  },
  volcan() {
    const m = canvas(BW, BH, PPC), river = (x) => 9.5 + 2.3 * Math.sin(x * 0.28 + 0.5) + 0.7 * Math.sin(x * 0.8), lv = (x, y) => Math.min(Math.abs(y - river(x)) - 1.05 - 0.3 * Math.sin(x * 0.6), Math.hypot((x - 19) / 1.3, y - 3.4) - 1.5) + (fbm(x, y, 1, 4, 5) - 0.5) * 1.1;
    paint(m, (x, y) => { const d = lv(x, y); if (d < 0) return M.lave(x, y), o[0] -= 0.22, o; M.basalte(x, y); const k = sstep(0.5, 0, d); o[0] += 0.12 * sstep(0, 0.3, d); o[1] *= 1 + 0.9 * k; o[2] *= 1 + 0.1 * k; return o; });
    for (let i = 0; i < 24; i++) { const x = i + 0.5; m.lights.push({ x, y: river(x), r: 3.6, k: 0.5, c: [1, 0.36, 0.1] }); } m.lights.push({ x: 19, y: 3.4, r: 4.5, k: 0.75, c: [1, 0.36, 0.1] });
    { const x = 11.5, y = river(11.5); for (let i = -9; i <= 9; i++) box(m, x + 0.04 * hash(i, 1, 1), y + i * 0.22, 0.72, 0.09, 0.5, 0.04 * (hash(i, 2, 1) - 0.5), 0.8 + 0.3 * hash(i, 3, 1)); for (const q of [-0.72, 0.72]) box(m, x + q, y, 0.06, 2.15, 0.62, 0, 0.6); }
    for (const [x, y, r, s] of [[4, 3.4, 0.8, 1], [5, 4, 0.4, 2], [8.6, 4.2, 0.55, 3], [14.6, 4.2, 0.6, 4], [3, 13.4, 0.7, 5], [7.2, 13.8, 0.5, 6], [17.5, 13.7, 0.75, 7], [21.6, 12.8, 0.6, 8], [15.5, 12.9, 0.35, 9], [22, 7, 0.5, 10]]) boulder(m, x, y, r, s, [0.27, 0.24, 0.25]);
    for (const [x, y] of [[6.3, 2.6], [10, 13.2], [20.2, 13.6], [1.8, 5.6]]) { for (let i = 0; i < 6; i++) { const a = i * 1.1, r = i ? 0.3 : 0; stamp(m, x + Math.cos(a) * r, y + Math.sin(a) * r, 0.25, (dx, dy) => { const [u, v] = rot(dx, dy, a), d = Math.abs(u) / 0.22 + Math.abs(v) / 0.09; if (d > 1) return 0; ret(0.1 + 0.6 * (1 - d), 1.3, 0.42, 0.16); return 1; }); } m.lights.push({ x, y, r: 2.5, k: 0.5, c: [1, 0.35, 0.1] }); }
    bones(m, 13, 13.4, 0.4, 1.3); bones(m, 2.8, 9.4, 2, 1); chest(m, 16.2, 2.9, -0.2); for (const [x, y, R, s] of [[7, 5.5, 1.6, 3], [13.5, 3, 1.5, 4], [20, 12, 1.8, 5]]) stain(m, x, y, R, s, [0.6, 0.55, 0.55]);
    render(m, 'volcan', { amb: [0.62, 0.54, 0.55], sun: [0.56, 0.46, 0.42], page: true });
  },
  crypte() {
    const m = canvas(BW, BH, PPC), R = [[6, 2, 18, 14], [1.5, 3, 4.5, 6], [1.5, 10, 4.5, 13], [19.5, 3, 22.5, 6], [19.5, 10, 22.5, 13], [4.4, 4, 6.1, 5], [4.4, 11, 6.1, 12], [17.9, 4, 19.6, 5], [17.9, 11, 19.6, 12], [11, 13.9, 13, 17]];
    paint(m, (x, y) => { if (sdRects(R, x, y, true) <= 0) { M.dalles(x, y); o[1] *= 0.72; o[2] *= 0.78; o[3] *= 0.86; return o; } M.pierres(x * 1.5, y * 1.5); o[0] += 0.78; o[1] *= 0.86; o[2] *= 0.94; o[3] *= 1.05; return o; });
    rug(m, 12, 9.6, 0.8, 4.1, 0, [0.26, 0.14, 0.34]);
    for (const x of [8.5, 15.5]) for (const y of [4, 7, 10, 13]) column(m, x, y); for (const x of [7.1, 16.9]) for (const y of [5.5, 8.5, 11.5]) tomb(m, x, y); for (const [x, y] of [[2.6, 4.4], [2.6, 11.4], [21.4, 4.4], [21.4, 11.4]]) tomb(m, x, y, Math.PI / 2);
    slab(m, 12, 3.9, 2.4, 1.1, 0, (u, v, d) => stone(12 + u, 4 + v, d < 0.16 ? 0.14 : 0.26, 0.85)); slab(m, 12, 3.6, 0.95, 0.42, 0, (u, v, d) => (d < 0.06 ? stone(u, v, 0.85, 1) : ret(0.82, 0.3, 0.13, 0.36, 0.7 + 0.5 * fbm(u + 9, v + 9, 4, 3, 2)))); statue(m, 10.2, 3.4); statue(m, 13.8, 3.4);
    stamp(m, 12, 3.6, 0.2, (dx, dy) => { const d = Math.hypot(dx, dy) / 0.17; if (d > 1) return 0; ret(1, mix(1.5, 0.4, d), mix(2, 0.9, d), mix(2.2, 1.3, d)); return 1; }); m.lights.push({ x: 12, y: 3.6, r: 5.5, k: 0.85, c: [0.35, 0.75, 1] });
    stamp(m, 12, 7.2, 1.3, (dx, dy) => { const d = Math.hypot(dx, dy) / 1.2, a = Math.atan2(dy, dx), st = Math.min(...[0, 1, 2, 3, 4].map((i) => { const p = i * 1.2566 - 1.571, q = p + 2.513; return seg(dx / 1.2, dy / 1.2, Math.cos(p) * 0.86, Math.sin(p) * 0.86, Math.cos(q) * 0.86, Math.sin(q) * 0.86); })); if ((d < 0.9 && d > 0.86) || (d < 1 && d > 0.965) || (d > 0.91 && d < 0.955 && Math.sin(a * 26) > 0.3) || st < 0.018) { ret(0.06, 0.55, 1.1, 1.25); return 0.85; } return 0; }, 0); m.lights.push({ x: 12, y: 7.2, r: 2.6, k: 0.35, c: [0.3, 0.7, 1] });
    for (const [x, y, q, k] of [[10.2, 11.5, 0.4, 1], [14.2, 8.4, 2, 0.9], [3.6, 5.4, 1, 0.8], [20.4, 12.4, 3, 0.9], [9.8, 5.6, 5, 0.7]]) bones(m, x, y, q, k); chest(m, 21.9, 5.5, 0); chest(m, 2.1, 12.5, 0.2, true); stairs(m, 12, 15.3, 0.9, 0.75, 0);
    for (const [x, y, q, a] of [[6.02, 2.02, 1, 0], [17.98, 2.02, 1, Math.PI / 2], [1.52, 3.02, 0.8, 0], [22.48, 10.02, 0.8, Math.PI / 2], [17.98, 13.98, 0.9, Math.PI], [1.52, 12.98, 0.7, -Math.PI / 2]]) web(m, x, y, q, a);
    for (const [x, y, q, s, c] of [[10.6, 9.8, 1.2, 3, [0.5, 0.42, 0.4]], [14.6, 12, 1.3, 4, [0.55, 0.62, 0.5]], [16, 3.4, 1, 5, [0.5, 0.55, 0.5]], [3, 4, 1.2, 6, [0.6, 0.62, 0.55]], [12, 4.6, 0.8, 8, [0.55, 0.2, 0.18]]]) stain(m, x, y, q, s, c);
    for (const [x, y] of [[8.5, 1.75], [15.5, 1.75], [5.75, 8.2], [18.25, 8.2], [10.6, 14.3], [13.4, 14.3], [3, 2.75], [21, 2.75], [3, 9.75], [21, 9.75]]) torch(m, x, y, 4, 0.7);
    render(m, 'crypte', { amb: [0.56, 0.58, 0.68], sun: [0.42, 0.44, 0.5], page: true, outside: (x, y) => sdRects(R, x, y, true) - 0.5 });
  },
  navire() {
    const m = canvas(BW, BH, PPC), hull = (x, y) => 3.5 * Math.sqrt(Math.max(0, 1 - Math.max(0, (x - 12) / 9.6) ** 2.6)) * (1 - 0.14 * sstep(6, 1.6, x)) - Math.abs(y - 8), E = (x, y) => Math.min(hull(x, y), x - 1.7, 21.7 - x);
    paint(m, (x, y) => {
      const d = E(x, y); if (d > 0.3) { M.planches(x, y); o[0] += 0.75 + (x < 5 ? 0.45 : 0); for (let c = 1; c < 4; c++) o[c] *= x < 5 ? 1.12 : 0.98; return o; }
      if (d > 0) { wood(x, y, 1.25 + (x < 5 ? 0.35 : 0), mod(x, 0.9) < 0.06 ? 0.4 : 0.66); return o; }
      const q = fbm(x, y, 0.5, 4, 3), sw = Math.sin((x * 0.6 + y * 1.1 + q * 5) * 1.6), n = fbm(x, y * 2, 2, 4, 9); M.eau(x * 0.7, y * 0.7); const dn = E(x - 0.05, y), foam = sstep(-1.1 - 1.2 * n, -0.05, dn) * sstep(0.38, 0.62, n + 0.25 * sstep(-0.7, 0, dn)) + sstep(0.9, 1, sw) * sstep(0.5, 0.62, n) * 0.6;
      o[0] = 0.12 * sw + 0.1 * n; const k = 0.62 + 0.16 * sw + 0.3 * n; o[1] = mix(o[1] * k, 0.82, foam); o[2] = mix(o[2] * k, 0.88, foam); o[3] = mix(o[3] * k * 1.08, 0.88, foam); return o;
    });
    for (const [x, L] of [[8.4, 3.1], [14.8, 2.8]]) { box(m, x, 8, 0.1, L, 1.7, 0, 0.7); stamp(m, x + 0.26, 8, L, (dx, dy) => { const w = 0.2 + 0.06 * Math.cos(dy * 5); if (Math.abs(dx) > w || Math.abs(dy) > L - 0.15) return 0; const f = fbm(dx + 20, dy * 2 + 20, 3, 3, 4), r = mod(dy + 9, 0.7) < 0.06; ret(1.55 + 0.3 * Math.sqrt(1 - (dx / w) ** 2), r ? 0.4 : 0.80, r ? 0.3 : 0.74, r ? 0.18 : 0.6, 0.7 + 0.5 * f); return 1; }); stamp(m, x, 8, 0.35, (dx, dy) => { const d = Math.hypot(dx, dy) / 0.28; if (d > 1) return 0; wood(dx, dy, 2, d > 0.8 ? 0.5 : 0.95); return 1; }); }
    slab(m, 11.6, 8, 0.95, 0.95, 0, (u, v, d) => { if (d < 0.12) return wood(u, v, 0.98, 0.75); const g = Math.min(mod(u + 9, 0.26), mod(v + 9, 0.26)) < 0.08; g ? wood(u, v, 0.92, 0.9) : ret(0.4, 0.05, 0.04, 0.035); });
    stairs(m, 5.2, 6.3, 0.5, 0.35, Math.PI / 2); stairs(m, 5.2, 9.7, 0.5, 0.35, Math.PI / 2); slab(m, 5, 8, 0.07, 2.6, 0, (u, v) => wood(v, u, 1.5, 0.7));
    stamp(m, 3.6, 8, 0.65, (dx, dy) => { const d = Math.hypot(dx, dy), a = Math.atan2(dy, dx); if ((d > 0.36 && d < 0.45) || (d < 0.6 && Math.abs(Math.sin(a * 4)) * d < 0.045) || d < 0.1) { wood(dx, dy, 1.75, 0.9); return 1; } return 0; });
    for (const x of [7, 10, 13, 16]) for (const q of [-1, 1]) { const y = 8 + q * (hull(x, 8) - 0.45); box(m, x, y - q * 0.25, 0.22, 0.28, 1, 0, 0.8); stamp(m, x, y, 0.5, (dx, dy) => { if (Math.abs(dx) > 0.11 + 0.02 * Math.cos(dy * 12) || Math.abs(dy) > 0.45) return 0; ret(1.15 + 0.12 * Math.sqrt(Math.max(0, 1 - (dx / 0.13) ** 2)), 0.2, 0.19, 0.2, Math.abs(dy) > 0.4 ? 1.5 : 1); return 1; }); }
    const up = (f, ...a) => { const h = m.H; m.H = new Float32Array(h.length); f(m, ...a); const H = m.H; m.H = h; for (let i = 0; i < H.length; i++) if (H[i] > 0) h[i] = Math.max(h[i], 0.78 + H[i]); };
    for (const a of [[crate, 17.6, 7.2, 0.2], [crate, 17.7, 8, 0, 0.26], [crate, 13.2, 6.2, 0.1, 0.28], [barrel, 18.3, 8.7, 0.3], [barrel, 18, 9.2, 0.26], [barrel, 9.8, 10.2, 0.28], [barrel, 6, 5.6, 0.28], [chest, 16.8, 9.7, 0.2], [chest, 2.6, 6.6, Math.PI / 2]]) up(...a);
    for (const [x, y] of [[19.4, 8], [12.9, 9.7]]) stamp(m, x, y, 0.4, (dx, dy) => { const d = Math.hypot(dx, dy); if (d > 0.36) return 0; const r = mod(d * 14, 1); ret(0.8 + 0.1 * Math.sin(r * 3.14), 0.72, 0.58, 0.36, 0.6 + 0.5 * Math.sin(r * 3.14)); return 1; });
    box(m, 22, 8, 1.5, 0.1, 1.3, 0, 0.75); for (const [x, y] of [[2, 5.2], [2, 10.8], [20.2, 8]]) torch(m, x, y, 4.5, 0.6);
    render(m, 'navire', { amb: [0.5, 0.54, 0.6], sun: [0.84, 0.76, 0.6], page: true });
  },

  /* ---------- Textures répétables des tuiles : 4 × 4 cases ---------- */
  ...Object.fromEntries([['tex-sol', 'dalles'], ['tex-mur', 'mur'], ['tex-eau', 'eau'], ['tex-herbe', 'herbe'], ['tex-chemin', 'terre'], ['tex-lave', 'lave'], ['tex-neige', 'neige'], ['tex-sable', 'sable'], ['tex-bois', 'planches'], ['tex-cuir', 'cuir'], ['tex-roche', 'roche']].map(([n, k]) => [n, () => {
    PER = 4; const m = canvas(4, 4, +process.env.TEX || 256, true); paint(m, T[k]);
    const cold = k === 'neige' || k === 'eau';
    render(m, n, { shadow: k !== 'eau' && k !== 'lave', ink: 0, relief: k === 'eau' ? 0.4 : k === 'neige' ? 1.4 : 1, look: [0.22, 0.1], amb: cold ? [0.5, 0.56, 0.68] : [0.52, 0.5, 0.52], sun: [0.82, 0.78, 0.7] }); PER = 4096;
  }])),

  /* ---------- Objets détourés, cases de 256 px. L'ordre compte : voir PROPS dans js/map.js ---------- */
  sprites() {
    const m = canvas(25, 1, 256); m.A.fill(0);
    SLAB = 0.54; bed(m, 16.5, 0.5); SLAB = 0.48; tomb(m, 21.5, 0.5); SLAB = 1;
    // Tente vue de dessus : deux pans de toile rayée, faîte, entrée sombre à droite, cordes et piquets
    stamp(m, 24.5, 0.5, 0.5, (dx, dy) => {
      const ax = Math.abs(dx), ay = Math.abs(dy), rope = Math.min(seg(ax, ay, 0.3, 0.26, 0.45, 0.41), seg(ax, ay, 0, 0.26, 0, 0.41)), peg = Math.min(Math.hypot(ax - 0.45, ay - 0.41), Math.hypot(ax, ay - 0.41));
      const hh = 0.27 + 0.05 * (ax / 0.36) ** 2, hw = 0.36 - 0.05 * ay / 0.3;
      if (ax < hw && ay < hh) {
        const q = ay / hh, f = fbm(dx * 3 + 20, dy + 20, 4, 3, 6), red = mod(dx + 0.06, 0.24) < 0.12;
        if (ay < 0.018) return ret(0.32, 0.36, 0.22, 0.12), 1;                                   // faîte
        if (dx > hw - 0.17 * (1 - q) && q < 0.8) return ret(0.1, 0.13, 0.08, 0.06), 1;           // entrée
        return ret(0.12 + 0.17 * (1 - q) + 0.03 * f, red ? 0.62 : 0.86, red ? 0.17 : 0.76, red ? 0.12 : 0.55, (0.72 + 0.5 * f) * (hh - ay < 0.03 ? 0.6 : 1) * (dy > 0 ? 1.25 : 1)), 1;
      }
      if (peg < 0.022) return ret(0.1, 0.36, 0.24, 0.14), 1;
      return rope < 0.008 ? (ret(0.04, 0.72, 0.6, 0.4), 1) : 0;
    }); SLAB = 1;
    chair(m, 17.5, 0.46, 0); shelf(m, 18.5, 0.5, 0.46); rug(m, 19.5, 0.5, 0.47, 0.33, 0); bones(m, 22.5, 0.47, 0, 1.15); log(m, 23.5, 0.5, 0.45, 0.17, 0);
    box(m, 20.5, 0.5, 0.47, 0.24, 0.4, 0, 1.05); for (const [x, y] of [[-0.28, -0.1], [0.02, 0.1], [0.3, -0.08]]) stamp(m, 20.5 + x, 0.5 + y, 0.1, (dx, dy) => { const d = Math.hypot(dx, dy); if (d > 0.07) return 0; d > 0.05 ? ret(0.5, 0.6, 0.52, 0.4) : ret(0.45, 0.75, 0.48, 0.14); return 1; });
    [[table, 0.4], [chest], [chest, 0, true], [barrel, 0.36], [column], [statue], [stairs, 0.45, 0.45, 0], [campfire], [crate, 0, 0.34]].forEach(([f, ...a], i) => f(m, 7.5 + i, 0.5, ...a));
    m.lights = [];
    for (let i = 0; i < 3; i++) tree(m, i + 0.5, 0.5, 0.40, 21 + i * 7, [[0.29, 0.38, 0.17], [0.36, 0.40, 0.19], [0.25, 0.35, 0.19]][i]);
    for (let i = 0; i < 3; i++) boulder(m, i + 3.5, 0.5, 0.36, 5 + i * 3);
    box(m, 6.5, 0.5, 0.45, 0.13, 0.25, 0, 1.05);
    for (const u of [-0.3, 0.02, 0.3]) stamp(m, 6.5 + u, 0.5, 0.2, (dx, dy) => { if (Math.abs(dx) > 0.028 || Math.abs(dy) > 0.145) return 0; ret(0.29, 0.32, 0.31, 0.33); return 1; });
    render(m, 'sprites', { relief: 1.5, sun: [1.0, 0.94, 0.8], amb: [0.42, 0.42, 0.5], net: true });
  },

  /* ---------- Carte des Royaumes (page d'accueil) : relief ombré sur parchemin ---------- */
  royaumes() {
    const m = canvas(10, 7, 160), blobs = [[2.6, 2.4, 2.5, 1.9], [4.6, 2.3, 1.7, 1.5], [7.8, 3.3, 1.8, 1.8], [4.1, 5.6, 2.2, 1.0]];
    const land = (x, y) => { let v = -0.42; for (const [a, b, c, d] of blobs) v += Math.exp(-(((x - a) / c) ** 2 + ((y - b) / d) ** 2) * 1.5); return v + (fbm(x, y, 1, 5, 44) - 0.5) * 0.75; };
    paint(m, (x, y) => {
      const l = land(x, y), p = 0.84 + 0.2 * fbm(x, y, 1, 4, 9) + 0.06 * fbm(x, y, 16, 2, 10), rim = Math.min(x, y, 10 - x, 7 - y), burn = mix(0.55, 1, sstep(0, 0.75, rim + fbm(x, y, 2, 3, 2) * 0.3));
      if (l < 0) { const wave = Math.abs(mod(-l * 11, 1) - 0.5) < 0.07 && l > -0.28 ? 0.76 : 1, dp = sstep(0, -0.35, l); return ret(0.01 * p, mix(0.66, 0.52, dp), mix(0.64, 0.53, dp), mix(0.50, 0.44, dp), p * burn * wave); }
      const ridge = 1 - Math.abs(2 * fbm(x, y, 1, 5, 55) - 1), mt = sstep(0.82, 0.97, ridge) * sstep(0.15, 0.4, l), f = sstep(0.5, 0.62, fbm(x, y, 1, 4, 66)) * (1 - mt);
      const shore = l < 0.025 ? 0.4 : 1, fo = f * (0.7 + 0.5 * fbm(x, y, 8, 2, 5));
      return ret(0.05 + 0.2 * Math.min(l, 0.4) + 0.6 * mt * (0.5 + 0.7 * fbm(x, y, 4, 4, 7)) + 0.07 * fo, mix(mix(0.74, 0.44, f), 0.66, mt), mix(mix(0.62, 0.48, f), 0.57, mt), mix(mix(0.40, 0.27, f), 0.46, mt), p * burn * shore);
    });
    render(m, 'royaumes', { amb: [0.56, 0.54, 0.5], sun: [0.64, 0.6, 0.52] });
  }
};

for (const [name, fn] of Object.entries(jobs)) if (!ONLY.length || ONLY.includes(name)) fn();
