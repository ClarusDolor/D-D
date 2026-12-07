/* ==========================================================================
   AIDES DU MJ : monstres joués tout seuls, et bouton Annuler
   ========================================================================== */

const FOE_MOVE = 6;                                          // cases qu'un monstre parcourt par tour
const AUTO_WAIT = 1400;                                      // pause avant qu'un monstre joue, pour suivre l'action
const AUTO_KEY = 'dnd_auto_foes';
let _auto = false, _autoTurn = '';
try { _auto = localStorage.getItem(AUTO_KEY) === '1'; } catch (e) { /* stockage bloqué */ }

/** Case d'où le monstre peut frapper ce héros (la plus proche), sinon celle qui l'en rapproche. */
function foeStep(m, tgt) {
  const W = WORLD.w, walls = sightWalls(), hits = (c) => tokDist(c, tgt) <= m.attackRange && !sightBlocked(c, tgt, walls);
  if (hits(m) || condWith(m, 'root')) return { x: m.gridX, y: m.gridY, hit: hits(m), far: 0 };
  const busy = new Set(G.tokens.filter((t) => t !== m && t.hp > 0).map((t) => t.gridY * W + t.gridX));
  const cells = [...moveReach(m, FOE_MOVE)].filter(([i]) => !busy.has(i)).map(([i, d]) => ({ i, d, gridX: i % W, gridY: Math.floor(i / W) }));
  const from = cells.find(hits);                             // triées de la plus proche à la plus lointaine
  if (from) return { x: from.gridX, y: from.gridY, hit: true, far: from.d };
  const way = moveReach({ gridX: tgt.gridX, gridY: tgt.gridY }, Infinity, true), cost = (c) => (way.has(c.i) ? way.get(c.i) : 900 + tokDist(c, tgt));
  const best = cells.reduce((a, b) => (cost(b) < cost(a) ? b : a), { i: m.gridY * W + m.gridX, gridX: m.gridX, gridY: m.gridY });
  const door = G.tiles.find((d) => d.type === 'door' && tokDist(best, { gridX: d.gx, gridY: d.gy }) === 1 && way.get(d.gy * W + d.gx) < cost(best));      // elle barre le chemin
  return { x: best.gridX, y: best.gridY, hit: false, far: 50 + cost(best), door };
}

/** Joue le tour du monstre : pouvoir de boss s'il est prêt, sinon approche et attaque. */
function playFoe() {
  const m = tokById(currentTurnId());
  if (!G.isMJ || !m || m.type !== 'monster' || m.hp <= 0) return;
  const prey = G.tokens.filter((t) => t.type === 'player' && t.hp > 0);
  if (!prey.length) return notif('Plus aucun héros debout : à vous de décider de la suite.', 5000);
  if (!condWith(m, 'lock')) {
    const p = bossPower(m), aim = p && !m.spent && prey.filter((t) => tokDist(m, t) <= p.range && !sightBlocked(m, t)).sort((a, b) => a.hp - b.hp)[0];
    if (aim) { G.mjPow = m.id; mjPower({ gridX: aim.gridX, gridY: aim.gridY }, aim); }
    else {
      const seen = prey.filter((t) => !hasCond(t, '🌫')), plans = (seen.length ? seen : prey).map((t) => ({ t, ...foeStep(m, t) }));
      const go = plans.reduce((a, b) => (b.far < a.far || (b.far === a.far && b.t.hp < a.t.hp) ? b : a));
      if (go.x !== m.gridX || go.y !== m.gridY) { m.gridX = go.x; m.gridY = go.y; log(`${m.name} se déplace.`, 'mv'); }
      if (go.door) { go.door.type = 'dooropen'; log(`🚪 ${m.name} ouvre une porte.`, 'sy'); }
      if (go.hit) { G.mjAtk = m.id; mjStrike(go.t); }
    }
  }
  renderAll();
  if (currentTurnId() === m.id) endTurn();
}

/** Appelé à chaque changement de tour : le monstre joue après une courte pause. */
function autoFoe() {
  const m = tokById(currentTurnId()), key = m && m.type === 'monster' ? [G.hasActed.round || 1, G.turnIdx, m.id].join() : '';
  if (!_auto || !G.isMJ || key === _autoTurn) return;
  _autoTurn = key;
  if (key) setTimeout(() => { if (_auto && G.inGame && G.isMJ && _autoTurn === key && currentTurnId() === m.id) playFoe(); }, AUTO_WAIT);
}

function toggleAuto() {
  _auto = !_auto; _autoTurn = '';
  try { localStorage.setItem(AUTO_KEY, _auto ? '1' : '0'); } catch (e) { /* idem */ }
  updAuto();
  notif(_auto ? 'Les monstres jouent tout seuls.' : 'Vous jouez les monstres.');
  autoFoe();
}

function updAuto() {
  const b = qs('auto-btn');
  b.classList.toggle('on', _auto); b.setAttribute('aria-pressed', _auto);
}


/* ==========================================================================
   ANNULER : les 20 dernières modifications de la carte (gardées sur cet appareil)
   ========================================================================== */

const _past = [];
const cloneOf = (v) => JSON.parse(JSON.stringify(v));

/** À appeler avant une modification. `whole` : toute la carte va changer, pas seulement des cases. */
function remember(whole) {
  if (!G.isMJ) return;
  _past.push({
    ses: G.ses, whole: !!whole, mapId: G.mapId, bg: G.bg, fog: G.fog, dark: G.dark, tiles: JSON.stringify(packTiles(G.tiles)), gone: [],
    toks: whole ? cloneOf(G.tokens.filter((t) => t.type !== 'player')) : null, heroes: whole ? G.tokens.filter((t) => t.type === 'player').map((t) => [t.id, t.gridX, t.gridY]) : null
  });
  if (_past.length > 20) _past.shift();
  const s = _past[_past.length - 1];
  if (whole) queueMicrotask(() => { s.next = G.mapId; });    // la carte qui a pris la place
}

/** La carte affichée vient d'être enregistrée sous un nouvel identifiant : ses modifications restent annulables. */
function rememberName(id) {
  for (let i = _past.length - 1; i >= 0; i--) {
    if (_past[i].whole) { _past[i].next = id; break; }
    _past[i].mapId = id;
  }
}

/** Jetons effacés par la modification en cours : ils reviendront avec elle. */
function rememberGone(test) {
  const s = _past[_past.length - 1];
  if (s && !s.whole) s.gone.push(...cloneOf(G.tokens.filter((t) => t.type !== 'player' && test(t))));
}

function undoMap() {
  if (!G.isMJ) return;
  while (_past.length && _past[_past.length - 1].ses !== G.ses) _past.pop();
  const s = _past.pop();
  if (!s) return notif('Rien à annuler.');
  if ((s.whole ? s.next : s.mapId) !== G.mapId) return notif('Rien à annuler sur cette carte.');
  G.tiles = unpackTiles(JSON.parse(s.tiles)) || [];
  if (s.whole) {
    G.mapId = s.mapId; G.bg = s.bg; G.fog = s.fog; G.dark = s.dark;
    G.tokens = [...G.tokens.filter((t) => t.type === 'player'), ...s.toks];
    s.heroes.forEach(([id, x, y]) => { const t = tokById(id); if (t) { t.gridX = x; t.gridY = y; } });
    G.initOrd = []; G.turnIdx = -1; G.hasActed = {};
  } else G.tokens.push(...s.gone.filter((t) => !tokById(t.id)));
  updTurn(); updBgButtons(); renderMaps(); refreshList(); commit();
  if (s.whole) fitMap();
  notif('↶ Annulé.');
}

document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== 'z' || !G.isMJ || !G.inGame || anyModalOpen() || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  e.preventDefault(); undoMap();
});
