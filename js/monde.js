/* ==========================================================================
   CARTE DU MONDE ET VOYAGES
   Le MJ place des lieux (villages, donjons, cartes enregistrées) sur la carte
   des royaumes et les relie par des routes. Le groupe voyage d'un lieu à
   l'autre ; chaque jour de route peut amener une rencontre.
   Tout est rangé dans la session : session.world = { places, roads, here, trip }.
     places : { id, name, style, size, x, y, mapId, seen }   (x, y : 0-400, 0-280)
     roads  : { id, a, b, days }
     here   : lieu où se trouve le groupe
     trip   : { from, to, day, days, foe, enc } pendant un voyage
   ========================================================================== */

/** Chance d'une rencontre, pour chaque jour de route (0,25 = une fois sur quatre). */
const TRAVEL_RISK = 0.25;
/** Distance parcourue en un jour, en unités de la carte (elle fait 400 de large). */
const TRAVEL_DAY = 30;

const WORLD_W = 400, WORLD_H = 280;
/** Terre ferme de images/royaumes.jpg, par carrés de 10 (# = terre, loin des côtes et des rochers). */
const WORLD_LAND = [
  '........................................',
  '........................................',
  '...........#####........................',
  '...........######.......................',
  '..........#########....#................',
  '......####...###########................',
  '.....####....###########................',
  '.....####....###############............',
  '.....####...##################..........',
  '.....####...#######################.....',
  '....################################....',
  '....#################################...',
  '....###############...###############...',
  '....###############...###############...',
  '.....##############...#########...#.....',
  '.......########################...#.....',
  '........####....###....########.........',
  '.........###....##.............##.......',
  '.........###....##......................',
  '.........#########......................',
  '.........#######........................',
  '.........#######....##..................',
  '.........#######....###.................',
  '..........#############.................',
  '.............#####......................',
  '........................................',
  '........................................',
  '........................................'
];
const onLand = (x, y) => (WORLD_LAND[Math.floor(y / 10)] || '')[Math.floor(x / 10)] === '#';

/** Image et nom de chaque sorte de lieu. `carte` : une carte enregistrée par le MJ. */
const PLACE_KINDS = {
  village: ['maison', 'Village'], donjon: ['donjon', 'Donjon'], crypte: ['crâne', 'Crypte'], grotte: ['pioche', 'Grotte'],
  glace: ['flocon', 'Grotte de glace'], volcan: ['flamme', 'Volcan'], foret: ['arbre', 'Forêt'], carte: ['carte', 'Carte du MJ']
};
const LAIR_NAMES = {
  donjon: ['Fort-Gris', 'La Tour Brisée', 'Le Donjon Noir', 'Château-Cendre'],
  crypte: ['La Crypte Oubliée', 'Le Tombeau des Rois', 'La Nécropole'],
  grotte: ['La Grotte aux Échos', 'Le Gouffre', 'La Mine Abandonnée'],
  glace: ['La Grotte Gelée', 'Le Pic Blanc', 'Les Cavernes de Givre'],
  volcan: ['Le Mont Ardent', 'La Gueule de Feu', 'Le Cratère'],
  foret: ['Le Bois Sombre', 'La Forêt des Murmures', 'Le Val des Ombres']
};

let _worldSel = '';               // lieu choisi dans la fenêtre
let _worldAdd = '';               // MJ : sorte du lieu à poser au prochain clic sur la carte
let _worldLink = '';              // MJ : premier lieu d'une route à tracer

const worldSession = () => (_dbCache || readLocalDB()).sessions[G.ses];
const worldOf = () => { const s = worldSession(); return s && isPlain(s.world) ? s.world : null; };
/** La carte du monde de la session, créée vide au besoin (MJ seulement). */
function worldMine() {
  const s = worldSession();
  if (!s || !G.isMJ) return null;
  if (!isPlain(s.world)) s.world = { places: [], roads: [], here: '', trip: null };
  return s.world;
}
const worldSave = () => { saveDB(accountDB()); renderWorld(); };

const placeOf = (w, id) => (w ? w.places.find((p) => p.id === id) : null);
const roadOf = (w, a, b) => w.roads.find((r) => (r.a === a && r.b === b) || (r.a === b && r.b === a));
const roadsFrom = (w, id) => w.roads.filter((r) => r.a === id || r.b === id).map((r) => ({ road: r, to: r.a === id ? r.b : r.a }));
const placeDist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
const tripDays = (p, q) => Math.max(1, Math.round(placeDist(p, q) / TRAVEL_DAY));
const kindOf = (p) => PLACE_KINDS[p.style] || PLACE_KINDS.carte;

/** Le lieu et ses voisins deviennent visibles des joueurs. */
function revealPlace(w, id) {
  const p = placeOf(w, id);
  if (!p) return;
  p.seen = true;
  roadsFrom(w, id).forEach(({ to }) => { const q = placeOf(w, to); if (q) q.seen = true; });
}


/* ==========================================================================
   1. FENÊTRE ET DESSIN
   ========================================================================== */

function openWorld() {
  _worldAdd = _worldLink = '';
  const w = worldOf();
  if (!_worldSel && w) _worldSel = w.here || '';
  openModal('modal-world');
  renderWorld();
}

/** Image de la planche d'icônes, dans le dessin SVG. */
function worldIcon(name, x, y, size) {
  const i = _icoPos.get(name);
  if (i === undefined) return '';
  return `<svg x="${x - size / 2}" y="${y - size / 2}" width="${size}" height="${size}" viewBox="${i % ICO_COLS} ${Math.floor(i / ICO_COLS)} 1 1"><image href="images/icones.webp" width="${ICO_COLS}" height="${ICO_ROWS}"/></svg>`;
}

function renderWorld() {
  if (!qs('modal-world').classList.contains('on')) return;
  const w = worldOf(), mj = G.isMJ;
  const shown = (p) => mj || p.seen;
  const places = w ? w.places.filter(shown) : [];
  const ids = new Set(places.map((p) => p.id));
  let svg = `<image href="images/royaumes.jpg" width="${WORLD_W}" height="${WORLD_H}"/>`;
  if (w) {
    svg += '<g class="wm-roads">' + w.roads.filter((r) => ids.has(r.a) && ids.has(r.b)).map((r) => {
      const a = placeOf(w, r.a), b = placeOf(w, r.b), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/><text class="wm-days" x="${mx}" y="${my - 2}">${r.days} j</text>`;
    }).join('') + '</g>';
    svg += places.map((p) => {
      const on = p.id === _worldSel, here = p.id === w.here, link = p.id === _worldLink;
      return `<g class="wm-place${on ? ' on' : ''}${p.seen ? '' : ' hidden'}${link ? ' link' : ''}" role="button" tabindex="0" aria-label="${esc(p.name)}" onclick="worldPick(${jsArg(p.id)}, event)" onkeydown="if (event.key === 'Enter') worldPick(${jsArg(p.id)}, event)">
        <circle cx="${p.x}" cy="${p.y}" r="${here ? 12 : 10}"${here ? ' class="here"' : ''}/>${worldIcon(kindOf(p)[0], p.x, p.y, 16)}
        <text x="${p.x}" y="${p.y + 21}">${esc(p.name)}</text></g>`;
    }).join('');
    const t = w.trip, from = t && placeOf(w, t.from), to = t && placeOf(w, t.to);
    if (from && to) {
      const k = Math.min(1, t.day / t.days), x = from.x + (to.x - from.x) * k, y = from.y + (to.y - from.y) * k;
      svg += `<g class="wm-group"><circle cx="${x}" cy="${y}" r="9"/>${worldIcon(t.foe || t.enc ? 'épées' : 'bottes', x, y, 14)}</g>`;
    }
  }
  const html = `<svg class="wm-map${_worldAdd ? ' adding' : ''}" viewBox="0 0 ${WORLD_W} ${WORLD_H}" role="img" aria-label="Carte du monde" onclick="worldClick(event)">${svg}</svg>`
    + `<div id="wm-info">${worldInfo(w)}</div>`;
  if (qs('world-box')._html !== html) qs('world-box').innerHTML = qs('world-box')._html = html;
}

/** Texte et boutons sous la carte. */
function worldInfo(w) {
  const mj = G.isMJ, t = w && w.trip, out = [];
  if (!w || !w.places.length) {
    return mj ? '<p class="hint">Aucun lieu pour l\'instant. Créez un monde au hasard, ou ajoutez vos lieux un par un.</p>' + worldTools()
      : '<p class="hint">Le MJ n\'a pas encore dessiné la carte du monde.</p>';
  }
  if (_worldAdd) return '<p class="hint">Touchez la carte, sur la terre ferme, pour poser le lieu.</p><button class="btn-sm wide" onclick="_worldAdd = \'\'; renderWorld()">Annuler</button>';
  if (_worldLink) return `<p class="hint">Touchez le lieu à relier à ${esc((placeOf(w, _worldLink) || {}).name)}. Toucher une route qui existe déjà la supprime.</p><button class="btn-sm wide" onclick="_worldLink = ''; renderWorld()">Annuler</button>`;

  if (t && placeOf(w, t.to)) {
    const to = placeOf(w, t.to).name;
    out.push(`<div class="wm-trip"><b>🧭 En route vers ${esc(to)}</b> : jour ${t.day} sur ${t.days}.${t.foe ? ' <b>Une rencontre sur la route !</b>' : ''}</div>`);
    if (mj && t.foe) out.push('<div class="chest-modes"><button class="btn-sm" onclick="fightEncounter()">⚔ Jouer la rencontre</button><button class="btn-sm" onclick="skipEncounter()">L\'éviter et continuer</button></div>');
    else if (mj) out.push(`<div class="chest-modes"><button class="btn-sm" onclick="roadOn()">🧭 ${t.enc ? 'Reprendre la route' : 'Continuer'}</button><button class="btn-sm" onclick="stopTrip()">Annuler le voyage</button></div>`);
  }
  const p = placeOf(w, _worldSel);
  if (p && (mj || p.seen)) {
    const here = p.id === w.here, roads = roadsFrom(w, p.id).filter(({ to }) => mj || (placeOf(w, to) || {}).seen);
    const way = w.here && !here && roadOf(w, w.here, p.id);
    out.push(`<h4 class="lp-h">${ico(kindOf(p)[0])} ${esc(p.name)} <small>${esc(kindOf(p)[1])}</small></h4>`);
    if (here) out.push('<p class="hint">Le groupe est ici.</p>');
    if (roads.length) out.push('<p class="wm-roadlist">' + roads.map(({ road, to }) => `Vers ${esc(placeOf(w, to).name)} : ${road.days} jour${road.days > 1 ? 's' : ''}`).join(' · ') + '</p>');
    else out.push('<p class="hint">Aucune route ne part d\'ici.</p>');
    if (mj) {
      const btns = [];
      if (way && !t) btns.push(`<button class="btn-sm" onclick="travelTo(${jsArg(p.id)})">🧭 Voyager (${way.days} j)</button>`);
      if (!here || !p.mapId || G.mapId !== p.mapId) btns.push(`<button class="btn-sm" onclick="goTo(${jsArg(p.id)})" title="Sans voyage ni rencontre">${here ? 'Ouvrir ce lieu' : 'Y aller tout de suite'}</button>`);
      btns.push(`<button class="btn-sm" onclick="renamePlace(${jsArg(p.id)})">Renommer</button>`,
        `<button class="btn-sm" onclick="_worldLink = ${jsArg(p.id)}; renderWorld()">Tracer une route</button>`,
        `<button class="btn-sm danger" onclick="removePlace(${jsArg(p.id)})">Retirer</button>`);
      out.push(`<div class="chest-modes">${btns.join('')}</div>`);
    } else if (way && !t) out.push(`<button class="btn-sm wide" onclick="proposeTrip(${jsArg(p.id)})">🧭 Proposer d'y aller (${way.days} j)</button>`);
  } else out.push('<p class="hint">Touchez un lieu pour voir ses routes.</p>');
  if (mj) out.push(worldTools());
  return out.join('');
}

/** Boutons du MJ : monde au hasard, ajout d'un lieu. */
function worldTools() {
  const s = worldSession(), w = worldOf(), used = new Set(w ? w.places.map((p) => p.mapId) : []);
  const maps = savedMaps().filter((m) => !used.has(m.id) && !floorOf(m.id));
  const opts = Object.keys(GEN_STYLES).map((k) => `<option value="${k}">${esc(PLACE_KINDS[k][1])}, carte au hasard</option>`)
    + maps.map((m) => `<option value="${esc('m:' + m.id)}">🗺 ${esc(m.name)}</option>`).join('');
  return !s ? '' : `<h4 class="lp-h">Outils du MJ</h4><div class="wm-add"><select class="inp" id="wm-kind" aria-label="Sorte de lieu">${opts}</select>
    <button class="btn-sm" onclick="_worldAdd = qs('wm-kind').value; renderWorld()">➕ Poser ce lieu</button></div>
    <button class="btn-sm wide" onclick="makeWorld()">🎲 Monde au hasard</button>`;
}


/* ==========================================================================
   2. ACTIONS DU MJ
   ========================================================================== */

/** Clic sur un lieu : le choisir, ou finir une route. */
function worldPick(id, e) {
  if (e) e.stopPropagation();
  const w = worldOf();
  if (_worldLink && w && G.isMJ) {
    const a = placeOf(w, _worldLink), b = placeOf(w, id), old = roadOf(w, _worldLink, id);
    _worldLink = '';
    if (a && b && a !== b) {
      if (old) w.roads = w.roads.filter((r) => r !== old);
      else w.roads.push({ id: 'r' + a.id + b.id, a: a.id, b: b.id, days: tripDays(a, b) });
      if (w.here) revealPlace(w, w.here);
      return worldSave();
    }
  }
  _worldSel = id;
  renderWorld();
}

/** Clic sur la carte : pose le lieu choisi dans la liste. */
function worldClick(e) {
  if (!_worldAdd || !G.isMJ) return;
  const r = e.currentTarget.getBoundingClientRect(), x = Math.round((e.clientX - r.left) / r.width * WORLD_W), y = Math.round((e.clientY - r.top) / r.height * WORLD_H);
  if (!onLand(x, y)) return notif('Choisissez un endroit sur la terre ferme.');
  const w = worldMine(), kind = _worldAdd, map = kind.startsWith('m:') && savedMaps().find((m) => m.id === kind.slice(2));
  if (!w) return;
  const p = { id: 'p' + Date.now().toString(36), x, y, size: 'moyenne', seen: false,
    style: map ? 'carte' : kind, mapId: map ? map.id : '', name: map ? map.name : placeName(w, kind) };
  const near = w.places.slice().sort((a, b) => placeDist(a, p) - placeDist(b, p))[0];
  w.places.push(p);
  if (near) w.roads.push({ id: 'r' + near.id + p.id, a: near.id, b: p.id, days: tripDays(near, p) });
  if (!w.here) { w.here = p.id; revealPlace(w, p.id); }
  if (w.here) revealPlace(w, w.here);
  _worldAdd = ''; _worldSel = p.id;
  worldSave();
}

/** Nom libre pour un nouveau lieu. */
function placeName(w, style) {
  const taken = new Set(w.places.map((p) => p.name)), list = (style === 'village' ? VILLAGE_NAMES : LAIR_NAMES[style] || []).filter((n) => !taken.has(n));
  return list.length ? pickOne(list) : PLACE_KINDS[style][1] + ' ' + (w.places.length + 1);
}

/** Crée trois villages et un lieu de chaque sorte, reliés par des routes. */
function makeWorld() {
  const old = worldOf();
  if (!G.isMJ || (old && old.places.length && !confirm('Remplacer la carte du monde ? Les cartes enregistrées restent dans la liste.'))) return;
  const s = worldSession(), w = s.world = { places: [], roads: [], here: '', trip: null };
  const spots = [];
  WORLD_LAND.forEach((row, y) => [...row].forEach((c, x) => { if (c === '#') spots.push([x * 10 + 5, y * 10 + 5]); }));
  const kinds = ['village', 'village', 'village', ...Object.keys(LAIR_NAMES)];
  for (let gap = 60; gap > 20 && w.places.length < kinds.length; gap -= 8) {
    w.places = [];
    for (let tries = 0; tries < 400 && w.places.length < kinds.length; tries++) {
      const [x, y] = pickOne(spots), p = { x: x + Math.round(Math.random() * 6 - 3), y: y + Math.round(Math.random() * 6 - 3) };
      if (w.places.every((q) => placeDist(p, q) >= gap)) w.places.push(p);
    }
  }
  w.places = w.places.map((p, i) => ({ ...p, id: 'p' + Date.now().toString(36) + i, style: kinds[i], size: 'moyenne', mapId: '', seen: false }));
  w.places.forEach((p) => { p.name = placeName(w, p.style); });
  // Routes : chaque lieu est relié au plus proche déjà relié (arbre), puis quelques raccourcis.
  const linked = [w.places[0]];
  w.places.slice(1).forEach(() => {
    let best = null;
    w.places.filter((p) => !linked.includes(p)).forEach((p) => linked.forEach((q) => { if (!best || placeDist(p, q) < best[2]) best = [p, q, placeDist(p, q)]; }));
    linked.push(best[0]);
    w.roads.push({ id: 'r' + best[1].id + best[0].id, a: best[1].id, b: best[0].id, days: tripDays(best[0], best[1]) });
  });
  w.places.forEach((p) => w.places.forEach((q) => {
    if (p.id < q.id && !roadOf(w, p.id, q.id) && placeDist(p, q) < 90 && Math.random() < 0.35) w.roads.push({ id: 'r' + p.id + q.id, a: p.id, b: q.id, days: tripDays(p, q) });
  }));
  w.here = _worldSel = w.places[0].id;
  revealPlace(w, w.here);
  log('🗺 Le MJ a dessiné la carte du monde.', 'sy');
  worldSave();
}

function renamePlace(id) {
  const w = worldMine(), p = placeOf(w, id);
  if (!p) return;
  const name = (prompt('Nom du lieu ?', p.name) || '').trim().slice(0, 40);
  if (!name) return;
  p.name = name;
  worldSave();
}

function removePlace(id) {
  const w = worldMine(), p = placeOf(w, id);
  if (!p || !confirm(`Retirer « ${p.name} » de la carte du monde ? Sa carte de jeu reste dans la liste.`)) return;
  w.places = w.places.filter((q) => q !== p);
  w.roads = w.roads.filter((r) => r.a !== id && r.b !== id);
  if (w.here === id) w.here = '';
  if (w.trip && (w.trip.to === id || w.trip.from === id)) w.trip = null;
  _worldSel = '';
  worldSave();
}

/**
 * Le groupe se rend au lieu : sa carte enregistrée s'ouvre, ou une carte est créée
 * au hasard la première fois. Renvoie false si le MJ a refusé de perdre la carte affichée.
 */
function enterPlace(w, p) {
  const enc = w.trip && w.trip.enc;
  if (enc && G.mapId === enc) { G.tiles = []; G.tokens = G.tokens.filter((t) => t.type === 'player'); }   // la rencontre est finie : rien à garder
  if (p.mapId && savedMaps().some((m) => m.id === p.mapId)) {
    if (G.mapId !== p.mapId) openMap(p.mapId);
    return G.mapId === p.mapId;
  }
  if (!GEN_STYLES[p.style]) return notif('Sa carte a été supprimée de la liste.'), false;
  const played = G.tiles.length || G.tokens.some((t) => t.type !== 'player');
  if (!storeMap() && played && mapStamp() !== _genSeen && !confirm('La carte actuelle n\'est pas enregistrée et sera perdue. Continuer ?')) return false;
  launchMap({ n: 1, style: p.style, size: p.size || 'moyenne', tower: String(Date.now()), name: p.name });
  const mine = savedMaps().find((m) => m.id === G.mapId);
  if (mine) mine.name = p.name;                              // village : déjà enregistré par launchMap
  else keepMap(p.name);
  p.mapId = G.mapId;
  renderMaps();
  return true;
}

/** « Y aller tout de suite » : sans voyage ni rencontre. */
function goTo(id) {
  const w = worldMine(), p = placeOf(w, id);
  if (!p) return;
  if (!enterPlace(w, p)) return;
  w.here = id; w.trip = null;
  revealPlace(w, id);
  worldSave(); commit();
  closeModal('modal-world');
}

function travelTo(id) {
  const w = worldMine(), road = w && w.here && roadOf(w, w.here, id);
  if (!road || w.trip) return;
  w.trip = { from: w.here, to: id, day: 0, days: road.days, foe: false, enc: '' };
  log(`🧭 Le groupe prend la route de ${placeOf(w, id).name} : ${road.days} jour${road.days > 1 ? 's' : ''} de voyage.`, 'sy');
  roadOn();
}

/** Avance jour après jour jusqu'à une rencontre, ou jusqu'à l'arrivée. */
function roadOn() {
  const w = worldMine(), t = w && w.trip;
  if (!t || t.foe) return;
  while (t.day < t.days) {
    t.day++;
    if (Math.random() < TRAVEL_RISK) {
      t.foe = true;
      log(`⚔ Jour ${t.day} : une rencontre sur la route !`, 'sy');
      return worldSave();
    }
  }
  const p = placeOf(w, t.to);
  if (!p || !enterPlace(w, p)) return worldSave();
  w.here = p.id; w.trip = null; _worldSel = p.id;
  revealPlace(w, p.id);
  worldSave(); commit();
  closeModal('modal-world');
}

function skipEncounter() {
  const w = worldMine();
  if (!w || !w.trip) return;
  w.trip.foe = false;
  log('🧭 Le groupe évite la rencontre et reprend la route.', 'sy');
  roadOn();
}

/** Crée une petite carte de forêt avec des monstres à la mesure du groupe. */
function fightEncounter() {
  const w = worldMine(), t = w && w.trip;
  if (!t) return;
  const played = G.tiles.length || G.tokens.some((k) => k.type !== 'player');
  if (!storeMap() && played && mapStamp() !== _genSeen && !confirm('La carte actuelle n\'est pas enregistrée et sera perdue. Continuer ?')) return;
  const keep = { ..._gen };
  Object.assign(_gen, { mons: true, traps: false, fog: false, level: 'facile' });
  launchMap({ n: 1, style: 'foret', size: 'petite', tower: String(Date.now()) });
  Object.assign(_gen, keep);
  t.foe = false; t.enc = G.mapId;
  worldSave(); commit();
  closeModal('modal-world');
  notif('⚔ Rencontre ! Quand elle est finie : Carte du monde, « Reprendre la route ».', 6000);
}

function stopTrip() {
  const w = worldMine();
  if (!w || !w.trip || !confirm('Annuler le voyage ? Le groupe reste où il est.')) return;
  w.trip = null;
  worldSave();
}

/** Joueur : prévient le MJ. */
function proposeTrip(id) {
  const w = worldOf(), p = placeOf(w, id);
  if (!p) return;
  log(`🧭 ${G.myChar ? G.myChar.name : G.currentUser} propose d'aller à ${p.name}.`, 'sy');
  notif('Le MJ est prévenu.');
}
