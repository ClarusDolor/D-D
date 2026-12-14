/* ==========================================================================
   LA TAVERNE DES HÉROS — Rendu de la carte (map.js)

   Ce fichier ne contient que le DESSIN du canvas #mc (fond, tuiles, jetons,
   zones de portée) et la caméra. Les interactions sont dans game.js.
   L'objet global `G` est défini dans game.js : il n'est lu qu'à l'exécution.

   Repères : une case vaut `cellSize()` pixels ; `G.cam` est la position à
   l'écran du coin haut-gauche de la case (0, 0). Le fond de carte est ancré au
   monde : tous les joueurs voient le même décor sous les mêmes cases.

   Sommaire :
     1. Constantes et images
     2. Caméra
     3. Rendu principal
     4. Fond de carte et grille
     5. Tuiles
     6. Jetons
     7. Zones de portée, mode attaque, tour actif
     8. Brouillard de guerre
     9. Animation de l'eau
   ========================================================================== */


/* ==========================================================================
   1. CONSTANTES ET IMAGES
   ========================================================================== */

const BASE_CELL = 60;                       // taille d'une case à 100 % de zoom (px)
const BOARD = { w: 24, h: 16 };             // cases couvertes par les images de fond
const WORLD = { w: 60, h: 40 };             // cases jouables (on peut dessiner autour du fond)
const ZOOM_MIN = 0.2, ZOOM_MAX = 2.5;

// Couleur affichée autour du fond, et à sa place tant que l'image n'est pas chargée
const BG_FALLBACK = { dungeon: '#14110f', taverne: '#1a120b', foret: '#12200b', plaine: '#24330f', cave: '#0c0b0f', village: '#1d2a10', neige: '#5c6672', volcan: '#150c0a', crypte: '#0d0e12', navire: '#0c2a33' };
const BG_VOID = '#0b0906';

// Texture (4 × 4 cases, répétable) et couleur de secours de chaque type de tuile
const TILE_TEX = {
  wall: ['tex-mur', '#5a463a'], floor: ['tex-sol', '#6b5f52'], door: ['tex-sol', '#6b5f52'],
  dooropen: ['tex-sol', '#6b5f52'], water: ['tex-eau', '#1c5674'], forest: ['tex-herbe', '#2c4a18'], road: ['tex-chemin', '#7a5a38'],
  lava: ['tex-lave', '#a33a0c'], snow: ['tex-neige', '#cfd6df'], sand: ['tex-sable', '#b99a63'], wood: ['tex-bois', '#7d5a38'], cliff: ['tex-roche', '#3a342e']
};
/** Objets de décor : position de leur image dans sprites.png. */
const PROPS = { table: 7, chest: 8, chestopen: 9, barrel: 10, column: 11, statue: 12, stairs: 13, fire: 14, crate: 15, bed: 16, chair: 17, shelf: 18, rug: 19, bench: 20, tomb: 21, bones: 22, log: 23, tent: 24 };
const WALK_ON = ['stairs', 'fire', 'bed', 'chair', 'rug', 'bones'];      // objets sur lesquels on peut marcher
const TEX_CELL = 256;                       // pixels par case dans les textures actuelles
const texCell = (img) => img.naturalWidth / 4 || TEX_CELL;      // lu sur l'image : une ancienne version en cache reste juste
const SPRITE = 256;                         // côté d'un objet dans sprites.png (3 arbres, 3 rochers, 1 porte)

const _imgs = {};
let _imgVersion = 0;                        // change à chaque image chargée : invalide la couche mise en cache

/** Image du dossier images/, chargée au premier besoin. Renvoie null tant qu'elle n'est pas prête. */
function mapImg(file) {
  let img = _imgs[file];
  if (!img) {
    img = _imgs[file] = new Image();
    img.onload = () => { _imgVersion++; renderAll(); };
    img.src = 'images/' + file + '?v=2';              // ?v= : à changer quand les images sont refaites (sinon l'ancienne reste en cache)
  }
  return img.complete && img.naturalWidth ? img : null;
}

/** Taille d'une case en pixels, selon le zoom courant. */
const cellSize = () => Math.max(4, Math.round(BASE_CELL * G.zoom));

/** Entier pseudo-aléatoire stable (0 à n−1) propre à une case. */
const cellRand = (gx, gy, n) => ((Math.imul(gx + 7, 73856093) ^ Math.imul(gy + 3, 19349663)) >>> 4) % n;


/* ==========================================================================
   2. CAMÉRA
   ========================================================================== */

const _view = { w: 1, h: 1, dpr: 1 };       // taille visible du canvas (px CSS) et densité d'écran

/** Ajuste le canvas #mc à la taille de sa zone puis redessine. */
function resizeCanvas() {
  const c = qs('mc'), area = qs('maparea');
  if (!c || !area || !area.clientWidth) return;
  if (_view.w > 1) { G.cam.x += (area.clientWidth - _view.w) / 2; G.cam.y += (area.clientHeight - _view.h) / 2; }      // téléphone tourné : le centre reste au centre
  _view.w = area.clientWidth; _view.h = area.clientHeight;
  _view.dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = Math.round(_view.w * _view.dpr);
  c.height = Math.round(_view.h * _view.dpr);
  c.style.width = _view.w + 'px';
  c.style.height = _view.h + 'px';
  clampCam();
  renderNow();
}

/** Empêche de perdre la carte hors de l'écran. */
function clampCam() {
  const cs = cellSize(), mx = _view.w / 2, my = _view.h / 2;
  G.cam.x = Math.round(Math.min(mx, Math.max(mx - WORLD.w * cs, G.cam.x)));
  G.cam.y = Math.round(Math.min(my, Math.max(my - WORLD.h * cs, G.cam.y)));
}

function panBy(dx, dy) {
  G.cam.x += dx; G.cam.y += dy;
  clampCam(); renderAll();
}

/** Change le zoom en gardant fixe le point (px, py) du canvas (centre par défaut). */
function setZoom(z, px = _view.w / 2, py = _view.h / 2) {
  const before = cellSize();
  G.zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
  const k = cellSize() / before;
  G.cam.x = px - (px - G.cam.x) * k;
  G.cam.y = py - (py - G.cam.y) * k;
  clampCam();
  qs('zoom-val').textContent = Math.round(G.zoom * 100) + '%';
  renderAll();
}

/** Partie à montrer : le fond de carte, ou tout ce qui est dessiné s'il n'y a pas de fond. */
function mapBox() {
  if (G.bg !== 'none' || !G.tiles.length) return { x: 0, y: 0, ...BOARD };
  const xs = G.tiles.map((t) => t.gx), ys = G.tiles.map((t) => t.gy), x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) + 1 - x, h: Math.max(...ys) + 1 - y };
}

/** Cadre la carte dans l'espace laissé libre par les barres. Sur une grande carte sans fond, un joueur voit d'abord son héros. */
function fitMap() {
  const top = document.querySelector('.maptop').offsetHeight + 6, bottom = document.querySelector('.logpanel').offsetHeight + 6;
  const w = _view.w - 12, h = Math.max(80, _view.h - top - bottom);
  const b = mapBox(), all = Math.min(w / (b.w * BASE_CELL), h / (b.h * BASE_CELL)), me = G.bg === 'none' && all < 0.5 && myTok();
  setZoom(me ? 0.7 : all);
  const cs = cellSize();
  G.cam.x = _view.w / 2 - (me ? me.gridX + 0.5 : b.x + b.w / 2) * cs;
  G.cam.y = top + h / 2 - (me ? me.gridY + 0.5 : b.y + b.h / 2) * cs;
  clampCam(); renderAll();
}


/* ==========================================================================
   3. RENDU PRINCIPAL
   Les demandes sont regroupées (1 dessin par image) et tout ce qui est fixe
   (fond, tuiles, ombres, grille) est gardé dans une couche mise en cache.
   ========================================================================== */

let _renderQueued = false;
let _layer = { key: '', canvas: null };
const _typeHash = {};

/** Empreinte rapide des tuiles : change dès qu'une tuile est ajoutée, retirée ou modifiée. */
function tilesSignature() {
  let h = G.tiles.length | 0;
  for (const t of G.tiles) {
    const th = _typeHash[t.type] || (_typeHash[t.type] = String(t.type).split('').reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) | 0, 7));
    h = (Math.imul(h, 31) + Math.imul(t.gx, 73856093) + Math.imul(t.gy, 19349663) + th + (t.r || 0) * 7919) | 0;
  }
  return h;
}

/** Demande un redessin : plusieurs demandes dans la même image n'en font qu'un. */
function renderAll() {
  if (_renderQueued) return;
  _renderQueued = true;
  requestAnimationFrame(() => { _renderQueued = false; renderNow(); });
}

/** Redessine toute la carte tout de suite. */
function renderNow() {
  const c = qs('mc');
  if (!c || !c.width) return;
  const ctx = c.getContext('2d'), cs = cellSize();

  const key = [G.bg, c.width, c.height, cs, G.cam.x, G.cam.y, G.grid, G.painting, _imgVersion, tilesSignature()].join('|');
  if (_layer.key !== key) _layer = { key, canvas: drawStaticLayer(_layer.canvas || document.createElement('canvas'), c, cs) };

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(_layer.canvas, 0, 0);
  toWorld(ctx);
  drawWaterShimmer(ctx, cs);
  drawSky(ctx);
  drawTraps(ctx, cs);
  drawLights(ctx, cs);
  // le MJ voit quels coffres il a préparés
  if (G.isMJ) G.tiles.forEach((t) => { if (t.c && t.type === 'chest') drawIcon(ctx, t.c.mimic ? '🧰' : '🎁', (t.gx + 0.78) * cs, (t.gy + 0.22) * cs, cs * 0.42, () => renderAll()); });
  if (G.fog && !G.isMJ) drawFog(ctx, cs);
  drawVignette(ctx);
  drawMoveZone(ctx, cs);
  drawRangeZone(ctx, cs);
  drawAttackCircle(ctx, cs);
  drawCastZone(ctx, cs);
  [...G.tokens].sort((a, b) => !!b.boss - !!a.boss).forEach((t) => { if (!fogHides(t)) drawTok(ctx, t, cs); });      // les boss, plus grands, passent dessous
  drawNpcBubbles(ctx, cs);
  updTalkBtn();
  drawTurnHighlight(ctx, cs);
  drawBursts(ctx, cs);
  drawFloats(ctx, cs);
}

let _vig = null;
/** Bords de l'écran un peu assombris, comme une lanterne : l'œil va au centre de la carte (sous les jetons). */
function drawVignette(ctx) {
  const c = ctx.canvas, k = c.width + 'x' + c.height;
  if (!_vig || _vig.k !== k) {
    const g = ctx.createRadialGradient(c.width / 2, c.height / 2, Math.min(c.width, c.height) * 0.38, c.width / 2, c.height / 2, Math.hypot(c.width, c.height) * 0.62);
    g.addColorStop(0, 'rgba(8,4,0,0)'); g.addColorStop(1, 'rgba(8,4,0,.42)');
    _vig = { k, g };
  }
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = _vig.g; ctx.fillRect(0, 0, c.width, c.height); ctx.restore();
}

/** Place l'origine du contexte sur la case (0, 0). */
const toWorld = (ctx) => ctx.setTransform(_view.dpr, 0, 0, _view.dpr, G.cam.x * _view.dpr, G.cam.y * _view.dpr);

function drawStaticLayer(layer, c, cs) {
  layer.width = c.width; layer.height = c.height;      // efface aussi le contenu
  const ctx = layer.getContext('2d');
  toWorld(ctx);
  drawBackground(ctx, cs);
  drawTiles(ctx, cs);
  if (G.grid) drawGrid(ctx, cs);
  return layer;
}


/* ==========================================================================
   4. FOND DE CARTE ET GRILLE
   ========================================================================== */

function drawBackground(ctx, cs) {
  const color = BG_FALLBACK[G.bg];
  ctx.fillStyle = color || BG_VOID;
  ctx.fillRect(-G.cam.x, -G.cam.y, _view.w, _view.h);
  const img = color && mapImg(G.bg + '.jpg');
  if (img) ctx.drawImage(img, 0, 0, BOARD.w * cs, BOARD.h * cs);
}

function drawGrid(ctx, cs) {
  const x0 = Math.max(0, Math.floor(-G.cam.x / cs)), x1 = Math.min(WORLD.w, Math.ceil((_view.w - G.cam.x) / cs));
  const y0 = Math.max(0, Math.floor(-G.cam.y / cs)), y1 = Math.min(WORLD.h, Math.ceil((_view.h - G.cam.y) / cs));
  ctx.lineWidth = 1;
  // un trait sombre doublé d'un trait clair reste lisible sur tous les fonds
  [['rgba(0,0,0,.26)', 0.5], ['rgba(255,235,190,.10)', 1.5]].forEach(([color, o]) => {
    ctx.strokeStyle = color;
    ctx.beginPath();
    for (let x = x0; x <= x1; x++) { ctx.moveTo(x * cs + o, y0 * cs); ctx.lineTo(x * cs + o, y1 * cs); }
    for (let y = y0; y <= y1; y++) { ctx.moveTo(x0 * cs, y * cs + o); ctx.lineTo(x1 * cs, y * cs + o); }
    ctx.stroke();
  });
}


/* ==========================================================================
   5. TUILES
   Les textures sont continues d'une case à l'autre ; les bords (relief des
   murs, rives) dépendent des cases voisines. Lumière : haut-gauche.
   ========================================================================== */

const visibleCell = (gx, gy, cs) => {
  const x = gx * cs + G.cam.x, y = gy * cs + G.cam.y;
  return x > -2 * cs && y > -2 * cs && x < _view.w + cs && y < _view.h + cs;
};

function drawTiles(ctx, cs) {
  const type = new Map(G.tiles.map((t) => [t.gx + ',' + t.gy, t.type]));
  const at = (x, y) => type.get(x + ',' + y);
  const solid = (x, y) => at(x, y) === 'wall' || at(x, y) === 'door';
  const seen = G.tiles.filter((t) => visibleCell(t.gx, t.gy, cs));

  NATURE.forEach((k) => { const img = mapImg(TILE_TEX[k][0] + '.jpg'); if (img) drawNature(ctx, k, cs, img); });
  seen.forEach((t) => drawGround(ctx, t, cs, at));
  const walls = seen.filter((t) => t.type === 'wall');
  walls.forEach((t) => drawWallShadow(ctx, t, cs, at));
  walls.forEach((t) => drawWallEdges(ctx, t, cs, solid));
  seen.forEach((t) => {
    const upright = (solid(t.gx, t.gy - 1) || solid(t.gx, t.gy + 1)) !== !!((t.r || 0) & 1);      // une porte suit son mur, sauf si le MJ la tourne
    if (t.type === 'door') drawSprite(ctx, 6, t, cs, 1.12, upright);
    if (t.type === 'dooropen') drawOpenDoor(ctx, t, cs, upright);
    if (PROPS[t.type]) drawSprite(ctx, PROPS[t.type], t, cs, t.type === 'tent' ? 1.6 : 1.02, t.r);
    if (t.type === 'rock') drawSprite(ctx, 3 + cellRand(t.gx, t.gy, 3), t, cs, 1.15, t.r);
  });
  seen.forEach((t) => { if (t.type === 'forest') drawSprite(ctx, cellRand(t.gx, t.gy, 3), t, cs, 1.45); });   // en dernier : les feuillages débordent
}

/** Sol d'une case. Sous un objet (ou un rocher, sans image de fond), on prolonge celui de la case voisine. */
const groundOf = (t, at) => (PROPS[t.type] || t.type === 'torch' || t.type === 'trap' || (t.type === 'rock' && G.bg === 'none') ? [...SIDES, [-1, -1], [1, -1], [1, 1], [-1, 1]].map(([dx, dy]) => at(t.gx + dx, t.gy + dy)).find((k) => /^(floor|road|snow|sand|wood|grass|forest)$/.test(k)) : t.type);

function drawGround(ctx, t, cs, at) {
  const type = groundOf(t, at), def = TILE_TEX[type];
  if (!def || (NATURE.includes(type) && mapImg(def[0] + '.jpg'))) return;      // rocher : le fond reste visible ; terrain naturel : déjà dessiné
  const x = t.gx * cs, y = t.gy * cs, img = mapImg(def[0] + '.jpg');
  const tc = img && texCell(img);
  if (img) ctx.drawImage(img, (t.gx & 3) * tc, (t.gy & 3) * tc, tc, tc, x, y, cs, cs);
  else { ctx.fillStyle = def[1]; ctx.fillRect(x, y, cs, cs); }
}

/** Dégradé sombre le long d'un côté d'une case. `side` : 0 haut, 1 droite, 2 bas, 3 gauche. */
function edgeFade(ctx, x, y, cs, side, size, alpha) {
  const d = cs * size, vertical = side % 2 === 0;
  const from = side === 0 ? y : side === 2 ? y + cs : side === 3 ? x : x + cs, to = side === 0 || side === 3 ? from + d : from - d;
  const g = vertical ? ctx.createLinearGradient(0, from, 0, to) : ctx.createLinearGradient(from, 0, to, 0);
  g.addColorStop(0, `rgba(0,0,0,${alpha})`); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  if (vertical) ctx.fillRect(x, Math.min(from, to), cs, d); else ctx.fillRect(Math.min(from, to), y, d, cs);
}

const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const INK = '#1c1109';                      // encre des contours, comme sur les fonds de carte

/** Trait d'encre sur les côtés d'une case pour lesquels `open(gx, gy)` est vrai. */
function inkSides(ctx, t, cs, width, open) {
  const x = t.gx * cs, y = t.gy * cs, w = Math.max(1, cs * width), h = w / 2;
  ctx.fillStyle = INK;
  SIDES.forEach(([dx, dy], side) => {
    if (!open(t.gx + dx, t.gy + dy)) return;
    if (side % 2) ctx.fillRect(x + (side === 1 ? cs : 0) - h, y - h, w, cs + w);
    else ctx.fillRect(x - h, y + (side === 2 ? cs : 0) - h, cs + w, w);
  });
}

/* ---- Terrains naturels : leurs bords sont irréguliers, pas carrés ---- */

/** Du dessous vers le dessus : un terrain passe sous ceux qui le suivent, et sous les sols construits. */
const NATURE = ['forest', 'sand', 'snow', 'road', 'cliff', 'water', 'lava'];
const SHORE = { water: [0.85, 0.5], lava: [0.9, 0.35], road: [0.35, 0.3], cliff: [0.95, 0.55] };      // encre du bord, ombre de la rive
const NAT_RES = 20;                         // pixels du masque par case
const _nature = {};
const _bump = Float32Array.from({ length: 4096 }, (_, i) => cellRand(i & 63, i >> 6, 997) / 997);

/** Bruit doux, stable d'un joueur à l'autre. */
function softNoise(x, y) {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, v = (i, j) => _bump[((y0 + j) & 63) * 64 + ((x0 + i) & 63)];
  return (v(0, 0) * (1 - fx) + v(1, 0) * fx) * (1 - fy) + (v(0, 1) * (1 - fx) + v(1, 1) * fx) * fy;
}

/** Contour d'un terrain : `mask` (forme) et `shade` (encre et ombre du bord), recalculés quand les tuiles changent. */
function natureMask(type) {
  const key = tilesSignature(), old = _nature[type];
  if (old && old.key === key) return old;
  const all = G.tiles.map((t) => (t.type === 'grass' ? { ...t, type: 'forest' } : t));      // l'herbe : le sol de la forêt, sans les arbres
  const tiles = new Map(all.map((t) => [t.gx + ',' + t.gy, t.type])), at = (x, y) => tiles.get(x + ',' + y);
  const mine = all.filter((t) => groundOf(t, at) === type);
  if (!mine.length) return (_nature[type] = { key });
  const xs = mine.map((t) => t.gx), ys = mine.map((t) => t.gy), x0 = Math.min(...xs) - 1, y0 = Math.min(...ys) - 1, w = Math.max(...xs) + 2 - x0, h = Math.max(...ys) + 2 - y0;
  const own = new Set(mine.map((t) => t.gx + ',' + t.gy)), rank = NATURE.indexOf(type), field = new Float32Array((w + 2) * (h + 2));
  for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) {
    const k = at(x + x0, y + y0), over = k && !PROPS[k] && k !== 'rock' && k !== 'torch' && k !== 'trap' && (!NATURE.includes(k) || NATURE.indexOf(k) > rank);
    field[(y + 1) * (w + 2) + x + 1] = own.has((x + x0) + ',' + (y + y0)) ? 1 : over ? 0.72 : 0;
  }
  const shape = [x0, y0, w, field.join()].join();
  if (old && old.shape === shape) { old.key = key; return old; }               // les tuiles changées ne touchent pas ce terrain
  const W = w * NAT_RES, H = h * NAT_RES, mask = document.createElement('canvas'), shade = document.createElement('canvas');
  mask.width = shade.width = W; mask.height = shade.height = H;
  const mc = mask.getContext('2d'), sc = shade.getContext('2d'), mi = mc.createImageData(W, H), si = sc.createImageData(W, H), [ink, dark] = SHORE[type] || [0, 0], soft = ink ? 0.04 : 0.13;
  const ease = (t) => t * t * (3 - 2 * t), step = (a, b, v) => ease(Math.max(0, Math.min(1, (v - a) / (b - a))));
  for (let j = 0, i = 0; j < H; j++) for (let n = 0; n < W; n++, i += 4) {
    const px = (n + 0.5) / NAT_RES, py = (j + 0.5) / NAT_RES, gx = px + 0.5, gy = py + 0.5, ix = Math.floor(gx), iy = Math.floor(gy), fx = ease(gx - ix), fy = ease(gy - iy), o = iy * (w + 2) + ix;
    let v = (field[o] * (1 - fx) + field[o + 1] * fx) * (1 - fy) + (field[o + w + 2] * (1 - fx) + field[o + w + 3] * fx) * fy;
    if (v <= 0.2) continue;
    if (v < 0.98) v += (softNoise((px + x0) * 2.2 + 9, (py + y0) * 2.2 + 9) - 0.5) * 0.34 + (softNoise((px + x0) * 7, (py + y0) * 7) - 0.5) * 0.2;
    mi.data[i + 3] = 255 * step(0.5 - soft, 0.5 + soft, v);
    if (ink) { si.data[i] = 24; si.data[i + 1] = 14; si.data[i + 2] = 8; si.data[i + 3] = 255 * Math.max(ink * (1 - step(0.52, 0.66, v)), dark * (1 - step(0.55, 1, v))); }
  }
  mc.putImageData(mi, 0, 0); sc.putImageData(si, 0, 0);
  return (_nature[type] = { key, shape, x0, y0, w, h, mask, shade });
}

/** Terrain texturé, gardé en image : déplacer la carte ne le recalcule pas. */
function drawNature(ctx, type, cs, img) {
  const m = natureMask(type);
  if (!m.mask) return;
  if (!m.pic || (m.draft && !G.painting)) {
    m.draft = G.painting;                                 // plus légère tant que le MJ peint
    const k = Math.min(m.draft ? 64 : TEX_CELL, Math.floor(Math.sqrt((m.draft ? 6e5 : 4.5e6) / (m.w * m.h)))), c = (m.pic = document.createElement('canvas')).getContext('2d'), f = k / texCell(img);
    m.pic.width = m.w * k; m.pic.height = m.h * k;
    const p = c.createPattern(img, 'repeat');
    p.setTransform(new DOMMatrix([f, 0, 0, f, -m.x0 * k, -m.y0 * k]));
    c.fillStyle = p; c.fillRect(0, 0, m.pic.width, m.pic.height);
    c.globalCompositeOperation = 'destination-in'; c.drawImage(m.mask, 0, 0, m.pic.width, m.pic.height);
    c.globalCompositeOperation = 'source-atop'; c.drawImage(m.shade, 0, 0, m.pic.width, m.pic.height);
  }
  ctx.drawImage(m.pic, m.x0 * cs, m.y0 * cs, m.w * cs, m.h * cs);
}

let _natTmp = null;
/** Miroitement de l'eau et de la lave : leur texture, déplacée par la matrice `move`, ajoute de la lumière. */
function drawGlint(ctx, type, cs, img, move, light) {
  const m = natureMask(type);
  if (!m.mask) return;
  const d = _view.dpr, ax = Math.max(0, Math.floor((m.x0 * cs + G.cam.x) * d)), ay = Math.max(0, Math.floor((m.y0 * cs + G.cam.y) * d));
  const W = Math.min(ctx.canvas.width, Math.ceil(((m.x0 + m.w) * cs + G.cam.x) * d)) - ax, H = Math.min(ctx.canvas.height, Math.ceil(((m.y0 + m.h) * cs + G.cam.y) * d)) - ay;
  if (W < 1 || H < 1) return;
  const tmp = _natTmp || (_natTmp = document.createElement('canvas'));
  if (tmp.width < W) tmp.width = W;
  if (tmp.height < H) tmp.height = H;
  const c = tmp.getContext('2d'), p = c.createPattern(img, 'repeat'), box = [m.x0 * cs, m.y0 * cs, m.w * cs, m.h * cs];
  p.setTransform(move);
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'copy';
  c.setTransform(d, 0, 0, d, G.cam.x * d - ax, G.cam.y * d - ay);
  c.fillStyle = p; c.fillRect(...box);
  c.globalCompositeOperation = 'destination-in'; c.drawImage(m.mask, ...box);
  c.globalCompositeOperation = 'destination-out';            // pas de reflet sur les murs et les sols construits
  G.tiles.forEach((t) => { if (TILE_TEX[t.type] && !NATURE.includes(t.type) && visibleCell(t.gx, t.gy, cs)) c.fillRect(t.gx * cs, t.gy * cs, cs, cs); });
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = light;
  ctx.drawImage(tmp, 0, 0, W, H, ax, ay, W, H);
  ctx.restore();
}

/** Ombre portée d'un mur sur les cases de droite et du bas. */
function drawWallShadow(ctx, t, cs, at) {
  if (at(t.gx, t.gy + 1) !== 'wall') edgeFade(ctx, t.gx * cs, (t.gy + 1) * cs, cs, 0, 0.5, 0.6);
  if (at(t.gx + 1, t.gy) !== 'wall') edgeFade(ctx, (t.gx + 1) * cs, t.gy * cs, cs, 3, 0.4, 0.5);
}

/** Relief : arêtes claires côté lumière, faces sombres côté ombre, seulement aux extrémités du mur. */
function drawWallEdges(ctx, t, cs, solid) {
  const x = t.gx * cs, y = t.gy * cs, e = Math.max(1, cs * 0.06), f = cs * 0.2;
  const side = (i) => !solid(t.gx + SIDES[i][0], t.gy + SIDES[i][1]);
  if (side(2)) { ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(x, y + cs - f, cs, f); ctx.fillStyle = 'rgba(255,225,180,.16)'; ctx.fillRect(x, y + cs - f - 1, cs, 1.5); }
  if (side(1)) { ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(x + cs - e, y, e, cs); }
  ctx.fillStyle = 'rgba(255,230,190,.28)';
  if (side(0)) ctx.fillRect(x, y, cs, e);
  if (side(3)) ctx.fillRect(x, y, e, cs);
  inkSides(ctx, t, cs, 0.05, (gx, gy) => !solid(gx, gy));
}

/** Porte ouverte : le battant est rabattu contre le mur. */
function drawOpenDoor(ctx, t, cs, turned) {
  ctx.save();
  ctx.translate(t.gx * cs + (turned ? 0 : cs * 0.42), t.gy * cs - (turned ? cs * 0.42 : 0));
  drawSprite(ctx, 6, { gx: 0, gy: 0 }, cs, 0.95, !turned);
  ctx.restore();
}

let _propShadow = null;
/** Ombre ronde des objets, dessinée une seule fois. */
function propShadow() {
  if (_propShadow) return _propShadow;
  const c = _propShadow = document.createElement('canvas'), x = c.getContext('2d');
  c.width = c.height = 128;
  const g = x.createRadialGradient(64, 64, 32, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return c;
}

/** Objet détouré (arbre, rocher, porte) centré sur sa case, avec son ombre au sol. `turned` : quarts de tour (true = 1). */
function drawSprite(ctx, index, t, cs, scale, turned) {
  const img = mapImg('sprites.png'), s = cs * scale, cx = t.gx * cs + cs / 2, cy = t.gy * cs + cs / 2;
  ctx.save();
  ctx.translate(cx, cy);
  if (index !== 6 && index !== 13 && index !== 19) {      // ni la porte, ni l'escalier, ni le tapis
    const r = s * 0.46;
    ctx.drawImage(propShadow(), s * 0.07 - r, s * 0.08 - r, 2 * r, 2 * r);
  }
  if (turned) ctx.rotate(turned * Math.PI / 2);
  if (img) ctx.drawImage(img, index * SPRITE, 0, SPRITE, SPRITE, -s / 2, -s / 2, s, s);
  else { ctx.fillStyle = index < 3 ? '#2f5a1e' : index < 6 ? '#77706a' : '#8a5a2c'; ctx.beginPath(); ctx.arc(0, 0, s * 0.35, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}


/* ==========================================================================
   6. JETONS
   ========================================================================== */

/** Éclaircit (f > 0) ou assombrit (f < 0) une couleur #rrggbb. */
function shade(hex, f) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return hex || '#888';
  const v = parseInt(m[1], 16);
  const ch = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((c) => Math.round(f >= 0 ? c + (255 - c) * f : c * (1 + f)));
  return `rgb(${ch[0]},${ch[1]},${ch[2]})`;
}

function drawTok(ctx, t, cs) {
  const at = slide(t), cx = at.x * cs + cs / 2, cy = at.y * cs + cs / 2, r = (t.boss ? 0.62 : 0.4) * cs;
  watchHp(t);
  const dead = t.hp <= 0, mon = t.type === 'monster';
  const turn = typeof currentTurnId === 'function' && currentTurnId() === t.id;
  const sel = G.selTok === t.id;

  if (turn) { ctx.fillStyle = 'rgba(255,230,80,.12)'; ctx.beginPath(); ctx.arc(cx, cy, r * 1.35, 0, Math.PI * 2); ctx.fill(); }

  // corps (ombre portée + dégradé radial)
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
  const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
  if (dead) { g.addColorStop(0, '#888'); g.addColorStop(1, '#333'); }
  else if (mon) { g.addColorStop(0, '#c0392b'); g.addColorStop(1, '#4a0000'); }
  else { g.addColorStop(0, shade(t.color, 0.35)); g.addColorStop(1, shade(t.color, -0.5)); }
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.restore();


  // avatar
  if (t.isImg) {
    const img = getTokImg(t.avatar, () => renderAll());
    if (img) {
      ctx.save();
      ctx.globalAlpha = dead ? 0.4 : 1;
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.88, 0, Math.PI * 2); ctx.clip();
      const k = Math.max((r * 1.76) / img.naturalWidth, (r * 1.76) / img.naturalHeight);
      const w = img.naturalWidth * k, h = img.naturalHeight * k;
      ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
      ctx.restore();
    } else drawCenterText(ctx, '⏳', cx, cy, cs * 0.29);
  } else {
    ctx.globalAlpha = dead ? 0.45 : 1;
    if (!drawIcon(ctx, t.avatar, cx, cy, r * 1.86, () => renderAll())) drawCenterText(ctx, emojiIcon(t.avatar) ? '⏳' : t.avatar, cx, cy, cs * 0.29 * 1.6);
    ctx.globalAlpha = 1;
  }

  // bord en métal, éclairé du haut-gauche
  const metal = dead ? '#555555' : turn ? '#ffe050' : sel ? '#ffffff' : t.boss ? '#d8a63a' : mon ? '#b5392d' : /^#[0-9a-f]{6}$/i.test(t.color) ? t.color : '#c9a84c';
  const rim = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r), w = Math.max(2, r * 0.17);
  rim.addColorStop(0, shade(metal, 0.6)); rim.addColorStop(0.45, shade(metal, -0.05)); rim.addColorStop(1, shade(metal, -0.62));
  [[w, rim, 0], [Math.max(1, r * 0.04), 'rgba(15,8,3,.9)', w / 2], [Math.max(1, r * 0.04), 'rgba(15,8,3,.9)', -w / 2]].forEach(([lw, color, off]) => {
    ctx.lineWidth = lw; ctx.strokeStyle = color;
    ctx.beginPath(); ctx.arc(cx, cy, r + off, 0, Math.PI * 2); ctx.stroke();
  });

  // mort : croix rouge pointillée sur toute la case
  if (dead) {
    const x = t.gridX * cs, y = t.gridY * cs;
    ctx.save(); ctx.strokeStyle = 'rgba(220,40,40,.85)'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(x + 3, y + 3); ctx.lineTo(x + cs - 3, y + cs - 3); ctx.moveTo(x + cs - 3, y + 3); ctx.lineTo(x + 3, y + cs - 3); ctx.stroke();
    ctx.restore();
  }

  // barre de PV (un PNJ n'en montre une que s'il est blessé)
  if (t.type !== 'npc' || t.hp < t.maxHP) {
  const bw = r * 1.85, bh = Math.max(4, cs * 0.075), bx = cx - bw / 2, by = cy + r * 0.92;
  const ratio = t.maxHP > 0 ? Math.max(0, Math.min(1, t.hp / t.maxHP)) : 0;
  ctx.fillStyle = 'rgba(12,6,2,.9)'; ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
  ctx.fillStyle = ratio > 0.6 ? '#2ecc71' : ratio > 0.3 ? '#e67e22' : '#e74c3c';
  ctx.fillRect(bx, by, bw * ratio, bh);
  ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(bx, by, bw * ratio, bh / 3);
  }

  if (t.boss && !dead) drawCenterText(ctx, '★', cx + r * 0.75, cy - r * 0.85, Math.max(10, cs * 0.2), '#ffd700');

  if (G.woundTarget === t.id) {
    const x = t.gridX * cs, y = t.gridY * cs;
    ctx.save(); ctx.strokeStyle = '#e74c3c'; ctx.lineWidth = 2; ctx.setLineDash([4, 3]);
    ctx.strokeRect(x + 2, y + 2, cs - 4, cs - 4); ctx.restore();
    drawIcon(ctx, '🩸', x + cs - 9, y + 10, Math.max(12, cs * 0.24));
  }

  // états (empoisonné, en feu…) le long du bord gauche
  (Array.isArray(t.cond) ? t.cond : []).slice(0, 4).forEach((c, i) => drawIcon(ctx, c, t.gridX * cs + cs * 0.13, t.gridY * cs + cs * (0.2 + i * 0.22), Math.max(11, cs * 0.26)));

  // nom (10 premiers caractères)
  ctx.save();
  ctx.font = `700 ${Math.max(8, Math.round(cs * 0.16))}px Cinzel, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.shadowColor = '#000'; ctx.shadowBlur = 3;
  ctx.fillStyle = turn ? '#ffe050' : dead ? '#887' : '#f2e8c9';
  ctx.fillText(String(t.name).slice(0, 10), cx, cy - r * 1.28);
  ctx.restore();
}

/* ---- Mouvement des jetons et dégâts affichés ---- */

const _slide = new Map(), _hpSeen = new Map();
let _floats = [];

/** Position affichée d'un jeton : il glisse jusqu'à sa case. */
function slide(t) {
  const s = _slide.get(t.id), dx = s ? t.gridX - s.x : 0, dy = s ? t.gridY - s.y : 0, d = Math.hypot(dx, dy);
  if (!s || _calm.matches || d < 0.03 || d > 14) { const p = { x: t.gridX, y: t.gridY }; _slide.set(t.id, p); return p; }
  s.x += dx * 0.3; s.y += dy * 0.3;
  renderAll();
  return s;
}

/** Un changement de PV fait monter un nombre au-dessus du jeton, chez tous les joueurs. */
function watchHp(t) {
  const old = _hpSeen.get(t.id);
  _hpSeen.set(t.id, t.hp);
  if (old === undefined || old === t.hp || _calm.matches) return;
  _floats.push({ x: t.gridX + 0.5, y: t.gridY + 0.2, n: t.hp - old, t0: performance.now() });
}

function drawFloats(ctx, cs) {
  if (!_floats.length) return;
  const now = performance.now();
  _floats = _floats.filter((f) => now - f.t0 < 1400).slice(-20);
  ctx.save();
  ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(10,5,0,.9)';
  _floats.forEach((f) => {
    const k = (now - f.t0) / 1400, size = Math.max(15, cs * 0.46) * (1 + 0.5 * Math.max(0, 1 - k * 7));
    ctx.globalAlpha = Math.min(1, (1 - k) * 2.5);
    ctx.font = `700 ${Math.round(size)}px Cinzel, serif`; ctx.lineWidth = size * 0.16;
    ctx.fillStyle = f.n > 0 ? '#6ff09c' : '#ff6a55';
    const txt = (f.n > 0 ? '+' : '−') + Math.abs(f.n), x = f.x * cs, y = (f.y - k * 0.9) * cs;
    ctx.strokeText(txt, x, y); ctx.fillText(txt, x, y);
  });
  ctx.restore();
  renderAll();
}

/* ---- Effets de sorts : une onde colorée, vue par celui qui lance ---- */

const BURST_RGB = [[/feu|flamme|ardent|canon/i, '255,130,40'], [/froid|givre|grêle|agathys/i, '140,210,255'], [/foudre|éclair/i, '150,170,255'], [/acide|épine|poison|lacet|enchev/i, '130,220,90'], [/nécro|mort|maléfice|ténèbre|vol de vie/i, '150,90,200']];
let _bursts = [];

function burst(cell, fx) {
  if (_calm.matches) return;
  const rgb = fx.heal || fx.cure ? '110,240,150' : (BURST_RGB.find(([re]) => re.test(fx.name)) || [0, '200,150,255'])[1];
  _bursts.push({ x: cell.gridX + 0.5, y: cell.gridY + 0.5, r: (fx.area || 0) + 0.9, rgb, t0: performance.now() });
  renderAll();
}

function drawBursts(ctx, cs) {
  if (!_bursts.length) return;
  const now = performance.now();
  _bursts = _bursts.filter((b) => now - b.t0 < 900);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  _bursts.forEach((b) => {
    const k = (now - b.t0) / 900, r = b.r * cs * (1 - (1 - k) ** 3) + 1, x = b.x * cs, y = b.y * cs, a = 1 - k, g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,255,240,${a * 0.5})`); g.addColorStop(0.45, `rgba(${b.rgb},${a * 0.6})`); g.addColorStop(0.92, `rgba(${b.rgb},${a * 0.8})`); g.addColorStop(1, `rgba(${b.rgb},0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(${b.rgb},${a})`;
    for (let i = 0; i < 14; i++) {                          // étincelles
      const an = i * 2.4, d = r * (0.55 + 0.5 * ((i * 37) % 10) / 10), s = cs * 0.06 * a;
      ctx.beginPath(); ctx.arc(x + Math.cos(an) * d, y + Math.sin(an) * d, s, 0, Math.PI * 2); ctx.fill();
    }
  });
  ctx.restore();
  renderAll();
}

function drawCenterText(ctx, txt, x, y, size, color) {
  ctx.save();
  ctx.font = `${Math.round(size)}px "Segoe UI Emoji","Apple Color Emoji",sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (color) ctx.fillStyle = color;
  ctx.fillText(txt, x, y);
  ctx.restore();
}


/* ==========================================================================
   7. ZONES DE PORTÉE, MODE ATTAQUE, TOUR ACTIF
   ========================================================================== */

/** Distance de Chebyshev entre deux jetons (en cases). */
const tokDist = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));

function drawRangeZone(ctx, cs) {
  if (G.isMJ || !G.myChar) return;
  const me = G.tokens.find((t) => t.id === G.myChar.id);
  if (!me || me.hp <= 0) return;
  const range = (G.myChar.weapon && G.myChar.weapon.range) || 1;
  const cx = me.gridX * cs + cs / 2, cy = me.gridY * cs + cs / 2;
  const radius = range * cs + cs * 0.48;
  const far = range > 2;
  ctx.save();
  ctx.setLineDash([6, 5]); ctx.lineWidth = 1.5;
  ctx.strokeStyle = far ? 'rgba(52,152,219,.5)' : 'rgba(192,57,43,.42)';
  ctx.fillStyle = far ? 'rgba(52,152,219,.05)' : 'rgba(192,57,43,.05)';
  ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = `${Math.max(9, Math.round(cs * 0.15))}px Cinzel, serif`;
  ctx.textAlign = 'center'; ctx.fillStyle = ctx.strokeStyle;
  ctx.fillText(`portée ${range}`, cx, cy - radius - 4);
  ctx.restore();
  const walls = sightWalls();
  G.tokens.forEach((m) => {
    if (m.type !== 'monster' || m.hp <= 0 || tokDist(me, m) > range || fogHides(m) || sightBlocked(me, m, walls)) return;
    ctx.save(); ctx.strokeStyle = '#e74c3c'; ctx.lineWidth = 2;
    ctx.strokeRect(m.gridX * cs + 2, m.gridY * cs + 2, cs - 4, cs - 4); ctx.restore();
    drawCenterText(ctx, '⚔', m.gridX * cs + cs / 2, m.gridY * cs - 2, Math.max(11, cs * 0.22));
  });
}

/** Cases accessibles : pendant un déplacement, ou à mon tour de combat. */
function drawMoveZone(ctx, cs) {
  if (!G.myChar || !G.initOrd.length || (G.isMJ ? G.tool !== 'sel' : G.pTool !== 'mv') || currentTurnId() !== G.myChar.id) return;
  const me = tokById(G.myChar.id), reach = G.reach || (me && me.hp > 0 && moveReach(me));
  if (!reach) return;
  ctx.save();
  ctx.fillStyle = 'rgba(110,220,140,.17)'; ctx.strokeStyle = 'rgba(150,240,170,.35)'; ctx.lineWidth = 1;
  reach.forEach((d, i) => { const x = (i % WORLD.w) * cs, y = Math.floor(i / WORLD.w) * cs; ctx.fillRect(x + 1, y + 1, cs - 2, cs - 2); ctx.strokeRect(x + 1.5, y + 1.5, cs - 3, cs - 3); });
  ctx.restore();
}

function drawAttackCircle(ctx, cs) {
  if (!G.atkMode || !G.atkSrc) return;
  const s = G.tokens.find((t) => t.id === G.atkSrc);
  if (!s) return;
  ctx.save(); ctx.setLineDash([7, 5]); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(231,76,60,.8)';
  ctx.beginPath(); ctx.arc(s.gridX * cs + cs / 2, s.gridY * cs + cs / 2, (s.attackRange || 1) * cs + cs / 2, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

/** Cases que le sort en cours de lancement peut atteindre. */
function drawCastZone(ctx, cs) {
  const s = tokById(G.cast ? G.cast.id : G.mjPow);
  if (!s) return;
  const r = (G.cast ? G.cast.fx || spellFx(G.cast.name) : bossPower(s) || {}).range || SPELL_RANGE, side = (2 * r + 1) * cs;
  ctx.save(); ctx.setLineDash([7, 5]); ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(176,120,255,.85)'; ctx.fillStyle = 'rgba(176,120,255,.07)';
  ctx.beginPath(); ctx.rect((s.gridX - r) * cs, (s.gridY - r) * cs, side, side); ctx.fill(); ctx.stroke();
  ctx.restore();
}

function drawTurnHighlight(ctx, cs) {
  const id = typeof currentTurnId === 'function' ? currentTurnId() : null;
  const t = id && G.tokens.find((k) => k.id === id);
  if (!t || fogHides(t)) return;
  ctx.save(); ctx.setLineDash([6, 4]); ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#ffe050'; ctx.shadowColor = '#ffe050'; ctx.shadowBlur = 10;
  ctx.strokeRect(t.gridX * cs + 2, t.gridY * cs + 2, cs - 4, cs - 4);
  ctx.restore();
}


/* ==========================================================================
   8. BROUILLARD DE GUERRE
   Les joueurs voient ce qui entoure les héros. Les murs, roches et portes
   dessinés par le MJ bouchent la vue. Les cases déjà vues restent en pénombre
   (mémoire gardée dans le navigateur). Le MJ voit toujours tout.
   ========================================================================== */

const FOG_SIGHT = 7;                          // portée de vue d'un héros, en cases
const FOG_WALLS = ['wall', 'rock', 'door', 'cliff'];   // bouchent la vue et le passage
const LIGHT_RANGE = 5;                        // cases éclairées par une torche dans l'obscurité
let _fog = { key: '' };

const cellsOf = (test) => new Set(G.tiles.filter((t) => test(t.type, t)).map((t) => t.gy * WORLD.w + t.gx));
const sightWalls = () => cellsOf((k) => FOG_WALLS.includes(k));
/** Cases où un joueur ne peut pas s'arrêter : murs, meubles, lave et pièges repérés. */
const solidCells = () => cellsOf((k, t) => FOG_WALLS.includes(k) || k === 'lava' || (k === 'trap' && trapSeen(t)) || (PROPS[k] && !WALK_ON.includes(k)));

/** Un mur ou une porte fermée sépare-t-il ces deux cases ? */
function sightBlocked(a, b, walls = sightWalls()) {
  const dx = b.gridX - a.gridX, dy = b.gridY - a.gridY, n = Math.max(Math.abs(dx), Math.abs(dy));
  for (let i = 1; i < n; i++) if (walls.has(Math.round(a.gridY + (dy * i) / n) * WORLD.w + Math.round(a.gridX + (dx * i) / n))) return true;
  return false;
}

/** Torches posées par le MJ et torches tenues par les jetons. */
const lightSpots = () => [...G.tiles.filter((t) => t.type === 'torch' || t.type === 'fire').map((t) => [t.gx, t.gy]), ...G.tokens.filter((t) => t.light && t.hp > 0).map((t) => [t.gridX, t.gridY])];

/** Race qui voit dans le noir (d'après sa description dans data.js). */
const nightEyes = (t) => { const ch = G.chars[t.id], r = ch && RACES[ch.race]; return !!r && /Vision/.test(r.desc); };

/** Appelle `hit(index, distance²)` pour chaque case visible depuis (x0, y0). */
function lookAround(x0, y0, radius, walls, hit) {
  const W = WORLD.w;
  for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
    const x = x0 + dx, y = y0 + dy, n = Math.max(Math.abs(dx), Math.abs(dy)), d = dx * dx + dy * dy;
    if (x < 0 || y < 0 || x >= W || y >= WORLD.h || d > (radius + 0.5) ** 2) continue;
    let free = true;                          // rien entre l'œil et la case
    for (let i = 1; i < n && free; i++) free = !walls.has(Math.round(y0 + (dy * i) / n) * W + Math.round(x0 + (dx * i) / n));
    if (free) hit(y * W + x, d);
  }
}

/** Cases visibles et cases connues, recalculées seulement quand un héros ou un mur change. */
function fogState() {
  const place = `dnd_fog_${G.ses}_${G.mapId || G.bg}`, eyes = G.tokens.filter((t) => t.type === 'player');
  const spots = G.dark ? lightSpots() : [];
  const far = fogSight(), key = [place, tilesSignature(), far, G.dark, spots.join(';'), ...eyes.map((t) => t.gridX + ',' + t.gridY + (nightEyes(t) ? 'n' : ''))].join('|');
  if (_fog.key === key) return _fog;

  const W = WORLD.w, H = WORLD.h, seen = new Uint8Array(W * H);
  const walls = sightWalls(), lit = new Uint8Array(W * H);
  spots.forEach(([x, y]) => lookAround(x, y, LIGHT_RANGE, walls, (i) => { lit[i] = 1; }));
  eyes.forEach((e) => {                       // dans l'obscurité : ses voisins, plus tout ce qui est éclairé au loin
    const own = !G.dark || nightEyes(e) ? far : 1;
    lookAround(e.gridX, e.gridY, G.dark ? far * 2 : far, walls, (i, d) => { if (lit[i] || d <= (own + 0.5) ** 2) seen[i] = 1; });
  });

  let memory = '';
  try { memory = localStorage.getItem(place) || ''; } catch (err) { /* stockage bloqué : pas de mémoire */ }
  const known = Array.from(seen, (v, i) => (v || memory[i] === '1' ? '1' : '0')).join('');
  if (known !== memory && !G.isMJ) try { localStorage.setItem(place, known); } catch (err) { /* idem */ }

  const mask = document.createElement('canvas');          // un pixel par case, étiré en fondu
  mask.width = W; mask.height = H;
  const c = mask.getContext('2d'), img = c.createImageData(W, H);
  for (let i = 0; i < seen.length; i++) img.data.set([8, 6, 12, seen[i] ? 0 : known[i] === '1' ? 150 : 255], i * 4);
  c.putImageData(img, 0, 0);
  return (_fog = { key, seen, mask });
}

/** Flammes des torches et leur halo. */
function drawLights(ctx, cs) {
  ctx.save();
  const T = _calm.matches ? 0 : Date.now() / 1000;
  (G.dark || hasFire() ? lightSpots() : []).forEach(([gx, gy]) => {
    const flick = 1 + 0.05 * Math.sin(T * 7 + gx * 3) * Math.sin(T * 4.3 + gy * 5), x = (gx + 0.5) * cs, y = (gy + 0.5) * cs, r = cs * LIGHT_RANGE * 0.8 * flick, g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,170,70,.34)'); g.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  });
  ctx.restore();
  G.tiles.forEach((t) => { if (t.type === 'torch' && visibleCell(t.gx, t.gy, cs)) drawIcon(ctx, '🔥', (t.gx + 0.5) * cs, (t.gy + 0.5) * cs, cs * 0.62, () => renderAll()); });
}

function drawFog(ctx, cs) {
  ctx.save();
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(fogState().mask, 0, 0, WORLD.w * cs, WORLD.h * cs);
  ctx.restore();
}

/** Monstre ou PNJ que les héros ne voient pas. */
const isUnseen = (t) => (t.type === 'npc' && t.npc.hid) || (G.fog && (t.type === 'monster' || (t.type === 'npc' && !t.npc.far)) && !fogState().seen[t.gridY * WORLD.w + t.gridX]);
/** Le même, mais le MJ voit toujours tout. */
const fogHides = (t) => !G.isMJ && isUnseen(t);


/* ==========================================================================
   9. ANIMATION DE L'EAU, DE LA LAVE ET DES FLAMMES
   ========================================================================== */

const _calm = window.matchMedia('(prefers-reduced-motion: reduce)');

function drawWaterShimmer(ctx, cs) {
  if (_calm.matches) return;
  shimmer(ctx, cs, 'water', 0.45, 1);
  shimmer(ctx, cs, 'lava', 0.2, 0.5);
}

function shimmer(ctx, cs, type, alpha, speed) {
  const img = G.tiles.some((t) => t.type === type && visibleCell(t.gx, t.gy, cs)) && mapImg(TILE_TEX[type][0] + '.jpg');
  if (!img) return;
  const T = (Date.now() / 1000) * speed, k = cs / texCell(img);
  drawGlint(ctx, type, cs, img, new DOMMatrix([k, 0, 0, k, Math.sin(T * 0.35) * cs * 0.5 + T * cs * 0.06, Math.cos(T * 0.28) * cs * 0.5]), alpha);
}

const hasFire = () => G.tiles.some((t) => t.type === 'torch' || t.type === 'fire');

setInterval(() => {
  if (!document.hidden && !_calm.matches && document.getElementById('vtt').classList.contains('on') && (hasFire() || G.tiles.some((t) => t.type === 'water' || t.type === 'lava'))) renderAll();
}, 100);
