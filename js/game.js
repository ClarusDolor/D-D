/* ==========================================================================
   LA TAVERNE DES HÉROS — Logique de jeu et interface (game.js)

   Chargé en dernier par auth.html : il définit l'état global `G`, utilisé par
   db.js et map.js à l'exécution.

   Sommaire :
     1.  État global G et utilitaires
     2.  Authentification et tableau de bord
     3.  Création de personnage
     4.  Table virtuelle : initialisation, listes, journal
     5.  Carte : outils, pointeur, glisser-déposer, popup de jeton
     6.  Monstres, boss, créatures personnalisées
     7.  Combat : attaques, initiative, tours
     8.  Fiche de personnage, dés, sorts, or, boutique
     9.  Sorts du MJ, notes, règles
    10.  Sons d'ambiance
    11.  Assistant IA (mots-clés)
    12.  Raccourcis clavier et démarrage
   ========================================================================== */


/* ==========================================================================
   1. ÉTAT GLOBAL ET UTILITAIRES
   ========================================================================== */

const G = {
  currentUser: null, isMJ: false, ses: '', sesNm: '', myNm: '', myChar: null,
  chars: {}, tokens: [], tiles: [], tool: 'sel', pTool: 'mv', selCh: null, selTok: null,
  zoom: 1, cam: { x: 0, y: 0 }, grid: true, bg: 'dungeon', fog: false, dark: false, sky: '', reach: null, mapId: '',
  inGame: false,                // vrai tant que la table de jeu est ouverte
  race: null, cls: null, av: '⚔️', avIsImg: false, color: '#c9a84c', wpn: null,
  baseStats: { for: 8, dex: 8, con: 8, int: 8, sag: 8, cha: 8 }, poolLeft: 27,
  painting: false, dragging: false, dragT: null,
  initOrd: [], turnIdx: -1, hasActed: {},
  atkMode: false, atkSrc: null,
  mjNotes: '', customSpells: [], rules: {},
  voiceEnabled: false, woundTarget: null
};

const qs = (id) => document.getElementById(id);

/** Échappe le HTML : tout texte saisi par un utilisateur passe par ici avant innerHTML. */
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Valeur passée à une fonction dans un attribut onclick. esc() seul ne protège pas ce cas. */
const jsArg = (s) => esc(JSON.stringify(String(s)));

/** Entier aléatoire de 1 à n. */
const rollDie = (n) => Math.floor(Math.random() * n) + 1;

/** Pourcentage borné 0–100. */
const pct = (v, max) => (max > 0 ? Math.max(0, Math.min(100, Math.round((v / max) * 100))) : 0);

/** Contenu d'un avatar : photo, ou image correspondant à l'emoji (js/icones.js). */
const avHTML = (av, isImg) => (isImg ? `<img src="${esc(av)}" alt="">` : ico('', av));

const hpColor = (hp, max) => { const r = max > 0 ? hp / max : 0; return r >= 0.6 ? '#2ecc71' : r >= 0.3 ? '#e67e22' : '#e74c3c'; };

/** Affiche l'écran `id` (un seul `.scr.on` à la fois). */
function show(id) {
  document.querySelectorAll('.scr').forEach((s) => s.classList.remove('on'));
  qs(id).classList.add('on');
  if (id === 'vtt') requestAnimationFrame(resizeCanvas);
}

let _notifTimer = null;
/** Toast temporaire (2,8 s par défaut). */
function notif(msg, dur = 2800) {
  const el = qs('notif');
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(_notifTimer);
  _notifTimer = setTimeout(() => el.classList.remove('on'), dur);
}

let _focusBack = null;        // élément à refocaliser à la fermeture d'une modale
function openModal(id) {
  if (id === 'modal-pick-char') fillPickList();
  const el = qs(id);
  _focusBack = document.activeElement;
  el.classList.add('on');
  const first = el.querySelector('input, textarea, button');
  if (first) first.focus({ preventScroll: true });
}
function closeModal(id) {
  if (id === 'modal-notes' && qs(id).classList.contains('on')) saveNotes(false);
  qs(id).classList.remove('on');
  if (_focusBack && _focusBack.isConnected) _focusBack.focus({ preventScroll: true });
}
const anyModalOpen = () => !!document.querySelector('.modal.on');

/** Ferme modales, fiche de boss et popup de jeton. */
function closeAllPopups() {
  document.querySelectorAll('.modal.on').forEach((m) => closeModal(m.id));
  closeTpop(); closeBoss();
}

let _busy = false;
/** Exécute une action réseau en bloquant les doubles clics et en montrant l'attente. */
async function withBusy(fn) {
  if (_busy) return;
  _busy = true;
  document.body.classList.add('busy');
  try { await fn(); }
  catch (e) { console.error(e); notif('❌ Une erreur est survenue. Réessayez.'); }
  finally { _busy = false; document.body.classList.remove('busy'); }
}

/** Réduit une image (data URL) pour ne pas alourdir la base partagée. */
function shrinkImage(dataURL, maxSide, cb) {
  const img = new Image();
  img.onload = () => {
    const k = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    cb(c.toDataURL('image/jpeg', 0.72));
  };
  img.onerror = () => notif('❌ Image illisible.');
  img.src = dataURL;
}

/** Lit un fichier image, le réduit, puis appelle cb(dataURL). */
function readImageFile(file, maxSide, cb) {
  if (!file) return;
  const fr = new FileReader();
  fr.onload = () => shrinkImage(fr.result, maxSide, cb);
  fr.readAsDataURL(file);
}

/** Enregistre la session puis redessine (action standard après une modification de jeu). */
function commit() {
  saveSession();
  renderAll();
  refreshList();
}

const canEdit = (ch) => !!ch && (G.isMJ || ch.owner === G.currentUser);

/* Droits des joueurs, réglés par le MJ pour chaque session. `on` : valeur de départ. */
const PLAYER_RIGHTS = [
  { key: 'gold',  on: false, name: 'Modifier leur argent',            txt: 'Or, argent et cuivre, depuis l\'onglet de la bourse.' },
  { key: 'xp',    on: false, name: 'Ajouter de l\'expérience',        txt: 'Bouton « XP » sur la fiche. Assez d\'XP fait monter de niveau.' },
  { key: 'level', on: false, name: 'Monter de niveau',                txt: 'Bouton « Niveau +1 » sur la fiche.' },
  { key: 'loot',  on: false, name: 'Tirer un butin au hasard',        txt: 'Bouton « Butin » sur la fiche : de l\'or et un objet.' },
  { key: 'heal',  on: true,  name: 'Se soigner d\'un clic',           txt: 'Hors combat seulement. Les potions et les sorts marchent toujours.' },
  { key: 'slots', on: true,  name: 'Cocher leurs emplacements de sorts', txt: 'Sinon, seuls les sorts lancés et les repos les changent.' },
  { key: 'cond',  on: true,  name: 'Changer leurs états',             txt: 'Empoisonné, gelé, béni… depuis leur jeton.' },
  { key: 'give',  on: true,  name: 'Se donner de l\'or et des objets', txt: 'Entre personnages de la table.' },
  { key: 'shop',  on: true,  name: 'Acheter et vendre',               txt: 'Boutiques et auberge.' },
  { key: 'tpt',   on: true,  name: 'Tour par tour, même hors combat', txt: 'Chaque héros joue à son tour et avance de sa vitesse (6 cases = 9 m). Décoché : déplacement libre hors combat.' }
];
const ruleOn = (key) => (typeof G.rules[key] === 'boolean' ? G.rules[key] : PLAYER_RIGHTS.find((r) => r.key === key).on);
const may = (key) => G.isMJ || ruleOn(key);
/** Comme may(), avec un message en cas de refus. */
const allowed = (key) => may(key) || void notif('🔒 Le MJ ne l\'autorise pas.');
const tokById = (id) => G.tokens.find((t) => t.id === id);
const accountDB = () => _dbCache || readLocalDB();
const myAccount = () => accountDB().users[G.currentUser];


/* ==========================================================================
   2. AUTHENTIFICATION ET TABLEAU DE BORD
   ========================================================================== */

function authTab(which) {
  const login = which === 'login';
  qs('form-login').style.display = login ? '' : 'none';
  qs('form-reg').style.display = login ? 'none' : '';
  qs('tab-login').classList.toggle('on', login);
  qs('tab-reg').classList.toggle('on', !login);
  ['login-err', 'reg-err'].forEach((id) => { qs(id).style.display = 'none'; });
}

function showDashboard() {
  show('dashboard');
  qs('dash-user').textContent = '⚔ ' + G.currentUser;
  refreshDash();
}

/** Redessine les deux listes du tableau de bord depuis le cache. */
function refreshDash() {
  const db = accountDB();
  const u = db.users[G.currentUser];
  if (!u) return;

  const mine = (u.sessions || []).map((id) => [id, db.sessions[id]]).filter(([, s]) => s);
  qs('dash-sessions').innerHTML = mine.length ? mine.map(([id, s]) => {
    const n = Object.keys(s.chars || {}).length;
    return `<div class="dash-card"><div class="dc-ico">🗺</div>
      <div class="dc-info"><div class="dc-name">${esc(s.name)}</div>
      <div class="dc-sub">Code : <button class="code" title="Copier le code" onclick="copyCode(${jsArg(id)})">${esc(id)} ⧉</button> · ${n} joueur${n > 1 ? 's' : ''}${s.created ? ' · ' + new Date(s.created).toLocaleDateString('fr-FR') : ''}</div></div>
      <div class="dc-btns"><button class="btn-sm" onclick="withBusy(() => loadSession(${jsArg(id)}))">▶ Jouer</button>
      <button class="btn-sm" title="Entrer en MJ et jouer aussi votre héros" onclick="withBusy(() => loadSession(${jsArg(id)}, true))">🎭 Avec mon héros</button>
      <button class="btn-sm danger" aria-label="Supprimer la session ${esc(s.name)}" title="Supprimer" onclick="deleteSession(${jsArg(id)})">✕</button></div></div>`;
  }).join('') : '<div class="empty">Aucune session créée.</div>';

  const joined = joinedSessions(db, G.currentUser);
  qs('dash-joined').innerHTML = joined.map(([id, s]) => `<div class="dash-card"><div class="dc-ico">🎭</div>
      <div class="dc-info"><div class="dc-name">${esc(s.name)}</div><div class="dc-sub">MJ : ${esc(s.mj)} · <b class="code">${esc(id)}</b></div></div>
      <div class="dc-btns"><button class="btn-sm" onclick="withBusy(() => joinSession(${jsArg(id)}))">▶ Reprendre</button></div></div>`).join('');

  qs('dash-chars').innerHTML = (u.chars || []).length ? u.chars.map((c, i) => `<div class="dash-card">
      <div class="dc-ico av">${avHTML(c.avatar, c.isImg)}</div>
      <div class="dc-info"><div class="dc-name">${esc(c.name)}</div>
      <div class="dc-sub">${esc(c.race)} ${esc(c.cls)} · Niv.${c.level} · ${c.hp}/${c.maxHP}PV · 💰${c.gold}po</div></div>
      <div class="dc-btns"><button class="btn-sm" onclick="pickCharForSession(${i})">⚔ Jouer</button>
      <button class="btn-sm danger" aria-label="Supprimer ${esc(c.name)}" title="Supprimer" onclick="deleteChar(${i})">✕</button></div></div>`).join('')
    : '<div class="empty">Aucun personnage créé.</div>';
}

async function copyCode(code) {
  try { await navigator.clipboard.writeText(code); notif(`Code ${code} copié !`); }
  catch (e) { notif(`Code de session : ${code}`, 5000); }
}

/** Place le jeton d'un personnage sur la carte (sans effet s'il y est déjà). */
function placePlayerToken(ch) {
  if (tokById(ch.id)) return;
  ch.ac = calcAC(ch);
  const friend = G.tokens.find((t) => t.type === 'player'), pal = friend || { gridX: 2, gridY: 8 }, [x, y] = landing(friend) || freeCell(pal.gridX, pal.gridY);
  const tok = {
    id: ch.id, name: ch.name, avatar: ch.avatar, isImg: ch.isImg, color: ch.color,
    maxHP: ch.maxHP, hp: ch.hp, type: 'player', gridX: x, gridY: y, owner: ch.owner,
    ac: ch.ac, attackRange: (ch.weapon && ch.weapon.range) || 1
  };
  G.tokens.push(tok);
  joinFight(tok);
}

/** Case libre la plus proche de (x0, y0) : ni jeton, ni mur, ni meuble. À distance égale, la plus proche de `from`. */
function freeCell(x0, y0, from) {
  const no = solidCells();
  G.tokens.forEach((t) => no.add(t.gridY * WORLD.w + t.gridX));
  for (let r = 0; r < WORLD.w; r++) {
    const ring = [];
    for (let y = y0 - r; y <= y0 + r; y++) for (let x = x0 - r; x <= x0 + r; x++) {
      if (Math.max(Math.abs(x - x0), Math.abs(y - y0)) === r && inWorld(x, y) && !no.has(y * WORLD.w + x)) ring.push([x, y]);
    }
    const far = ([x, y]) => Math.hypot(x - from.gridX, y - from.gridY);
    if (ring.length) return from ? ring.reduce((a, b) => (far(b) < far(a) ? b : a)) : ring[0];
  }
  return [x0, y0];
}

/** Gardes du corps engagés par ce héros. */
const guardsOf = (id) => G.tokens.filter((t) => t.guard === id && t.hp > 0);

/** Les gardes du corps rejoignent le héros qui vient de bouger. */
function callGuards(t) {
  guardsOf(t.id).forEach((g) => { if (tokDist(g, t) !== 1) [g.gridX, g.gridY] = freeCell(t.gridX, t.gridY, g); });
}

function hireGuard(ch, t, pet) {
  const [x, y] = freeCell(t.gridX, t.gridY), g = pet ? PET : GUARD;
  G.tokens.push({
    id: 'g' + Date.now() + Math.random(), guard: ch.id, pet: !!pet, owner: ch.owner, name: pet ? `${g.name} de ${ch.name}` : `Garde de ${ch.name}`, avatar: g.avatar, isImg: false, color: ch.color,
    type: 'player', maxHP: g.hp, hp: g.hp, ac: g.ac, dex: g.dex, atk: g.atk, dmgNd: g.dice, dmgDd: g.faces, attackRange: g.range, gridX: x, gridY: y
  });
}

/** Retire des jetons. Si c'était leur tour, le combat continue ; sans ennemi debout, il se termine. */
function removeTokens(gone) {
  const id = currentTurnId(), foes = G.initOrd.some((p) => p.isMon);
  G.tokens = G.tokens.filter((t) => !gone(t));
  if (G.selTok && !tokById(G.selTok)) G.selTok = null;
  if (foes && !G.initOrd.some((p) => p.isMon && (tokById(p.id) || {}).hp > 0)) { log('🏆 Plus aucun ennemi en vue : le combat est terminé !', 'gld'); return endCombat(); }
  if (id && !tokById(id)) advanceTurn();
}

/** Fait entrer le joueur dans la session active avec ce personnage. */
function enterGame(ch) {
  const inVtt = qs('vtt').classList.contains('on');
  const existing = G.chars[ch.id];
  if (existing) ch = existing; else G.chars[ch.id] = ch;
  G.myChar = ch;
  G.selCh = ch.id;
  placePlayerToken(ch);
  saveSession();
  if (!inVtt) {
    show('vtt'); stopDashSync(); initVTT(); startAutoSync();
  } else {
    renderAll(); refreshList(); showChar(); rpTab('char'); renderSpellsTab(); renderGoldTab(); updPtHint();
  }
  notif(`${ch.name} est prêt !`);
}

/**
 * Session à ouvrir quand on clique « Jouer » sur un personnage : celle déjà ouverte ;
 * sinon, si l'on n'en a qu'une (créée ou rejointe), celle-là ; sinon rien (il faut choisir).
 */
function sessionForPlay(db) {
  if (G.ses && db.sessions[G.ses]) return G.ses;
  const u = db.users[G.currentUser] || {};
  const codes = [...new Set([
    ...(u.sessions || []).filter((id) => db.sessions[id]),
    ...joinedSessions(db, G.currentUser).map(([id]) => id)
  ])];
  return codes.length === 1 ? codes[0] : '';
}

/** Bouton « ⚔ Jouer » d'un personnage : entre dans la session, relue depuis le cloud. */
function pickCharForSession(i) {
  return withBusy(async () => {
    const id = ((myAccount() || {}).chars || [])[i]?.id;
    const db = await getDB(true);
    const code = sessionForPlay(db);                                   // plus besoin d'être déjà entré une fois
    const session = code && db.sessions[code];
    const ch = myAccount().chars.find((c) => c.id === id);
    if (!ch) return;
    if (!session) return notif('Ouvrez d\'abord la session dans laquelle vous voulez jouer.');
    loadSessionIntoG(code, session, session.mj === G.currentUser);
    enterGame(ch);
  });
}

/** Modale de choix de personnage (après avoir rejoint sans personnage). */
function fillPickList() {
  const u = myAccount();
  const list = (u && u.chars) || [];
  qs('pick-list').innerHTML = list.length ? list.map((c, i) => `<div class="dash-card">
      <div class="dc-ico av">${avHTML(c.avatar, c.isImg)}</div>
      <div class="dc-info"><div class="dc-name">${esc(c.name)}</div>
      <div class="dc-sub">${esc(c.race)} ${esc(c.cls)} · Niv.${c.level} · ${c.hp}/${c.maxHP}PV</div></div>
      <div class="dc-btns"><button class="btn-sm" onclick="choosePickChar(${i})">Choisir</button></div></div>`).join('')
    : '<div class="empty">Aucun personnage — créez-en un !</div>';
}

function choosePickChar(i) {
  const u = myAccount();
  const ch = u && u.chars[i];
  if (!ch) return;
  closeModal('modal-pick-char');
  enterGame(ch);
}

/** Retour à l'accueil : sauvegarde, arrête la sync de jeu, relance celle du tableau de bord. */
function goHome() {
  saveSession();
  stopAutoSync();
  stopRealtimeMedia();
  closeAllPopups();
  G.inGame = false;
  show('dashboard');
  refreshDash();
  startDashSync();
}


/* ==========================================================================
   3. CRÉATION DE PERSONNAGE
   ========================================================================== */

/** Avatars proposés : la liste de data.js puis un portrait par race. */
const AVATARS = [...AVATAR_CHOICES, ...Object.keys(RACES)];

const costOf = (v) => POINT_BUY.cost[Math.max(POINT_BUY.minStat, Math.min(POINT_BUY.maxStat, v))];

function goCC() {
  resetCC();
  show('cc');
}

/** Quitte la création : retour à la table si on en vient, sinon au tableau de bord. */
function ccBack() {
  if (G.inGame) { show('vtt'); if (!G.myChar && !G.isMJ) openModal('modal-pick-char'); }
  else showDashboard();
}

/** Remet le formulaire de création à zéro et reconstruit les grilles de choix. */
function resetCC() {
  Object.assign(G, {
    race: null, cls: null, av: AVATAR_CHOICES[2], avIsImg: false, avChosen: false, color: TOKEN_COLORS[0], wpn: 0,
    baseStats: { for: 8, dex: 8, con: 8, int: 8, sag: 8, cha: 8 }, poolLeft: POINT_BUY.totalPoints
  });
  qs('cc-name').value = ''; qs('cc-notes').value = '';
  qs('av-prev').innerHTML = '';
  qs('race-prev').textContent = 'Choisissez une race.';
  qs('class-prev').textContent = 'Choisissez une classe.';

  qs('av-grid').innerHTML = AVATARS.map((a, i) => `<button class="av-opt${a === G.av ? ' on' : ''}" aria-label="${esc(emojiIcon(a) || a)}" title="${esc(emojiIcon(a) || a)}" onclick="pickAvatar(${i})">${ico('', a)}</button>`).join('');
  qs('color-grid').innerHTML = TOKEN_COLORS.map((c, i) => `<button class="col-opt${c === G.color ? ' on' : ''}" style="background:${c}" aria-label="Couleur ${i + 1}" onclick="pickColor(${i})"></button>`).join('');

  qs('race-grid').innerHTML = Object.keys(RACES).map((n) => {
    const r = RACES[n];
    return `<button class="pick-card" data-name="${esc(n)}" style="border-color:${r.skin.replace(/,\s*[\d.]+\)$/, ',1)')}" onclick="pickRace(this.dataset.name)">
      <span class="pk-ico">${ico(n, r.icon)}</span><b>${esc(n)}</b><small>${esc(bonusText(r.bonus))}</small></button>`;
  }).join('');
  qs('class-grid').innerHTML = Object.keys(CLASSES).map((n) => {
    const c = CLASSES[n];
    return `<button class="pick-card" data-name="${esc(n)}" onclick="pickClass(this.dataset.name)">
      <span class="pk-ico">${ico(n, c.icon)}</span><b>${esc(n)}</b><small>D${c.hitDie} · ${c.startGold}po</small></button>`;
  }).join('');

  qs('stat-grid').innerHTML = STAT_KEYS.map((k) => `<div class="stat-cell"><label for="st-${k}">${STAT_LABELS[k]}</label>
    <input type="number" id="st-${k}" min="${POINT_BUY.minStat}" max="${POINT_BUY.maxStat}" value="8" onchange="onStat('${k}', this.value)">
    <span class="mod" id="stm-${k}">-1</span></div>`).join('');

  qs('cc-align').innerHTML = ALIGNMENTS.map((a) => `<option>${a}</option>`).join('');
  qs('cc-bg').innerHTML = BACKGROUNDS.map((a) => `<option>${a}</option>`).join('');
  buildWeaponList();
  updStats();
  ccStep(1);
}

/** « +2DEX +1SAG » ou « +1 tout » (Humain). */
function bonusText(b) {
  const keys = Object.keys(b);
  if (keys.length === 6 && keys.every((k) => b[k] === 1)) return '+1 tout';
  return keys.map((k) => `+${b[k]}${STAT_LABELS[k]}`).join(' ');
}

const CC_STEPS = 6;
let _ccStep = 1;

function ccStep(n) {
  _ccStep = Math.max(1, Math.min(CC_STEPS, n));
  document.querySelectorAll('.cc-step').forEach((b) => b.classList.toggle('on', +b.dataset.step === _ccStep));
  document.querySelectorAll('.step-panel').forEach((p) => p.classList.toggle('on', p.id === 'step-' + _ccStep));
  qs('cc-prev').disabled = _ccStep === 1;
  qs('cc-next').style.display = _ccStep === CC_STEPS ? 'none' : '';
  qs('cc-create').style.display = _ccStep === CC_STEPS ? '' : 'none';
}

function pickAvatar(i) {
  G.av = AVATARS[i]; G.avIsImg = false; G.avChosen = true;
  qs('av-prev').innerHTML = '';
  document.querySelectorAll('.av-opt').forEach((b, k) => b.classList.toggle('on', k === i));
}

function pickColor(i) {
  G.color = TOKEN_COLORS[i];
  document.querySelectorAll('.col-opt').forEach((b, k) => b.classList.toggle('on', k === i));
}

function pickRace(name) {
  G.race = name;
  document.querySelectorAll('#race-grid .pick-card').forEach((b) => b.classList.toggle('on', b.dataset.name === name));
  if (!G.avChosen) { pickAvatar(AVATARS.indexOf(name)); G.avChosen = false; }      // portrait de la race par défaut
  const r = RACES[name];
  qs('race-prev').innerHTML = `<b>${ico(name, r.icon)} ${esc(name)}</b> — ${esc(bonusText(r.bonus))}<p>${esc(r.desc)}</p>`;
  updStats();
}

function pickClass(name) {
  G.cls = name;
  document.querySelectorAll('#class-grid .pick-card').forEach((b) => b.classList.toggle('on', b.dataset.name === name));
  const c = CLASSES[name];
  qs('class-prev').innerHTML = `<b>${ico(name, c.icon)} ${esc(name)}</b><p>${esc(c.desc)}</p>`;
  qs('cc-gold').textContent = `${c.startGold} po`;
  buildWeaponList();
  updStats();
}

/** Stats finales = base + bonus raciaux, plafonnées à 20. */
function finalStats() {
  const bonus = G.race ? RACES[G.race].bonus : {};
  const out = {};
  STAT_KEYS.forEach((k) => { out[k] = Math.min(STAT_CAP, G.baseStats[k] + (bonus[k] || 0)); });
  return out;
}

/** Rafraîchit tout l'écran des caractéristiques (champs, modificateurs, finales, PV, CA). */
function updStats() {
  STAT_KEYS.forEach((k) => {
    qs('st-' + k).value = G.baseStats[k];
    qs('stm-' + k).textContent = formatModifier(statModifier(G.baseStats[k]));
  });
  qs('pool-left').textContent = G.poolLeft;
  const f = finalStats();
  qs('final-grid').innerHTML = STAT_KEYS.map((k) => `<div class="stat-cell"><label>${STAT_LABELS[k]}</label><b>${f[k]}</b><span class="mod">${formatModifier(statModifier(f[k]))}</span></div>`).join('');
  const c = G.cls && CLASSES[G.cls];
  qs('cc-hp').textContent = c ? Math.max(1, c.hitDie + statModifier(f.con)) : '—';
  qs('cc-ac').textContent = c ? calcAC({ stats: f, race: G.race, cls: G.cls }) : '—';
}

/** Modification manuelle d'une stat (point buy). */
function onStat(k, raw) {
  let v = parseInt(raw, 10);
  if (isNaN(v)) v = POINT_BUY.minStat;
  v = Math.max(POINT_BUY.minStat, Math.min(POINT_BUY.maxStat, v));
  const others = STAT_KEYS.filter((x) => x !== k).reduce((s, x) => s + costOf(G.baseStats[x]), 0);
  if (others + costOf(v) > POINT_BUY.totalPoints) {
    notif('Points insuffisants !');
    qs('st-' + k).value = G.baseStats[k];
    return;
  }
  G.baseStats[k] = v;
  G.poolLeft = POINT_BUY.totalPoints - (others + costOf(v));
  updStats();
}

/** 4d6, on garde les 3 meilleurs. */
function rollStats() {
  STAT_KEYS.forEach((k) => {
    const d = [rollDie(6), rollDie(6), rollDie(6), rollDie(6)].sort((a, b) => b - a);
    G.baseStats[k] = Math.min(STAT_CAP, d[0] + d[1] + d[2]);
  });
  G.poolLeft = 0;
  updStats();
}

function resetStats() {
  STAT_KEYS.forEach((k) => { G.baseStats[k] = POINT_BUY.minStat; });
  G.poolLeft = POINT_BUY.totalPoints;
  updStats();
}

function stdStats() {
  STAT_KEYS.forEach((k, i) => { G.baseStats[k] = STANDARD_ARRAY[i]; });
  G.poolLeft = 0;
  updStats();
}

function buildWeaponList() {
  if (G.wpn == null) G.wpn = 0;
  qs('wpn-list').innerHTML = WEAPONS.map((w, i) => `<button class="wpn-item${i === G.wpn ? ' on' : ''}" onclick="pickWeapon(${i})">
    <span>${ico(w.name, w.icon)} ${esc(w.name)}</span><small>${describeDamage(w.damage)} · ${describeRange(w.range)}</small></button>`).join('');
}

function pickWeapon(i) {
  G.wpn = i;
  document.querySelectorAll('.wpn-item').forEach((b, k) => b.classList.toggle('on', k === i));
}

/** Construit le personnage (modèle §13.3) et l'enregistre dans le compte. */
function createChar() {
  const name = qs('cc-name').value.trim();
  if (!name) { ccStep(1); qs('cc-name').focus(); return notif('Donnez un nom !'); }
  if (!G.race) { ccStep(2); return notif('Choisissez une race !'); }
  if (!G.cls) { ccStep(3); return notif('Choisissez une classe !'); }

  const cls = CLASSES[G.cls];
  const stats = finalStats();
  const maxHP = Math.max(1, cls.hitDie + statModifier(stats.con)) + (G.race === 'Nain des Collines' ? 1 : 0);
  const ss = cls.spellStat || 'int';
  const maxMP = cls.spellcaster ? Math.max(5, 10 + statModifier(stats[ss])) : 0;

  const ch = {
    id: 'c' + Date.now(), name, race: G.race, cls: G.cls,
    isImg: G.avIsImg, avatar: G.av, color: G.color,
    align: qs('cc-align').value, bg: qs('cc-bg').value,
    stats, maxHP, hp: maxHP, maxMP, mp: maxMP,
    ac: calcAC({ stats, race: G.race, cls: G.cls }), equip: {},
    weapon: JSON.parse(JSON.stringify(WEAPONS[G.wpn || 0])),
    spells: cls.spellcaster ? (SPELLS[G.cls] || []).slice() : [],
    notes: qs('cc-notes').value, level: 1, xp: 0, owner: G.currentUser, profBonus: 2,
    spellSlots: cls.spellcaster ? [4, 3, 2] : null, usedSlots: [0, 0, 0],
    gold: cls.startGold, silver: 0, copper: 0, inventory: []
  };

  const db = accountDB();
  db.users[G.currentUser].chars.push(ch);

  if (G.inGame && db.sessions[G.ses]) {
    G.myChar = ch;
    G.chars[ch.id] = ch;
    G.selCh = ch.id;
    placePlayerToken(ch);
    saveSession();
    show('vtt'); stopDashSync(); initVTT(); startAutoSync();
    notif(`${ch.name} est prêt à l'aventure !`);
  } else {
    saveDB(db);
    showDashboard();
    notif(`Personnage ${ch.name} créé ! Rejoignez ou créez une session pour jouer.`);
  }
}


/* ==========================================================================
   4. TABLE VIRTUELLE : INITIALISATION, LISTES, JOURNAL
   ========================================================================== */

let _vttBound = false;

/** Prépare l'écran de jeu selon le rôle (MJ ou joueur). Appelé par db.js. */
function initVTT() {
  const mj = G.isMJ;
  G.inGame = true;
  qs('mjtools').style.display = mj ? 'block' : 'none';
  qs('pltools').style.display = mj ? 'none' : 'block';
  qs('lp-nav').style.display = mj ? 'flex' : 'none';
  qs('player-nav').style.display = mj ? 'none' : 'flex';
  qs('bgbar-top').style.display = mj ? 'inline-flex' : 'none';
  qs('clear-tok-btn').style.display = mj ? '' : 'none';
  qs('seshdr').innerHTML = `<span>${esc(G.sesNm)} · <b class="code">${esc(G.ses)}</b></span><span class="badge">${mj ? 'MJ' : 'Joueur'}</span>`;

  Object.assign(G, { tool: 'sel', pTool: 'mv', selTok: null, atkMode: false, atkSrc: null, woundTarget: null, painting: false, dragging: false, dragT: null });
  showPane('map');
  G.selCh = G.myChar ? G.myChar.id : null;
  qs('log').innerHTML = '';
  const notes = ((_dbCache || readLocalDB()).sessions[G.ses] || {}).mjNotes;
  G.mjNotes = notes || '';

  if (!_vttBound) { bindVTT(); _vttBound = true; }
  buildSpawnList(); buildCmPick(); buildAmbience(); buildSpellForm(); renderMaps(); buildSky(); updAuto();
  setTool('sel'); setPTool('mv'); spawnTab('mon');
  qs('grid-btn').classList.toggle('on', G.grid);
  updBgButtons(); updTurn(); updVoiceUI();
  refreshList(); showChar(); rpTab('char'); renderSpellsTab(); renderGoldTab(); updPtHint();
  _logSeen = new Set(); G.cast = null; G.mjAtk = null; G.mjPow = null;
  logSync((accountDB().sessions[G.ses] || {}).log);
  log(`📜 Session « ${G.sesNm} » — code ${G.ses}`, 'sy', true);
  requestAnimationFrame(() => { resizeCanvas(); fitMap(); });
}

/** Affiche une ligne du journal : plus récente en haut, 150 au maximum. */
function logLine(msg, cls) {
  const box = qs('log');
  const d = document.createElement('div');
  d.className = 'le ' + cls;
  d.textContent = msg;
  box.insertBefore(d, box.firstChild);
  while (box.children.length > 150) box.removeChild(box.lastChild);
}

const LOG_SHARED = 40;              // lignes gardées dans la session
let _logSeen = new Set(), _logSave = false;

/** Écrit au journal. La ligne est partagée avec la table, sauf si `local` (et sauf les déplacements). */
function log(msg, cls = 'sy', local = cls === 'mv') {
  logLine(msg, cls);
  const session = !local && G.inGame && accountDB().sessions[G.ses];
  if (!session) return;
  const t = Date.now(), id = t.toString(36) + Math.random().toString(36).slice(2, 7);
  _logSeen.add(id);
  session.log = [...(session.log || []), { id, t, m: msg, c: cls }].slice(-LOG_SHARED);
  if (_logSave) return;
  _logSave = true;                  // plusieurs lignes d'affilée = une seule sauvegarde
  queueMicrotask(() => { _logSave = false; saveDB(accountDB()); });
}

/** Affiche les lignes écrites par les autres. */
function logSync(list) {
  (list || []).filter((e) => !_logSeen.has(e.id)).sort((a, b) => a.t - b.t).forEach((e) => { _logSeen.add(e.id); logLine(e.m, e.c); });
}

/** Le jeton est la copie « partagée » des PV : on aligne la fiche locale du joueur dessus. */
function syncMyCharFromToken() {
  if (!G.myChar) return;
  const t = tokById(G.myChar.id);
  if (t && t.hp !== G.myChar.hp) G.myChar.hp = t.hp;
}

/** Liste de gauche : personnages (+ monstres pour le MJ). */
function refreshList() {
  syncMyCharFromToken();
  const chars = Object.values(G.chars);
  let html = chars.map((c) => `<div role="button" tabindex="0" class="pl-card${G.selCh === c.id ? ' sel' : ''}" onclick="selectChar(${jsArg(c.id)})">
      <div class="pl-av">${avHTML(c.avatar, c.isImg)}</div>
      <div class="pl-main"><div class="pl-name">${esc(c.name)}</div><div class="pl-sub">${esc(c.race)} ${esc(c.cls)}</div>
        <div class="hpbar"><i style="width:${pct(c.hp, c.maxHP)}%;background:${c.hp / c.maxHP > .5 ? '#2ecc71' : '#e74c3c'}"></i></div>
        <div class="pl-sub">${c.hp}/${c.maxHP}PV · 💰${c.gold}po</div></div></div>`).join('');
  if (!chars.length) html = '<div class="empty">Aucun personnage dans la session.</div>';

  if (G.isMJ) {
    html += G.tokens.filter((t) => t.type === 'monster').map((m) => `<div role="button" tabindex="0" class="pl-card mon${G.selTok === m.id ? ' sel' : ''}" onclick="selectMonster(${jsArg(m.id)})">
      <div class="pl-av">${avHTML(m.avatar, m.isImg)}</div>
      <div class="pl-main"><div class="pl-name" style="color:#e57368">${esc(m.name)}${m.boss ? ' ★' : ''}</div>
        <div class="pl-sub">CA${m.ac} · ${m.hp}/${m.maxHP}PV</div>
        <div class="hpbar"><i style="width:${pct(m.hp, m.maxHP)}%;background:${hpColor(m.hp, m.maxHP)}"></i></div></div></div>`).join('');
    html += G.tokens.filter((t) => t.type === 'npc').map((t) => `<div role="button" tabindex="0" class="pl-card npc" onclick="npcEdit(${jsArg(t.id)})">
      <div class="pl-av">${avHTML(t.avatar, t.isImg)}</div>
      <div class="pl-main"><div class="pl-name">${esc(t.name)}</div><div class="pl-sub">${esc(t.npc.quest ? 'Quête : ' + t.npc.quest.title : t.npc.role || 'PNJ')}${t.npc.hid ? ' · caché' : ''}</div></div></div>`).join('');
  }
  qs('pllist').innerHTML = html;
}

/** Redessine la fiche de droite, sauf si l'utilisateur est en train d'y écrire. */
function refreshSheet() {
  if (qs('rules-droits').classList.contains('on')) renderRights();
  refreshNpc();
  const el = document.activeElement;
  if (el && el.closest('.rp') && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
  showChar(); renderSpellsTab(); renderGoldTab();
}

function selectChar(id) {
  G.selCh = id;
  if (tokById(id)) G.selTok = id;
  showChar(); rpTab('char'); renderSpellsTab(); renderGoldTab(); refreshList(); renderAll();
}

function selectMonster(id) {
  G.selTok = id;
  const m = tokById(id);
  if (m && m.boss) showBoss(m);
  refreshList(); renderAll();
}


/* ==========================================================================
   5. CARTE : OUTILS, SOURIS, GLISSER-DÉPOSER, POPUP DE JETON
   ========================================================================== */

function setTool(t) {
  G.tool = t;
  document.querySelectorAll('.tbtn[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
}

function setPTool(m) {
  G.pTool = m;
  qs('pt-mv').classList.toggle('on', m === 'mv');
  qs('pt-atk').classList.toggle('on', m === 'atk');
  updPtHint();
}

/** Texte d'aide des actions joueur, selon l'arme. */
function updPtHint() {
  const w = G.myChar && G.myChar.weapon;
  const range = w ? w.range : 1;
  const base = G.pTool === 'atk' ? 'Cliquez sur un monstre pour l\'attaquer. ' : 'Glissez votre jeton pour vous déplacer. ';
  qs('pthint').textContent = base + (range > 1 ? `🔵 Distance : portée ${range} cases.` : '🔴 Corps-à-corps : portée 1 case.');
}

function updBgButtons() {
  document.querySelectorAll('.bgb[data-bg]').forEach((b) => b.classList.toggle('on', b.dataset.bg === G.bg));
  qs('fog-btn').classList.toggle('on', G.fog);
  qs('dark-btn').classList.toggle('on', G.dark);
  updSky();
}

/** Brouillard de guerre (MJ) : voir js/map.js. */
function toggleFog() {
  if (!G.isMJ) return;
  G.fog = !G.fog; G.dark = false;
  updBgButtons();
  notif(G.fog ? '🌫 Brouillard levé : les joueurs ne voient que leurs alentours.' : 'Brouillard dissipé : les joueurs voient toute la carte.');
  commit();
}

/** Obscurité (MJ) : sans torche ni vision dans le noir, un héros ne voit que les cases voisines. */
function toggleDark() {
  if (!G.isMJ) return;
  G.dark = !G.dark;
  if (G.dark) G.fog = true;
  updBgButtons();
  notif(G.dark ? '🌙 Il fait noir : les torches et la vision dans le noir comptent.' : '☀ La lumière revient.');
  commit();
}

/** Porte, coffre ou tente posé sur une case. */
const usable = (gx, gy) => G.tiles.find((t) => t.gx === gx && t.gy === gy && /^(door|chest|tent|trap)/.test(t.type) && (t.type !== 'trap' || G.isMJ || trapSeen(t)));

/** Retire un objet de décor : le sol voisin reprend sa place. */
function clearProp(d) {
  const type = groundOf(d, (x, y) => (G.tiles.find((t) => t.gx === x && t.gy === y) || {}).type), i = G.tiles.indexOf(d);
  G.tiles.splice(i, 1, ...(type ? [{ gx: d.gx, gy: d.gy, type }] : []));
}

/* ---- Coffre préparé par le MJ : `c` = { mimic } ou { gold, items }. Sans `c`, le butin est tiré au hasard. ---- */

let _cell = [0, 0];                                          // case ouverte dans la fenêtre
const cellTile = () => usable(_cell[0], _cell[1]);

function renderChest() {
  const d = cellTile(), c = d && d.c, mode = !c ? 'rand' : c.mimic ? 'mimic' : 'items';
  if (!d || !/^chest/.test(d.type)) return closeModal('modal-cell');
  const btn = (k, txt) => `<button class="btn-sm${mode === k ? ' on' : ''}" aria-pressed="${mode === k}" onclick="chestMode('${k}')">${txt}</button>`;
  document.querySelector('#modal-cell h3').textContent = '🎁 Contenu du coffre';
  qs('cell-box').innerHTML = `<div class="chest-modes">${btn('rand', '🎲 Au hasard')}${btn('items', '🎁 Objets choisis')}${btn('mimic', '🧰 Mimique')}</div>
    ${mode === 'rand' ? '<p class="hint">De l\'or et un objet de boutique, tirés au hasard.</p>' : mode === 'mimic' ? '<p class="hint">Le héros qui ouvre ce coffre réveille une mimique.</p>' : `
      <div class="give-row"><label for="chest-gold">Or</label><input class="inp sm" id="chest-gold" type="number" min="0" value="${c.gold}" onchange="chestEdit((c) => { c.gold = Math.max(0, Math.floor(+this.value) || 0); })"></div>
      ${c.items.map((n, i) => `<div class="inv-item"><span>${ico(itemIcon(n))} ${esc(n)}</span><button class="btn-sm danger" aria-label="Retirer" onclick="chestEdit((c) => c.items.splice(${i}, 1))">✕</button></div>`).join('')}
      <div class="give-row"><input class="inp sm chest-new" id="chest-new" list="chest-list" maxlength="60" placeholder="Objet de boutique, ou inventé" onkeydown="if (event.key === 'Enter') chestAdd()"><button class="btn-sm" onclick="chestAdd()">Ajouter</button></div>
      <datalist id="chest-list">${Object.values(SHOPS).slice(1).flatMap((s) => s.items).map((it) => `<option value="${esc(it.name)}">`).join('')}</datalist>`}
    <button class="btn-main" onclick="chestToggle()">${d.type === 'chest' ? 'Ouvrir le coffre' : 'Refermer le coffre'}</button>`;
}

function chestMode(k) {
  const d = cellTile();
  if (!d || !G.isMJ) return;
  if (k === 'rand') delete d.c; else d.c = k === 'mimic' ? { mimic: true } : { gold: 0, items: [], ...(d.c && d.c.items ? d.c : {}) };
  d.type = 'chest';                                          // le remplir le referme
  commit(); renderChest();
}

function chestEdit(fn) {
  const d = cellTile();
  if (!d || !d.c || !d.c.items || !G.isMJ) return renderChest();
  fn(d.c);
  d.type = 'chest';
  commit(); renderChest();
}

function chestAdd() {
  const name = qs('chest-new').value.trim();
  if (!name) return;
  chestEdit((c) => c.items.push(name));
  qs('chest-new').focus();
}

function chestToggle() {
  const d = cellTile();
  if (!d || !G.isMJ) return;
  d.type = d.type === 'chest' ? 'chestopen' : 'chest';
  log(`🎁 Le MJ ${d.type === 'chest' ? 'ferme' : 'ouvre'} un coffre.`, 'sy');
  closeModal('modal-cell'); commit();
}

/* ---- Tente ---- */

/** Plante une tente à côté du héros, sur une case vide. */
function plantTent(t) {
  const solid = solidCells();
  for (let r = 1; r <= 2; r++) for (let y = t.gridY - r; y <= t.gridY + r; y++) for (let x = t.gridX - r; x <= t.gridX + r; x++) {
    const i = G.tiles.findIndex((k) => k.gx === x && k.gy === y);
    if (!inWorld(x, y) || solid.has(y * WORLD.w + x) || G.tokens.some((k) => k.gridX === x && k.gridY === y) || (i >= 0 && !/^(floor|road|snow|sand|wood|grass)$/.test(G.tiles[i].type)) || sightBlocked(t, { gridX: x, gridY: y })) continue;
    G.tiles.splice(i < 0 ? G.tiles.length : i, 1, { gx: x, gy: y, type: 'tent' });
    return true;
  }
  return false;
}

/** Fenêtre de la tente : dormir ou replier. Le MJ agit pour le personnage affiché à droite. */
function openTent() {
  const ch = G.myChar || viewedChar();
  document.querySelector('#modal-cell h3').innerHTML = ico('tente') + ' Tente';
  qs('cell-box').innerHTML = `<p class="hint">Dormir rend les PV, la mana et les capacités, à vous et à un compagnon proche de la tente.</p>
    ${ch ? `<button class="btn-main" onclick="tentSleep()">🌙 Dormir (1 ration)</button>` : ''}<button class="btn-main" onclick="tentFold()">${ico('sac')} Replier la tente</button>`;
  openModal('modal-cell');
}

function tentSleep() {
  const d = cellTile(), ch = G.myChar || viewedChar(), t = ch && tokById(ch.id);
  if (!d || !t) return closeModal('modal-cell');
  if (inFight()) return notif('⚠ Pas pendant un combat.');
  if ((t.ds || [])[1] >= 3) return notif('☠ Ce personnage est mort.');
  const food = (ch.inventory || []).indexOf('Rations (1 jour)');
  if (food < 0) return notif('⚠ Il faut une ration pour camper.');
  const pal = Object.values(G.chars).find((c) => c !== ch && tokById(c.id) && tokDist(tokById(c.id), { gridX: d.gx, gridY: d.gy }) <= 2 && !((tokById(c.id).ds || [])[1] >= 3));
  ch.inventory.splice(food, 1);
  [ch, pal].filter(Boolean).forEach(restChar);
  log(`🌙 ${ch.name}${pal ? ` et ${pal.name} dorment` : ' dort'} sous la tente.`, 'hl');
  closeModal('modal-cell'); nightFall();
  persist(); showChar(); renderGoldTab();
}

function tentFold() {
  const d = cellTile(), ch = G.myChar || viewedChar();
  closeModal('modal-cell');
  if (!d) return;
  clearProp(d);
  if (ch) ch.inventory = [...(ch.inventory || []), 'Tente (2 pers.)'];
  log(`🏕 ${ch ? ch.name : 'Le MJ'} replie la tente.`, 'sy');
  persist(); renderGoldTab();
}

/** Ouvre ou ferme une porte. Un coffre donne son contenu au héros qui l'ouvre (`ch`) ; le MJ, lui, choisit ce qu'il contient. */
function useCell(gx, gy, who, ch) {
  const d = usable(gx, gy);
  if (!d || (ch && d.type === 'chestopen')) return;
  _cell = [gx, gy];
  if (d.type === 'tent') return openTent();
  if (d.type === 'trap') return openTrap();
  if (/^chest/.test(d.type) && !ch) { renderChest(); return openModal('modal-cell'); }
  const chest = /^chest/.test(d.type), closed = d.type === 'door' || d.type === 'chest';
  d.type = chest ? (closed ? 'chestopen' : 'chest') : closed ? 'dooropen' : 'door';
  log(`${chest ? '🎁' : '🚪'} ${who} ${closed ? 'ouvre' : 'ferme'} ${chest ? 'un coffre' : 'une porte'}.`, 'sy');
  const inside = d.c;
  if (chest) delete d.c;
  if (inside && inside.mimic) {
    clearProp(d);
    log(`👹 Le coffre était une mimique !`, 'atk'); notif('👹 Le coffre était une mimique !', 5000);
    return spawn(MONSTERS_PRESET.find((m) => m.name === 'Mimique'), [gx, gy]);
  }
  if (chest) return loot(ch, inside);
  commit();
}

/* ---- Déplacement en combat ---- */

/** Cases par tour : 6 (9 m), moins pour les petits peuples, plus pour les Moines et Barbares aguerris. */
function moveSpeed(ch) {
  if (!ch) return 6;
  const base = /^(Nain|Halfelin|Gnome)/.test(ch.race) ? 5 : ch.race === 'Elfe des Bois' ? 7 : 6;
  const horse = ch.mount && (ch.inventory || []).includes('Cheval de selle') ? 4 : 0;
  return Math.max(1, base + horse + ((ch.cls === 'Moine' && ch.level >= 2) || (ch.cls === 'Barbare' && ch.level >= 5) ? 2 : 0) - (overloaded(ch) ? 2 : 0));
}
/** Objets que le héros peut porter : le meilleur sac de l'inventaire compte. */
const carryMax = (ch) => Math.max(CARRY.base, ...(ch.inventory || []).map((n) => CARRY[n] || 0));
const overloaded = (ch) => (ch.inventory || []).length > carryMax(ch);
const moveLeft = (t) => Math.max(0, moveSpeed(G.chars[t.id]) - (+G.hasActed['mv_' + t.id] || 0));

/** Vrai combat : un monstre est dans l'ordre des tours. Sans monstre, ce sont les tours d'exploration. */
function inFight() { return G.initOrd.some((p) => p.isMon); }

/**
 * Tour par tour hors combat (droit « tpt », coché par défaut) : quand aucun tour n'est en cours,
 * les héros jouent chacun leur tour, dans l'ordre de leur initiative, et avancent de leur vitesse.
 * Seul l'appareil du MJ le lance ; les monstres qui arrivent rejoignent l'ordre (joinFight).
 */
function ensureTurns() {
  if (!G.isMJ || !G.inGame || G.initOrd.length || !ruleOn('tpt')) return;
  const list = G.tokens.filter((t) => t.type === 'player' && !t.guard && t.hp > 0).map(rollInit);
  if (!list.length) return;
  list.sort((a, b) => b.roll - a.roll);
  G.initOrd = list; G.turnIdx = 0; G.hasActed = { round: 1 };
  log(`⏳ Tour par tour : ${list.map((p) => p.name).join(', ')}. Chacun avance de sa vitesse, puis « Fin de tour ».`, 'sy');
  updTurn(); commit();
}

/** Tours d'exploration : un monstre qui voit un héros à 8 cases ou moins entre en jeu, et le combat commence. Appareil du MJ. */
const FOE_SIGHT = 8;
function wakeFoes() {
  if (!G.isMJ || !G.inGame || !G.initOrd.length || !ruleOn('tpt')) return;
  const heroes = G.tokens.filter((t) => t.type === 'player' && t.hp > 0);
  const foes = G.tokens.filter((m) => m.type === 'monster' && m.hp > 0 && !G.initOrd.some((p) => p.id === m.id) && !isUnseen(m)
    && heroes.some((h) => tokDist(m, h) <= FOE_SIGHT && !sightBlocked(m, h)));
  if (!foes.length) return;
  const first = !inFight();
  foes.forEach(joinFight);
  if (first && inFight()) log('⚔ Des ennemis vous ont vus : le combat commence !', 'atk');
  commit();
}
setInterval(() => { try { wakeFoes(); } catch (e) { console.warn('Tours :', e); } }, 1500);

/** Cases que le jeton peut atteindre ce tour : Map(index de case → distance). Murs, portes fermées et ennemis bloquent. */
function moveReach(t, max = moveLeft(t), through = false) {      // `through` : compte les portes fermées et les créatures comme des passages
  const W = WORLD.w, walls = solidCells(), from = t.gridY * W + t.gridX, reach = new Map([[from, 0]]), queue = [from];
  if (through) G.tiles.forEach((d) => { if (d.type === 'door') walls.delete(d.gy * W + d.gx); });
  else G.tokens.forEach((k) => { if (k.hp > 0 && k.type === (t.type === 'monster' ? 'player' : 'monster') && !fogHides(k)) walls.add(k.gridY * W + k.gridX); });      // on ne traverse pas un adversaire
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q], d = reach.get(i) + 1, x = i % W, y = (i - x) / W;
    if (d > max) break;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const j = (y + dy) * W + x + dx, corner = dx && dy && walls.has(y * W + x + dx) && walls.has((y + dy) * W + x);      // pas de passage entre deux murs qui se touchent
      if (inWorld(x + dx, y + dy) && !corner && !reach.has(j) && !walls.has(j)) { reach.set(j, d); queue.push(j); }
    }
  }
  return reach;
}

/** Bouton « Sprint » : l'action du tour sert à se déplacer une deuxième fois. */
function dash() {
  const t = G.myChar && tokById(G.myChar.id);
  if (!t || currentTurnId() !== t.id || G.hasActed[t.id]) return notif('⚠ Action déjà utilisée.');
  G.hasActed[t.id] = 9;
  G.hasActed['mv_' + t.id] = (+G.hasActed['mv_' + t.id] || 0) - moveSpeed(G.myChar);
  log(`💨 ${t.name} sprinte.`, 'sy');
  updTurn(); commit();
}

function setBg(b) {
  if (!G.isMJ) return;
  G.bg = b;
  updBgButtons();
  commit();
}

/* ---- Cartes enregistrées (MJ) : décor, tuiles et monstres. Les héros restent en place. ---- */

const savedMaps = () => (accountDB().sessions[G.ses] || {}).maps || [];

function renderMaps() {
  qs('map-list').innerHTML = savedMaps().map((m) => `<div class="map-row"><button class="bgb${m.id === G.mapId ? ' on' : ''}" onclick="openMap(${jsArg(m.id)})">🗺 ${esc(m.name)}</button>
    <button class="btn-sm danger" aria-label="Supprimer ${esc(m.name)}" onclick="deleteMap(${jsArg(m.id)})">✕</button></div>`).join('') || '<div class="empty">Aucune carte</div>';
}

/** Recopie la carte affichée dans sa sauvegarde, si elle en a une. */
function storeMap() {
  const m = savedMaps().find((x) => x.id === G.mapId);
  if (m) Object.assign(m, { bg: G.bg, fog: G.fog, dark: G.dark, tiles: packTiles(G.tiles), mons: JSON.parse(JSON.stringify(G.tokens.filter((t) => t.type === 'npc' || (t.type === 'monster' && t.hp > 0)))) });
  return !!m;
}

async function saveMap() {
  const s = accountDB().sessions[G.ses], cur = savedMaps().find((m) => m.id === G.mapId);
  const name = s && G.isMJ ? ((await askText('Nom de la carte ?', cur ? cur.name : 'Carte ' + (savedMaps().length + 1))) || '').trim().slice(0, 40) : '';
  const now = accountDB().sessions[G.ses];                  // la base a pu être relue pendant la question
  if (!name || !now) return;
  let m = savedMaps().find((x) => x.name === name);          // même nom = mise à jour
  if (!m) { m = { id: floorOf(G.mapId) && !cur ? G.mapId : 'k' + Date.now(), name }; now.maps = [...savedMaps(), m]; }
  rememberName(m.id);
  G.mapId = m.id;
  storeMap(); commit(); renderMaps();
  notif(`💾 Carte « ${name} » enregistrée.`);
}

/** Change de carte : l'actuelle est d'abord mise à jour dans sa sauvegarde. */
async function openMap(id) {
  const m = savedMaps().find((x) => x.id === id);
  if (!m || !G.isMJ || id === G.mapId) return;
  if (!storeMap() && (G.tiles.length || G.tokens.some((t) => t.type !== 'player')) && !(await askYes('La carte actuelle n\'est pas enregistrée et sera perdue. Continuer ?'))) return;
  remember(true);
  G.mapId = id; G.bg = m.bg || 'dungeon'; G.selTok = null;
  if ('fog' in m) { G.fog = !!m.fog; G.dark = !!m.dark; }
  G.tiles = unpackTiles(JSON.parse(JSON.stringify(m.tiles || [])));
  G.tokens = [...G.tokens.filter((t) => t.type === 'player'), ...JSON.parse(JSON.stringify(m.mons || []))];
  G.initOrd = []; G.turnIdx = -1; G.hasActed = {};
  settleHeroes(!!floorOf(id));
  updTurn(); updBgButtons(); renderMaps();
  log(`🗺 Le groupe arrive : ${m.name}`, 'sy');
  commit(); fitMap();
}

async function deleteMap(id) {
  const m = savedMaps().find((x) => x.id === id);
  if (!m || !G.isMJ || !(await askYes(`Supprimer la carte « ${m.name} » de la liste ? La carte affichée ne change pas.`))) return;
  const s = accountDB().sessions[G.ses];                    // la base a pu être relue pendant la question
  if (!s) return;
  s.maps = savedMaps().filter((x) => x.id !== id);
  if (G.mapId === id && !floorOf(id)) G.mapId = '';
  commit(); renderMaps();
}

function toggleGrid() {
  G.grid = !G.grid;
  qs('grid-btn').classList.toggle('on', G.grid);
  renderAll();
}

async function clearMap() {
  if (!(await askYes('Effacer toute la carte ?'))) return;
  remember();
  G.tiles = [];
  commit();
}

async function clearMonsterTokens() {
  if (!(await askYes('Supprimer tous les jetons de monstres ?'))) return;
  remember(); rememberGone((t) => t.type === 'monster');
  removeTokens((t) => t.type === 'monster');
  commit();
}

/** Recadre la carte et ferme ce qui la recouvre. */
function mapFocus() {
  closeAllPopups();
  showPane('map');
  fitMap();
}

function toggleLog() {
  const closed = document.querySelector('.logpanel').classList.toggle('closed');
  qs('log-btn').setAttribute('aria-expanded', !closed);
}

/** Petit écran : affiche la carte, ou l'un des deux panneaux par-dessus. */
function showPane(name) {
  qs('vtt').dataset.pane = name;
  document.querySelectorAll('#mob-bar button').forEach((b) => b.classList.toggle('on', b.dataset.pane === name));
}

/* ---- Pointeur (souris, stylet, doigts) ----
   Glisser un jeton le déplace ; glisser le vide déplace la carte ; molette ou
   pincement = zoom ; clic droit ou appui long = menu du jeton. */

let _lastCell = '';
let _dragMoved = false;
let _pan = null;                  // dernier point connu pendant le déplacement de la carte
let _pinch = 0;                   // écart entre les deux doigts
let _pressTimer = null;           // appui long
let _tap = null;                  // porte ou coffre touché : utilisé au relâcher, si la carte n'a pas bougé
const _pointers = new Map();

function canvasPoint(e) {
  const r = qs('mc').getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

function cellAt(e) {
  const p = canvasPoint(e), cs = cellSize();
  return { gx: Math.floor((p.x - G.cam.x) / cs), gy: Math.floor((p.y - G.cam.y) / cs) };
}

const inWorld = (gx, gy) => gx >= 0 && gy >= 0 && gx < WORLD.w && gy < WORLD.h;

function onPointerDown(e) {
  closeTpop();
  qs('mc').setPointerCapture(e.pointerId);
  _pointers.set(e.pointerId, canvasPoint(e));
  clearTimeout(_pressTimer);
  if (_pointers.size === 2) {                           // deuxième doigt : on abandonne l'action en cours
    _tap = null; onMapUp();
    const [a, b] = [..._pointers.values()];
    _pinch = Math.hypot(a.x - b.x, a.y - b.y);
    return;
  }
  if (e.button === 1) { e.preventDefault(); _pan = canvasPoint(e); return; }
  if (e.button !== 0) return;
  if (e.pointerType === 'touch') _pressTimer = setTimeout(() => { if (!_dragMoved && !G.painting) { _tap = null; onMapUp(); onMapContext(e); } }, 550);
  onMapDown(e);
  if (_tap) _tap.from = canvasPoint(e);
  if (!G.dragging && !G.painting) _pan = canvasPoint(e);
}

function onPointerMove(e) {
  if (!_pointers.has(e.pointerId)) return;
  const p = canvasPoint(e), old = _pointers.get(e.pointerId);
  if (Math.hypot(p.x - old.x, p.y - old.y) > 6 && _pressTimer) { clearTimeout(_pressTimer); _pressTimer = null; }
  if (_pointers.size === 2) {
    const other = [..._pointers].find(([id]) => id !== e.pointerId)[1], d = Math.hypot(p.x - other.x, p.y - other.y);
    panBy((p.x - old.x) / 2, (p.y - old.y) / 2);
    if (_pinch) setZoom(G.zoom * (d / _pinch), (p.x + other.x) / 2, (p.y + other.y) / 2);
    _pinch = d;
    _pointers.set(e.pointerId, p);
    return;
  }
  if (_tap && _tap.from && Math.hypot(p.x - _tap.from.x, p.y - _tap.from.y) > 8) _tap = null;
  if (_pan) { panBy(p.x - _pan.x, p.y - _pan.y); _pan = p; _pointers.set(e.pointerId, p); return; }
  onMapMove(e);
}

function onPointerUp(e) {
  clearTimeout(_pressTimer); _pressTimer = null;
  _pointers.delete(e.pointerId);
  _pan = null; _pinch = 0;
  onMapUp();
}

function onWheel(e) {
  e.preventDefault();
  const p = canvasPoint(e);
  setZoom(G.zoom * Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * 0.0016), p.x, p.y);
}

/** Jeton présent sur une case (les vivants d'abord). */
function tokenAt(gx, gy) {
  const here = G.tokens.filter((t) => t.gridX === gx && t.gridY === gy && !fogHides(t));
  return here.find((t) => t.hp > 0) || here[0] || null;
}

/** Objets que le MJ peut tourner d'un quart de tour, et dernier sens choisi pour chacun. */
const canTurn = (type) => !!PROPS[type] || /^(door|rock)/.test(type);
const _turn = {};

function turnTile(t) {
  t.r = ((t.r || 0) + 1) & 3;
  _turn[t.type] = t.r;
  if (!t.r) delete t.r;
}

function paintAt(gx, gy) {
  if (!inWorld(gx, gy)) return;
  const first = !_lastCell;                                  // premier contact : pas un glissé
  const key = gx + ',' + gy + ',' + G.tool;
  if (key === _lastCell) return;
  _lastCell = key;
  if (G.tool === 'erase') {
    G.tiles = G.tiles.filter((t) => !(t.gx === gx && t.gy === gy));
    rememberGone((t) => t.gridX === gx && t.gridY === gy);
    removeTokens((t) => t.gridX === gx && t.gridY === gy);
  } else {
    const t = G.tiles.find((k) => k.gx === gx && k.gy === gy);
    if (t && canTurn(t.type) && (G.tool === 'turn' || (first && t.type === G.tool))) turnTile(t);
    else if (G.tool !== 'turn' && !(t && t.type === G.tool)) {
      const r = canTurn(G.tool) && _turn[G.tool], tile = { gx, gy, type: G.tool, ...(r ? { r } : {}) };      // même sens que le précédent
      if (t) G.tiles[G.tiles.indexOf(t)] = tile; else G.tiles.push(tile);
    }
  }
  renderAll();
}

function onMapDown(e) {
  const { gx, gy } = cellAt(e);
  const t = tokenAt(gx, gy);
  _dragMoved = false; _tap = null;
  if (G.cast) return castAt(t, gx, gy);
  if (G.mjPow) return mjPower({ gridX: gx, gridY: gy }, t);
  if (G.mjAtk) return mjStrike(t);

  if (G.isMJ) {
    if (G.tool === 'sel') {
      G.selTok = t ? t.id : null;
      if (t) {
        const own = G.myChar && t.id === G.myChar.id && G.initOrd.length;      // le héros du MJ suit les mêmes règles que les autres
        if (own && currentTurnId() !== t.id) notif('⚠ Ce n\'est pas le tour de votre héros.');
        else if (own && !moveLeft(t)) notif('⚠ Déplacement épuisé pour ce tour.');
        else { if (own) G.reach = G.walk = moveReach(t); G.dragging = true; G.dragT = t; }
        if (t.boss) showBoss(t);
        if (t.type === 'npc') _tap = { run: () => npcEdit(t.id) };
        if (G.chars[t.id]) { G.selCh = t.id; showChar(); rpTab('char'); renderSpellsTab(); renderGoldTab(); }
      } else if (usable(gx, gy)) _tap = { run: () => useCell(gx, gy, 'Le MJ') };
      else if (stairsAt(gx, gy)) _tap = { run: () => useStairs(gx, gy) };
      refreshList(); renderAll();
    } else {
      G.painting = true; _lastCell = '';
      remember();
      paintAt(gx, gy);
    }
    return;
  }

  // joueur
  const me = G.myChar && tokById(G.myChar.id);
  if (!t && me && me.hp > 0 && usable(gx, gy)) {
    const near = tokDist(me, { gridX: gx, gridY: gy }) <= 1;
    _tap = { run: () => (near ? useCell(gx, gy, me.name, G.myChar) : notif('Approchez-vous d\'abord.')) };
    return;
  }
  if (!t && me && me.hp > 0 && stairsAt(gx, gy) && tokDist(me, { gridX: gx, gridY: gy }) <= 1) { _tap = { run: () => useStairs(gx, gy, me.name) }; return; }
  if (t && t.type === 'npc') { _tap = { run: () => talkTo(t.id) }; return; }
  if (G.pTool === 'mv') {
    if (t && me && t.id === me.id) {
      const stuck = condWith(me, 'lock') || condWith(me, 'root');
      if (stuck && !inFight()) {                      // hors combat, on peut se libérer en réessayant
        shakeOff(me); commit();
        return notif(hasCond(me, stuck.key) ? `⚠ ${stuck.name} : raté, réessayez.` : '✨ Vous êtes libre !');
      }
      if (stuck) return notif(`⚠ ${stuck.name} : impossible de bouger.`);
      if (me.hp <= 0) return notif('⚠ Vous êtes à terre : il faut vous soigner.');
      if (G.initOrd.length) {
        if (currentTurnId() !== me.id) return notif('⚠ Pas votre tour !');
        if (!moveLeft(me)) return notif('⚠ Déplacement épuisé pour ce tour.');
        G.reach = moveReach(me);
      }
      G.walk = G.reach || (solidCells().has(me.gridY * WORLD.w + me.gridX) ? null : moveReach(me, Infinity));      // hors combat : tout ce qui est accessible à pied
      G.dragging = true; G.dragT = t;
    }
    else if (t && t.type === 'monster') { if (t.boss) showBoss(t); else tryPlayerAttack(t); }
  } else {
    if (t && t.type === 'monster') tryPlayerAttack(t);
    else if (me && t && t.id === me.id) { G.atkMode = !G.atkMode; G.atkSrc = G.atkMode ? me.id : null; renderAll(); }
  }
}

function onMapMove(e) {
  const { gx, gy } = cellAt(e);
  if (G.painting) return paintAt(gx, gy);
  if (!G.dragging || !G.dragT) return;
  const t = G.dragT;
  if (gx === t.gridX && gy === t.gridY) return;
  if (!inWorld(gx, gy)) return;
  if ((!G.isMJ || G.walk) && (G.walk ? !G.walk.has(gy * WORLD.w + gx) : solidCells().has(gy * WORLD.w + gx))) return;
  if (G.tokens.some((k) => k !== t && k.guard !== t.id && k.gridX === gx && k.gridY === gy)) return;
  const trap = !G.isMJ && trapOnWay(t.gridX, t.gridY, gx, gy);
  t.gridX = trap ? trap.gx : gx; t.gridY = trap ? trap.gy : gy; _dragMoved = true;
  if (trap) { onMapUp(); return springTrap(t, trap); }
  renderAll();
}

/** Termine la peinture ou le déplacement en cours. */
function onMapUp() {
  if (_tap) { const { run } = _tap; _tap = null; run(); }
  if (G.painting) {
    G.painting = false; _lastCell = '';
    commit();
  }
  if (G.dragging) {
    const t = G.dragT;
    if (t && G.reach && _dragMoved) {
      G.hasActed['mv_' + t.id] = (+G.hasActed['mv_' + t.id] || 0) + (G.reach.get(t.gridY * WORLD.w + t.gridX) || 0);
      updTurn();
    }
    G.dragging = false; G.dragT = null; G.reach = G.walk = null;
    if (t && _dragMoved) { callGuards(t); if (!G.isMJ) spotTraps(t); log(`${t.name} se déplace.`, 'mv'); commit(); }
  }
}

function onMapContext(e) {
  e.preventDefault();
  const { gx, gy } = cellAt(e);
  const t = tokenAt(gx, gy);
  if (!t) return closeTpop();
  G.selTok = t.id;
  if (t.type === 'player' && G.chars[t.id]) { G.selCh = t.id; showChar(); rpTab('char'); renderSpellsTab(); renderGoldTab(); }
  refreshList(); renderAll();
  openTpop(t.id, e.clientX, e.clientY);
}

/* ---- Popup de jeton ---- */

let _popId = null, _popX = 0, _popY = 0;

function closeTpop() { qs('tpop').classList.remove('on'); _popId = null; }

function openTpop(id, x, y) {
  if (x != null) { _popX = x; _popY = y; }
  const t = tokById(id);
  if (!t) return closeTpop();
  _popId = id;
  const edit = G.isMJ || t.owner === G.currentUser;
  let html = `<div class="tp-head">${avHTML(t.avatar, t.isImg)} <b>${esc(t.name)}${t.boss ? ' ★' : ''}</b><span>${t.hp}/${t.maxHP} PV</span></div>`;
  if (G.isMJ) {
    html += '<div class="tp-lbl">Cibler</div><div class="tp-targets">' + G.tokens.filter((k) => k.id !== id).map((k) =>
      `<button onclick="openTpop(${jsArg(k.id)})">${avHTML(k.avatar, k.isImg)} ${esc(k.name)} — ${k.hp}/${k.maxHP}PV</button>`).join('') + '</div>';
  }
  if (edit) {
    html += `<div class="tp-row"><input class="inp sm" id="tp-amt" type="number" value="5" min="0">
      ${may('heal') ? '<button class="btn-sm" onclick="tpopApply(1)">💚 Soin</button>' : ''}<button class="btn-sm danger" onclick="tpopApply(-1)">🩸 Dmg</button></div>`;
    if (may('cond')) html += '<div class="tp-lbl">États</div><div class="tp-cond">' + CONDITIONS.map((c) =>
      `<button class="${(t.cond || []).includes(c.key) ? 'on' : ''}" title="${c.name} : ${esc(c.txt)}" aria-label="${c.name}" onclick="toggleCond('${c.key}')">${c.key}</button>`).join('') + '</div>';
    html += '<div class="tp-btns">';
    if (t.type === 'npc') html += '<button onclick="const id = _popId; closeTpop(); npcEdit(id)">📝 Modifier le PNJ</button>';
    if (t.boss) html += `<button onclick="showBoss(tokById(_popId))">★ Fiche Boss</button>`;
    if (G.isMJ && t.type === 'monster') html += '<button onclick="mjAttack(_popId); closeTpop()">⚔ Attaque MJ</button>';
    if (G.isMJ && bossPower(t)) html += `<button onclick="mjAim(_popId); closeTpop()" ${t.spent ? 'disabled title="En recharge"' : ''}>✨ ${esc(bossPower(t).name)}</button>`;
    html += `<button onclick="tpopWound()">🎯 Marquer blessé</button>`;
    if (G.isMJ) html += `<button onclick="tpopLight()">🔥 ${t.light ? 'Éteindre' : 'Torche'}</button>`;
    if (G.isMJ || t.guard) html += `<button class="danger" onclick="tpopDelete()">${t.guard ? '👋 Renvoyer' : '🗑 Suppr.'}</button>`;
    html += '</div>';
  } else if (t.boss) {
    html += '<div class="tp-btns"><button onclick="showBoss(tokById(_popId))">★ Fiche Boss</button></div>';
  }
  const el = qs('tpop');
  el.innerHTML = html;
  el.classList.add('on');
  const w = el.offsetWidth, h = el.offsetHeight;
  el.style.left = Math.max(4, Math.min(_popX + 6, window.innerWidth - w - 4)) + 'px';
  el.style.top = Math.max(4, Math.min(_popY + 6, window.innerHeight - h - 4)) + 'px';
}

/** Trois échecs aux jets de mort : seul le MJ peut relever ce héros. */
const isDead = (t) => !!t && t.hp <= 0 && Array.isArray(t.ds) && t.ds[1] >= 3;
/** En combat, un joueur se soigne avec une potion, un sort ou une capacité, pas d'un clic. */
const freeHeal = () => G.isMJ || (allowed('heal') && (!inFight() || void notif('⚠ En combat, utilisez une potion ou un sort de soin.')));

/** Soin (delta > 0) ou dégâts : met à jour le jeton et sa fiche. `label` remplace le début de la ligne du journal. */
function applyHp(t, delta, label) {
  const was = t.hp, ch = G.chars[t.id];
  if (delta > 0 && isDead(t) && !G.isMJ) return notif(`☠ ${t.name} est mort : seul le MJ peut le relever.`);
  t.hp = Math.max(0, Math.min(t.maxHP, t.hp + delta));
  if (delta < 0) dropCond(t, '🌙');                                          // une blessure réveille
  if (t.hp > 0 || was > 0) delete t.ds;                                      // relevé, ou à terre pour la première fois : les jets de mort repartent de zéro
  const tough = was > 0 && !t.hp && ch && /Orc$/.test(ch.race) && !ch.tough;  // Acharnement des Orcs : une fois par repos long
  if (tough) { t.hp = 1; ch.tough = true; }
  if (ch) ch.hp = t.hp;
  if (G.myChar && G.myChar.id === t.id) G.myChar.hp = t.hp;
  log(`${label || (delta >= 0 ? '💚' : '🩸')} ${t.name}: ${t.hp}/${t.maxHP} PV`, delta >= 0 ? 'hl' : 'atk');
  if (tough) log(`💪 ${t.name} refuse de tomber !`, 'hl');
  if (was > 0 && t.hp <= 0) defeat(t);
}

/* ---- États (voir CONDITIONS dans data.js) ---- */

/** Premier état du jeton qui a l'effet `fx` (lock, root, weak, open…). */
const condWith = (t, fx) => CONDITIONS.find((c) => c[fx] && ((t && t.cond) || []).includes(c.key));
const hasCond = (t, key) => ((t && t.cond) || []).includes(key);
const addCond = (t, key) => { if (!hasCond(t, key)) t.cond = [...(t.cond || []), key]; };
const dropCond = (t, key) => { if (hasCond(t, key)) t.cond = t.cond.filter((k) => k !== key); };

/** La race du héros résiste-t-elle à ce danger (feu, poison, charme, magie) ? D'après sa description dans data.js. */
const resists = (t, kind) => { const ch = G.chars[t.id], r = ch && RACES[ch.race]; return !!(kind && r && new RegExp(`(Résistance|Avantage contre) ${kind}`).test(r.desc)); };

/** Jet de sauvegarde : d20 + caractéristique. Les monstres n'ont que leur DEX, le reste vient de leur bonus d'attaque. */
function rollSave(t, stat, dc, kind) {
  const ch = G.chars[t.id];
  const mod = ch ? statModifier(ch.stats[stat]) : stat === 'dex' ? statModifier(t.dex) : Math.floor((t.atk - 2) / 2);
  return rollAttack(resists(t, kind) ? 1 : 0) + mod >= dc;
}
const COND_KIND = { '☠': 'poison', '💫': 'charme', '🌙': 'charme', '🔥': 'feu' };

/** Jet de mort d'un héros à terre, quand son tour arrive : 3 succès le stabilisent, 3 échecs le tuent. */
function deathSave(t) {
  const [ok, ko] = Array.isArray(t.ds) ? t.ds : [0, 0];
  if (ok >= 3 || ko >= 3) return;
  const d = rollDie(20);
  if (d === 20) return applyHp(t, 1, '💚 Jet de mort : 20 !');
  t.ds = d >= 10 ? [ok + 1, ko] : [ok, ko + (d === 1 ? 2 : 1)];
  log(`💀 ${t.name} — jet de mort : ${d} (${t.ds[0]} succès, ${t.ds[1]} échec${t.ds[1] > 1 ? 's' : ''})`, 'atk');
  if (t.ds[0] >= 3) log(`💚 ${t.name} est stabilisé.`, 'hl');
  if (t.ds[1] >= 3) log(`☠ ${t.name} est mort.`, 'atk');
}

/** Début du tour : le feu brûle. Renvoie false si le combattant en meurt. */
function startTurn(t) {
  if (t.spent && rollDie(6) > 4) t.spent = false;                            // le pouvoir du boss est rechargé
  if (hasCond(t, '🔥')) applyHp(t, -Math.ceil(rollDie(6) / (resists(t, 'feu') ? 2 : 1)), '🔥 Le feu brûle');
  return t.hp > 0;
}

/** Fin du tour : chaque mauvais état peut cesser. */
function shakeOff(t) {
  if (!t || t.hp <= 0) return;
  CONDITIONS.filter((c) => c.save && hasCond(t, c.key) && rollSave(t, c.save, 12, COND_KIND[c.key])).forEach((c) => {
    dropCond(t, c.key);
    log(`✨ ${t.name} n'est plus dans l'état « ${c.name} »`, 'hl', isUnseen(t));
  });
}

function tpopApply(sign) {
  const t = tokById(_popId);
  const n = Math.max(0, parseInt(qs('tp-amt').value, 10) || 0);
  if (!t || (sign > 0 && !freeHeal())) return;
  applyHp(t, sign * n);
  commit(); showChar(); openTpop(t.id);
}

/** Donne ou retire une torche allumée au jeton ouvert (MJ). */
function tpopLight() {
  const t = tokById(_popId);
  if (!t || !G.isMJ) return;
  t.light = !t.light;
  commit(); openTpop(t.id);
}

/** Ajoute ou retire un état (empoisonné, gelé…) sur le jeton ouvert. */
function toggleCond(key) {
  const t = tokById(_popId), c = CONDITIONS.find((x) => x.key === key);
  if (!t || !c || !allowed('cond')) return;
  const had = (t.cond || []).includes(key);
  t.cond = had ? t.cond.filter((k) => k !== key) : [...(t.cond || []), key];
  log(`${key} ${t.name} : ${had ? 'fin de l\'état' : 'état'} « ${c.name} »`, 'sy');
  commit(); openTpop(t.id);
}

function tpopWound() {
  G.woundTarget = G.woundTarget === _popId ? null : _popId;
  renderAll(); closeTpop();
}

function tpopDelete() {
  const id = _popId;
  removeTokens((t) => t.id === id || t.guard === id);
  closeTpop(); commit();
}

/** Fiche détaillée d'un boss (ou d'un monstre). */
function showBoss(t) {
  if (!t) return;
  qs('boss-card').innerHTML = `<button class="boss-x" aria-label="Fermer" onclick="closeBoss()">✕</button>
    <div class="boss-av">${avHTML(t.avatar, t.isImg)}</div>
    <h3>${esc(t.name)}</h3><div class="boss-sub">${t.boss ? '★ Boss' : 'Monstre'} · CR ${esc(t.cr)}</div>
    <div class="hpbar big"><i style="width:${pct(t.hp, t.maxHP)}%;background:${hpColor(t.hp, t.maxHP)}"></i></div>
    <div class="boss-hp">${t.hp}/${t.maxHP} PV</div>
    <div class="boss-stats">
      <div><b>${t.ac}</b><small>CA</small></div><div><b>+${t.atk}</b><small>ATK</small></div>
      <div><b>${t.dmgNd}d${t.dmgDd}</b><small>DÉG</small></div><div><b>${t.attackRange}</b><small>Portée</small></div>
      <div><b>${t.dex}</b><small>DEX</small></div><div><b>${esc(t.cr)}</b><small>CR</small></div></div>
    <p>${esc(t.bossDesc || 'Un ennemi redoutable vous fait face. Préparez-vous au combat !')}</p>`;
  qs('boss-pop').classList.add('on');
}

function closeBoss() { qs('boss-pop').classList.remove('on'); }

/** Branche une seule fois tous les événements de l'écran de jeu. */
function bindVTT() {
  const c = qs('mc');
  c.addEventListener('pointerdown', onPointerDown);
  c.addEventListener('pointermove', onPointerMove);
  c.addEventListener('pointerup', onPointerUp);
  c.addEventListener('pointercancel', (e) => { _tap = null; onPointerUp(e); });      // geste interrompu : rien ne s'ouvre
  c.addEventListener('wheel', onWheel, { passive: false });
  c.addEventListener('contextmenu', onMapContext);
  new ResizeObserver(() => { if (qs('vtt').classList.contains('on')) resizeCanvas(); }).observe(qs('maparea'));
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#tpop') && !e.target.closest('#mc')) closeTpop(); });
  qs('boss-pop').addEventListener('pointerdown', (e) => { if (e.target === qs('boss-pop')) closeBoss(); });
  qs('cm-file').addEventListener('change', (e) => readImageFile(e.target.files[0], 96, (url) => {
    _cmImg = url; qs('cm-prev').innerHTML = `<img src="${url}" alt="">`; notif('Image chargée !');
  }));
  qs('ai-input').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); aiSend(); } });
}


/* ==========================================================================
   6. MONSTRES, BOSS, CRÉATURES PERSONNALISÉES
   ========================================================================== */

let _spawnTab = 'mon';
let _cmImg = null;

function buildSpawnList() { spawnTab(_spawnTab); }

function spawnTab(tab) {
  _spawnTab = tab;
  const boss = tab === 'boss';
  qs('stab-mon').classList.toggle('on', !boss);
  qs('stab-boss').classList.toggle('on', boss);
  qs('stab-boss').classList.toggle('boss', boss);
  qs('spawn-list').innerHTML = MONSTERS_PRESET.map((m, i) => [m, i]).filter(([m]) => !!m.boss === boss).map(([m, i]) =>
    `<button class="spawn-btn${boss ? ' boss' : ''}" onclick="spawnMon(${i})"><span>${ico('', m.avatar)} ${esc(m.name)}</span><small>CR${esc(m.cr)}${m.boss ? ' ★' : ''}</small></button>`).join('');
}

function spawnMon(i) { spawn(MONSTERS_PRESET[i]); }

/** Case libre au centre de ce que le MJ regarde. */
function viewCell() {
  const mid = (v, cam, max) => Math.max(0, Math.min(max - 1, Math.floor((v / 2 - cam) / cellSize())));
  return freeCell(mid(_view.w, G.cam.x, WORLD.w), mid(_view.h, G.cam.y, WORLD.h));
}

/** Invoque une créature : nom numéroté, case `at`, sinon case libre au centre de ce que le MJ regarde. */
function spawn(m, at) {
  const tok = addMonster(m, at || viewCell());
  log(`${tok.name} apparaît !${m.boss ? ` ★ BOSS (${m.hp} PV CA${m.ac})` : ''}`, 'sy', isUnseen(tok));
  joinFight(tok);
  commit();
}

/** Pose le jeton d'une créature, sans l'annoncer. */
function addMonster(m, [x, y]) {
  let name = m.name;
  for (let n = 2; G.tokens.some((t) => t.name === name); n++) name = `${m.name} ${n}`;
  const tok = {
    id: 'm' + Date.now() + Math.random(), name, avatar: m.avatar, isImg: !!m.isImg,
    color: m.boss ? '#5a0000' : '#8b0000', maxHP: m.hp, hp: m.hp, ac: m.ac, type: 'monster',
    gridX: x, gridY: y, dmgNd: m.diceCount, dmgDd: m.diceFaces, dex: m.dex, attackRange: m.range,
    atk: m.attackBonus, cr: m.cr, boss: !!m.boss, bossDesc: m.bossDesc || ''
  };
  G.tokens.push(tok);
  return tok;
}

/** Grille d'images de la fenêtre « Créer une Créature ». */
function buildCmPick() {
  const list = [...new Set([...MONSTERS_PRESET.map((m) => m.avatar), '🐻', '🦁', '🦅', '😈', '🧙', 'corbeau', 'chat', 'chevalier'])];
  qs('cm-pick').innerHTML = list.map((a) => `<button class="av-opt${a === qs('cm-emoji').value ? ' on' : ''}" title="${esc(emojiIcon(a) || a)}" onclick="cmPick(${jsArg(a)})">${ico('', a)}</button>`).join('');
}

function cmPick(a) {
  _cmImg = null;
  qs('cm-emoji').value = a;
  qs('cm-prev').innerHTML = ico('', a);
  buildCmPick();
}

function cmType() {
  qs('cm-boss-wrap').style.display = qs('cm-type').value === 'boss' ? '' : 'none';
}

function createCustomMonster() {
  const num = (id, def, min, max) => { let v = parseInt(qs(id).value, 10); if (isNaN(v)) v = def; return Math.max(min, Math.min(max, v)); };
  const boss = qs('cm-type').value === 'boss';
  spawn({
    name: qs('cm-name').value.trim() || 'Monstre',
    avatar: _cmImg || qs('cm-emoji').value || '👹', isImg: !!_cmImg,
    hp: num('cm-hp', 30, 1, 99999), ac: num('cm-ac', 13, 1, 99),
    diceCount: num('cm-nd', 1, 1, 10), diceFaces: num('cm-dd', 6, 2, 100),
    range: num('cm-range', 1, 1, 12), attackBonus: num('cm-atk', 4, -10, 50),
    dex: num('cm-dex', 10, 1, 30), cr: qs('cm-cr').value || '1',
    boss, bossDesc: boss ? qs('cm-boss-desc').value : ''
  });
  closeModal('modal-cmon');
  cmPick('👹'); qs('cm-name').value = '';
}


/* ==========================================================================
   7. COMBAT : ATTAQUES, INITIATIVE, TOURS
   ========================================================================== */

/** Somme de `n` dés à `faces` faces (renvoie aussi le détail). */
function rollDice(n, faces) {
  const parts = [];
  for (let i = 0; i < n; i++) parts.push(rollDie(faces));
  return { parts, sum: parts.reduce((a, b) => a + b, 0) };
}

const currentTurnId = () => (G.initOrd.length && G.turnIdx >= 0 && G.initOrd[G.turnIdx] ? G.initOrd[G.turnIdx].id : null);

/** Tentative d'attaque d'un joueur sur un monstre : vérifie tour, action, portée, puis lance. */
function tryPlayerAttack(target) {
  const src = G.myChar && tokById(G.myChar.id);
  if (!src || src.hp <= 0 || target.hp <= 0) return;
  const inCombat = G.initOrd.length > 0;

  if (inCombat && currentTurnId() !== src.id) return notif('⚠ Pas votre tour !');
  const stuck = condWith(src, 'lock');
  if (stuck) return notif(`⚠ ${stuck.name} : impossible d'agir.`);
  if (inCombat && hasPlayed(src.id)) return notif('⚠ Vous avez déjà attaqué ce tour !');   // anomalie n°2 : seulement en initiative

  const range = (G.myChar.weapon && G.myChar.weapon.range) || 1;
  const dist = tokDist(src, target);
  if (dist > range) return notif(`⚠ ${target.name} hors de portée (dist=${dist}, portée=${range})`);
  if (sightBlocked(src, target)) return notif(`⚠ Un obstacle cache ${target.name}.`);

  doAtk(src, target);
  if (inCombat) { G.hasActed[src.id] = (+G.hasActed[src.id] || 0) + 1; updTurn(); }
  commit();
}

/** Les combattants ont deux attaques par tour dès le niveau 5. */
const maxAttacks = (ch) => (ch && ch.level >= 5 && /^(Guerrier|Paladin|Rôdeur|Barbare|Moine)$/.test(ch.cls) ? 2 : 1);
const hasPlayed = (id) => (+G.hasActed[id] || 0) >= maxAttacks(G.chars[id]);

/** Avantage (1), désavantage (-1) ou jet normal (0), selon les états des deux jetons. */
const attackMode = (src, tgt) => (condWith(tgt, 'open') || hasCond(src, '🌫') ? 1 : 0) - (condWith(src, 'weak') || hasCond(tgt, '🌫') ? 1 : 0);
const rollAttack = (mode) => (mode ? Math[mode > 0 ? 'max' : 'min'](rollDie(20), rollDie(20)) : rollDie(20));
const tokAC = (t) => t.ac + (hasCond(t, '🛡') ? 2 : 0);

/** Attaque d'un joueur avec son arme. */
function doAtk(src, tgt) {
  const ch = G.chars[src.id];
  if (!ch) return;
  const w = ch.weapon, mod = statModifier(ch.stats[w.stat]) + (w.bonus || 0);
  // Attaque sournoise : avec l'avantage, ou si un allié est au contact de la cible
  const sneak = ch.cls === 'Roublard' && (attackMode(src, tgt) > 0 || G.tokens.some((k) => k.type === 'player' && k !== src && k.hp > 0 && tokDist(k, tgt) <= 1));
  strike(src, tgt, {
    name: w.name, hit: mod + (ch.profBonus || 2), dice: w.damage.dice, faces: w.damage.faces, dmg: mod + (hasCond(src, '💪') ? 3 : 0) + (hasCond(src, '💢') ? 2 : 0),
    venom: !!ch.venom, extra: sneak ? Math.ceil(ch.level / 2) : 0, luck: /^Halfelin/.test(ch.race)
  });
  // Le garde du corps frappe la même cible, une fois par tour
  if (!G.hasActed[src.id]) guardsOf(src.id).forEach((g) => {
    if (tgt.hp > 0 && !condWith(g, 'lock') && tokDist(g, tgt) <= g.attackRange && !sightBlocked(g, tgt)) strike(g, tgt, { name: g.pet ? 'morsure' : 'lance', hit: g.atk, dice: g.dmgNd, faces: g.dmgDd, dmg: g.pet ? PET.dmg : GUARD.dmg, quiet: true });
  });
}

/** Jet d'attaque complet : d20 + bonus contre la CA, puis dégâts appliqués à la cible. `quiet` : pas de dés à l'écran. */
function strike(src, tgt, a) {
  const show = a.quiet ? () => {} : showDice;
  const mode = attackMode(src, tgt), ac = tokAC(tgt), how = mode > 0 ? ' (avantage)' : mode < 0 ? ' (désavantage)' : '';
  let d20 = rollAttack(mode);
  if (d20 === 1 && a.luck) d20 = rollDie(20);                // Chanceux : le 1 est relancé
  const total = d20 + a.hit;
  dropCond(src, '🌫');                                       // attaquer fait réapparaître

  if (d20 === 1) {
    log(`💥 Fumble ! ${src.name} rate`, 'atk');
    return show('Fumble!', [d20], `${a.name} — échec critique`, 'fum', 20);
  }
  if (d20 < 20 && total < ac) {
    log(`${src.name} [${a.name}] manque ${tgt.name} (${total} vs CA${ac})${how}`, 'atk');
    return show(total, [d20], `Raté : ${total} vs CA${ac}${how}`, '', 20);
  }
  const k = d20 === 20 ? 2 : 1, r = rollDice(a.dice * k, a.faces), extra = rollDice((a.extra || 0) * k, 6);
  const dmg = Math.max(1, Math.floor((r.sum + extra.sum + a.dmg) / (hasCond(tgt, '💢') ? 2 : 1)));
  show(dmg, [...r.parts, ...extra.parts], `${k > 1 ? 'Critique ! ' : ''}${a.name} : ${r.parts.length}d${a.faces}${extra.parts.length ? `+${extra.parts.length}d6` : ''}${formatModifier(a.dmg)}${how}`, k > 1 ? 'crit' : '', [...r.parts.map(() => a.faces), ...extra.parts.map(() => 6)]);
  applyHp(tgt, -dmg, `${k > 1 ? '⚡ CRITIQUE ! ' : ''}${src.name} [${a.name}]${extra.parts.length ? ' attaque sournoise' : ''} → ${dmg} dégâts →`);
  if (a.venom) {                                             // arme enduite de poison : une seule touche
    G.chars[src.id].venom = false;
    if (tgt.hp > 0) applyHp(tgt, -rollDie(4), '☠ Le poison agit →');
    if (tgt.hp > 0 && !rollSave(tgt, 'con', 10, 'poison')) addCond(tgt, '☠');
  }
}

/** Partage l'expérience d'un monstre vaincu entre les héros présents sur la carte. */
function awardXp(m) {
  const heroes = G.tokens.map((t) => G.chars[t.id]).filter(Boolean);
  const xp = Object.prototype.hasOwnProperty.call(XP_BY_CR, m.cr) ? XP_BY_CR[m.cr] : 0;
  if (!xp || !heroes.length || m.xpDone) return;
  m.xpDone = true;
  const part = Math.max(1, Math.floor(xp / heroes.length));
  log(`✨ +${part} XP${heroes.length > 1 ? ' pour chaque héros' : ` pour ${heroes[0].name}`}`, 'gld');
  heroes.forEach((ch) => giveXp(ch, part));
  syncCharsToAccounts();
}

/** Cible tombée à 0 PV : annonce, puis expérience et retrait du jeton s'il s'agit d'un monstre. */
function defeat(tgt) {
  log(`💀 ${tgt.name} ${tgt.type === 'monster' ? 'est vaincu' : 'tombe à terre'} !`, 'atk');
  if (tgt.type !== 'monster' && !tgt.guard) return;
  if (!tgt.guard) { awardXp(tgt); npcKill(tgt); }
  setTimeout(() => {
    const t = tokById(tgt.id);
    if (!G.inGame || !t || t.hp > 0) return;                              // soigné entre-temps
    removeTokens((k) => k === t);
    commit();
  }, 1000);
}

/** « Attaque MJ » : le MJ touche ensuite la cible du monstre sur la carte. */
function mjAttack(id) {
  const m = tokById(id), stuck = condWith(m, 'lock');
  if (!m || m.type !== 'monster' || m.hp <= 0) return;
  if (stuck) return notif(`⚠ ${m.name} — ${stuck.name} : impossible d'agir.`);
  G.mjAtk = id;
  showPane('map');
  notif(`⚔ ${m.name} : touchez sa cible sur la carte (Échap pour annuler).`, 5000);
}

function mjStrike(tgt) {
  const m = tokById(G.mjAtk);
  G.mjAtk = null;
  if (!m || !tgt || tgt === m || tgt.hp <= 0) return notif('Attaque annulée.');
  if (tokDist(m, tgt) > m.attackRange) return notif(`⚠ ${tgt.name} est hors de portée (${m.attackRange}). Rapprochez ${m.name}.`);
  if (sightBlocked(m, tgt)) return notif(`⚠ Un obstacle cache ${tgt.name}.`);
  strike(m, tgt, { name: 'attaque', hit: m.atk, dice: m.dmgNd, faces: m.dmgDd, dmg: statModifier(m.dex) });
  persist(); showChar();
}

/* ---- Pouvoirs de boss (BOSS_POWERS dans data.js) ---- */

const bossPower = (t) => { const k = t.boss && Object.keys(BOSS_POWERS).find((n) => String(t.name).startsWith(n)); return k ? BOSS_POWERS[k] : null; };

/** Le MJ choisit ensuite la case visée. */
function mjAim(id) {
  const m = tokById(id), p = m && bossPower(m), stuck = condWith(m, 'lock');
  if (!p || m.hp <= 0 || m.spent) return;
  if (stuck) return notif(`⚠ ${m.name} — ${stuck.name} : impossible d'agir.`);
  G.mjPow = id; G.mjAtk = null;
  showPane('map'); renderAll();
  notif(`✨ ${p.name} : touchez ${p.area ? 'le centre de la zone' : 'une cible'} sur la carte (Échap pour annuler).`, 5000);
}

function mjPower(cell, tgt) {
  const m = tokById(G.mjPow), p = m && bossPower(m);
  if (p && tokDist(m, cell) > p.range) return notif(`⚠ Trop loin : portée ${p.range} cases.`);
  if (p && sightBlocked(m, cell)) return notif('⚠ Un obstacle est sur le chemin.');
  G.mjPow = null; renderAll();
  const walls = sightWalls(), targets = !p ? [] : p.area ? G.tokens.filter((t) => t.type === 'player' && t.hp > 0 && tokDist(t, cell) <= p.area && !sightBlocked(cell, t, walls)) : tgt && tgt !== m && tgt.hp > 0 ? [tgt] : [];
  if (!targets.length) return notif('Pouvoir annulé : aucune cible à cet endroit.');
  burst(cell, p);
  const total = p.dice ? castDamage(p.dice, p.name) : 0, tag = `✨ ${m.name} [${p.name}]`;
  targets.forEach((t) => {
    const saved = rollSave(t, p.save, p.dc, resists(t, p.kind) ? p.kind : 'magie'), dmg = Math.floor(total / (saved ? 2 : 1) / (p.kind === 'feu' && resists(t, 'feu') ? 2 : 1));
    if (total) applyHp(t, -dmg, `${tag} → ${dmg} dégâts${saved ? ' (résiste)' : ''} →`);
    if (!p.hex || t.hp <= 0) return;
    if (!saved) addCond(t, p.hex);
    log(`${tag} → ${t.name} ${saved ? 'résiste' : `: « ${CONDITIONS.find((c) => c.key === p.hex).name} »`}`, 'atk');
  });
  if (G.initOrd.length) m.spent = true;
  persist(); showChar();
}

/** Place d'un combattant dans l'ordre du tour : d20 + mod DEX. */
function rollInit(t) {
  const ch = G.chars[t.id];
  const dex = t.type === 'monster' ? t.dex : (ch ? ch.stats.dex : 10);
  return { id: t.id, name: t.name, roll: rollDie(20) + statModifier(dex), isMon: t.type === 'monster' };
}

/** Un jeton arrive pendant un combat : il prend place dans l'ordre du tour. */
function joinFight(t) {
  if (!G.initOrd.length || G.initOrd.some((p) => p.id === t.id)) return;
  if (t.type === 'monster' && !inFight() && isUnseen(t)) return;      // tours d'exploration : un monstre caché n'entre en jeu qu'une fois vu
  const p = rollInit(t), at = G.initOrd.findIndex((k) => k.roll < p.roll), i = at < 0 ? G.initOrd.length : at;
  G.initOrd = [...G.initOrd.slice(0, i), p, ...G.initOrd.slice(i)];
  if (i <= G.turnIdx) G.turnIdx++;
  log(`⚡ ${t.name} rejoint le combat (${p.roll})`, 'sy', isUnseen(t));
  updTurn();
}

/** Initiative de chaque jeton vivant, tri décroissant. */
function rollInitiative() {
  const near = G.tokens.some((t) => t.type === 'monster' && t.hp > 0 && !isUnseen(t));      // dans le brouillard, seuls les monstres que les héros voient se battent
  const list = G.tokens.filter((t) => (t.hp > 0 || (t.type === 'player' && !isDead(t))) && !t.guard && t.type !== 'npc' && !(near && t.type === 'monster' && isUnseen(t))).map(rollInit);      // un garde agit avec son héros
  const up = (p) => tokById(p.id).hp > 0;
  if (!list.some(up)) return notif('Aucun combattant sur la carte.');
  list.sort((a, b) => b.roll - a.roll || (a.isMon ? 1 : 0) - (b.isMon ? 1 : 0));
  G.initOrd = list; G.turnIdx = list.findIndex(up); G.hasActed = {};
  log('⚡ Initiative !', 'sy');
  list.forEach((p) => log(`${p.name}: ${p.roll}${p.isMon ? ' 👹' : ''}`, 'sy', isUnseen(tokById(p.id))));
  updTurn(); commit();
}

/** Passe au combattant suivant en sautant les morts et les absents. */
function advanceTurn() {
  if (!G.initOrd.length) return;
  shakeOff(tokById(currentTurnId()));
  if (G.fog) G.tokens.filter((t) => t.type === 'monster' && t.hp > 0 && !isUnseen(t)).forEach(joinFight);      // monstres découverts pendant le combat
  const n = G.initOrd.length;
  let round = +G.hasActed.round || 1;
  for (let i = 0; i < n; i++) {
    G.turnIdx = (G.turnIdx + 1) % n;
    if (!G.turnIdx) round++;
    const t = tokById(currentTurnId());
    if (t && t.hp <= 0 && t.type === 'player') deathSave(t);
    if (t && t.hp > 0 && startTurn(t)) break;
  }
  G.hasActed = { round };
  updTurn(); persist();
}

function nextTurn() {
  if (!G.initOrd.length) return notif('Lancez d\'abord l\'initiative.');
  advanceTurn();
}

/** Termine le combat : attaques illimitées, états effacés sauf le poison. */
function endCombat() {
  if (!G.initOrd.length) return notif('Aucun combat en cours.');
  const fight = inFight();
  if (!fight && ruleOn('tpt')) return notif('Pour un déplacement libre hors combat, décochez « Tour par tour » dans Droits des joueurs.');
  G.initOrd = []; G.turnIdx = -1; G.hasActed = {};
  if (fight) G.tokens.forEach((t) => { if (t.cond) t.cond = t.cond.filter((c) => c === '☠'); });
  log(fight ? '🕊 Fin du combat.' : '🕊 Fin du tour par tour : déplacement libre.', 'sy');
  updTurn(); commit();
  if (fight) ensureTurns();                                  // après un combat, on reprend chacun son tour
}

function endTurn() {
  const id = currentTurnId();
  const t = id && tokById(id);
  if (!t) return;
  if (!G.isMJ && !(G.myChar && G.myChar.id === id)) return;
  log(`${t.name} termine son tour.`, 'sy', isUnseen(t));
  advanceTurn();
}

function turnBarAttack() {
  if (G.isMJ) return mjAttack(currentTurnId());
  setPTool('atk');
  const me = G.myChar && tokById(G.myChar.id);
  if (me) { G.atkMode = true; G.atkSrc = me.id; renderAll(); }
  notif('Cliquez sur un monstre à portée.');
}

/** Barre de tour, statut joueur et bandeau « Tour: … ». */
function updTurn() {
  const id = currentTurnId();
  const t = id && tokById(id);
  const bar = qs('turn-bar');
  autoFoe();
  const alive = t ? G.initOrd.map((p) => tokById(p.id)).filter((k) => k && k.hp > 0 && !fogHides(k)) : [];
  qs('init-strip').innerHTML = alive.map((k) => `<span class="is${k.id === id ? ' on' : ''}${k.type === 'monster' ? ' mon' : ''}" title="${esc(k.name)}">${avHTML(k.avatar, k.isImg)}</span>`).join('');
  if (!t) {
    bar.style.display = 'none'; qs('turndisp').textContent = ''; qs('turn-status').textContent = '';
    if (G.isMJ && G.inGame && ruleOn('tpt')) setTimeout(ensureTurns, 0);      // un héros est arrivé : les tours commencent
    return;
  }
  const mine = !!(G.myChar && G.myChar.id === id);
  const acted = hasPlayed(id), stuck = condWith(t, 'lock'), foe = G.isMJ && t.type === 'monster';
  const name = fogHides(t) ? 'un ennemi caché' : t.name;
  bar.style.display = '';
  qs('tb-name').textContent = '⚡ Tour: ' + name;
  qs('tb-txt').textContent = stuck && (mine || foe) ? `${stuck.name} : ne peut pas agir.` : mine ? `${acted ? 'Action utilisée.' : 'Votre tour !'} Déplacement : ${moveLeft(t)} case${moveLeft(t) > 1 ? 's' : ''}.` : '';
  qs('tb-dash').style.display = mine && !stuck && !G.hasActed[id] ? '' : 'none';
  qs('tb-atk').style.display = !stuck && ((mine && !acted) || foe) ? '' : 'none';
  qs('tb-end').style.display = mine || G.isMJ ? '' : 'none';
  qs('tb-auto').style.display = foe && !_auto ? '' : 'none';
  qs('turndisp').textContent = `⚡ Tour: ${name} · manche ${+G.hasActed.round || 1}`;
  qs('turn-status').textContent = mine ? '⚡ Votre tour !' : 'Tour : ' + name;
}

function healAll() {
  Object.values(G.chars).forEach((c) => { c.hp = c.maxHP; const t = tokById(c.id); if (t) { t.hp = t.maxHP; delete t.ds; } });
  log('💚 Tous les joueurs sont soignés.', 'hl');
  persist(); showChar();
}

/** Nuit complète d'un héros : PV, mana et emplacements de sorts au maximum, états effacés. Son garde du corps a fini sa journée. */
function restChar(c) {
  c.hp = c.maxHP; c.mp = c.maxMP; c.usedSlots = [0, 0, 0]; c.tough = false; c.used = {};
  const t = tokById(c.id);
  if (t) { t.hp = t.maxHP; t.cond = []; delete t.ds; }
  guardsOf(c.id).forEach((g) => log(`👋 ${g.name} a fini sa journée et s'en va.`, 'sy'));
  G.tokens = G.tokens.filter((k) => k.guard !== c.id);
}

/** Repos long de tout le groupe. */
function longRest() {
  Object.values(G.chars).filter((c) => !isDead(tokById(c.id))).forEach(restChar);
  log('🏕 Repos long : le groupe a récupéré.', 'hl');
  notif('🏕 Le groupe a récupéré.');
  persist(); showChar();
}

/** Repos court : un dé de vie (+ CON) tous les deux niveaux, capacités « repos court », magie des Occultistes. */
function shortRest() {
  if (inFight()) return notif('⚠ Pas de repos pendant un combat.');
  Object.values(G.chars).forEach((c) => {
    const n = Math.ceil(c.level / 2), t = tokById(c.id);
    if (isDead(t)) return;
    c.hp = Math.min(c.maxHP, c.hp + Math.max(n, rollDice(n, (CLASSES[c.cls] || { hitDie: 8 }).hitDie).sum + n * statModifier(c.stats.con)));
    if (t) { t.hp = c.hp; delete t.ds; }
    ABILITIES.forEach((a) => { if (a.per === 'court' && c.used) delete c.used[a.name]; });
    if (c.cls === 'Occultiste') { c.mp = c.maxMP; c.usedSlots = [0, 0, 0]; }
  });
  log('☕ Repos court : le groupe reprend son souffle.', 'hl');
  notif('☕ Le groupe reprend son souffle.');
  persist(); showChar();
}

/** Monte un personnage d'un niveau : moyenne du dé de vie + CON, mana et maîtrise. */
function gainLevel(ch) {
  const cls = CLASSES[ch.cls] || { hitDie: 8 };
  const hp = Math.max(1, cls.hitDie / 2 + 1 + statModifier(ch.stats.con)) + (ch.race === 'Nain des Collines' ? 1 : 0), t = tokById(ch.id);
  ch.level++;
  ch.maxHP += hp;
  if (ch.hp > 0) ch.hp += hp;                                                // à terre, on le reste
  if (t) { t.maxHP = ch.maxHP; t.hp = ch.hp; }
  if (ch.maxMP > 0) { ch.maxMP += 2; ch.mp += 2; }
  ch.profBonus = 2 + Math.floor((ch.level - 1) / 4);
  log(`⬆ ${ch.name} passe au niveau ${ch.level} (+${hp} PV max)`, 'hl');
  notif(`⬆ ${ch.name} : niveau ${ch.level} !`);
}

/** Ajoute de l'expérience. Un niveau au plus à la fois : le surplus s'arrête juste avant le suivant. */
function giveXp(ch, n) {
  ch.xp = (ch.xp || 0) + n;
  if (ch.level >= 20 || ch.xp < XP_LEVELS[ch.level]) return;
  gainLevel(ch);
  if (ch.level < 20) ch.xp = Math.min(ch.xp, XP_LEVELS[ch.level] - 1);
}

/** Bouton « Niveau +1 » (MJ, ou joueurs s'il l'autorise). */
function levelUp(id) {
  const ch = G.chars[id];
  if (!canEdit(ch) || !allowed('level')) return;
  if (ch.level >= 20) return notif('Niveau maximum atteint.');
  gainLevel(ch);
  ch.xp = Math.max(ch.xp || 0, XP_LEVELS[ch.level - 1]);
  persist(); showChar();
}

/** Bouton « XP » (MJ, ou joueurs s'il l'autorise) : récompense libre, pour une quête par exemple. */
async function rewardXp(id) {
  const n = canEdit(G.chars[id]) && allowed('xp') ? parseInt(await askText(`Expérience pour ${G.chars[id].name} ?`, '100'), 10) : 0;
  const ch = G.chars[id];                                    // relu : la partie a pu être mise à jour pendant la question
  if (!(n > 0) || !ch) return;
  log(`✨ ${ch.name} gagne ${n} XP`, 'gld');
  giveXp(ch, n);
  persist(); showChar();
}

/** Donne un butin au hasard (MJ, ou joueurs s'il l'autorise) : de l'or et un objet de boutique de 100 po au plus. */
function giveLoot(id) {
  if (canEdit(G.chars[id]) && allowed('loot')) loot(G.chars[id]);
}

/** `inside` : contenu choisi par le MJ. Sinon, butin au hasard. */
function loot(ch, inside) {
  if (inside) {
    const got = [inside.gold && `${inside.gold} po`, ...inside.items].filter(Boolean).join(', ');
    ch.gold += inside.gold;
    ch.inventory = [...(ch.inventory || []), ...inside.items];
    log(got ? `🎁 ${ch.name} trouve : ${got}` : '🎁 Le coffre est vide.', 'gld');
    notif(got ? `🎁 ${ch.name} : ${got}` : 'Le coffre est vide.');
    persist(); showChar(); return renderGoldTab();
  }
  const items = ['adv', 'armu', 'potion', 'magic'].flatMap((k) => SHOPS[k].items).filter((it) => !/po/.test(it.price) || parseInt(it.price, 10) <= 100);
  const it = items[rollDie(items.length) - 1].name, gold = rollDice(2, 10).sum * ch.level;
  ch.gold += gold;
  ch.inventory = [...(ch.inventory || []), it];
  log(`🎁 ${ch.name} trouve ${gold} po et : ${it}`, 'gld');
  notif(`🎁 ${ch.name} : ${gold} po et ${it}`);
  persist(); showChar(); renderGoldTab();
}

async function hurtAll() {
  const v = parseInt(await askText('Dégâts à tous ?', '5'), 10);
  if (!v || v < 0) return;
  G.tokens.forEach((t) => { if (t.hp > 0 && t.type !== 'npc') applyHp(t, -v); });
  persist(); showChar();
}


/* ==========================================================================
   8. FICHE DE PERSONNAGE, DÉS, SORTS, OR, BOUTIQUE
   ========================================================================== */

/* ---- Capacités de race et de classe (ABILITIES dans data.js) ---- */

const abilitiesOf = (ch) => ABILITIES.filter((a) => (a.cls ? a.cls === ch.cls : (ch.race === a.race || ch.race.startsWith(a.race + ' '))) && ch.level >= (a.lvl || 1));
const usesLeft = (ch, a) => Math.max(0, (a.uses || 1) - ((ch.used || {})[a.name] || 0));
const spend = (ch, a) => { ch.used = { ...ch.used, [a.name]: ((ch.used || {})[a.name] || 0) + 1 }; };

function useAbility(id, name) {
  const ch = G.chars[id], t = ch && tokById(id), a = ch && abilitiesOf(ch).find((x) => x.name === name), stuck = condWith(t, 'lock');
  if (!a || !canEdit(ch) || !usesLeft(ch, a)) return;
  if (!t || ch.hp <= 0) return notif('⚠ Ce personnage est à terre ou absent de la carte.');
  if (stuck) return notif(`⚠ ${stuck.name} : impossible d'agir.`);
  const fight = G.initOrd.length > 0;
  if (fight && currentTurnId() !== id) return notif('⚠ Pas votre tour !');
  if ((a.act || a.move) && !fight) return notif('Cette capacité sert pendant un combat.');
  if (a.pet && guardsOf(id).some((k) => k.pet)) return notif('Votre compagnon est déjà là.');
  if (a.act && !G.hasActed[id]) return notif('Agissez d\'abord : cette capacité vous rendra une action.');
  if (a.fx) {
    if (fight && G.hasActed[id]) return notif('⚠ Vous avez déjà agi ce tour !');
    const dice = (a.fx.tiers || [])[ch.level >= 11 ? 1 : ch.level >= 6 ? 0 : -1] || a.fx.dice;
    G.cast = { id, name, cost: 0, ability: name, fx: { ...a.fx, dice } };
    showPane('map'); renderAll();
    return notif(`✨ ${name} : touchez ${a.fx.area ? 'le centre de la zone' : 'une cible'} sur la carte (Échap pour annuler).`, 5000);
  }
  spend(ch, a);
  log(`✨ ${ch.name} : ${name}`, 'hl');
  if (a.heal) applyHp(t, castDamage(a.heal, name) + ch.level);
  if (a.cond) addCond(t, a.cond);
  if (a.pet) hireGuard(ch, t, true);
  if (a.act) G.hasActed[id] = Math.max(0, Math.min(+G.hasActed[id], maxAttacks(ch)) - a.act);
  if (a.move) G.hasActed['mv_' + id] = (+G.hasActed['mv_' + id] || 0) - moveSpeed(ch);
  if (a.mana) {
    ch.mp = Math.min(ch.maxMP, ch.mp + 3 + Math.ceil(ch.level / 2));
    const l = (ch.usedSlots || []).findIndex((n) => n > 0);
    if (l >= 0) ch.usedSlots[l]--;
  }
  updTurn(); persist(); showChar(); renderSpellsTab();
}

/** Personnage affiché dans les onglets de droite. */
const viewedChar = () => G.chars[G.selCh] || G.myChar || null;

/** Classe d'armure : protections portées, et défense naturelle de certaines classes et races (on garde la meilleure). */
function calcAC(ch) {
  const mod = (k) => statModifier(ch.stats[k]), eq = Object.values(ch.equip || {}).map((n) => gearOf(n)).filter(Boolean);
  const armor = eq.find((g) => g.slot === 'armor');
  const base = [armor ? armor.ac + (armor.dex ? mod('dex') : 0) : 10 + mod('dex')];
  if (!armor && ch.cls === 'Barbare') base.push(10 + mod('dex') + mod('con'));
  if (!armor && ch.cls === 'Moine') base.push(10 + mod('dex') + mod('sag'));
  if (ch.race === 'Tortle') base.push(17);
  if (ch.race === 'Lizardfolk') base.push(13 + mod('dex'));
  return Math.max(...base) + eq.reduce((s, g) => s + (g.plus || 0), 0);
}

/** Enregistre un changement de fiche (compte du propriétaire + session) et redessine. */
function persist() {
  Object.values(G.chars).forEach((c) => {
    const t = tokById(c.id);
    c.ac = calcAC(c);
    if (t) { t.ac = c.ac; t.attackRange = c.weapon.range; }
  });
  syncCharsToAccounts();
  commit();
}

function rpTab(id) {
  document.querySelectorAll('#rp-tabs .rtab').forEach((b) => b.classList.toggle('on', b.dataset.rp === id));
  document.querySelectorAll('.rp-panel').forEach((p) => p.classList.toggle('on', p.id === 'rp-' + id));
  if (id === 'ai') aiWelcome();
}

/** Onglet « Perso ». */
function showChar() {
  const ch = viewedChar(), el = qs('rp-char');
  if (!ch) { el.innerHTML = '<div class="empty">Aucun personnage sélectionné.</div>'; return; }
  const edit = canEdit(ch);
  const w = ch.weapon;
  const slots = ch.spellSlots ? [0, 1, 2].map((l) => {
    const total = ch.spellSlots[l], used = (ch.usedSlots || [0, 0, 0])[l] || 0;
    return `<div class="slot-row"><span>Niv.${l + 1}</span>${Array.from({ length: total }, (_, i) =>
      `<button class="slot${i < used ? ' used' : ''}" ${edit && may('slots') ? `onclick="toggleSlot(${jsArg(ch.id)},${l},${i})"` : 'disabled'}></button>`).join('')}</div>`;
  }).join('') : '';
  el.innerHTML = `
    <div class="cs-head"><div class="cs-av">${avHTML(ch.avatar, ch.isImg)}</div>
      <div><div class="cs-name">${esc(ch.name)}</div>
      <div class="cs-sub">${esc(ch.race)} ${esc(ch.cls)} · Niv.${ch.level} · ${esc(ch.align)}</div></div></div>
    <div class="cs-bar"><i style="width:${pct(ch.hp, ch.maxHP)}%;background:${hpColor(ch.hp, ch.maxHP)}"></i><span>${ch.hp}/${ch.maxHP} PV</span></div>
    ${ch.maxMP > 0 ? `<div class="cs-bar mp"><i style="width:${pct(ch.mp, ch.maxMP)}%"></i><span>${ch.mp}/${ch.maxMP} Mana</span></div>` : ''}
    <div class="cs-bar xp"><i style="width:${ch.level < 20 ? pct((ch.xp || 0) - XP_LEVELS[ch.level - 1], XP_LEVELS[ch.level] - XP_LEVELS[ch.level - 1]) : 100}%"></i><span>${ch.xp || 0}${ch.level < 20 ? ' / ' + XP_LEVELS[ch.level] : ''} XP</span></div>
    <div class="cs-line">Stats · CA <b>${ch.ac}</b> · Maîtrise <b>+${ch.profBonus}</b></div>
    <div class="cs-stats">${STAT_KEYS.map((k) => `<button class="sb" title="Lancer un jet de ${STAT_LABELS[k]}" onclick="rollStat(${jsArg(ch.id)},'${k}')"><small>${STAT_LABELS[k]}</small><b>${ch.stats[k]}</b><span>${formatModifier(statModifier(ch.stats[k]))}</span></button>`).join('')}</div>
    <div class="lp-h">Arme</div>
    <button class="cs-weapon" onclick="weaponRoll(${jsArg(ch.id)})"><span>${ico(w.name, w.icon)} ${esc(w.name)}</span><small>${describeDamage(w.damage)} · portée ${w.range}</small></button>
    ${edit ? `<div class="lp-h">Actions</div><div class="cs-actions">
      <button class="btn-sm" onclick="quickAttack(${jsArg(ch.id)})">⚔ Attaque rapide</button>
      ${may('heal') ? `<button class="btn-sm" onclick="freeHeal() && adjChar(${jsArg(ch.id)},5)">💚 Soin +5 PV</button>` : ''}
      ${G.isMJ ? `<button class="btn-sm danger" onclick="adjChar(${jsArg(ch.id)},-5)">🩸 Blesser -5 PV</button>` : ''}
      <button class="btn-sm" onclick="rollD20(${jsArg(ch.id)})">🎲 Jet D20</button>
      ${may('level') ? `<button class="btn-sm" onclick="levelUp(${jsArg(ch.id)})">⬆ Niveau +1</button>` : ''}
      ${may('xp') ? `<button class="btn-sm" onclick="rewardXp(${jsArg(ch.id)})">✨ XP</button>` : ''}
      ${may('loot') ? `<button class="btn-sm" onclick="giveLoot(${jsArg(ch.id)})">🎁 Butin</button>` : ''}</div>` : ''}
    ${abilitiesOf(ch).length ? `<div class="lp-h">Capacités</div>${abilitiesOf(ch).map((a) => `<div class="sp-item"><span>${ico(a.icon)} <span class="sp-txt">${esc(a.name)}<small>${esc(a.txt)} ${usesLeft(ch, a)}/${a.uses || 1} par repos ${a.per}</small></span></span>
      ${edit ? `<button class="btn-sm" ${usesLeft(ch, a) ? '' : 'disabled'} onclick="useAbility(${jsArg(ch.id)},${jsArg(a.name)})">Utiliser</button>` : ''}</div>`).join('')}` : ''}
    ${slots ? `<div class="lp-h">Emplacements de sorts</div>${slots}` : ''}
    ${questList(ch)}
    <div class="lp-h">Notes</div>
    <textarea class="inp" rows="4" ${edit ? '' : 'disabled'} onchange="saveCharNotes(${jsArg(ch.id)}, this.value)">${esc(ch.notes || '')}</textarea>
    <div class="cs-foot">${esc(ch.bg || '')}</div>`;
}

function saveCharNotes(id, val) {
  const ch = G.chars[id];
  if (!ch || !canEdit(ch)) return;
  ch.notes = val;
  persist();
}

function toggleSlot(id, l, idx) {
  const ch = G.chars[id];
  if (!canEdit(ch) || !allowed('slots')) return;
  ch.usedSlots = ch.usedSlots || [0, 0, 0];
  const used = ch.usedSlots[l];
  ch.usedSlots[l] = idx < used ? idx : idx + 1;
  persist(); showChar();
}

/** Soin ou dégâts directs sur la fiche (et le jeton correspondant). */
function adjChar(id, delta) {
  const ch = G.chars[id];
  if (!ch || !canEdit(ch)) return;
  const t = tokById(id);
  if (t) applyHp(t, delta);
  else { ch.hp = Math.max(0, Math.min(ch.maxHP, ch.hp + delta)); log(`${delta >= 0 ? '💚' : '🩸'} ${ch.name}: ${ch.hp}/${ch.maxHP} PV`, delta >= 0 ? 'hl' : 'atk'); }
  persist(); showChar();
}

/** Clic sur l'arme : simple jet de d20 + mod + maîtrise. */
function weaponRoll(id) {
  const ch = G.chars[id];
  if (!ch) return;
  const w = ch.weapon, mod = statModifier(ch.stats[w.stat]) + (w.bonus || 0), d = rollDie(20), total = d + mod + (ch.profBonus || 2);
  showDice(total, [d], `${w.name} : d20${formatModifier(mod)}+${ch.profBonus}`, d === 20 ? 'crit' : d === 1 ? 'fum' : '', 20);
  log(`🎲 ${ch.name} [${w.name}] D20=${d}${formatModifier(mod)}+${ch.profBonus}=${total}`, 'atk');
}

/** Attaque rapide : jet de dégâts seul. */
function quickAttack(id) {
  const ch = G.chars[id];
  if (!ch) return;
  const w = ch.weapon, mod = statModifier(ch.stats[w.stat]) + (w.bonus || 0);
  const r = rollDice(w.damage.dice, w.damage.faces), dmg = Math.max(1, r.sum + mod);
  showDice(dmg, r.parts, `${w.name} : ${describeDamage(w.damage)}${formatModifier(mod)}`, '', w.damage.faces);
  log(`⚔ ${ch.name}: ${dmg} dégâts (${describeDamage(w.damage)}${formatModifier(mod)})`, 'atk');
}

/** Clic sur une caractéristique : d20 + son modificateur. */
function rollStat(id, key) {
  const ch = G.chars[id];
  if (!ch) return;
  const mod = statModifier(ch.stats[key]), d = rollDie(20);
  showDice(d + mod, [d], `${STAT_LABELS[key]} : d20${formatModifier(mod)}`, d === 20 ? 'crit' : d === 1 ? 'fum' : '', 20);
  log(`🎲 ${ch.name} — ${STAT_LABELS[key]} : ${d}${formatModifier(mod)} = ${d + mod}`, 'sy');
  notif(`🎲 ${STAT_LABELS[key]} : ${d + mod}`);
}

function rollD20(id) {
  const ch = G.chars[id];
  if (!ch) return;
  const mod = statModifier(ch.stats.for), d = rollDie(20), total = d + mod + (ch.profBonus || 2);
  showDice(total, [d], `D20${formatModifier(mod)}+${ch.profBonus}${d === 20 ? ' — Critique !' : d === 1 ? ' — Fumble !' : ''}`, d === 20 ? 'crit' : d === 1 ? 'fum' : '', 20);
  log(`🎲 ${ch.name}: D20=${d}${formatModifier(mod)}+${ch.profBonus}=${total}`, 'sy');
}

/* ---- Dés ---- */

let _diceHist = [];

/** Fait rouler les dés dans l'onglet Dés, puis affiche le total. `faces` : un nombre, ou une valeur par dé. */
function showDice(total, parts, sub, cls, faces) {
  const el = qs('dice-total');
  el.className = 'dice-total';
  el.textContent = '…';
  qs('dice-pips').innerHTML = qs('dice-sub').textContent = '';
  const of = (i) => (Array.isArray(faces) ? faces[i] : faces);
  _diceHist.unshift({ label: String(sub || '').slice(0, 30), total });
  _diceHist = _diceHist.slice(0, 15);
  lancerDes(qs('dice-3d'), (parts || []).map((v, i) => ({ f: of(i) || 20, v })), () => {
    el.textContent = total;
    if (cls) el.classList.add(cls);
    qs('dice-pips').innerHTML = (faces === 2 ? [] : parts || []).map((p, i) => `<span class="dpip${p === of(i) ? ' max' : ''}${p === 1 ? ' min' : ''}">${p}</span>`).join('');
    qs('dice-sub').textContent = sub || '';
    qs('dice-hist').innerHTML = _diceHist.map((h) => `<div class="hist-item"><span>${esc(h.label)}</span><b>${esc(h.total)}</b></div>`).join('');
  });
}

/** Jet libre : le journal attend que le dé s'arrête, pour ne pas donner le résultat avant. */
function logRoll(msg) {
  const ses = G.ses;
  setTimeout(() => { if (G.inGame && G.ses === ses) log(msg, 'sy', G.isMJ); }, DES_MS);       // les jets libres du MJ restent secrets
}

function quickRoll(s) {
  const r = rollDie(s), ch = viewedChar();
  rpTab('dice');
  if (s === 2) {
    const side = r === 1 ? 'Pile' : 'Face';
    showDice(side, [r], 'Pile ou face', '', 2);
    return logRoll(`🪙 ${side} (${ch ? ch.name : '—'})`);
  }
  const crit = s >= 20 && r === s, fum = r === 1;
  showDice(r, [r], 'D' + s, crit ? 'crit' : fum ? 'fum' : '', s);
  logRoll(`🎲 D${s}: ${r}${r === s ? ' ⚡ Max !' : r === 1 ? ' 💀 Min !' : ''} (${ch ? ch.name : '—'})`);
}

let _cdMode = 'normal';

function cdFaces() {
  const v = qs('cd-faces').value;
  return v === 'free' ? Math.max(2, Math.min(9999, parseInt(qs('cd-free').value, 10) || 2)) : +v;
}

function cdFormula() {
  qs('cd-free-wrap').style.display = qs('cd-faces').value === 'free' ? '' : 'none';
  const n = Math.max(1, Math.min(20, parseInt(qs('cd-n').value, 10) || 1));
  const mod = parseInt(qs('cd-mod').value, 10) || 0;
  qs('cd-formula').textContent = `${n}D${cdFaces()}${mod ? ' ' + formatModifier(mod) : ''}${_cdMode === 'adv' ? ' ★ Avantage' : _cdMode === 'dis' ? ' ▼ Désavantage' : ''}`;
}

function cdMode(m) {
  _cdMode = m;
  document.querySelectorAll('.mode-row .zbtn').forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
  cdFormula();
}

function customRoll() {
  const n = Math.max(1, Math.min(20, parseInt(qs('cd-n').value, 10) || 1));
  const f = cdFaces(), mod = parseInt(qs('cd-mod').value, 10) || 0;
  let parts = rollDice(n, f).parts;
  if (_cdMode !== 'normal') {
    const b = rollDice(n, f).parts;
    parts = parts.map((p, i) => (_cdMode === 'adv' ? Math.max(p, b[i]) : Math.min(p, b[i])));
  }
  const total = parts.reduce((a, b) => a + b, 0) + mod;
  const label = qs('cd-formula').textContent;
  const crit = n === 1 && f === 20 && parts[0] === 20, fum = n === 1 && f === 20 && parts[0] === 1;   // naturel, sans le modificateur
  showDice(total, parts, label, crit ? 'crit' : fum ? 'fum' : '', f);
  const ch = viewedChar();
  logRoll(`🎲 ${label} = ${total} (${ch ? ch.name : '—'})`);
}

/* ---- Sorts ---- */

/** « 8d6+2 feu » → { n, faces, bonus }, ou null s'il n'y a pas de dés. */
function parseDice(text) {
  const m = /(\d+)\s*d\s*(\d+)\s*([+-]\s*\d+)?/i.exec(text || '');
  return m && { n: Math.max(1, Math.min(+m[1], 50)), faces: Math.max(2, Math.min(+m[2], 1000)), bonus: m[3] ? parseInt(m[3].replace(/\s/g, ''), 10) : 0 };
}

/** Lance les dés d'un texte de dégâts, les affiche et renvoie le total. */
function castDamage(text, label) {
  const d = parseDice(text);
  if (!d) return 0;
  const r = rollDice(d.n, d.faces), total = Math.max(0, r.sum + d.bonus);
  showDice(total, r.parts, `${label} : ${d.n}d${d.faces}${d.bonus ? formatModifier(d.bonus) : ''}`, '', d.faces);
  return total;
}

/** Effet d'un sort : créé par le MJ, sinon SPELL_FX, sinon 1 mana sans effet chiffré. */
function spellFx(name) {
  const c = G.customSpells.find((s) => s.name === name);
  if (c) {
    const m = /(\d+)\s*(m\b)?/i.exec(c.range || '');          // « 9 cases » ou « 18 m » (1 case = 1,5 m)
    return {
      cost: c.level, dice: parseDice(c.dmg) ? c.dmg : '', heal: /soin|pv/i.test(c.dmg || ''),
      range: /contact/i.test(c.range || '') ? 1 : m ? Math.max(1, Math.round(m[1] / (m[2] ? 1.5 : 1))) : 0,
      save: (/for|dex|con|int|sag|cha/i.exec(c.save || '') || [''])[0].toLowerCase()
    };
  }
  return Object.prototype.hasOwnProperty.call(SPELL_FX, name) ? SPELL_FX[name] : { cost: 1 };
}

function renderSpellsTab() {
  const ch = viewedChar(), el = qs('rp-spells');
  if (!ch) { el.innerHTML = '<div class="empty">Aucun personnage sélectionné.</div>'; return; }
  const names = Array.from(new Set([...(ch.spells || []), ...G.customSpells.map((s) => s.name)]));
  const edit = canEdit(ch);
  el.innerHTML = `<h4 class="lp-h">✨ Sorts — ${esc(ch.cls)}</h4>${ch.maxMP > 0 ? `<div class="cs-bar mp"><i style="width:${pct(ch.mp, ch.maxMP)}%"></i><span>${ch.mp}/${ch.maxMP} Mana</span></div>` : ''}` + (names.length ? names.map((n) => {
    const c = G.customSpells.find((s) => s.name === n), fx = spellFx(n);
    const state = CONDITIONS.find((x) => x.key === (fx.hex || fx.cond));
    const info = [fx.dice && `${fx.heal ? 'Soin ' : ''}${fx.dice}`, state && state.name, fx.area && 'zone', (fx.dice || fx.hex || fx.cure) && (fx.range === 1 ? 'contact' : `portée ${fx.range || SPELL_RANGE}`),
      ch.maxMP > 0 && (fx.cost ? `${fx.cost} mana` : 'gratuit')].filter(Boolean).join(' · ');
    return `<div class="sp-item"><span>${c ? ico('', c.icon) : ico(spellIcon(n))} <span class="sp-txt">${esc(n)}<small>${esc(info)}</small></span></span>
      ${edit ? `<button class="btn-sm" data-n="${esc(n)}" onclick="castSpell(this.dataset.n)">Lancer</button>` : ''}</div>`;
  }).join('') : '<div class="empty">Aucun sort disponible</div>');
}

/** Plus petit emplacement libre pour un sort (niveaux 1 à 3). -1 : aucun, null : ce personnage n'en utilise pas. */
function freeSlot(ch, cost) {
  if (!ch.spellSlots || !cost) return null;
  for (let l = Math.min(3, cost) - 1; l < 3; l++) if (((ch.usedSlots || [])[l] || 0) < (ch.spellSlots[l] || 0)) return l;
  return -1;
}

/** Bouton « Lancer » : vérifie tour et mana, puis applique l'effet ou demande une cible. `scroll` : objet consommé (pas de mana), `own` : son effet. */
function castSpell(name, scroll, own) {
  const ch = viewedChar();
  if (!ch || !canEdit(ch)) return;
  const fx = own || spellFx(name), cost = ch.maxMP > 0 && !scroll ? fx.cost : 0, t = tokById(ch.id), stuck = condWith(t, 'lock');
  if (ch.hp <= 0) return notif('⚠ Ce personnage est à terre.');
  if (stuck) return notif(`⚠ ${stuck.name} : impossible d'agir.`);
  if (ch.mp < cost) return notif(`⚠ Pas assez de mana (${ch.mp}/${cost}). Un repos long la restaure.`);
  if (freeSlot(ch, cost) === -1) return notif('⚠ Plus d\'emplacement de sort assez puissant. Un repos long les rend.');
  if (!G.isMJ && G.initOrd.length) {
    if (currentTurnId() !== ch.id) return notif('⚠ Pas votre tour !');
    if (G.hasActed[ch.id]) return notif('⚠ Vous avez déjà agi ce tour !');
  }
  if (fx.dice || fx.hex || fx.cure) {
    G.cast = { id: ch.id, name, cost, scroll, fx: own };
    showPane('map'); renderAll();
    return notif(`✨ ${name} : touchez ${fx.area ? 'le centre de la zone' : 'une cible'} sur la carte (Échap pour annuler).`, 5000);
  }
  if (fx.cond && t) addCond(t, fx.cond);
  log(`✨ ${ch.name} lance « ${name} » !`, 'atk');
  notif(`✨ ${name} !`);
  payCast(ch, cost);
}

/** Retire la mana et compte l'action du tour. */
function payCast(ch, cost) {
  const slot = freeSlot(ch, cost);
  if (slot >= 0 && slot !== null) { ch.usedSlots = ch.usedSlots || [0, 0, 0]; ch.usedSlots[slot]++; }
  ch.mp = Math.max(0, ch.mp - cost);
  if (G.initOrd.length) { G.hasActed[ch.id] = 9; updTurn(); }
  persist(); showChar(); renderSpellsTab();
}

/** Deuxième temps d'un sort : la case touchée sur la carte. */
function castAt(tgt, gx, gy) {
  const { id, name, cost, scroll, ability } = G.cast, ch = G.chars[id], src = tokById(id), fx = G.cast.fx || spellFx(name);
  const cell = { gridX: gx, gridY: gy }, range = fx.range || SPELL_RANGE, help = !!(fx.heal || fx.cure);
  if (!G.isMJ && G.initOrd.length && (currentTurnId() !== id || G.hasActed[id])) { G.cast = null; renderAll(); return notif('⚠ Ce n\'est plus votre tour : sort annulé.'); }
  if (ch && src && tokDist(src, cell) > range) return notif(`⚠ Trop loin : portée ${range} case${range > 1 ? 's' : ''}.`);
  const walls = sightWalls();
  if (src && sightBlocked(src, cell, walls)) return notif('⚠ Un obstacle est sur le chemin.');
  const targets = fx.area ? G.tokens.filter((t) => tokDist(t, cell) <= fx.area && t.type === (help ? 'player' : 'monster') && (help || t.hp > 0) && !sightBlocked(cell, t, walls))
    : tgt && (help || (tgt.hp > 0 && tgt.type !== 'npc')) ? [tgt] : [];
  G.cast = null;
  renderAll();
  if (!ch || !targets.length || ch.mp < cost) return notif('Sort annulé : aucune cible à cet endroit.');

  const focus = (ch.inventory || []).includes('Cristal de focalisation') ? 1 : 0;       // +1 pour toucher et résister moins bien
  const prof = (ch.profBonus || 2) + focus, mod = statModifier(ch.stats[(CLASSES[ch.cls] || {}).spellStat || 'int']);
  const total = fx.dice ? castDamage(fx.dice, name) + (fx.plus ? ch.level : 0) : 0, tag = `✨ ${ch.name} [${name}]`;
  burst(cell, { ...fx, name });
  targets.forEach((t) => {
    if (fx.heal) return applyHp(t, total, `${tag} → +${total} PV →`);
    if (fx.cure) { t.cond = (t.cond || []).filter((k) => CONDITIONS.some((c) => c.good && c.key === k)); return log(`${tag} purifie ${t.name}`, 'hl'); }
    if (fx.atk) {
      const d = rollAttack(attackMode(src, t)), ac = tokAC(t);
      if (d === 1 || (d < 20 && d + mod + prof < ac)) return log(`${tag} manque ${t.name} (${d + mod + prof} vs CA${ac})`, 'atk');
    }
    const saved = !!fx.save && rollSave(t, fx.save, 8 + prof + mod), dmg = saved ? Math.floor(total / 2) : total;
    if (total) applyHp(t, -dmg, `${tag} → ${dmg} dégâts${saved ? ' (résiste)' : ''} →`);
    if (!fx.hex || t.hp <= 0) return;
    if (!saved) addCond(t, fx.hex);
    log(`${tag} → ${t.name} ${saved ? 'résiste' : `: « ${CONDITIONS.find((c) => c.key === fx.hex).name} »`}`, 'atk');
  });
  if (!help && src) dropCond(src, '🌫');
  if (scroll && ch.inventory.includes(scroll)) {
    const left = (/\((\d+) charges?\)/.exec(scroll) || [0, 1])[1] - 1;                   // une baguette perd une charge, un parchemin disparaît
    ch.inventory.splice(ch.inventory.indexOf(scroll), 1, ...(left > 0 ? [`Baguette magique (${left} charge${left > 1 ? 's' : ''})`] : []));
  }
  if (ability) spend(ch, ABILITIES.find((a) => a.name === ability));
  payCast(ch, cost);
  renderGoldTab();
}

/* ---- Or et inventaire ---- */

function renderGoldTab() {
  const ch = viewedChar(), el = qs('rp-gold');
  if (!ch) { el.innerHTML = '<div class="empty">Aucun personnage sélectionné.</div>'; return; }
  const edit = canEdit(ch), id = jsArg(ch.id), purse = edit && may('gold');
  const total = (ch.gold + ch.silver / 10 + ch.copper / 100).toFixed(1);
  const inv = ch.inventory || [], worn = Object.entries(ch.equip || {}).filter(([, n]) => gearOf(n));
  const pals = edit && may('give') ? Object.values(G.chars).filter((c) => c.id !== ch.id) : [];
  const useBtn = (it, i) => {
    const fx = itemEffect(it);
    return fx ? `<button class="btn-sm" title="${esc(fx.txt || '')}" onclick="drinkItem(${id},${i})">${fx.light ? ((tokById(ch.id) || {}).light ? 'Éteindre' : 'Allumer') : fx.mount && ch.mount ? 'Descendre' : fx.label || (fx.scroll ? 'Lire' : 'Boire')}</button>` : gearOf(it) ? `<button class="btn-sm" onclick="equipItem(${id},${i})">Équiper</button>` : '';
  };
  el.innerHTML = `<h4 class="lp-h">💰 Or de ${esc(ch.name)}</h4>
    <div class="coin-row">
      <label>Or <input class="inp sm" type="number" min="0" value="${ch.gold}" ${purse ? '' : 'disabled'} onchange="setCoin(${id},'gold',this.value)"></label>
      <label>Argent <input class="inp sm" type="number" min="0" value="${ch.silver}" ${purse ? '' : 'disabled'} onchange="setCoin(${id},'silver',this.value)"></label>
      <label>Cuivre <input class="inp sm" type="number" min="0" value="${ch.copper}" ${purse ? '' : 'disabled'} onchange="setCoin(${id},'copper',this.value)"></label></div>
    ${purse ? `<div class="coin-btns"><button class="btn-sm" onclick="addGold(${id},10)">+10po</button><button class="btn-sm" onclick="addGold(${id},100)">+100po</button><button class="btn-sm danger" onclick="addGold(${id},-10)">−10po</button></div>` : ''}
    <div class="cs-line"><b>${total}</b> po total</div>
    <h4 class="lp-h">Équipement · CA ${ch.ac}</h4>
    <div class="inv-item"><span>${ico(ch.weapon.name, ch.weapon.icon)} ${esc(ch.weapon.name)}</span><small>arme en main</small></div>
    ${worn.map(([slot, n]) => `<div class="inv-item"><span>${ico(itemIcon(n))} ${esc(n)}</span>${edit ? `<button class="btn-sm" onclick="unequip(${id},${jsArg(slot)})">Retirer</button>` : ''}</div>`).join('')}
    <h4 class="lp-h">Inventaire <small title="Au-delà : 2 cases de moins par tour. Un sac en porte plus.">${inv.length} / ${carryMax(ch) === Infinity ? '∞' : carryMax(ch)}${overloaded(ch) ? ' · ⚠ surchargé' : ''}</small></h4>
    ${inv.length ? inv.map((it, i) => `<div class="inv-item"><span>${ico(itemIcon(it))} ${esc(it)}</span>${edit ? `<span class="inv-btns">${useBtn(it, i)}${pals.length ? `<button class="btn-sm" title="Donner" aria-label="Donner" onclick="giveItem(${id},${i})">🎁</button>` : ''}<button class="btn-sm danger" aria-label="Jeter" onclick="removeItem(${id},${i})">✕</button></span>` : ''}</div>`).join('') : '<div class="empty">Inventaire vide</div>'}
    ${pals.length ? `<div class="give-row"><label for="give-to">Donner à</label><select class="inp sm" id="give-to" onchange="_giveTo=this.value">${pals.map((c) => `<option value="${esc(c.id)}"${c.id === _giveTo ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
      <input class="inp sm" id="give-n" type="number" min="1" max="${ch.gold}" value="${Math.min(10, ch.gold)}" aria-label="Pièces d'or à donner"><button class="btn-sm" onclick="giveGold(${id})">💰 Donner l'or</button></div>` : ''}
    ${may('shop') ? '<div class="shop-btns"><button class="btn-main" onclick="openShop(\'inn\')">🍺 Auberge</button><button class="btn-main" onclick="openShop(\'adv\')">🏪 Boutique</button></div>' : ''}`;
}

/** Le MJ crée ou retire de l'argent. Les joueurs aussi, s'il l'autorise : le journal le montre à toute la table. */
function setCoin(id, key, val) {
  const ch = G.chars[id];
  if (!canEdit(ch) || !allowed('gold')) return;
  const was = ch[key];
  ch[key] = Math.max(0, parseInt(val, 10) || 0);
  if (!G.isMJ && ch[key] !== was) log(`💰 ${ch.name} change sa bourse : ${was} → ${ch[key]} ${{ gold: 'po', silver: 'pa', copper: 'pc' }[key]}`, 'gld');
  persist(); renderGoldTab(); showChar();
}

function addGold(id, n) {
  const ch = G.chars[id];
  if (!canEdit(ch) || !allowed('gold')) return;
  ch.gold = Math.max(0, ch.gold + n);
  log(`💰 ${ch.name}: ${n >= 0 ? '+' : ''}${n}po (total: ${ch.gold} po)`, 'gld');
  persist(); renderGoldTab(); showChar();
}

function removeItem(id, i) {
  const ch = G.chars[id];
  if (!ch || !canEdit(ch)) return;
  ch.inventory.splice(i, 1);
  persist(); renderGoldTab();
}

/* ---- Équipement et dons ---- */

/** Arme ou protection correspondant à un objet. « (+1) » dans le nom donne le bonus. Null sinon. */
function gearOf(name) {
  name = String(name);
  if (Object.prototype.hasOwnProperty.call(ARMORS, name)) return ARMORS[name];
  const w = WEAPONS.find((x) => name === x.name || name.startsWith(x.name + ' ')), m = /\(\+(\d)\)/.exec(name);
  return w ? { weapon: { ...w, damage: { ...w.damage }, name: w.name + (m ? ` (+${m[1]})` : ''), bonus: m ? +m[1] : 0 } } : null;
}

/** Équipe un objet ; l'ancien retourne dans l'inventaire. */
function equipItem(id, i) {
  const ch = G.chars[id], name = ch && (ch.inventory || [])[i], g = name && gearOf(name);
  if (!g || !canEdit(ch)) return;
  ch.inventory.splice(i, 1);
  if (g.weapon) {
    if (gearOf(ch.weapon.name)) ch.inventory.push(ch.weapon.name);
    ch.weapon = g.weapon;
  } else {
    ch.equip = ch.equip || {};
    if (ch.equip[g.slot]) ch.inventory.push(ch.equip[g.slot]);
    ch.equip[g.slot] = name;
  }
  persist();
  log(`🛡 ${ch.name} s'équipe : ${name} (CA ${ch.ac})`, 'sy');
  renderGoldTab(); showChar(); updPtHint();
}

function unequip(id, slot) {
  const ch = G.chars[id];
  if (!ch || !canEdit(ch) || !ch.equip || !ch.equip[slot]) return;
  ch.inventory = [...(ch.inventory || []), ch.equip[slot]];
  delete ch.equip[slot];
  persist(); renderGoldTab(); showChar();
}

let _giveTo = '';                 // dernier destinataire choisi

const giveTarget = (ch) => { const to = G.chars[(qs('give-to') || {}).value]; return canEdit(ch) && to && to !== ch && allowed('give') ? to : null; };

function giveItem(id, i) {
  const ch = G.chars[id], to = giveTarget(ch), name = ch && (ch.inventory || [])[i];
  if (!to || !name) return;
  ch.inventory.splice(i, 1);
  to.inventory = [...(to.inventory || []), name];
  log(`🎁 ${ch.name} donne à ${to.name} : ${name}`, 'gld');
  persist(); renderGoldTab();
}

function giveGold(id) {
  const ch = G.chars[id], to = giveTarget(ch), n = Math.floor(+qs('give-n').value);
  if (!to || !(n > 0)) return;
  if (ch.gold < n) return notif('❌ Pas assez d\'or.');
  ch.gold -= n; to.gold += n;
  log(`💰 ${ch.name} donne ${n} po à ${to.name}`, 'gld');
  persist(); renderGoldTab(); showChar();
}

/** Effet d'un objet que l'on peut boire ou lire : soin (dés écrits dans le nom), état, fin d'états ou sort. Null sinon. */
function itemEffect(name) {
  const m = /soins.*\((\d+)d(\d+)\+(\d+)\)/i.exec(name);
  if (m) return { dice: +m[1], faces: +m[2], bonus: +m[3] };
  if (name === 'Antidote') return { cure: ['☠'] };
  if (name === 'Élixir de santé') return { cure: CONDITIONS.filter((c) => !c.good).map((c) => c.key) };
  if (name === 'Potion de force de géant') return { cond: '💪' };
  if (name === 'Potion d\'invisibilité') return { cond: '🌫' };
  if (name === 'Torche' || name === 'Lanterne de poche') return { light: true };
  if (name === 'Poison basique') return { venom: true, label: 'Enduire' };
  if (/^Baguette magique \(\d/.test(name)) return { scroll: 'Projectile magique', label: 'Utiliser' };
  if (Object.prototype.hasOwnProperty.call(SCROLLS, name)) return { scroll: SCROLLS[name] };
  return useOf(name);
}

const useOf = (name) => (Object.prototype.hasOwnProperty.call(ITEM_USES, name) ? ITEM_USES[name] : null);

/** Utilise un outil ou un service d'auberge (ITEM_USES dans data.js). Renvoie true si l'effet a eu lieu. */
function applyUse(ch, name, page) {      // `page` : texte déjà écrit, pour un objet qui sert à écrire
  const u = useOf(name), t = tokById(ch.id), no = (msg) => { notif(msg); return false; };
  if (t && t.ds && t.ds[1] >= 3) return no('☠ Ce personnage est mort.');
  if (ch.hp <= 0 && !u.heal && !u.sleep) return no('⚠ Ce personnage est à terre.');
  if (inFight() && (u.sleep || u.guard || u.plant)) return no('⚠ Pas pendant un combat.');
  if (u.daily && (ch.used || {})[name]) return no('⚠ Déjà utilisé : il faut un repos long.');
  if (u.fx) { closeAllPopups(); castSpell(name, name, u.fx); return false; }              // la flasque disparaît une fois lancée

  if (u.guard) {
    if (!t) return no('⚠ Ce personnage n\'est pas sur la carte.');
    if (guardsOf(ch.id).length) return no('⚠ Vous avez déjà un garde du corps.');
    hireGuard(ch, t);
    log(`⚔ Un garde du corps suit ${ch.name}.`, 'hl');
  }
  if (u.check) {
    const d = rollDie(20), mod = statModifier(ch.stats[u.check]), total = d + mod + u.bonus;
    showDice(total, [d], `${name} : d20${formatModifier(mod)}+${u.bonus}`, d === 20 ? 'crit' : d === 1 ? 'fum' : '', 20);
    log(`🎲 ${ch.name} — ${name} : ${d}${formatModifier(mod)}+${u.bonus} = ${total}`, 'sy');
  }
  if (u.plant) {
    if (!t) return no('⚠ Ce personnage n\'est pas sur la carte.');
    if (!plantTent(t)) return no('⚠ Pas de place pour la tente ici.');
    log(`🏕 ${ch.name} plante une tente.`, 'sy');
  }
  if (u.mount) {
    ch.mount = !ch.mount;
    log(`🐎 ${ch.name} ${ch.mount ? 'monte en selle' : 'descend de cheval'}.`, 'sy');
  }
  if (u.write) {
    if (page === undefined) {                                 // on demande le texte, puis l'objet est utilisé avec
      askText('Que voulez-vous écrire ?').then((p) => { const i = (ch.inventory || []).indexOf(name); if (p && p.trim() && i >= 0) drinkItem(ch.id, i, p); });
      return false;
    }
    page = String(page).trim().slice(0, 1000);
    if (!page) return false;
    ch.notes = (ch.notes ? ch.notes + '\n' : '') + '📖 ' + page;
    notif('📖 Page ajoutée à vos notes.');
  }
  if (u.rumor) {
    const r = RUMORS[rollDie(RUMORS.length) - 1];
    log(`🍺 Rumeur : ${r}`, 'sy', true);                                                  // seul l'acheteur l'entend
    notif(`🍺 « ${r} »`, 9000);
  }

  const around = Object.values(G.chars).filter((c) => c !== ch && tokById(c.id));
  if (u.sleep) {
    restChar(ch);
    log(`🌙 ${ch.name} dort : ${name}.`, 'hl');
    nightFall();
  }
  const eaters = [ch, ...(u.group ? around.slice(0, 3) : [])];
  const n = u.heal ? castDamage(u.heal, name) : 0;
  eaters.forEach((c) => {
    const k = tokById(c.id);
    if (n && k) applyHp(k, n, `💚 ${name} →`); else if (n) c.hp = Math.min(c.maxHP, c.hp + n);
    (u.cure || []).forEach((x) => k && dropCond(k, x));
    (u.cond || []).forEach((x) => k && addCond(k, x));
  });
  if (u.daily) ch.used = { ...ch.used, [name]: 1 };
  return true;
}

/** Voile de nuit, le temps de s'endormir. */
function nightFall() {
  const el = document.createElement('div');
  el.className = 'night';
  el.textContent = '🌙 Vous dormez…';
  document.body.append(el);
  setTimeout(() => el.remove(), 2600);
}

function drinkItem(id, i, page) {
  const ch = G.chars[id], name = ch && (ch.inventory || [])[i], fx = name && itemEffect(name), t = tokById(id);
  if (!fx || !canEdit(ch)) return;
  if (isDead(t)) return notif('☠ Ce personnage est mort.');
  if (useOf(name)) {
    if (!applyUse(ch, name, page)) return;
    if (!fx.keep) ch.inventory.splice(ch.inventory.indexOf(name), 1);
    persist(); updTurn(); showChar();
    return renderGoldTab();
  }
  if (fx.scroll) return castSpell(fx.scroll, name);          // le parchemin disparaît une fois le sort lancé
  if (fx.light) {
    if (!t) return notif('⚠ Ce personnage n\'est pas sur la carte.');
    t.light = !t.light;
    log(`🔥 ${ch.name} ${t.light ? 'allume' : 'éteint'} : ${name}`, 'sy');
    commit();
    return renderGoldTab();
  }
  if (fx.venom) {
    if (ch.venom) return notif('⚠ Votre arme est déjà empoisonnée.');
    ch.inventory.splice(i, 1); ch.venom = true;
    log(`☠ ${ch.name} enduit son arme de poison.`, 'sy');
    persist();
    return renderGoldTab();
  }
  ch.inventory.splice(i, 1);
  log(`🧪 ${ch.name} boit : ${name}`, 'hl');
  if (fx.cond || fx.cure) {
    if (t && fx.cond) addCond(t, fx.cond);
    if (t && fx.cure) t.cond = (t.cond || []).filter((c) => !fx.cure.includes(c));
    persist();
  } else {
    const r = rollDice(fx.dice, fx.faces);
    showDice(r.sum + fx.bonus, r.parts, name, '', fx.faces);
    adjChar(id, r.sum + fx.bonus);
  }
  notif(`🧪 ${name} !`);
  renderGoldTab(); showChar();
}

/* ---- Boutique ---- */

let _shopKey = 'inn';

function openShop(key) { if (!allowed('shop')) return; shopTab(key || _shopKey); openModal('modal-shop'); }

function shopTab(key) {
  _shopKey = key;
  qs('shop-tabs').innerHTML = Object.keys(SHOPS).map((k) => `<button class="rtab${k === key ? ' on' : ''}" onclick="shopTab('${k}')">${esc(SHOPS[k].title)}</button>`).join('') + `<button class="rtab${key === 'sell' ? ' on' : ''}" onclick="shopTab('sell')">💰 Vendre</button>`;
  if (key === 'sell') return renderSell();
  const inn = key === 'inn';
  qs('shop-list').innerHTML = (inn ? '<div class="inn-view" role="img" aria-label="La salle de l\'auberge"></div>' : '') + SHOPS[key].items.map((it, i) => {
    const u = useOf(it.name);
    return `<div class="shop-row"><span>${ico(itemIcon(it.name))} <span class="sp-txt">${esc(it.name)}${u ? `<small>${esc(u.txt)}</small>` : ''}</span></span><small>💰 ${esc(it.price)}</small>
    <button class="btn-sm" onclick="buyItem('${key}',${i})">${inn && u ? u.label : 'Acheter'}</button></div>`;
  }).join('');
}

const IN_COPPER = { po: 100, pa: 10, pc: 1 };
/** Prix d'un objet de boutique, en pièces de cuivre. 0 : le marchand n'en veut pas. */
function priceOf(name) {
  const it = Object.values(SHOPS).flatMap((s) => s.items).find((x) => x.name === name), m = it && /(\d+)\s*(po|pa|pc)/i.exec(it.price);
  return m ? +m[1] * IN_COPPER[m[2].toLowerCase()] : 0;
}
const coins = (c) => [[Math.floor(c / 100), 'po'], [Math.floor(c / 10) % 10, 'pa'], [c % 10, 'pc']].filter(([n]) => n).map(([n, u]) => `${n} ${u}`).join(' ');

/** Onglet « Vendre » : le marchand reprend ses objets à moitié prix. */
function renderSell() {
  const ch = shopBuyer(), list = ch ? (ch.inventory || []).map((n, i) => [n, i, Math.floor(priceOf(n) / 2)]).filter(([, , p]) => p) : [];
  qs('shop-list').innerHTML = list.map(([n, i, p]) => `<div class="shop-row"><span>${ico(itemIcon(n))} ${esc(n)}</span><small>💰 ${coins(p)}</small>
    <button class="btn-sm" onclick="sellItem(${i},this.dataset.n)" data-n="${esc(n)}">Vendre</button></div>`).join('') || '<div class="empty">Rien à vendre : le marchand ne reprend que les objets qu\'il connaît.</div>';
}

function sellItem(i, name) {
  if (!allowed('shop')) return;
  const ch = shopBuyer(), gain = Math.floor(priceOf(name) / 2);
  if (!ch || (ch.inventory || [])[i] !== name || !gain) return renderSell();      // le sac a changé entre-temps
  const purse = ch.gold * 100 + ch.silver * 10 + ch.copper + gain;
  ch.gold = Math.floor(purse / 100); ch.silver = Math.floor(purse / 10) % 10; ch.copper = purse % 10;
  ch.inventory.splice(i, 1);
  log(`💰 ${ch.name} vend : ${name} (${coins(gain)})`, 'gld');
  persist(); showChar(); renderGoldTab(); renderSell();
}

/** Acheteur : mon personnage, sinon le personnage sélectionné, sinon un personnage de mon compte présent dans la session. */
function shopBuyer() {
  if (G.myChar) return G.myChar;
  const sel = G.chars[G.selCh];
  if (canEdit(sel)) return sel;
  return Object.values(G.chars).find((c) => c.owner === G.currentUser) || null;
}

function buyItem(key, i) {
  if (!allowed('shop')) return;
  const ch = shopBuyer();
  if (!ch) return notif('❌ Sélectionnez votre personnage dans la liste !');
  const it = SHOPS[key].items[i];
  const price = priceOf(it.name);
  if (!price) return;
  const purse = ch.gold * 100 + ch.silver * 10 + ch.copper;
  if (purse < price) return notif(`❌ Pas assez d'argent ! (${purse / 100} po pour ${it.price})`);
  if (key === 'inn' && !applyUse(ch, it.name)) return;       // à l'auberge, on consomme sur place
  const rest = purse - price;                              // le marchand fait l'appoint et rend la monnaie
  ch.gold = Math.floor(rest / 100); ch.silver = Math.floor(rest / 10) % 10; ch.copper = rest % 10;
  if (key !== 'inn') ch.inventory = [...(ch.inventory || []), it.name];
  log(`💰 ${ch.name} achète: ${it.name} (${it.price})`, 'gld');
  if (!useOf(it.name)?.rumor) notif(`✅ ${key === 'inn' ? 'Payé' : 'Acheté'}: ${it.name}`);
  persist(); showChar(); renderGoldTab();
}


/* ==========================================================================
   9. SORTS DU MJ, NOTES, RÈGLES
   ========================================================================== */

const SPELL_SCHOOLS = ['Évocation', 'Nécromancie', 'Illusion', 'Abjuration', 'Transmutation', 'Divination', 'Enchantement', 'Invocation', 'Magie Noire', 'Autre'];

function buildSpellForm() {
  qs('ms-level').innerHTML = Array.from({ length: 10 }, (_, i) => `<option value="${i}">${i === 0 ? 'Tour de magie' : 'Niveau ' + i}</option>`).join('');
  qs('ms-school').innerHTML = SPELL_SCHOOLS.map((s) => `<option>${s}</option>`).join('');
}

function openSpellsMJ() { renderMJSpellList(); openModal('modal-spells-mj'); }

function createMJSpell() {
  const name = qs('ms-name').value.trim();
  if (!name) return notif('Donnez un nom au sort !');
  const desc = qs('ms-desc').value.trim();
  if (!desc) return notif('Ajoutez une description !');
  const spell = {
    name, icon: qs('ms-icon').value || '✨', level: +qs('ms-level').value, school: qs('ms-school').value, desc,
    dmg: qs('ms-dmg').value, range: qs('ms-range').value, duration: qs('ms-dur').value,
    save: qs('ms-save').value, castTime: qs('ms-cast').value || '1 action'
  };
  G.customSpells.push(spell);

  // Distribution : tous les personnages de la session qui possèdent une liste de sorts
  Object.values(G.chars).forEach((c) => {
    if (Array.isArray(c.spells) && c.spells.length && !c.spells.includes(name)) c.spells.push(name);
  });
  syncCharsToAccounts();

  log(`✨ Nouveau sort créé: '${name}' (niv.${spell.level})`, 'sy');
  notif(`Sort '${name}' créé et distribué !`);
  ['ms-name', 'ms-dmg', 'ms-range', 'ms-dur', 'ms-save', 'ms-desc'].forEach((id) => { qs(id).value = ''; });
  qs('ms-icon').value = '✨'; qs('ms-cast').value = '1 action'; qs('ms-level').value = 0;
  renderMJSpellList(); renderSpellsTab(); commit();
}

/** Recopie les personnages de la session dans les comptes de leurs propriétaires (le MJ modifie des fiches d'autrui). */
function syncCharsToAccounts() {
  const db = _dbCache || readLocalDB();
  Object.values(G.chars).forEach((c) => {
    const u = db.users[c.owner];
    if (!u) return;
    const i = u.chars.findIndex((x) => x.id === c.id);
    if (i >= 0) u.chars[i] = c;
  });
}

function renderMJSpellList() {
  const list = G.customSpells || [];
  qs('ms-list').innerHTML = list.length ? list.map((s, i) => `<div class="spell-card">
    <div class="sc-head"><b>${esc(s.icon)} ${esc(s.name)}</b><span>Niv.${s.level} · ${esc(s.school)}</span></div>
    <p>${esc(s.desc)}</p>
    <div class="sc-meta">${[s.dmg, s.range, s.duration, s.save].filter(Boolean).map(esc).join(' · ')}</div>
    <div class="sc-btns"><button class="btn-sm" onclick="mjCastSpell(${i})">✨ Lancer</button><button class="btn-sm danger" onclick="deleteMJSpell(${i})">✕</button></div></div>`).join('')
    : '<div class="empty">Aucun sort créé.</div>';
}

function mjCastSpell(i) {
  const s = G.customSpells[i];
  if (!s) return;
  log(`✨ MJ lance '${s.name}' (niv.${s.level}) → dégâts !`, 'atk');
  castDamage(s.dmg, s.name);
}

async function deleteMJSpell(i) {
  const want = G.customSpells[i] && G.customSpells[i].name;
  if (!want || !(await askYes('Supprimer ce sort de la session ?'))) return;
  i = G.customSpells.findIndex((x) => x.name === want);      // la liste a pu changer pendant la question
  if (i < 0) return;
  const [{ name }] = G.customSpells.splice(i, 1);
  Object.values(G.chars).forEach((c) => { if (Array.isArray(c.spells) && !(SPELLS[c.cls] || []).includes(name)) c.spells = c.spells.filter((n) => n !== name); });
  syncCharsToAccounts();
  renderMJSpellList(); renderSpellsTab(); commit();
}

/* ---- Notes privées du MJ ---- */

function openNotes() { qs('mj-notes').value = G.mjNotes || ''; openModal('modal-notes'); }

function saveNotes(show) {
  G.mjNotes = qs('mj-notes').value;
  const db = _dbCache || readLocalDB();
  if (db.sessions[G.ses]) { db.sessions[G.ses].mjNotes = G.mjNotes; saveDB(db); }
  if (show) notif('Notes sauvegardées !');
}

/* ---- Journal de campagne (lu et écrit par toute la table) ---- */

const JOURNAL_MAX = 200;
const journalSession = () => (_dbCache || readLocalDB()).sessions[G.ses];

function openJournal() { openModal('modal-journal'); renderJournal(); }

function renderJournal() {
  if (!qs('modal-journal').classList.contains('on')) return;
  const list = ((journalSession() || {}).journal || []).slice().sort((a, b) => b.at - a.at);
  const html = list.map((e) => `<div class="rule-block"><h4>${esc(e.by)} — ${new Date(e.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</h4><p>${esc(e.txt)}</p>${
    G.isMJ || e.by === G.currentUser ? `<button class="btn-sm" onclick="delJournal(${jsArg(e.id)})">Supprimer</button>` : ''}</div>`).join('') || '<div class="empty">Le journal est vide.</div>';
  if (qs('jr-list')._html !== html) qs('jr-list').innerHTML = qs('jr-list')._html = html;
}

function addJournal() {
  const db = _dbCache || readLocalDB(), s = db.sessions[G.ses], txt = qs('jr-txt').value.trim();
  if (!s || !txt) return notif('Écrivez d\'abord votre récit.');
  if ((s.journal || []).length >= JOURNAL_MAX) return notif('Le journal est plein : supprimez un ancien récit.');
  s.journal = [...(s.journal || []), { id: 'j' + Date.now() + Math.random().toString(36).slice(2, 6), by: G.currentUser, at: Date.now(), txt }];
  saveDB(db);
  qs('jr-txt').value = '';
  renderJournal();
}

async function delJournal(id) {
  if (!(await askYes('Supprimer ce récit du journal ?'))) return;
  const db = _dbCache || readLocalDB(), s = db.sessions[G.ses];
  if (!s) return;
  s.journal = (s.journal || []).filter((e) => e.id !== id);
  saveDB(db); renderJournal();
}

/* ---- Règles ---- */

let _rulesBuilt = false;

function buildRules() {
  _rulesBuilt = true;
  qs('rules-classes').innerHTML = Object.keys(CLASSES).map((n) => {
    const c = CLASSES[n];
    return `<div class="rule-block"><h4>${ico(n, c.icon)} ${esc(n)} — D${c.hitDie} | ${c.startGold}po de départ</h4><p>${esc(c.desc)}</p></div>`;
  }).join('');
  qs('rules-races').innerHTML = Object.keys(RACES).map((n) => {
    const r = RACES[n];
    return `<div class="rule-block" style="border-left:3px solid ${r.skin.replace(/,\s*[\d.]+\)$/, ',1)')}"><h4>${ico(n, r.icon)} ${esc(n)} — ${esc(bonusText(r.bonus))}</h4><p>${esc(r.desc)}</p></div>`;
  }).join('');
  qs('rules-cond').insertAdjacentHTML('afterbegin', `<div class="rule-block"><h4>États gérés par le jeu</h4><table class="rt"><tr><th>État</th><th>Effet automatique</th></tr>${
    CONDITIONS.map((c) => `<tr><td>${ico('', c.key)} ${c.name}</td><td>${esc(c.txt)}</td></tr>`).join('')}</table>
    <p>À la fin de son tour, un combattant peut se libérer d'un mauvais état (D20, DD 12). La fin du combat les efface, sauf le poison.</p></div>`);
}

/** Onglet « Droits des joueurs » : modifiable par le MJ, lisible par tous. */
function renderRights() {
  qs('rules-droits').innerHTML = `<div class="rule-block"><h4>Ce que les joueurs peuvent faire</h4>
    <p>${G.isMJ ? 'Cochez ce que vous autorisez. Le changement vaut tout de suite, pour cette session.' : 'Réglé par le MJ pour cette session.'}</p>${
    PLAYER_RIGHTS.map((r) => `<label class="right-row"><input type="checkbox" ${ruleOn(r.key) ? 'checked' : ''} ${G.isMJ ? '' : 'disabled'} onchange="setRight('${r.key}',this.checked)"><span><b>${esc(r.name)}</b><small>${esc(r.txt)}</small></span></label>`).join('')}</div>`;
}

function setRight(key, on) {
  const r = PLAYER_RIGHTS.find((x) => x.key === key);
  if (!G.isMJ || !r) return;
  G.rules = { ...G.rules, [key]: on };
  log(`📜 Joueurs — ${r.name.toLowerCase()} : ${on ? 'autorisé' : 'interdit'}`, 'sy');
  persist();
  if (key === 'tpt' && on) ensureTurns();
  if (key === 'tpt' && !on && G.initOrd.length && !inFight()) endCombat();      // retour au déplacement libre
}

function openRules(tab) {
  if (!_rulesBuilt) buildRules();
  rulesTab(tab || document.querySelector('#rules-tabs .rtab.on').dataset.rt);
  openModal('modal-rules');
}

function rulesTab(id) {
  document.querySelectorAll('#rules-tabs .rtab').forEach((b) => b.classList.toggle('on', b.dataset.rt === id));
  document.querySelectorAll('.rules-panel').forEach((p) => p.classList.toggle('on', p.id === 'rules-' + id));
  if (id === 'droits') renderRights();
  if (id === 'mj') {
    qs('rules-mj').innerHTML = G.customSpells.length ? G.customSpells.map((s) => `<div class="rule-block"><h4>${esc(s.icon)} ${esc(s.name)} — Niv.${s.level} · ${esc(s.school)}</h4>
      <p>${esc(s.desc)}</p><p><small>${[s.dmg, s.range, s.duration, s.save, s.castTime].filter(Boolean).map(esc).join(' · ')}</small></p></div>`).join('')
      : '<div class="empty">Aucun sort créé par le MJ pour cette session.</div>';
  }
}


/* ==========================================================================
   10. SONS D'AMBIANCE (Web Audio, 100 % procédural, local à chaque client)
   ========================================================================== */

const AMBIENCES = [
  { key: 'donjon',  icon: '🏚', name: 'Donjon',  desc: 'Gouttes, vent sourd, grincements',              color: '#8b4513' },
  { key: 'taverne', icon: '🍺', name: 'Taverne', desc: 'Murmures, feu crépitant, ambiance chaleureuse', color: '#c9a84c' },
  { key: 'combat',  icon: '⚔', name: 'Combat',  desc: 'Tension, battement de cœur, métal',             color: '#e74c3c' },
  { key: 'foret',   icon: '🌲', name: 'Forêt',   desc: 'Oiseaux, vent dans les feuilles, rivière',      color: '#2ecc71' },
  { key: 'mystere', icon: '🌑', name: 'Mystère', desc: 'Drones sombres, sons étranges',                 color: '#9b59b6' },
  { key: 'calme',   icon: '☀', name: 'Calme',   desc: 'Ambiance paisible, méditation',                 color: '#3498db' }
];

let _ac = null, _master = null, _ambKey = null, _ambVol = 0.35, _ambRun = 0, _ambNodes = [];

function audioCtx() {
  if (!_ac) {
    _ac = new (window.AudioContext || window.webkitAudioContext)();
    _master = _ac.createGain();
    _master.gain.value = _ambVol;
    _master.connect(_ac.destination);
  }
  if (_ac.state === 'suspended') _ac.resume();
  return _ac;
}

/** Bruit blanc bouclé de 2 s, passé dans un filtre puis un gain. */
function ambNoise(type, freq, gain, q) {
  const ac = audioCtx();
  const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
  const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 1;
  const g = ac.createGain(); g.gain.value = gain;
  src.connect(f); f.connect(g); g.connect(_master); src.start();
  _ambNodes.push(src);
  return g;
}

function ambOsc(type, freq, gain) {
  const ac = audioCtx(), o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.value = freq; g.gain.value = gain;
  o.connect(g); g.connect(_master); o.start();
  _ambNodes.push(o);
  return { o, g };
}

/** Oscillateur lent qui module un paramètre audio. */
function ambLfo(freq, depth, param) {
  const ac = audioCtx(), o = ac.createOscillator(), g = ac.createGain();
  o.frequency.value = freq; g.gain.value = depth;
  o.connect(g); g.connect(param); o.start();
  _ambNodes.push(o);
}

/** Son bref (goutte, battement, oiseau) avec enveloppe et glissando optionnel. */
function ambBlip(f0, f1, dur, vol) {
  const ac = audioCtx(), t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(f0, t);
  if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.1);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(_master); o.start(t); o.stop(t + dur + 0.05);
}

/** Répète `fn` à intervalle aléatoire tant que la piste courante est active. */
function ambEvery(minS, maxS, fn) {
  const run = _ambRun;
  const tick = () => {
    if (run !== _ambRun) return;
    fn();
    setTimeout(tick, (minS + Math.random() * (maxS - minS)) * 1000);
  };
  setTimeout(tick, 400);
}

const AMB_GEN = {
  donjon() {
    ambNoise('lowpass', 200, 0.12); ambNoise('bandpass', 80, 0.08);
    ambEvery(2, 7, () => ambBlip(800 + Math.random() * 400, 0, 0.3, 0.08));
    const s = ambOsc('sawtooth', 60, 0.02); ambLfo(0.1, 0.015, s.g.gain);
  },
  taverne() {
    ambNoise('bandpass', 600, 0.05); ambNoise('highpass', 4000, 0.02);
    const g = ambNoise('bandpass', 150, 0.07); ambLfo(4 + Math.random() * 3, 0.03, g.gain);
  },
  combat() {
    ambNoise('lowpass', 100, 0.15);
    ambEvery(0.6, 0.8, () => { ambBlip(60, 0, 0.18, 0.35); setTimeout(() => ambBlip(55, 0, 0.18, 0.28), 190); });
    ambOsc('sawtooth', 80, 0.03);
  },
  foret() {
    ambNoise('bandpass', 300, 0.06); ambNoise('highpass', 2000, 0.02); ambNoise('bandpass', 500, 0.05, 2);
    ambEvery(3, 11, () => { const f = 1200 + Math.random() * 800; ambBlip(f, f * (0.7 + Math.random() * 0.8), 0.35, 0.06); });
  },
  mystere() {
    [55, 73.4, 82.4].forEach((f, i) => { const d = ambOsc('sine', f, 0.07); ambLfo(0.05 + i * 0.03, 0.04, d.g.gain); });
    ambNoise('lowpass', 150, 0.05);
  },
  calme() {
    [261.6, 329.6, 392].forEach((f) => ambOsc('sine', f, 0.03));
    ambNoise('bandpass', 400, 0.02);
  }
};

function buildAmbience() {
  qs('amb-list').innerHTML = AMBIENCES.map((a) => `<button class="amb-card" data-amb="${a.key}" style="--c:${a.color}" onclick="toggleAmb('${a.key}')">
    <span class="amb-ico">${a.icon}</span><span><b>${a.name}</b><small>${a.desc}</small></span></button>`).join('');
  qs('amb-list-pl').innerHTML = AMBIENCES.map((a) => `<button class="amb-card compact" data-amb="${a.key}" style="--c:${a.color}" title="${a.name}" onclick="toggleAmb('${a.key}')">${a.icon}</button>`).join('');
  qs('amb-vol').value = _ambVol;
  qs('amb-vol-val').textContent = Math.round(_ambVol * 100) + '%';
  updAmbUI();
}

function updAmbUI() {
  document.querySelectorAll('.amb-card').forEach((b) => b.classList.toggle('on', b.dataset.amb === _ambKey));
  const a = AMBIENCES.find((x) => x.key === _ambKey);
  qs('amb-status').textContent = a ? `🎵 ${a.name}` : 'Aucune ambiance';
}

function toggleAmb(key) {
  if (_ambKey === key) return stopAmbience();
  stopAmbience(true);
  try { audioCtx(); } catch (e) { return notif('❌ Audio non disponible.'); }
  _ambKey = key;
  AMB_GEN[key]();
  const a = AMBIENCES.find((x) => x.key === key);
  log(`🎵 Ambiance: ${a.name}`, 'sy', true);
  updAmbUI();
}

function stopAmbience(silent) {
  _ambRun++;
  _ambNodes.forEach((n) => { try { n.stop(); } catch (e) { /* déjà arrêté */ } });
  _ambNodes = [];
  _ambKey = null;
  if (!silent) updAmbUI();
}

function setAmbVol(v) {
  _ambVol = Math.max(0, Math.min(1, +v));
  if (_master) _master.gain.value = _ambVol;
  qs('amb-vol-val').textContent = Math.round(_ambVol * 100) + '%';
}


/* 11. ASSISTANT : voir js/guide.js */


/* ==========================================================================
   12. RACCOURCIS CLAVIER ET DÉMARRAGE
   ========================================================================== */

document.addEventListener('keydown', (e) => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '');
  if (e.key === 'Escape') {
    closeAllPopups();
    G.atkMode = false; G.atkSrc = null; G.cast = null; G.mjAtk = null; G.mjPow = null;
    if (G.inGame) renderAll();
    return;
  }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role=button]')) { e.preventDefault(); e.target.click(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (typing || anyModalOpen() || !qs('vtt').classList.contains('on')) return;
  const k = e.key.toLowerCase();
  if (k === 'n' && G.initOrd.length) { if (G.isMJ) nextTurn(); else endTurn(); }      // un joueur ne termine que son propre tour
  else if (k === 'g') toggleGrid();
  else if (k === 'f') fitMap();
});

const submitJoin = () => withBusy(() => joinSession(qs('join-code').value));
const submitNewSession = () => withBusy(async () => {
  const input = qs('new-ses-name');
  await createSession(input.value);
  input.value = '';
});

document.addEventListener('DOMContentLoaded', () => {
  const enter = (id, fn) => qs(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') fn(); });
  const login = () => withBusy(doLogin), register = () => withBusy(doRegister);
  enter('login-name', login); enter('login-pass', login);
  enter('reg-name', register); enter('reg-pass', register); enter('reg-pass2', register);
  enter('join-code', submitJoin); enter('new-ses-name', submitNewSession);
  document.querySelectorAll('.modal').forEach((m) => {
    const title = m.querySelector('h3');
    title.id = m.id + '-title';
    m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-labelledby', title.id);
    m.addEventListener('pointerdown', (e) => { if (e.target === m) closeModal(m.id); });      // clic à côté = fermer
  });
  qs('av-file').addEventListener('change', (e) => readImageFile(e.target.files[0], 96, (url) => {
    G.av = url; G.avIsImg = true; G.avChosen = true;
    qs('av-prev').innerHTML = `<img src="${url}" alt="">`;
    document.querySelectorAll('.av-opt').forEach((b) => b.classList.remove('on'));
    notif('Photo chargée !');
  }));
});
