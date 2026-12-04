/* ==========================================================================
   Calcule l'image du dragon de l'accueil à partir de tools/dragon.glsl

   Utilisation : node tools/generer-dragon.mjs sortie.webp [largeur] [hauteur] [lissage 1-4]
   Nécessite Microsoft Edge ou Chrome (variable NAVIGATEUR pour un autre chemin).
   ========================================================================== */
import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const [out = 'dragon.webp', w = 2560, h = 1440, aa = 2] = process.argv.slice(2);
const nav = process.env.NAVIGATEUR || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find((f) => fs.existsSync(f));

// Aile : épaule, coude, poignet, bout des doigts. Le bord est creusé entre deux doigts.
const bones = [[0, 0], [0.5, 0.75], [0.95, 1.75]], tips = [[2.95, 2.75], [3.15, 1.35], [2.55, 0.2], [1.55, -0.45], [0.15, -0.75]];
const outline = [...bones, tips[0]];
for (let i = 1; i < tips.length; i++) {
  const [a, b] = [tips[i - 1], tips[i]], m = [0, 1].map((k) => ((a[k] + b[k]) / 2) * 0.66 + bones[2][k] * 0.34);
  for (let j = 1; j <= 4; j++) { const t = j / 4; outline.push([0, 1].map((k) => (1 - t) ** 2 * a[k] + 2 * t * (1 - t) * m[k] + t * t * b[k])); }
}
const B = [...bones, tips[1], tips[2], tips[3]];
const frag = `#version 300 es\nprecision highp float;precision highp int;out vec4 O;\n#define WN ${outline.length}\n` + fs.readFileSync(path.join(DIR, 'dragon.glsl'), 'utf8');

const page = `<canvas id=c width=${w} height=${h}></canvas><script>
const fail = (m) => fetch('/log', { method: 'POST', body: m });
onerror = (m) => fail(m);
(async () => {
  const c = document.getElementById('c'), d2 = c.getContext('2d', { willReadFrequently: true }), S = 64, N = ${aa};
  // Calcul par carreaux hors écran : une image entière bloquerait la carte graphique.
  const t = new OffscreenCanvas(S, S), g = t.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false });
  if (!g) return fail('WebGL2 absent');
  const info = g.getExtension('WEBGL_debug_renderer_info'); fetch('/info', { method: 'POST', body: info ? g.getParameter(info.UNMASKED_RENDERER_WEBGL) : '?' });
  const pr = g.createProgram(), sh = (t, s) => { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(x)); g.attachShader(pr, x); };
  try { sh(g.VERTEX_SHADER, '#version 300 es\\nvoid main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0,1);}'); sh(g.FRAGMENT_SHADER, ${JSON.stringify(frag)}); } catch (e) { return fail(String(e)); }
  g.linkProgram(pr); if (!g.getProgramParameter(pr, g.LINK_STATUS)) return fail('lien : ' + g.getProgramInfoLog(pr));
  g.useProgram(pr); const U = (n) => g.getUniformLocation(pr, n);
  g.uniform2f(U('R'), c.width, c.height); g.uniform2fv(U('W'), ${JSON.stringify(outline.flat())}); g.uniform2fv(U('B'), ${JSON.stringify(B.flat())});
  const px = new Uint8Array(S * S * 4), im = new ImageData(S, S); g.viewport(0, 0, S, S);
  for (let y = 0; y < c.height; y += S) { for (let x = 0; x < c.width; x += S) { const sum = new Float32Array(px.length);
    for (let k = 0; k < N * N; k++) { g.uniform2f(U('OFF'), x + ((k % N) + .5) / N - .5, y + (Math.floor(k / N) + .5) / N - .5); g.drawArrays(g.TRIANGLES, 0, 3); g.readPixels(0, 0, S, S, g.RGBA, g.UNSIGNED_BYTE, px); for (let i = 0; i < px.length; i++) sum[i] += px[i]; }
    if (g.isContextLost()) return fail('calcul interrompu par la carte graphique au carreau ' + x + ',' + y);
    for (let i = 0; i < S; i++) for (let j = 0; j < S * 4; j++) im.data[(S - 1 - i) * S * 4 + j] = sum[i * S * 4 + j] / (N * N);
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
