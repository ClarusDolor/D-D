/* ==========================================================================
   Calcule les images du dragon (accueil et écran de connexion) à partir de tools/dragon.glsl

   Utilisation : node tools/generer-dragon.mjs sortie.webp [largeur] [hauteur] [passages] [vue 0-1]
   Nécessite Microsoft Edge ou Chrome (variable NAVIGATEUR pour un autre chemin).
   ========================================================================== */
import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const [out = 'dragon.webp', w = 3120, h = 1200, passes = 24, vue = 0] = process.argv.slice(2);
const nav = process.env.NAVIGATEUR || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find((f) => fs.existsSync(f));

// Colonne vertébrale, de la tête au bout de la queue : x, y, z, rayon
const spine = [[-1.62, 3.72, .14, .20], [-1.22, 3.92, .10, .24], [-.66, 3.66, .04, .27], [-.86, 2.95, 0, .35], [-.84, 2.32, 0, .48], [-.40, 1.72, 0, .60], [.16, 1.16, 0, .60], [.72, .62, 0, .56], [1.35, .12, 0, .42], [2.15, -.16, .0, .32], [3.05, -.20, .15, .26], [3.75, -.75, .55, .21], [3.45, -1.30, 1.25, .17], [2.55, -1.28, 1.75, .135], [1.65, -1.10, 2.05, .10], [1.05, -.95, 2.35, .07], [.75, -.62, 2.50, .015]];
const mid = (a, b) => a.map((v, i) => (v + b[i]) / 2);
const len = [0], cnf = [0];                  // longueur, et longueur comptée en rayons : les écailles rapetissent avec le corps
for (let i = 1; i < spine.length - 1; i++) {
  const a = i === 1 ? spine[0] : mid(spine[i - 1], spine[i]), c = i === spine.length - 2 ? spine[i + 1] : mid(spine[i], spine[i + 1]);
  let l = 0, cf = 0, p = a; for (let k = 1; k <= 30; k++) { const t = k / 30, q = a.map((v, j) => (1 - t) ** 2 * v + 2 * t * (1 - t) * spine[i][j] + t * t * c[j]); const e = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); l += e; cf += e / Math.max(.03, q[3]); p = q; }
  len.push(len[i - 1] + l); cnf.push(cnf[i - 1] + cf);
}
len.push(len[len.length - 1]); cnf.push(cnf[cnf.length - 1]);

// Aile : épaule, coude, poignet, bout des doigts. Le bord est creusé entre deux doigts.
const bones = [[0, 0], [.46, .72], [.22, 1.95]], tips = [[1.65, 2.95], [2.62, 2.10], [2.85, .80], [2.10, -.55], [.35, -1.05]];
const outline = [...bones, tips[0]];
for (let i = 1; i < tips.length; i++) {
  const [a, b] = [tips[i - 1], tips[i]], m = [0, 1].map((k) => ((a[k] + b[k]) / 2) * .58 + bones[2][k] * .42);
  for (let j = 1; j <= 8; j++) { const t = j / 8; outline.push([0, 1].map((k) => (1 - t) ** 2 * a[k] + 2 * t * (1 - t) * m[k] + t * t * b[k])); }
}
const B = [...bones, ...tips.slice(0, 4)], SPP = 4;
const frag = `#version 300 es\nprecision highp float;precision highp int;out vec4 O;\n#define WN ${outline.length}\n#define NS ${spine.length}\n#define SPP ${SPP}\n` + fs.readFileSync(path.join(DIR, 'dragon.glsl'), 'utf8');

const page = `<canvas id=c width=${w} height=${h}></canvas><script>
const fail = (m) => fetch('/log', { method: 'POST', body: m });
onerror = (m) => fail(m);
// Touche de peinture : chaque point prend la couleur du voisinage le plus uni, et les bords se chargent un peu d'encre.
function peindre(c, d2) {
  const w = c.width, h = c.height, im = d2.getImageData(0, 0, w, h), s = im.data, o = new Uint8ClampedArray(s), R = Math.max(1, w / 3120 * 3.6), K = [...Array(8)].map(() => []);      // 8 secteurs qui se recouvrent
  for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) if (x * x + y * y <= R * R + .5) K.forEach((k, q) => { const a = x || y ? Math.cos(Math.atan2(y, x) - q * Math.PI / 4) : .8; if (a > .6) k.push([x, y, Math.exp(-1.2 * (x * x + y * y) / (R * R)) * a * a]); });
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let sum = 0, r = 0, g = 0, b = 0, lo = 999, hi = 0;
    for (const S of K) { let a = 0, e = 0, f = 0, l2 = 0, n = 0;
      for (const [x, y, k] of S) { const t = (Math.min(h - 1, Math.max(0, j + y)) * w + Math.min(w - 1, Math.max(0, i + x))) * 4, l = s[t] + s[t + 1] + s[t + 2]; a += s[t] * k; e += s[t + 1] * k; f += s[t + 2] * k; l2 += l * l * k; n += k; }
      const m = (a + e + f) / n, p = 1 / (20 + Math.max(0, l2 / n - m * m)) ** 2; lo = Math.min(lo, m); hi = Math.max(hi, m); sum += p; r += p * a / n; g += p * e / n; b += p * f / n; }
    const t = (j * w + i) * 4, ink = 1 - .22 * Math.min(1, Math.max(0, (hi - lo - 45) / 160)), M = .78;
    o[t] = (s[t] * (1 - M) + r / sum * M) * ink; o[t + 1] = (s[t + 1] * (1 - M) + g / sum * M) * ink; o[t + 2] = (s[t + 2] * (1 - M) + b / sum * M) * ink;
  }
  im.data.set(o); d2.putImageData(im, 0, 0);
}
(async () => {
  const c = document.getElementById('c'), d2 = c.getContext('2d', { willReadFrequently: true }), S = 64, N = ${passes};
  // Calcul par carreaux hors écran : une image entière bloquerait la carte graphique.
  const t = new OffscreenCanvas(S, S), g = t.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false });
  if (!g) return fail('WebGL2 absent');
  const info = g.getExtension('WEBGL_debug_renderer_info'); fetch('/info', { method: 'POST', body: info ? g.getParameter(info.UNMASKED_RENDERER_WEBGL) : '?' });
  const pr = g.createProgram(), sh = (t, s) => { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(x)); g.attachShader(pr, x); };
  try { sh(g.VERTEX_SHADER, '#version 300 es\\nvoid main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0,1);}'); sh(g.FRAGMENT_SHADER, ${JSON.stringify(frag)}); } catch (e) { return fail(String(e)); }
  g.linkProgram(pr); if (!g.getProgramParameter(pr, g.LINK_STATUS)) return fail('lien : ' + g.getProgramInfoLog(pr));
  g.useProgram(pr); const U = (n) => g.getUniformLocation(pr, n);
  g.uniform2f(U('R'), c.width, c.height); g.uniform1i(U('VUE'), ${vue}); g.uniform2fv(U('W'), ${JSON.stringify(outline.flat())}); g.uniform2fv(U('B'), ${JSON.stringify(B.flat())});
  g.uniform4fv(U('S'), ${JSON.stringify(spine.flat())}); g.uniform1fv(U('L'), ${JSON.stringify(len)}); g.uniform1fv(U('Q'), ${JSON.stringify(cnf)});
  const hx = [-.93, -.24, .26], hl = Math.hypot(...hx); g.uniform3fv(U('HX'), hx.map((v) => v / hl)); g.uniform3f(U('HO'), -1.78, 3.70, .15);
  const px = new Uint8Array(S * S * 4), im = new ImageData(S, S); g.viewport(0, 0, S, S);
  for (let y = 0; y < c.height; y += S) { for (let x = 0; x < c.width; x += S) { const sum = new Float32Array(px.length);
    for (let k = 0; k < N; k++) { g.uniform2f(U('OFF'), x, y); g.uniform1f(U('SEED'), k); g.drawArrays(g.TRIANGLES, 0, 3); g.readPixels(0, 0, S, S, g.RGBA, g.UNSIGNED_BYTE, px); for (let i = 0; i < px.length; i++) sum[i] += px[i]; }
    if (g.isContextLost()) return fail('calcul interrompu par la carte graphique au carreau ' + x + ',' + y);
    for (let i = 0; i < S; i++) for (let j = 0; j < S * 4; j++) im.data[(S - 1 - i) * S * 4 + j] = sum[i * S * 4 + j] / N + Math.random() - .5;
    d2.putImageData(im, x, c.height - y - S); } await new Promise((r) => setTimeout(r)); }
  peindre(c, d2);
  c.toBlob((b) => fetch('/out', { method: 'POST', body: b }), 'image/' + ${JSON.stringify(path.extname(out).slice(1).replace('jpg', 'jpeg'))}, 0.9);
})();</script>`;

const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'dragon-')), t0 = Date.now();
let proc;
const end = (code) => { proc.kill(); server.close(); setTimeout(() => { try { fs.rmSync(prof, { recursive: true, force: true }); } catch { /* profil encore ouvert */ } process.exit(code); }, 800); };
const server = http.createServer((q, r) => {
  if (q.method !== 'POST') { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return r.end(q.url === '/' ? page : ''); }
  const parts = []; q.on('data', (d) => parts.push(d)); q.on('end', () => {
    r.end(); const b = Buffer.concat(parts);
    if (q.url === '/out') { fs.writeFileSync(out, b); console.log(`${out} : ${(b.length / 1024) | 0} Ko en ${((Date.now() - t0) / 1000) | 0} s`); end(0); } else { console.log(b.toString().slice(0, 1500)); if (q.url === '/log') end(1); }
  });
}).listen(0, '127.0.0.1', () => {
  proc = spawn(nav, ['--headless=new', '--mute-audio', '--no-first-run', '--ignore-gpu-blocklist', '--use-angle=vulkan', '--enable-features=Vulkan', '--disable-gpu-watchdog', '--disable-gpu-compositing', `--user-data-dir=${prof}`, `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' });
});
