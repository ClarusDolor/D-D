/* ==========================================================================
   CARTES CRÉÉES AU HASARD (MJ)
   Plan (salles, grottes ou forêt) → décor → coffres → monstres selon le groupe.
   Toute la zone ouverte reste reliée à l'entrée. L'entrée est la première tuile.
   ========================================================================== */

/** ground : sol · pool : mare · rooms : décors possibles d'un lieu · mons : monstres. `plan` : salles, grotte ou foret. */
const GEN_STYLES = {
  donjon: { name: '🏰 Donjon', plan: 'salles', ground: 'floor', mons: ['Kobold', 'Gobelin', 'Squelette', 'Orc', 'Spectre', 'Ogre', 'Cube gélatineux', 'Minotaure', 'Troll', 'Golem de pierre', 'Démon', 'Vampire'],
    rooms: [['table', 'chair', 'chair', 'barrel'], ['bed', 'bed', 'crate'], ['shelf', 'shelf', 'shelf', 'table'], ['barrel', 'crate', 'barrel', 'crate'], ['statue', 'column', 'column'], ['bones', 'bones', 'crate']] },
  crypte: { name: '⚰ Crypte', plan: 'salles', ground: 'floor', mons: ['Squelette', 'Zombi', 'Spectre', 'Golem de pierre', 'Vampire', 'Liche'],
    rooms: [['tomb', 'tomb', 'tomb', 'bones'], ['tomb', 'tomb', 'statue'], ['column', 'column', 'column', 'bones'], ['shelf', 'shelf', 'bones'], ['bones', 'bones', 'tomb']] },
  grotte: { name: '⛏ Grotte', plan: 'grotte', ground: 'road', pool: 'water', mons: ['Kobold', 'Gobelin', 'Araignée géante', 'Ogre', 'Basilic', 'Troll', 'Hydre', 'Aboleth'],
    rooms: [['fire', 'crate', 'barrel'], ['bones', 'bones'], ['rock', 'rock'], ['log', 'fire', 'bones']] },
  glace: { name: '❄ Grotte de glace', plan: 'grotte', ground: 'snow', pool: 'water', mons: ['Kobold', 'Loup', 'Squelette', 'Ogre', 'Loup-garou', 'Troll', 'Géant des Collines', 'Hydre'],
    rooms: [['fire', 'log', 'bones'], ['bones', 'bones'], ['rock', 'rock'], ['crate', 'barrel']] },
  volcan: { name: '🌋 Volcan', plan: 'grotte', ground: 'road', pool: 'lava', mons: ['Kobold', 'Orc', 'Harpie', 'Basilic', 'Élémentaire de feu', 'Démon', 'Dragon Rouge'],
    rooms: [['bones', 'bones'], ['rock', 'rock', 'rock'], ['fire', 'crate'], ['statue', 'bones']] },
  village: { name: '🏘 Village', plan: 'village' },
  foret: { name: '🌲 Forêt', plan: 'foret', ground: 'grass', pool: 'water', mons: ['Bandit', 'Gobelin', 'Loup', 'Orc', 'Harpie', 'Ogre', 'Loup-garou', 'Troll', 'Géant des Collines', 'Hydre'],
    rooms: [['tent', 'fire', 'log'], ['log', 'log'], ['rock', 'rock'], ['tomb', 'tomb', 'statue'], ['fire', 'crate', 'barrel']] }
};
const GEN_SIZES = { petite: ['Petite', 24, 16], moyenne: ['Moyenne', 34, 24], grande: ['Grande', 48, 32] };
const GEN_LEVELS = { facile: ['Facile', 0.5], normal: ['Normal', 1], dur: ['Difficile', 1.5] };
/** XP d'un combat moyen, par héros, selon son niveau. */
const FIGHT_XP = [50, 100, 150, 250, 500, 600, 750, 900, 1100, 1200, 1600, 2000, 2200, 2500, 2800, 3200, 3900, 4200, 4900, 5700];

const _gen = { style: 'donjon', size: 'moyenne', level: 'normal', mons: true, traps: true, fog: true };
let _genSeen = '';                                           // carte tout juste créée, pas encore jouée : remplaçable sans question

const pickOne = (list) => list[Math.floor(Math.random() * list.length)];
const cellsAround = (i, W, H) => SIDES.map(([dx, dy]) => [i % W + dx, Math.floor(i / W) + dy]).filter(([x, y]) => x >= 0 && y >= 0 && x < W && y < H).map(([x, y]) => y * W + x);


/* ==========================================================================
   1. PLANS : open[case] = 0 fermé, 1 ouvert, 2 couloir
   ========================================================================== */

/** Chemin le moins cher entre deux cases (cost(case) : entier de 1 ou plus). */
function cheapPath(W, H, from, to, cost) {
  const best = new Map([[from, 0]]), prev = new Map(), waves = [[from]];
  for (let d = 0; d < waves.length; d++) for (const i of waves[d] || []) {
    if (best.get(i) !== d) continue;
    if (i === to) { const way = [to]; while (prev.has(way[0])) way.unshift(prev.get(way[0])); return way; }
    cellsAround(i, W, H).forEach((j) => {
      const x = j % W, y = Math.floor(j / W), c = d + cost(j);
      if (x < 1 || y < 1 || x > W - 2 || y > H - 2 || (best.has(j) && best.get(j) <= c)) return;
      best.set(j, c); prev.set(j, i); (waves[c] = waves[c] || []).push(j);
    });
  }
  return [];
}

/** Cases ouvertes reliées à `from`, avec leur distance, de la plus proche à la plus lointaine. */
function flood(W, H, from, ok) {
  const dist = new Map([[from, 0]]);
  for (const [i, d] of dist) cellsAround(i, W, H).forEach((j) => { if (!dist.has(j) && ok(j)) dist.set(j, d + 1); });
  return dist;
}

/** Salles reliées par des couloirs. */
function planRooms(W, H) {
  const R = (n) => Math.floor(Math.random() * n), open = new Uint8Array(W * H), rooms = [];
  const split = (x, y, w, h) => {
    const wide = w > 13 && (h <= 11 || w > h * 1.2 || R(2));
    if (wide) { const c = 6 + R(w - 11); split(x, y, c, h); return split(x + c, y, w - c, h); }
    if (h > 11) { const c = 5 + R(h - 9); split(x, y, w, c); return split(x, y + c, w, h - c); }
    const rw = Math.max(3, w - 2 - R(3)), rh = Math.max(3, h - 2 - R(2)), rx = x + 1 + R(w - 1 - rw), ry = y + 1 + R(h - 1 - rh);
    rooms.push({ x: rx, y: ry, w: rw, h: rh, at: (ry + (rh >> 1)) * W + rx + (rw >> 1) });
  };
  split(0, 0, W, H);
  rooms.forEach((r) => { for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) open[y * W + x] = 1; });
  const far = (a, b) => Math.hypot(a.at % W - b.at % W, Math.floor(a.at / W) - Math.floor(b.at / W));
  const cost = (i) => (open[i] ? 1 : cellsAround(i, W, H).some((j) => open[j] === 1) ? 7 : 2);      // un couloir ne longe pas les salles
  const link = (a, b) => cheapPath(W, H, a.at, b.at, cost).forEach((i) => { if (!open[i]) open[i] = 2; });
  rooms.forEach((r, n) => { if (n) link(rooms.slice(0, n).reduce((a, b) => (far(b, r) < far(a, r) ? b : a)), r); });
  for (let n = 0; n < rooms.length / 5; n++) link(pickOne(rooms), pickOne(rooms));      // quelques boucles : plusieurs chemins possibles
  return { open, spots: rooms };
}

/** Grande cavité irrégulière. */
function planCave(W, H) {
  for (let tries = 0; ; tries++) {
    let open = Uint8Array.from({ length: W * H }, (_, i) => +(i % W > 1 && i % W < W - 2 && i >= 2 * W && i < (H - 2) * W && Math.random() < 0.57));
    for (let n = 0; n < 4; n++) open = open.map((v, i) => {
      const x = i % W, y = Math.floor(i / W);
      if (x < 1 || y < 1 || x > W - 2 || y > H - 2) return 0;
      let k = 0;
      for (let dy = -W; dy <= W; dy += W) for (let dx = -1; dx <= 1; dx++) k += open[i + dy + dx];
      return +(k >= 5);
    });
    let best = new Map();
    open.forEach((v, i) => { if (v && !best.has(i)) { const f = flood(W, H, i, (j) => open[j]); if (f.size > best.size) best = f; } });
    if (best.size < W * H * 0.36 && tries < 60) continue;
    open = open.map((v, i) => +best.has(i));
    const spots = [], cells = [...best.keys()].sort(() => Math.random() - 0.5), roomy = (i) => [-W - 1, -W, -W + 1, -1, 1, W - 1, W, W + 1].every((d) => open[i + d]);
    cells.forEach((i) => { if (roomy(i) && spots.every((s) => Math.max(Math.abs(s.at % W - i % W), Math.abs(Math.floor(s.at / W) - Math.floor(i / W))) >= 6)) spots.push({ at: i }); });
    if (spots.length >= 3 || tries > 99) return { open, spots };
  }
}


/* ==========================================================================
   2. DÉCOR, COFFRES ET MONSTRES
   ========================================================================== */

/** Carte complète : { tiles, foes: [[nom, x, y], …] }. `xp` : XP d'un combat pour ce groupe, `lvl` : niveau moyen, `goals` : cibles des quêtes en cours. */
function buildMap(key, W, H, xp, lvl, withFoes, withTraps, goals = { foes: [], items: [] }) {
  const st = GEN_STYLES[key], { open, spots } = st.plan === 'salles' ? planRooms(W, H) : planCave(W, H);
  const type = new Array(W * H).fill(''), extra = {}, taken = new Set();
  const start = spots.reduce((a, b) => ((b.at % W) < (a.at % W) ? b : a)), home = start.at;
  open.forEach((v, i) => {
    if (v) type[i] = st.ground;
    else if (st.plan !== 'salles') type[i] = st.plan === 'foret' ? 'forest' : 'cliff';
    else if ([-W - 1, -W, -W + 1, -1, 1, W - 1, W, W + 1].some((d) => Math.abs((i + W + d) % W - i % W) < 2 && open[i + d])) type[i] = 'wall';
  });

  // un objet plein n'est posé que si tout reste accessible
  const solid = (t) => FOG_WALLS.includes(t) && t !== 'door' || t === 'lava' || t === 'trap' || (PROPS[t] && !WALK_ON.includes(t));
  const free = (i) => open[i] && !solid(type[i]);
  const put = (cells, t) => {
    const old = cells.map((i) => type[i]);
    cells.forEach((i) => { type[i] = t; });
    if (!solid(t)) return true;
    let total = 0, chests = true;
    open.forEach((v, i) => { total += +!!free(i); if (type[i] === 'chest') chests = chests && cellsAround(i, W, H).some(free); });
    if (chests && flood(W, H, home, free).size === total) return true;
    cells.forEach((i, n) => { type[i] = old[n]; });
    return false;
  };
  const reach = flood(W, H, home, free), goal = spots.reduce((a, b) => (reach.get(b.at) > reach.get(a.at) ? b : a)), near = new Set([...reach].filter(([, d]) => d <= 3).map(([i]) => i));

  if (st.plan === 'foret') cheapPath(W, H, home, goal.at, (i) => (open[i] ? 2 + (cellRand(i % W, Math.floor(i / W), 3)) : 6)).forEach((i) => { type[i] = 'road'; open[i] = 1; });
  if (st.pool) for (let n = Math.ceil(W * H / 260); n > 0; n--) {
    const o = pickOne([...reach.keys()]), r = 1.2 + Math.random() * 1.6;
    const pool = [...reach.keys()].filter((i) => !near.has(i) && type[i] === st.ground && Math.hypot(i % W - o % W, Math.floor(i / W) - Math.floor(o / W)) < r + cellRand(i % W, Math.floor(i / W), 10) / 14 && !spots.some((s) => s.at === i));
    if (pool.length > 3) put(pool, st.pool);
  }
  if (st.plan === 'salles') open.forEach((v, i) => {                                  // portes : entre un couloir et une salle
    if (v !== 2 || Math.random() < 0.25) return;
    const [u, r, d, l] = [i - W, i + 1, i + W, i - 1].map((j) => open[j]), room = [i - W, i + 1, i + W, i - 1].find((j) => open[j] === 1);
    const inHome = room !== undefined && room % W >= start.x && room % W < start.x + start.w && Math.floor(room / W) >= start.y && Math.floor(room / W) < start.y + start.h;
    if (room !== undefined && !inHome && ((!u && !d && l && r) || (!l && !r && u && d)) && !cellsAround(i, W, H).some((j) => type[j] === 'door')) type[i] = 'door';
  });

  /** Cases libres proches du centre d'un lieu. */
  type[goal.at] = 'stairs';                                                          // vers le niveau suivant
  const inside = (s) => [...flood(W, H, s.at, (j) => free(j) && open[j] === 1 && type[j] !== 'door')].filter(([i, d]) => d < 7 && type[i] === st.ground && !taken.has(i) && !near.has(i)
    && (!s.w || (i % W >= s.x && i % W < s.x + s.w && Math.floor(i / W) >= s.y && Math.floor(i / W) < s.y + s.h))).map(([i]) => i);
  const wallSide = (i) => [i - W, i + 1, i + W, i - 1].findIndex((j) => !open[j]);
  const furnish = (s, t) => {
    const all = inside(s).filter((i) => i !== s.at && !cellsAround(i, W, H).some((j) => open[j] === 2 || type[j] === 'door'));
    const edge = all.filter((i) => wallSide(i) >= 0), cells = t === 'fire' ? all.slice(0, 5) : s.w && edge.length ? edge : all.slice(0, 22);
    const i = cells.length ? pickOne(cells) : -1;
    if (i < 0 || !put([i], t)) return -1;
    const side = wallSide(i);
    if (/^(bed|shelf)$/.test(t) && side > 0) extra[i] = { r: side };                 // dos au mur
    return i;
  };

  spots.forEach((s) => {
    if (s !== start) pickOne(st.rooms).forEach((t) => furnish(s, t));
    if (s.w) { const c = [s.y * W + s.x, s.y * W + s.x + s.w - 1].filter((i) => type[i] === st.ground); if (c.length) type[pickOne(c)] = 'torch'; }
  });

  const foes = [], list = st.mons.map((n) => MONSTERS_PRESET.find((m) => m.name === n)).filter(Boolean), worth = (m) => XP_BY_CR[m.cr] || 10;
  const fight = (s, budget, chief) => {
    const can = list.filter((m) => worth(m) <= budget && (chief || !m.boss)), strong = can.filter((m) => worth(m) >= budget / 5);
    const m = chief && can.length ? can.reduce((a, b) => (worth(b) > worth(a) ? b : a)) : pickOne(strong.length ? strong : can.length ? can.slice(-1) : list.slice(0, 1));
    let n = 1;
    while (n < 5 && !m.boss && worth(m) * (n + 1) * (n > 1 ? 2 : 1.5) <= budget) n++;
    inside(s).slice(0, n).forEach((i) => { taken.add(i); foes.push([m.name, i % W, Math.floor(i / W)]); });
  };
  spots.forEach((s) => {
    if (s === start) return;
    const last = s === goal, guarded = withFoes && (last || Math.random() < 0.55);
    if (last || Math.random() < (guarded ? 0.25 : 0.5)) {
      const i = furnish(s, 'chest');
      if (i >= 0 && last) { extra[i] = { c: treasure(lvl) }; extra[i].c.items.push(...goals.items); }
      else if (i >= 0 && withFoes && lvl >= 3 && Math.random() < 0.12) extra[i] = { c: { mimic: true } };
    }
    if (last) inside(s).slice(0, goals.foes.length).forEach((i, n) => { taken.add(i); foes.push([goals.foes[n], i % W, Math.floor(i / W)]); });
    if (guarded && !(last && goals.foes.length)) fight(s, xp * (last ? 1.5 : 1), last);
  });
  if (withTraps) for (let n = Math.ceil(spots.length * 0.45), tries = 0; n > 0 && tries < 80; tries++) {
    const i = pickOne([...reach.keys()]);
    if (type[i] === st.ground && !near.has(i) && !taken.has(i) && !cellsAround(i, W, H).some((j) => /^(door|chest|stairs)$/.test(type[j])) && put([i], 'trap')) { extra[i] = { c: { trap: pickOne(Object.keys(TRAPS)) } }; n--; }
  }

  if (st.plan !== 'foret') type[home] = 'stairs';
  const tiles = [];
  type.forEach((t, i) => { if (t) tiles.push({ gx: i % W, gy: Math.floor(i / W), type: t, ...extra[i] }); });
  const first = tiles.findIndex((t) => t.gy * W + t.gx === home);
  tiles.unshift(...tiles.splice(first, 1));
  return { tiles, foes };
}

/** Trésor du dernier lieu, selon le niveau du groupe. */
function treasure(lvl) {
  const items = ['potion', 'magic'].flatMap((k) => SHOPS[k].items).filter((it) => priceOf(it.name) <= lvl * 15000);
  return { gold: rollDice(4, 10).sum * 2 * lvl, items: items.length ? [pickOne(items).name, pickOne(items).name] : [] };
}


/* ==========================================================================
   3. FENÊTRE DU MJ
   ========================================================================== */

const genParty = () => Object.values(G.chars).filter((c) => tokById(c.id));
const mapStamp = () => tilesSignature() + JSON.stringify(G.tokens.map((t) => [t.id, t.gridX, t.gridY, t.hp, t.npc && t.npc.who]));
/** XP d'un combat moyen pour ce groupe (sans héros : 4 de niveau 1). */
const fightXp = (party) => (party.length ? party.reduce((n, c) => n + FIGHT_XP[Math.max(1, Math.min(20, +c.level || 1)) - 1], 0) : 200);

function openGen() {
  if (!G.isMJ) return;
  const village = _gen.style === 'village', party = genParty(), row = (name, key, opts) => `<h4 class="lp-h">${name}</h4><div class="chest-modes gen-row">${Object.entries(opts).map(([k, v]) =>
    `<button class="btn-sm${_gen[key] === k ? ' on' : ''}" aria-pressed="${_gen[key] === k}" onclick="genSet('${key}', '${k}')">${v.name || v[0]}</button>`).join('')}</div>`;
  const box = (key, txt) => `<label class="gen-check"><input type="checkbox"${_gen[key] ? ' checked' : ''} onchange="_gen.${key} = this.checked; openGen()"> ${txt}</label>`;
  document.querySelector('#modal-cell h3').textContent = '🎲 Carte au hasard';
  qs('cell-box').innerHTML = row('Lieu', 'style', GEN_STYLES) + row('Taille', 'size', GEN_SIZES) + (village ? '<p class="hint">Auberge, forge, boutiques et habitants qui donnent des quêtes. Le monstre ou l\'objet demandé attendra dans la prochaine carte.</p>' : box('mons', 'Placer des monstres')) + (_gen.mons && !village ? row('Combats', 'level', GEN_LEVELS)
    + `<p class="hint">${party.length ? `Adaptés au groupe : ${party.length} héros, niveau ${genLevel(party)}.` : 'Aucun héros sur la carte : prévus pour 4 héros de niveau 1.'}</p>` : '')
    + (village ? '' : box('traps', 'Cacher des pièges') + box('fog', 'Les joueurs découvrent la carte en avançant')) + '<button class="btn-main" onclick="makeMap()">Créer la carte</button>';
  openModal('modal-cell');
}

function genSet(key, k) { _gen[key] = k; openGen(); }
const genLevel = (party) => Math.max(1, Math.round(party.reduce((n, c) => n + (+c.level || 1), 0) / (party.length || 1)));

/* ---- Niveaux : l'identifiant de la carte dit tout. g<niveau>-<lieu>-<taille>-<donjon> ---- */

const floorOf = (id) => { const m = /^g(\d+)-(\w+)-(\w+)-(\d+)$/.exec(id || ''); return m && GEN_STYLES[m[2]] && GEN_SIZES[m[3]] ? { n: +m[1], style: m[2], size: m[3], tower: m[4] } : null; };
const floorName = (f) => GEN_STYLES[f.style].name.replace(/^\S+ /, '') + (f.n > 1 ? `, niveau ${f.n}` : '');
const nextFloor = (f, step) => savedMaps().find((m) => { const k = floorOf(m.id); return k && k.tower === f.tower && k.n === f.n + step; });

/** Bouton « Créer la carte ». Celle d'avant est mise à jour dans sa sauvegarde, si elle en a une. */
async function makeMap() {
  if (!G.isMJ) return;
  const played = G.tiles.length || G.tokens.some((t) => t.type !== 'player'), fresh = mapStamp() === _genSeen;
  if (!storeMap() && played && !fresh && !(await askYes('La carte actuelle n\'est pas enregistrée et sera perdue. Continuer ?'))) return;
  launchMap({ n: 1, style: _gen.style, size: _gen.size, tower: String(Date.now()) });
}

/** Crée et affiche le niveau `f`. */
function launchMap(f) {
  const party = genParty(), [, W, H] = GEN_SIZES[f.size], lvl = genLevel(party), village = GEN_STYLES[f.style].plan === 'village';
  const xp = fightXp(party) * GEN_LEVELS[_gen.level][1] * (1 + (f.n - 1) * 0.25);
  let m;
  if (village) m = buildVillage(W, H);
  else for (let n = 0, goals = questGoals(f.style); n < 12 && !(m && m.tiles.some((t) => t.c && t.c.items)); n++) m = buildMap(f.style, W, H, xp, lvl + f.n - 1, _gen.mons, _gen.traps, goals);      // jusqu'à ce que le trésor final ait trouvé sa place
  remember(true);
  G.mapId = `g${f.n}-${f.style}-${f.size}-${f.tower}`; G.bg = 'none'; G.selTok = null; G.tiles = m.tiles; G.fog = !village && _gen.fog; G.dark = false;
  G.tokens = G.tokens.filter((t) => t.type === 'player');
  G.initOrd = []; G.turnIdx = -1; G.hasActed = {};
  if (village) addFolk(m.folk, fightXp(party), lvl);
  else m.foes.forEach(([name, x, y]) => addMonster(MONSTERS_PRESET.find((k) => k.name === name), [x, y]));
  settleHeroes(true);
  const name = f.name || (village ? m.name : floorName(f));   // f.name : lieu de la carte du monde
  if (village) keepMap(name);                                // sinon ses quêtes seraient perdues en partant
  _genSeen = mapStamp();
  closeModal('modal-cell'); updTurn(); updBgButtons(); renderMaps();
  log(`🗺 Le groupe arrive : ${name}`, 'sy');
  notif(village ? `🏘 ${name} : ${m.folk.length} habitants. Le village est enregistré.` : `🗺 Carte créée${m.foes.length ? ` : ${m.foes.length} monstres` : ''}. Pensez à l'enregistrer si elle vous plaît.`, 5000);
  commit(); fitMap();
}

/** Ajoute la carte affichée à la liste des cartes enregistrées. */
function keepMap(base) {
  const s = accountDB().sessions[G.ses];
  let name = base;
  for (let n = 2; savedMaps().some((m) => m.name === name); n++) name = `${base} (${n})`;
  s.maps = [...savedMaps(), { id: G.mapId, name }];
  storeMap();
}

/* ---- Escaliers ---- */

/** Escalier d'une carte créée au hasard : -1 vers le haut (l'entrée), 1 vers le bas, 0 sinon. */
function stairsAt(gx, gy) {
  const d = floorOf(G.mapId) && G.tiles.find((t) => t.gx === gx && t.gy === gy && t.type === 'stairs');
  return !d ? 0 : d === G.tiles[0] ? -1 : 1;
}

function useStairs(gx, gy, who) {
  const step = stairsAt(gx, gy), f = floorOf(G.mapId), back = nextFloor(f, step);
  if (!G.isMJ) { log(`🪜 ${who} veut ${step < 0 ? 'remonter' : 'descendre'}.`, 'sy'); notif('Le MJ est prévenu.'); return commit(); }
  document.querySelector('#modal-cell h3').textContent = step < 0 ? '🪜 Escalier vers le haut' : '🪜 Escalier vers le bas';
  qs('cell-box').innerHTML = step < 0 && !back ? '<p class="hint">C\'est l\'entrée du groupe. Pour partir, ouvrez une autre carte de la liste.</p>'
    : `<p class="hint">${step < 0 ? 'Tout le groupe remonte.' : back ? 'Tout le groupe descend au niveau déjà visité.' : 'Tout le groupe descend dans un nouveau niveau, plus dangereux et plus riche.'} Ce niveau reste tel quel.</p><button class="btn-main" onclick="takeStairs(${step})">${step < 0 ? 'Remonter' : 'Descendre'}</button>`;
  openModal('modal-cell');
}

async function takeStairs(step) {
  const f = floorOf(G.mapId);
  closeModal('modal-cell');
  if (!f || !G.isMJ) return;
  if (!storeMap()) keepMap(floorName(f));
  const to = nextFloor(f, step);
  if (!to) return step > 0 && launchMap({ ...f, n: f.n + 1, style: f.style === 'foret' ? 'grotte' : f.style });
  await openMap(to.id);
  if (G.mapId !== to.id) return;
  const low = step < 0 && G.tiles.find((t, i) => i && t.type === 'stairs');
  settleHeroes(true, low && { gridX: low.gx, gridY: low.gy });
  commit(); fitMap();
}

/** Case libre reliée à `from` (par défaut, l'entrée) sur une carte sans image de fond. null sur les autres cartes. */
function landing(from) {
  if (G.bg !== 'none' || !G.tiles.length) return null;
  const no = solidCells(), on = new Set(G.tiles.map((t) => t.gy * WORLD.w + t.gx).filter((i) => !no.has(i))), door = G.tiles.find((t) => on.has(t.gy * WORLD.w + t.gx));
  const at = from && on.has(from.gridY * WORLD.w + from.gridX) ? from : door && { gridX: door.gx, gridY: door.gy };
  const busy = new Set(G.tokens.map((t) => t.gridY * WORLD.w + t.gridX)), i = at ? [...moveReach(at, 99).keys()].find((k) => on.has(k) && !busy.has(k)) : undefined;
  return i === undefined ? null : [i % WORLD.w, Math.floor(i / WORLD.w)];
}

/** Repère de l'entrée : change quand le groupe arrive sur une autre carte sans image de fond, ou en repart. */
const mapEntry = () => (floorOf(G.mapId) ? G.mapId : G.bg === 'none' && G.tiles.length ? G.tiles[0].gx + ',' + G.tiles[0].gy : '');

/** Ramène à l'entrée, ou près de `at`, les héros (tous, ou seulement ceux qui sont dans un mur ou hors de la carte). */
function settleHeroes(all, at) {
  if (G.bg === 'none' && !G.tiles.length) return;
  const no = solidCells(), on = new Set(G.tiles.map((t) => t.gy * WORLD.w + t.gx)), board = (t) => G.bg !== 'none' && t.gridX < BOARD.w && t.gridY < BOARD.h;
  const lost = G.tokens.filter((t) => t.type === 'player' && (all || no.has(t.gridY * WORLD.w + t.gridX) || !(board(t) || on.has(t.gridY * WORLD.w + t.gridX))));
  lost.forEach((t) => { t.gridX = t.gridY = -9; });
  lost.forEach((t) => { [t.gridX, t.gridY] = landing(at) || freeCell(2, 8); });
}
