/* ==========================================================================
   LA TAVERNE DES HÉROS — Dés en 3D (des.js)

   lancerDes(canvas, [{ f: 20, v: 17 }], fin) : fait rouler les dés, qui
   s'arrêtent sur la valeur demandée. Le tirage est fait ailleurs.
   Sans animation si l'appareil demande moins de mouvement.
   ========================================================================== */

(() => {
const DES_MS = 1150;          // durée d'un lancer
const DES_MAX = 8;            // dés affichés en même temps

/* ---- Petits calculs sur les vecteurs et les matrices (3 lignes) ---- */
const _dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const _cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const _sub = (a, b) => a.map((v, i) => v - b[i]);
const _unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const _apply = (m, v) => m.map((r) => _dot(r, v));
const _mul = (a, b) => a.map((r) => [0, 1, 2].map((j) => r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j]));
function _rot(axis, t) {
  const [x, y, z] = _unit(axis), c = Math.cos(t), s = Math.sin(t), k = 1 - c;
  return [[c + x * x * k, x * y * k - z * s, x * z * k + y * s], [y * x * k + z * s, c + y * y * k, y * z * k - x * s], [z * x * k - y * s, z * y * k + x * s, c + z * z * k]];
}

/* ---- Formes ---- */
const _PHI = (1 + Math.sqrt(5)) / 2;
const _signs = (a, b, c) => { const r = []; for (const x of a ? [a, -a] : [0]) for (const y of b ? [b, -b] : [0]) for (const z of c ? [c, -c] : [0]) r.push([x, y, z]); return r; };
const _turns = (a, b, c) => [..._signs(a, b, c), ..._signs(c, a, b), ..._signs(b, c, a)];
const _POINTS = {
  2: () => [0.1, -0.1].flatMap((z) => Array.from({ length: 32 }, (_, i) => [Math.cos(i * Math.PI / 16), Math.sin(i * Math.PI / 16), z])),       // pièce
  4: () => [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]],
  6: () => _signs(1, 1, 1),
  8: () => _turns(1, 0, 0),
  10: () => [[0, 0, 1], [0, 0, -1], ...Array.from({ length: 10 }, (_, i) => [Math.cos(i * Math.PI / 5), Math.sin(i * Math.PI / 5), i % 2 ? 0.10557 : -0.10557])],
  12: () => [..._signs(1, 1, 1), ..._turns(0, 1 / _PHI, _PHI)],
  20: () => _turns(0, 1, _PHI)
};
const _shapes = {};

/** Faces d'un dé : contour, centre, direction et valeur (deux faces opposées font toujours le même total). */
function _shape(n) {
  if (_shapes[n]) return _shapes[n];
  let p = _POINTS[n]();
  const big = Math.max(...p.map((v) => Math.hypot(...v)));
  p = p.map((v) => v.map((x) => x / big));
  const faces = [];
  for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) for (let k = j + 1; k < p.length; k++) {
    let nn = _unit(_cross(_sub(p[j], p[i]), _sub(p[k], p[i]))), d = _dot(nn, p[i]);
    if (d < 0) { nn = nn.map((v) => -v); d = -d; }
    if (d < 0.01 || p.some((v) => _dot(nn, v) > d + 1e-3) || faces.some((f) => _dot(f.n, nn) > 0.9999)) continue;
    const on = p.filter((v) => _dot(nn, v) > d - 1e-3), c = [0, 1, 2].map((a) => on.reduce((s, v) => s + v[a], 0) / on.length);
    const far = on.reduce((a, b) => (Math.hypot(..._sub(b, c)) > Math.hypot(..._sub(a, c)) + 1e-3 ? b : a));
    let up = _unit(_sub(far, c));
    const right = _cross(up, nn), ang = (v) => Math.atan2(_dot(_sub(v, c), up), _dot(_sub(v, c), right));
    on.sort((a, b) => ang(a) - ang(b));
    if (n === 6) up = _unit(_sub(on[0].map((v, a) => (v + on[1][a]) / 2), c));       // carré : chiffre parallèle au bord
    const inr = Math.min(...on.map((v, a) => { const w = on[(a + 1) % on.length], e = _unit(_sub(w, v)), q = _sub(c, v), t = _dot(q, e); return Math.hypot(..._sub(q, e.map((x) => x * t))); }));
    faces.push({ n: nn, c, pts: on, up, right: _cross(up, nn), inr, v: 0 });
  }
  let next = 1;
  for (const f of faces) {
    if (f.v) continue;
    f.v = next;
    const o = faces.find((g) => !g.v && _dot(g.n, f.n) < -0.999);
    if (o) o.v = faces.length + 1 - next;
    next++;
  }
  return (_shapes[n] = faces);
}

/* ---- Dessin ---- */
const _LIGHT = _unit([-0.45, 0.75, 0.62]), _HALF = _unit([-0.45, 0.75, 1.62]);
const _rgb = (c, k, w) => `rgb(${c.map((v) => Math.min(255, Math.round(v * k + 255 * w))).join(',')})`;
const DES_TEINTE = { red: [126, 18, 22], blue: [24, 52, 104], gold: [158, 112, 38] };

function _drawDie(g, faces, m, x, y, r, tint, label) {
  const px = (v) => { const k = 4.6 / (4.6 - v[2]); return [x + v[0] * k * r, y - v[1] * k * r]; };
  const seen = faces.map((f) => ({ f, n: _apply(m, f.n), c: _apply(m, f.c) })).filter((s) => _dot(s.n, _sub([0, 0, 4.6], s.c)) > 0);
  const path = (pts) => { g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); g.closePath(); };
  g.lineJoin = 'round';
  for (const { f, n, c } of seen) {
    const pts = f.pts.map((v) => _apply(m, v)), p2 = pts.map(px);
    const lit = (v) => { const w = _unit(n.map((a, i) => a + (v[i] - c[i]) * 0.55)); return [0.34 + 0.95 * Math.max(0, _dot(w, _LIGHT)), 0.5 * Math.pow(Math.max(0, _dot(w, _HALF)), 26)]; };
    const l = pts.map(lit), s = l.map((a) => a[0] + a[1]), hi = s.indexOf(Math.max(...s)), lo = s.indexOf(Math.min(...s));
    const gr = g.createLinearGradient(...p2[lo], ...(hi === lo ? [p2[lo][0] + 1, p2[lo][1]] : p2[hi]));
    gr.addColorStop(0, _rgb(tint, l[lo][0], l[lo][1] * 0.5)); gr.addColorStop(1, _rgb(tint, l[hi][0], l[hi][1] * 0.5));
    path(p2); g.fillStyle = gr; g.fill();
    g.lineWidth = r * 0.07; g.strokeStyle = gr; g.stroke();                              // arêtes arrondies
    g.lineWidth = r * 0.018; g.strokeStyle = `rgba(255,215,190,${0.10 + 0.35 * Math.max(0, _dot(n, _HALF)) ** 6})`;
    const q0 = px(c); path(p2.map((q) => [q0[0] + (q[0] - q0[0]) * 0.965, q0[1] + (q[1] - q0[1]) * 0.965])); g.stroke();
  }
  for (const { f, n, c } of seen) {       // chiffres gravés, à plat sur chaque face
    if (n[2] < 0.12 || !label(f.v)) continue;
    const R = _apply(m, f.right), U = _apply(m, f.up), q = px(c), k = 4.6 / (4.6 - c[2]), t = label(f.v), size = f.inr * r * k * (t.length > 2 ? 0.72 : t.length > 1 ? 0.95 : 1.2);
    g.save(); g.transform(R[0], -R[1], -U[0], U[1], q[0], q[1]);
    g.font = `700 ${size}px Cinzel, Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(20,0,0,.55)'; g.fillText(t, size * 0.03, size * 0.10);
    g.fillStyle = `rgba(246,215,140,${0.35 + 0.65 * Math.min(1, n[2] * 1.2)})`; g.fillText(t, 0, size * 0.06);
    if (faces.length > 8 && (t === '6' || t === '9')) g.fillRect(-size * 0.24, size * 0.46, size * 0.48, size * 0.07);
    g.restore();
  }
}

/** Un D100 se lance avec deux dés à 10 faces : dizaines et unités. */
function _expand(list) {
  return list.slice(0, DES_MAX).flatMap(({ f, v }) => {
    if (f === 100) return [{ s: 10, v: Math.floor((v % 100) / 10) || 10, tint: 'blue', label: (n) => (n % 10) + '0' }, { s: 10, v: v % 10 || 10, label: (n) => String(n % 10) }];
    if (f === 2) return [{ s: 2, v: v === 1 ? 1 : 34, tint: 'gold', label: (n) => (n === 1 ? 'P' : n === 34 ? 'F' : '') }];
    const s = _POINTS[f] ? f : 20;
    return [_POINTS[f] ? { s, v, label: String } : { s, v: 20, label: (n) => String(n === 20 ? v : (n * 7) % f + 1) }];       // dé libre : forme d'un D20
  });
}

/** Fait rouler les dés dans `canvas`, puis appelle `fin`. Un nouveau lancer remplace le précédent. */
function lancerDes(canvas, list, fin) {
  clearTimeout(canvas._fin); cancelAnimationFrame(canvas._raf);
  const still = !fin || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ratio = Math.min(2, devicePixelRatio || 1), W = canvas.clientWidth || 260, H = canvas.clientHeight || 130;
  canvas.width = W * ratio; canvas.height = H * ratio;
  const g = canvas.getContext('2d'), dice = _expand(list), rows = dice.length > 4 ? 2 : 1, cols = Math.ceil(dice.length / rows);
  const r = Math.min(H / rows * 0.34, W / cols * 0.42);
  dice.forEach((d, i) => {
    const row = Math.floor(i / cols), inRow = Math.min(cols, dice.length - row * cols);
    d.faces = _shape(d.s);
    const f = d.faces.find((q) => q.v === d.v) || d.faces[0];
    d.end = _mul(_rot([1, 0, 0], d.s === 4 ? 0.2 : 0.24), _mul(_rot([0, 1, 0], d.s === 6 ? -0.42 : -0.16), [f.right, f.up, f.n]));       // face tirée vers nous
    d.x = W / 2 + (i % cols - (inRow - 1) / 2) * Math.min(W / cols, r * 2.5); d.y = H * (row + 0.5) / rows + r * 0.14;
    d.axis = [0.5 + Math.random() * 0.5, 0.8 + Math.random() * 0.4, Math.random() - 0.5]; d.spin = 9 + Math.random() * 5; d.from = (Math.random() < 0.5 ? -1 : 1) * W * 0.4; d.late = Math.random() * 0.12;
  });
  const frame = (p) => {
    g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, W, H);
    for (const d of dice) {
      const t = Math.min(1, Math.max(0, (p - d.late) / (1 - d.late))), e = 1 - Math.pow(1 - t, 3), up = Math.abs(Math.cos(t * Math.PI * 2.5)) * Math.pow(1 - t, 1.5) * Math.max(0, Math.min(r * 1.1, d.y - r * 1.05));
      const x = Math.max(r * 1.1, Math.min(W - r * 1.1, d.x + d.from * Math.pow(1 - t, 2.2))), low = d.y + r * 0.98;
      g.save(); g.translate(x + up * 0.3, low); g.scale(1, 0.2); const sh = g.createRadialGradient(0, 0, 0, 0, 0, r * 1.15); sh.addColorStop(0, `rgba(0,0,0,${0.6 - 0.35 * Math.min(1, up / r)})`); sh.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = sh; g.beginPath(); g.arc(0, 0, r * 1.15, 0, 7); g.fill(); g.restore();
      _drawDie(g, d.faces, _mul(_rot(d.axis, d.spin * (1 - e)), d.end), x, d.y - up, r, DES_TEINTE[d.tint || 'red'], d.label);
    }
  };
  if (still) { frame(1); if (fin) fin(); return; }
  const t0 = performance.now(), step = (now) => { const p = Math.min(1, Math.max(0, (now - t0) / DES_MS)); frame(p); if (p < 1) canvas._raf = requestAnimationFrame(step); };
  canvas._raf = requestAnimationFrame(step);
  canvas._fin = setTimeout(fin, DES_MS);                    // même si l'onglet est caché
}

window.lancerDes = lancerDes;
window.DES_MS = DES_MS;
})();
