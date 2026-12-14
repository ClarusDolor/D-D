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
const spine = [[-3.02, 3.62, .34, .13], [-2.68, 3.90, .30, .165], [-1.92, 4.08, .20, .205], [-1.26, 3.54, .10, .265], [-1.66, 2.78, .04, .35], [-1.24, 2.10, 0, .54], [-.36, 1.92, 0, .74], [.45, 1.72, 0, .74], [1.15, 1.42, 0, .62], [1.80, 1.02, 0, .56], [2.55, .52, 0, .42], [3.40, .04, .02, .33], [4.30, -.24, .20, .265], [5.05, -.36, .80, .215], [4.65, -.40, 1.75, .165], [3.50, -.43, 2.20, .120], [2.25, -.50, 2.10, .015]];
const mid = (a, b) => a.map((v, i) => (v + b[i]) / 2);
const len = [0], cnf = [0];                  // longueur, et longueur comptée en rayons : les écailles rapetissent avec le corps
for (let i = 1; i < spine.length - 1; i++) {
  const a = i === 1 ? spine[0] : mid(spine[i - 1], spine[i]), c = i === spine.length - 2 ? spine[i + 1] : mid(spine[i], spine[i + 1]);
  let l = 0, cf = 0, p = a; for (let k = 1; k <= 30; k++) { const t = k / 30, q = a.map((v, j) => (1 - t) ** 2 * v + 2 * t * (1 - t) * spine[i][j] + t * t * c[j]); const e = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); l += e; cf += e / Math.max(.03, q[3]); p = q; }
  len.push(len[i - 1] + l); cnf.push(cnf[i - 1] + cf);
}
len.push(len[len.length - 1]); cnf.push(cnf[cnf.length - 1]);

// Aile : épaule, coude, poignet, bout des doigts. Le bord est creusé entre deux doigts.
const bones = [[0, 0], [.46, .72], [.22, 1.95]], tips = [[1.30, 3.10], [2.75, 2.35], [3.25, 1.05], [2.90, -.25], [1.45, -.55]];   // la dernière pointe remonte : le bas de l'aile reste tendu
const outline = [...bones]; { const [a, b] = [bones[2], tips[0]], e = [b[0] - a[0], b[1] - a[1]]; for (let j = 1; j <= 6; j++) { const t = j / 6; outline.push([a[0] + e[0] * t - e[1] * .2 * t * (1 - t), a[1] + e[1] * t + e[0] * .2 * t * (1 - t)]); } }   // bord d'attaque : il suit l'os
for (let i = 1; i < tips.length; i++) {
  const [a, b] = [tips[i - 1], tips[i]], m = [0, 1].map((k) => ((a[k] + b[k]) / 2) * .52 + bones[2][k] * .48);
  for (let j = 1; j <= 8; j++) { const t = j / 8; outline.push([0, 1].map((k) => (1 - t) ** 2 * a[k] + 2 * t * (1 - t) * m[k] + t * t * b[k])); }
}
{ // bord de fuite, de la dernière pointe jusqu'au flanc : creusé vers le haut, comme les autres
  const a = tips[tips.length - 1], b = [.06, -.18], m = [(a[0] + b[0]) / 2 * .70 + bones[1][0] * .30, (a[1] + b[1]) / 2 * .70 + bones[1][1] * .30];
  for (let j = 1; j <= 8; j++) { const t = j / 8; outline.push([0, 1].map((k) => (1 - t) ** 2 * a[k] + 2 * t * (1 - t) * m[k] + t * t * b[k])); }
}
const B = [...bones, ...tips.slice(0, 4)], SPP = 4;
const frag = `#version 300 es\nprecision highp float;precision highp int;out vec4 O;\n#define WN ${outline.length}\n#define NS ${spine.length}\n#define SPP ${SPP}\n` + fs.readFileSync(path.join(DIR, 'dragon.glsl'), 'utf8');

const page = `<canvas id=c width=${w} height=${h}></canvas><script>
const fail = (m) => fetch('/log', { method: 'POST', body: m });
onerror = (m) => fail(m);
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
  const hx = [-.93, -.30, .20], hl = Math.hypot(...hx); g.uniform3fv(U('HX'), hx.map((v) => v / hl)); g.uniform3f(U('HO'), -3.10, 3.60, .36);
  const px = new Uint8Array(S * S * 4), im = new ImageData(S, S); g.viewport(0, 0, S, S);
  for (let y = 0; y < c.height; y += S) { for (let x = 0; x < c.width; x += S) { const sum = new Float32Array(px.length);
    for (let k = 0; k < N; k++) { g.uniform2f(U('OFF'), x, y); g.uniform1f(U('SEED'), k); g.drawArrays(g.TRIANGLES, 0, 3); g.readPixels(0, 0, S, S, g.RGBA, g.UNSIGNED_BYTE, px); for (let i = 0; i < px.length; i++) sum[i] += px[i]; }
    if (g.isContextLost()) return fail('calcul interrompu par la carte graphique au carreau ' + x + ',' + y);
    for (let i = 0; i < S; i++) for (let j = 0; j < S * 4; j++) im.data[(S - 1 - i) * S * 4 + j] = sum[i * S * 4 + j] / N + Math.random() - .5;
    d2.putImageData(im, x, c.height - y - S); } await new Promise((r) => setTimeout(r)); }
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
