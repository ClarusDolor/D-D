/* ==========================================================================
   LA TAVERNE DES HÉROS — Base de données, synchronisation, comptes (db.js)

   Sommaire :
     1. Configuration (clés, durées, noms de stockage)
     2. État interne du module
     3. Accès brut au stockage (local + cloud GitHub Gist)
     4. Lecture / écriture de la base (getDB, saveDB, fusion à trois voies)
     5. Indicateurs visuels de synchronisation
     6. Synchronisation temps réel en session
     7. Synchronisation du tableau de bord
     8. Comptes (inscription, connexion, déconnexion, suppression)
     9. Sessions et personnages (création, chargement, sauvegarde)
    10. Images des jetons (cache)

   DÉPENDANCES (définies dans game.js / map.js / voice.js, appelées à l'exécution) :
     G                  état global de l'application
     qs(id)             raccourci pour document.getElementById
     show(id)           affiche un écran
     notif(msg, ms)     message temporaire (toast)
     showDashboard(), refreshDash()   affichage du tableau de bord
     initVTT(), renderAll(), refreshList(), updTurn(), updBgButtons()
                        affichage de la table de jeu
   ========================================================================== */


/* ==========================================================================
   1. CONFIGURATION
   ========================================================================== */

/**
 * Stockage cloud = un GitHub Gist (fichier JSON unique).
 * ⚠ Écrire dans un Gist exige un jeton GitHub (PAT classique, scope « gist »).
 * Placé dans ce fichier, il est lisible par tout visiteur : n'utiliser qu'un jeton
 * dédié et jetable, sur un compte sans autre usage, à révoquer en cas de fuite.
 * Tant qu'aucun jeton n'est défini (voir setGistToken ci-dessous), le site fonctionne en mode 100 % local.
 */
/** Adresse du serveur relais (voir serveur/LISEZ-MOI.txt). Une fois remplie, videz p1, p2 et p3 : le site n'a plus besoin du jeton. */
const SERVEUR = '';

const p1 = "";
const p2 = "";
const p3 = "";
const GIST_ID    = '1192baf0f18ad9f9d6b25ebb446ce38c';
const GIST_FILE  = 'db.json';                 // si absent du gist, le premier fichier est utilisé
const GIST_TOKEN_EMBEDDED = SERVEUR ? 'serveur' : [p1, p2, p3].join("");
/** Jeton : celui du navigateur (localStorage) s'il existe, sinon celui embarqué ci-dessus.
 *  Dans la console :  setGistToken('ghp_...')  utilise ce jeton sur cet appareil
 *                     setGistToken('')         mode 100 % local
 *                     setGistToken('defaut')   revient au jeton embarqué */
const TOKEN_LOCAL_MODE = 'local';
let GIST_TOKEN = (function () {
  try {
    const t = localStorage.getItem('dnd_gist_token');
    return t === TOKEN_LOCAL_MODE ? '' : t || GIST_TOKEN_EMBEDDED;
  } catch (e) { return GIST_TOKEN_EMBEDDED; }
})();
function setGistToken(t) {
  t = (t || '').trim();
  if (t === 'defaut') localStorage.removeItem('dnd_gist_token');
  else localStorage.setItem('dnd_gist_token', t || TOKEN_LOCAL_MODE);
  location.reload();
}
const GIST_URL   = SERVEUR || 'https://api.github.com/gists/' + GIST_ID;

/** Clés localStorage : copie de la base, et nom du compte connecté (reconnexion auto). */
const STORAGE_KEY_DB   = 'dnd_db';
const STORAGE_KEY_USER = 'dnd_current_user';

/** Délais (en millisecondes). */
const SAVE_DEBOUNCE_MS   = 400;    // attente avant d'envoyer une sauvegarde au cloud
const SAVE_MIN_GAP_MS    = 1500;   // écart minimum entre deux envois (trop d'envois = refus temporaire du cloud)
const RETRY_FIRST_MS     = 1500;   // délai du premier nouvel essai après un échec (puis 3 s, 6 s, 12 s, 24 s)
const PAUSE_AVEUGLE_MS   = 20000;  // pause quand le cloud refuse sans dire combien de temps attendre
const SESSION_POLL_MS    = 2500;   // lecture du cloud en partie (les 304 ne comptent pas dans le quota GitHub)
const DASH_POLL_MS       = 5000;   // fréquence de lecture du cloud sur le tableau de bord
const SAVED_BADGE_MS     = 2000;   // durée d'affichage de « Sauvegardé »
const SYNC_PULSE_MS      = 800;    // durée d'affichage de la pastille « ↻ sync »

/** Vrai si aucun cloud n'est configuré : tout reste dans le navigateur. */
const isLocalMode = () => !GIST_TOKEN;


/* ==========================================================================
   2. ÉTAT INTERNE DU MODULE
   ========================================================================== */

let _dbCache = null;            // dernière version de la base connue en mémoire
let _saveTimer = null;          // minuteur du « debounce » de sauvegarde
let _savePending = false;       // vrai pendant un envoi vers le cloud
let _baseText = null;           // contenu distant dont dérive _dbCache : point de comparaison de la fusion
let _sessionHash = '';          // empreinte de l'état de session déjà appliqué
let _dashHash = '';             // empreinte du tableau de bord déjà affiché
let _sessionPollTimer = null;   // minuteur du polling en session
let _dashPollTimer = null;      // minuteur du polling au tableau de bord


/* ==========================================================================
   3. ACCÈS BRUT AU STOCKAGE
   ========================================================================== */

/** Base vide : l'ossature attendue par tout le reste du code. */
const emptyDB = () => ({ users: {}, sessions: {} });

/** Garantit que `users` et `sessions` existent (document distant éventuellement vide). */
function ensureShape(db) {
  db = db || {};
  db.users = db.users || {};
  db.sessions = db.sessions || {};
  return db;
}

/* --- Empaquetage : images dédoublonnées + tuiles compactes (cloud ET copie locale) --- */

const IMG_REF = '§';          // préfixe d'une référence d'image dans le JSON stocké
const isBigImg = (v) => typeof v === 'string' && v.length > 256 && v.startsWith('data:image/');
const isPlain = (v) => Object.prototype.toString.call(v) === '[object Object]';   // objet JSON simple (exclut éléments DOM, canvas, images…)

/** Empreinte 53 bits (cyrb53) + longueur : identifie une image sans collision pratique. */
function hashStr(str) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36) + str.length.toString(36);
}

/** Tuiles [{gx,gy,type,r?,c?}] → { k:'p1', d:[types], v:[idxType,gx,gy,…], r:[rang,quarts de tour,…], c:[rang,contenu du coffre,…] } (ordre conservé). Sinon inchangé. */
function packTiles(tiles) {
  if (!Array.isArray(tiles) || !tiles.length) return tiles;
  const types = [], idx = {}, v = [], r = [], c = [];
  for (const t of tiles) {
    if (!t || !Number.isInteger(t.gx) || !Number.isInteger(t.gy) || typeof t.type !== 'string' || Object.keys(t).length !== 3 + ('r' in t) + ('c' in t)) return tiles;
    if (!(t.type in idx)) { idx[t.type] = types.length; types.push(t.type); }
    if (t.r) r.push(v.length / 3, t.r);
    if (t.c) c.push(v.length / 3, t.c);
    v.push(idx[t.type], t.gx, t.gy);
  }
  return { k: 'p1', d: types, v, ...(r.length ? { r } : {}), ...(c.length ? { c } : {}) };
}
function unpackTiles(p) {
  if (!p || p.k !== 'p1' || !Array.isArray(p.v)) return p;
  const out = [];
  for (let i = 0; i + 2 < p.v.length; i += 3) out.push({ gx: p.v[i + 1], gy: p.v[i + 2], type: p.d[p.v[i]] });
  if (Array.isArray(p.r)) for (let i = 0; i + 1 < p.r.length; i += 2) if (out[p.r[i]] && (p.r[i + 1] & 3)) out[p.r[i]].r = p.r[i + 1] & 3;
  if (Array.isArray(p.c)) for (let i = 0; i + 1 < p.c.length; i += 2) {
    const t = out[p.c[i]], c = p.c[i + 1];
    if (t && isPlain(c)) t.c = c.mimic ? { mimic: true } : typeof c.trap === 'string' ? { trap: c.trap, ...(c.seen ? { seen: true } : {}) } : { gold: Math.max(0, Math.floor(Number(c.gold)) || 0), items: (Array.isArray(c.items) ? c.items : []).map(String) };
  }
  return out;
}

/** Base en mémoire → objet à stocker. Ne modifie pas `db`. Les images (data:image/…) sont rangées une seule fois dans `images`. */
function packDB(db) {
  const imgs = {};
  const walk = (v) => {
    if (isBigImg(v)) { const k = hashStr(v); imgs[k] = v; return IMG_REF + k; }
    if (Array.isArray(v)) return v.map(walk);
    if (isPlain(v)) { const o = {}; for (const k in v) { o[k] = walk(v[k]); } return o; }
    return v;
  };
  const sessions = {};
  Object.keys(db.sessions).forEach((id) => {
    const sess = db.sessions[id];
    sessions[id] = walk(sess && 'tiles' in sess ? { ...sess, tiles: packTiles(sess.tiles) } : sess);
  });
  return { users: walk(db.users), sessions, images: imgs };
}

/** Objet stocké → base en mémoire (références d'images résolues vers UNE chaîne partagée, tuiles dépliées). Modifie `data`. */
function unpackDB(data) {
  data = data && typeof data === 'object' ? data : {};
  const imgs = data.images || {};
  const walk = (v) => {
    if (typeof v === 'string') {
      if (v.charCodeAt(0) === 167 && v.length < 40) { const r = imgs[v.slice(1)]; if (r !== undefined) return r; }
      return v;
    }
    if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) v[i] = walk(v[i]); return v; }
    if (v && typeof v === 'object') { for (const k in v) v[k] = walk(v[k]); return v; }
    return v;
  };
  const out = ensureShape({ users: walk(data.users || {}), sessions: walk(data.sessions || {}) });
  Object.keys(out.sessions).forEach((id) => { const s = out.sessions[id]; if (s && s.tiles) s.tiles = unpackTiles(s.tiles); });
  return cleanDB(out);
}

/* --- Contrôle des données lues : la base est partagée, n'importe qui peut y écrire n'importe quoi --- */

const NUMS_CHAR = ['hp', 'maxHP', 'mp', 'maxMP', 'ac', 'level', 'xp', 'profBonus', 'gold', 'silver', 'copper'];
const NUMS_TOK = ['hp', 'maxHP', 'ac', 'gridX', 'gridY', 'dmgNd', 'dmgDd', 'dex', 'attackRange', 'atk'];
const toNum = (o, keys) => keys.forEach((k) => { if (o[k] != null && typeof o[k] !== 'number') o[k] = Number(o[k]) || 0; });
const plainList = (v) => (Array.isArray(v) ? v : []).filter(isPlain);

/** Une photo est forcément intégrée (data:image) : jamais une adresse externe. */
function cleanAvatar(o) { if (o.isImg && !/^data:image\//.test(o.avatar)) { o.isImg = false; o.avatar = '🧑'; } }

function cleanChar(c) {
  toNum(c, NUMS_CHAR);
  cleanAvatar(c);
  ['name', 'race', 'cls'].forEach((k) => { c[k] = String(c[k] == null ? '' : c[k]); });
  if (c.spells && !Array.isArray(c.spells)) c.spells = [];
  if (!isPlain(c.stats)) c.stats = {};
  ['for', 'dex', 'con', 'int', 'sag', 'cha'].forEach((k) => { c.stats[k] = Number(c.stats[k]) || 10; });
  if (!isPlain(c.weapon)) c.weapon = { name: 'Poings', icon: '🥋', range: 1, stat: 'for' };
  if (!isPlain(c.weapon.damage)) c.weapon.damage = { dice: 1, faces: 4 };
  toNum(c.weapon, ['range', 'bonus']); toNum(c.weapon.damage, ['dice', 'faces']);
  if (c.equip && !isPlain(c.equip)) c.equip = {};
  if (Array.isArray(c.spellSlots)) c.spellSlots = c.spellSlots.map((n) => Math.max(0, Math.min(9, Number(n) || 0)));
  if (c.inventory) c.inventory = (Array.isArray(c.inventory) ? c.inventory : []).map(String);
  return c;
}

function cleanTok(t) {
  toNum(t, NUMS_TOK); cleanAvatar(t);
  if (t.cond && !Array.isArray(t.cond)) t.cond = [];
  if (t.type !== 'npc') return;                              // voir js/pnj.js
  const n = t.npc = isPlain(t.npc) ? t.npc : {};
  t.name = String(t.name || 'PNJ');
  n.who = isPlain(n.who) ? n.who : {};
  n.say = String(n.say || '');
  if (!isPlain(n.quest)) { n.quest = null; return; }
  n.quest.target = String(n.quest.target || '');
  n.quest.items = (Array.isArray(n.quest.items) ? n.quest.items : []).map(String);
  ['gold', 'xp'].forEach((k) => { n.quest[k] = Math.max(0, Number(n.quest[k]) || 0); });
}

/** Carte du monde (voir js/monde.js) : textes, nombres bornés, routes entre lieux connus. */
function cleanWorld(s) {
  const w = s.world;
  if (!isPlain(w)) { delete s.world; return; }
  const str = (v) => String(v == null ? '' : v).slice(0, 80), num = (v, max) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));
  w.places = plainList(w.places).map((p) => ({ id: str(p.id), name: str(p.name), style: str(p.style), size: str(p.size), mapId: str(p.mapId), x: num(p.x, 400), y: num(p.y, 280), seen: p.seen === true }));
  const ids = new Set(w.places.map((p) => p.id));
  w.roads = plainList(w.roads).map((r) => ({ id: str(r.id), a: str(r.a), b: str(r.b), days: Math.max(1, num(r.days, 30)) })).filter((r) => ids.has(r.a) && ids.has(r.b));
  w.here = ids.has(w.here) ? w.here : '';
  const t = w.trip;
  w.trip = isPlain(t) && ids.has(t.from) && ids.has(t.to) ? { from: t.from, to: t.to, days: Math.max(1, num(t.days, 30)), day: num(t.day, 30), foe: t.foe === true, enc: str(t.enc) } : null;
}

/** Histoire automatique (voir js/histoire.js). */
function cleanStory(s) {
  const t = s.story;
  if (!isPlain(t)) { delete s.story; return; }
  const str = (v, n) => String(v == null ? '' : v).slice(0, n || 80);
  ['plot', 'title', 'chef', 'start', 'clue', 'lair', 'boss', 'bossMon'].forEach((k) => { t[k] = str(t[k]); });
  t.step = Math.max(0, Math.min(5, Math.round(Number(t.step) || 0)));
  ['gold', 'xp'].forEach((k) => { t[k] = Math.max(0, Math.min(1e6, Math.round(Number(t[k]) || 0))); });
  t.done = t.done === true;
  t.chapters = plainList(t.chapters).slice(0, 20).map((c) => ({ t: str(c.t), txt: str(c.txt, 1500) }));
}

/** Nombres garantis numériques et listes garanties présentes, pour tous les écrans. */
function cleanDB(db) {
  Object.keys(db.users).forEach((n) => {
    const u = db.users[n];
    if (!isPlain(u)) { delete db.users[n]; return; }
    u.chars = plainList(u.chars).map(cleanChar);
    u.sessions = Array.isArray(u.sessions) ? u.sessions : [];
  });
  Object.keys(db.sessions).forEach((id) => {
    const s = db.sessions[id];
    if (!isPlain(s)) { delete db.sessions[id]; return; }
    s.chars = isPlain(s.chars) ? s.chars : {};
    Object.keys(s.chars).forEach((k) => { if (isPlain(s.chars[k])) cleanChar(s.chars[k]); else delete s.chars[k]; });
    if (s.rules && !isPlain(s.rules)) delete s.rules;
    s.tokens = plainList(s.tokens);
    s.tokens.forEach(cleanTok);
    if (s.maps) { s.maps = plainList(s.maps); s.maps.forEach((m) => { m.mons = plainList(m.mons); m.mons.forEach(cleanTok); }); }
    if (s.log) s.log = plainList(s.log);
    if (s.journal) { s.journal = plainList(s.journal); s.journal.forEach((e) => toNum(e, ['at'])); }
    if (s.customSpells) { s.customSpells = plainList(s.customSpells); s.customSpells.forEach((x) => toNum(x, ['level'])); }
    if (s.world !== undefined) cleanWorld(s);
    if (s.story !== undefined) cleanStory(s);
  });
  return db;
}

/** Texte stocké → base (ou base vide si illisible). */
function parseStored(text) {
  let data = null;
  try { data = JSON.parse(text); } catch (e) { data = null; }
  return unpackDB(data);
}

/** Lit la copie locale (ou une base vide si absente / illisible). */
function readLocalDB() { return parseStored(localStorage.getItem(STORAGE_KEY_DB)); }

/** Écrit la copie locale (format empaqueté, ignoré si identique à la dernière écriture). */
let _localText = null;
function writeLocalDB(db) {
  try {
    const text = JSON.stringify(packDB(db));
    if (text === _localText) return;
    localStorage.setItem(STORAGE_KEY_DB, text);
    _localText = text;
  } catch (e) { console.warn('localStorage indisponible', e); }
}


let _gistEtag = null;       // ETag de la dernière lecture (requêtes conditionnelles : un 304 ne coûte presque rien)
let _remoteText = null;     // dernier contenu brut connu du gist (texte empaqueté) — remplace tout cache d'objet
let _gistFile = GIST_FILE;  // nom réel du fichier dans le gist
let _rev = 0;               // numéro de la dernière version connue du gist
let _staleReads = 0;        // lectures périmées consécutives
let _remoteIds = null;      // ids vus dans la dernière lecture distante (pour détecter les suppressions)
let _backoffUntil = 0;      // horodatage jusqu'auquel on ne contacte plus GitHub (quota / erreur d'accès)
let _authWarned = false;    // vrai dès que le refus de clé a été signalé à l'écran (une seule fois)

const gistHeaders = (extra) => Object.assign({ 'Accept': 'application/vnd.github+json' }, SERVEUR ? {} : { 'Authorization': 'Bearer ' + GIST_TOKEN }, extra || {});

/** Quota dépassé ou accès refusé : on se met en pause au lieu de marteler l'API. */
function noteRate(res) {
  try {
    if (res.status === 401) {   // jeton refusé : inutile de réessayer toutes les 2,5 s
      console.error('GitHub 401 : jeton refusé (révoqué, expiré ou sans scope « gist »). Utilisez setGistToken(\'nouveau_jeton\').');
      if (!_authWarned) {       // dit une fois à l'écran, sinon l'erreur ne se voit que dans la console
        _authWarned = true;
        notif('⚠ Le cloud refuse la clé : la partie est enregistrée sur cet appareil seulement.', 8000);
        setCloudStatus('err', '⚠ Clé refusée');
      }
      _backoffUntil = Date.now() + 10 * 60000;
      return;
    }
    if (res.status !== 403 && res.status !== 429) return;
    setCloudStatus('err', '⏳ Cloud saturé');
    const retry = Number(res.headers.get('retry-after'));
    const reset = Number(res.headers.get('x-ratelimit-reset'));
    // Sans indication du serveur, on attend PAUSE_AVEUGLE_MS : assez pour calmer le refus, assez court pour ne pas figer la partie.
    _backoffUntil = Date.now() + (retry ? retry * 1000 : (res.headers.get('x-ratelimit-remaining') === '0' && reset ? Math.max(0, reset * 1000 - Date.now()) : PAUSE_AVEUGLE_MS));
  } catch (e) { _backoffUntil = Date.now() + PAUSE_AVEUGLE_MS; }
}

/**
 * Télécharge la base distante. Lève une erreur si échec.
 * `peek` = lecture « pour savoir » : si rien n'a changé (304) renvoie `null` sans rien construire.
 */
async function fetchRemoteDB(peek) {
  if (Date.now() < _backoffUntil) throw new Error('pause GitHub');
  const res = await fetch(GIST_URL, {
    cache: 'no-store',
    headers: gistHeaders(_gistEtag && _remoteText !== null ? { 'If-None-Match': _gistEtag } : null)
  });
  noteRate(res);
  if (res.status === 304 && _remoteText !== null) return peek ? null : parseStored(_remoteText);
  if (!res.ok) throw new Error('GET ' + res.status);

  const gist = await res.json();
  const files = gist.files || {};
  const name = files[GIST_FILE] ? GIST_FILE : Object.keys(files)[0];
  if (!name) throw new Error('Gist sans fichier');
  _gistFile = name;
  let text = files[name].content;
  if (files[name].truncated) {                       // fichier > 1 Mo : lecture du brut
    const raw = await fetch(files[name].raw_url, { cache: 'no-store' });
    if (!raw.ok) throw new Error('RAW ' + raw.status);
    text = await raw.text();
  }
  const db = unpackDB(text.trim() ? JSON.parse(text) : {});     // contenu illisible → erreur : ne jamais le prendre pour une base vide
  const rev = revOf(text);
  if (rev && rev < _rev && ++_staleReads < 3) throw new Error('lecture périmée');   // GitHub a renvoyé une ancienne copie
  _staleReads = 0;
  _rev = rev;
  _gistEtag = res.headers.get('ETag');
  _remoteText = text;
  trackRemoteDeletions(db);
  return db;
}

/** Numéro de version écrit en fin de document (0 s'il n'y en a pas). */
const revOf = (text) => { const m = /"rev":(\d+)\}\s*$/.exec(text); return m ? +m[1] : 0; };
const serialize = (db, rev) => JSON.stringify(rev ? { ...packDB(db), rev } : packDB(db));

/** Envoie la base complète au cloud (rien n'est envoyé si le contenu est identique). Lève une erreur si échec. */
async function pushRemoteDB(db) {
  if (Date.now() < _backoffUntil) throw new Error('pause GitHub');
  if (serialize(db, _rev) === _remoteText) return false;
  const text = serialize(db, _rev + 1);
  const res = await fetch(GIST_URL, {
    method: 'PATCH',
    headers: gistHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ files: { [_gistFile]: { content: text } } })
  });
  noteRate(res);
  if (!res.ok) throw new Error('PATCH ' + res.status);
  _rev++;
  _remoteText = text;                          // on connaît désormais le contenu distant : pas de relecture complète
  _gistEtag = res.headers.get('ETag');         // (null si non exposé : prochaine lecture complète, sans conséquence)
  try { res.body && res.body.cancel(); } catch (e) { /* ignoré */ }
  return true;
}


/* --- Suppressions distantes : compte / session / personnage supprimés ailleurs --- */

/** Liste des ids présents : comptes, sessions, personnages (par compte et par session). */
function collectIds(db) {
  const ids = { users: new Set(), sessions: new Set(), chars: new Set() };
  Object.keys(db.users).forEach((u) => {
    ids.users.add(u);
    ((db.users[u] && db.users[u].chars) || []).forEach((c) => c && ids.chars.add(c.id));
  });
  Object.keys(db.sessions).forEach((sid) => {
    ids.sessions.add(sid);
    Object.keys((db.sessions[sid] && db.sessions[sid].chars) || {}).forEach((cid) => ids.chars.add(cid));
  });
  return ids;
}

/** Compare avec la lecture précédente : ce qui a disparu a été supprimé (ici ou ailleurs). */
function trackRemoteDeletions(db) {
  const now = collectIds(db);
  const prev = _remoteIds;
  _remoteIds = now;
  if (!prev) return;
  const gone = { users: [], sessions: [], chars: [] };
  ['users', 'sessions', 'chars'].forEach((k) => prev[k].forEach((id) => { if (!now[k].has(id)) gone[k].push(id); }));
  if (gone.users.length || gone.sessions.length || gone.chars.length) {
    _lastGone = _lastGone || { users: [], sessions: [], chars: [] };
    ['users', 'sessions', 'chars'].forEach((k) => gone[k].forEach((id) => { if (!_lastGone[k].includes(id)) _lastGone[k].push(id); }));
  }
}
let _lastGone = null;

/**
 * Réagit aux suppressions détectées. Renvoie true si l'utilisateur a été éjecté
 * (compte supprimé) : l'appelant doit alors s'arrêter.
 * Ne fait rien pendant une sauvegarde locale en attente (évite les faux positifs).
 */
function applyRemoteDeletions(db) {
  if (_saveTimer || _savePending) return false;      // on garde _lastGone pour plus tard
  const gone = _lastGone;
  _lastGone = null;

  // Mon compte n'existe plus dans le cloud → déconnexion forcée
  if (G.currentUser && !db.users[G.currentUser] && gone && gone.users.includes(G.currentUser)) {
    stopDashSync(); stopAutoSync(); stopRealtimeMedia();
    G.inGame = false; G.ses = ''; G.isMJ = false; G.myChar = null; G.currentUser = null;
    _dbCache = null; _sessionHash = ''; _dashHash = '';
    localStorage.removeItem(STORAGE_KEY_USER);
    show('auth');
    notif('⚠ Votre compte a été supprimé.', 6000);
    return true;
  }
  if (!gone) return false;

  // Mon personnage actif a été supprimé
  if (G.myChar && gone.chars.includes(G.myChar.id) && G.ses && db.sessions[G.ses]) {
    const name = G.myChar.name;
    G.tokens = G.tokens.filter((t) => t.id !== G.myChar.id && t.guard !== G.myChar.id);
    delete G.chars[G.myChar.id];
    G.myChar = null;
    notif(`⚠ Votre personnage « ${name} » a été supprimé.`, 6000);
    renderAll();
  }
  return false;
}

/** Adopte une base tout juste lue ou écrite dans le cloud : elle devient la référence locale. */
function adoptRemote(db) {
  _dbCache = db;
  _baseText = _remoteText;
  writeLocalDB(db);
}

/** Vrai si une lecture du cloud ne doit pas remplacer l'état local maintenant. */
const localBusy = () => !!(_saveTimer || _savePending || G.dragging || G.painting);

/**
 * Renvoie la base. Utilise le cache sauf si `forceRefresh` est vrai.
 * En cas d'échec réseau, garde la dernière copie connue.
 */
async function getDB(forceRefresh = false) {
  if (_dbCache && (!forceRefresh || _saveTimer || _savePending)) return _dbCache;   // jamais écraser une sauvegarde en attente

  if (isLocalMode()) {
    _dbCache = readLocalDB();
    setCloudStatus('', '💾 Mode local');
    return _dbCache;
  }
  try {
    setCloudStatus('loading', '↻ Sync…');
    adoptRemote(await fetchRemoteDB());
    setCloudStatus('ok', '☁ Cloud OK');
  } catch (e) {
    console.warn('Cloud indisponible, base locale utilisée', e);
    _dbCache = _dbCache || readLocalDB();
    setCloudStatus('err', '⚠ Hors ligne');
  }
  return _dbCache;
}

let _failCount = 0;       // échecs d'envoi consécutifs (délai de nouvel essai croissant)
let _lastPush = 0;        // horodatage du dernier envoi (pour respecter SAVE_MIN_GAP_MS)

/**
 * Sauvegarde la base : mémoire + localStorage immédiatement,
 * cloud en différé (seul le dernier appel dans la fenêtre de 400 ms part).
 */
function saveDB(db) {
  _dbCache = db;
  writeLocalDB(db);
  if (isLocalMode()) return;
  _idleTicks = 0;                     // activité : on reprend le rythme de lecture normal
  clearTimeout(_saveTimer);
  _saveTimer = setTimeout(pushToCloud, SAVE_DEBOUNCE_MS);   // pas de copie : on enverra l'état le plus récent
}

/** Envoi effectif : lit le distant, fusionne, puis écrit. Jamais d'écrasement à l'aveugle. */
async function pushToCloud() {
  clearTimeout(_saveTimer);
  if (_savePending) { _saveTimer = setTimeout(pushToCloud, SAVE_DEBOUNCE_MS); return; }   // un envoi à la fois
  const gap = SAVE_MIN_GAP_MS - (Date.now() - _lastPush);
  if (gap > 0) { _saveTimer = setTimeout(pushToCloud, gap); return; }                     // trop tôt : on patiente (évite les refus du cloud)
  _saveTimer = null;                 // le minuteur a expiré : plus de sauvegarde « en attente »
  _savePending = true;
  _lastPush = Date.now();
  setSaveIndicator('saving');
  try {
    const remote = await fetchRemoteDB();                                         // lecture impossible → erreur → nouvel essai
    const sent = JSON.stringify(packDB(_dbCache || readLocalDB()));               // photo : le joueur peut continuer pendant l'envoi
    const merged = mergeDB(_baseText === null ? null : parseStored(_baseText), remote, parseStored(sent));
    await pushRemoteDB(merged);
    _savePending = false;
    _failCount = 0;
    if (localBusy()) { _baseText = sent; _gistEtag = null; }                      // modifié entre-temps : on garde le local, relecture complète au prochain tour
    else { adoptRemote(merged); if (!applyRemoteDeletions(merged)) applySessionFrom(merged); }
    setSaveIndicator('saved');
  } catch (e) {
    console.warn('Erreur de synchronisation', e);
    setSaveIndicator(_failCount < 3 ? 'retry' : 'error');   // un refus passager n'est pas une panne : on le dit autrement
    // nouvel essai avec l'état le plus récent : vite d'abord, puis de plus en plus espacé,
    // et jamais avant la fin d'une éventuelle pause demandée par le cloud.
    if (!_saveTimer) {
      const wait = Math.max(RETRY_FIRST_MS * Math.pow(2, Math.min(_failCount++, 4)), _backoffUntil - Date.now());
      _saveTimer = setTimeout(pushToCloud, wait);
    }
  } finally {
    _savePending = false;
  }
}

/* --- Fusion à trois voies : base commune, version distante, version locale --- */

const sameJSON = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);

/** Identité d'un élément de liste (personnage, jeton, tuile, sort, code…), ou null s'il n'en a pas. */
function itemKey(it) {
  if (typeof it === 'string') return 's' + it;
  if (!isPlain(it)) return null;
  if (it.id !== undefined) return 'i' + it.id;
  if (it.gx !== undefined) return 'c' + it.gx + ',' + it.gy;
  return it.name !== undefined ? 'n' + it.name : null;
}

/** Liste → Map par identité, ou null si des éléments sont indiscernables (doublons d'inventaire…). */
function listToMap(list) {
  const map = new Map();
  for (const it of list) {
    const k = itemKey(it);
    if (k === null || map.has(k)) return null;
    map.set(k, it);
  }
  return map;
}

/**
 * Garde les changements des DEUX côtés depuis `base`. Si la même valeur a changé
 * des deux côtés, la version locale gagne ; une suppression l'emporte toujours.
 */
const SUMS = ['hp', 'gold', 'xp'];
function merge3(base, remote, local) {
  if (sameJSON(local, base)) return remote;
  if (sameJSON(remote, base)) return local;
  if (remote === undefined || local === undefined) return base !== undefined ? undefined : (local === undefined ? remote : local);

  if (Array.isArray(remote) && Array.isArray(local)) {
    const b = listToMap(Array.isArray(base) ? base : []), r = listToMap(remote), l = listToMap(local);
    if (!b || !r || !l) return local;
    return [...new Set([...l.keys(), ...r.keys()])].map((k) => merge3(b.get(k), r.get(k), l.get(k))).filter((v) => v !== undefined);
  }
  if (isPlain(remote) && isPlain(local)) {
    const b = isPlain(base) ? base : {}, out = {};
    new Set([...Object.keys(remote), ...Object.keys(local)]).forEach((k) => {
      if (SUMS.includes(k) && [b[k], remote[k], local[k]].every(Number.isFinite)) {
        const n = Math.max(0, remote[k] + local[k] - b[k]);                       // deux coups portés en même temps s'ajoutent
        out[k] = k === 'hp' && local.maxHP > 0 ? Math.min(local.maxHP, n) : n;
        return;
      }
      const v = k === 'initOrd' ? (sameJSON(local[k], b[k]) ? remote[k] : local[k]) : merge3(b[k], remote[k], local[k]);   // l'ordre d'initiative ne se mélange pas
      if (v !== undefined) out[k] = v;
    });
    return out;
  }
  return local;
}

/** Fusionne la base locale dans la base distante. `base` = null : démarrage hors ligne, on ne fait qu'ajouter. */
function mergeDB(base, remote, local) {
  if (base) return sameJSON(remote, local) ? local : merge3(base, remote, local);
  const merged = { users: { ...local.users, ...remote.users }, sessions: { ...local.sessions, ...remote.sessions } };
  if (G.currentUser && local.users[G.currentUser]) merged.users[G.currentUser] = local.users[G.currentUser];
  return merged;
}


/* ==========================================================================
   5. INDICATEURS VISUELS
   ========================================================================== */

/** Crée (une seule fois) une pastille fixe en bas à droite. */
function ensureBadge(id, bottomPx) {
  let el = document.getElementById(id);
  if (!el) {
    el = document.createElement('div');
    el.id = id;
    el.style.cssText = `position:fixed;right:12px;bottom:${bottomPx}px;z-index:9999;display:none;` +
      'padding:3px 10px;border-radius:12px;font:11px monospace;background:rgba(0,0,0,.8);';
    document.body.appendChild(el);
  }
  return el;
}

/** Pastille de sauvegarde : 'saving' | 'saved' | 'retry' | 'error'. */
function setSaveIndicator(state) {
  const el = ensureBadge('_sync-indicator', 12);
  const looks = {
    saving: { text: '☁ Sauvegarde…',    color: '#f1c40f' },
    saved:  { text: '✓ Sauvegardé',     color: '#2ecc71' },
    retry:  { text: '⏳ Nouvel essai…', color: '#f1c40f' },
    error:  { text: '⚠ Erreur sync',    color: '#e74c3c' }
  }[state];
  el.textContent = looks.text;
  el.style.color = looks.color;
  el.style.display = 'block';
  if (state === 'saved') setTimeout(() => { el.style.display = 'none'; }, SAVED_BADGE_MS);
}

/** Pastille « ↻ sync » affichée brièvement quand des changements distants sont appliqués. */
function showSyncPulse() {
  const el = ensureBadge('_sync-pulse', 40);
  el.textContent = '↻ sync';
  el.style.color = '#7fd4ff';
  el.style.display = 'block';
  setTimeout(() => { el.style.display = 'none'; }, SYNC_PULSE_MS);
}

/** Statut cloud du tableau de bord : kind = 'ok' | 'err' | 'loading'. */
function setCloudStatus(kind, text) {
  const el = document.getElementById('dash-cloud-status');
  if (!el) return;
  el.className = 'cloud-status ' + kind;
  el.textContent = text;
}


/* ==========================================================================
   6. SYNCHRONISATION TEMPS RÉEL EN SESSION
   ========================================================================== */

/** Empreinte (texte JSON) de ce qui est partagé dans une session. */
const hashReplacer = (k, v) => (isBigImg(v) ? 'img' + v.length + ':' + hashStr(v) : v);   // une image ne pèse pas dans l'empreinte
function computeSessionHash(s) {
  if (!s) return '';
  return JSON.stringify({
    tiles: s.tiles, bg: s.bg, fog: !!s.fog, dark: !!s.dark, sky: s.sky || '', mapId: s.mapId || '', tokens: s.tokens || [],
    chars: s.chars, initOrd: s.initOrd, turnIdx: s.turnIdx, hasActed: s.hasActed, customSpells: s.customSpells, rules: s.rules || {}
  }, hashReplacer);
}

/* --- Lectures périodiques : en pause quand l'onglet est masqué, plus espacées quand rien ne bouge --- */
let _idleTicks = 0;         // lectures consécutives sans changement (session)
let _dashIdleTicks = 0;     // idem, tableau de bord
let _sessGen = 0, _dashGen = 0;   // invalident les boucles arrêtées (pas de boucle fantôme)
const POLL_SLOW_AFTER = 8;  // lectures « vides » avant de ralentir d'un cran
const SESSION_POLL_MAX_MS = 10000, DASH_POLL_MAX_MS = 20000;

const nextDelay = (base, idle, max) => Math.min(max, base * (1 + Math.floor(idle / POLL_SLOW_AFTER)));

/** Démarre la lecture périodique du cloud (1 lecture après 500 ms, puis toutes les 2,5 s, ralentie si rien ne change). */
function startAutoSync() {
  stopAutoSync();
  if (isLocalMode()) return;
  _idleTicks = 0;
  const gen = _sessGen;
  const loop = async () => {
    if (gen !== _sessGen) return;
    if (!document.hidden || G.voiceEnabled) await pollSession();          // en vocal, il faut entendre arriver les autres
    if (gen === _sessGen) _sessionPollTimer = setTimeout(loop, nextDelay(SESSION_POLL_MS, G.voiceEnabled ? 0 : _idleTicks, SESSION_POLL_MAX_MS));
  };
  _sessionPollTimer = setTimeout(loop, 500);
}

function stopAutoSync() {
  _sessGen++;
  clearTimeout(_sessionPollTimer);
  _sessionPollTimer = null;
}

/** Une lecture : détecte la suppression de la session, sinon applique les changements distants. */
async function pollSession() {
  if (!G.ses || localBusy()) return;
  try {
    const db = await fetchRemoteDB(true);
    if (db === null) { _idleTicks++; return; }              // 304 : rien n'a changé côté cloud
    if (localBusy()) { _gistEtag = null; return; }          // une action a commencé pendant la lecture : on relira
    if (applyRemoteDeletions(db)) return;
    adoptRemote(db);
    if (applySessionFrom(db)) { _idleTicks = 0; showSyncPulse(); } else _idleTicks++;
  } catch (e) { /* réseau instable ou pause GitHub : on réessaiera au prochain tour */ }
}

/** Applique la session ouverte telle qu'elle est dans `db`. Renvoie true si l'affichage a changé. */
function applySessionFrom(db) {
  if (!G.ses || !G.inGame) return false;
  const session = db.sessions[G.ses];
  if (!session) { handleSessionDeleted(); return false; }
  voiceSync(session.voice || {});
  logSync(session.log);
  renderJournal();
  renderWorld();
  storyNews();
  const hash = computeSessionHash(session);
  if (hash === _sessionHash) return false;                  // changement ailleurs : rien à redessiner
  _sessionHash = hash;
  applyRemoteSession(session);
  renderAll();
  refreshList();
  refreshSheet();
  return true;
}

/** Coupe micro et ambiance sonore (libère AudioContext, flux micro et boucles d'analyse). */
function stopRealtimeMedia() {
  voiceStop();
  stopAmbience(true);
}

/** Remplace l'état local par l'état partagé. */
function applyRemoteSession(s) {
  const entry = mapEntry();
  G.bg = s.bg || 'dungeon';
  G.fog = !!s.fog; G.dark = !!s.dark; G.sky = s.sky || ''; G.mapId = s.mapId || '';
  updBgButtons();
  G.tiles = s.tiles || [];
  G.tokens = s.tokens || [];
  G.chars = s.chars || {};
  if (G.myChar && G.chars[G.myChar.id]) G.myChar = G.chars[G.myChar.id];
  G.initOrd = s.initOrd || [];
  G.turnIdx = s.turnIdx == null ? -1 : s.turnIdx;
  G.hasActed = s.hasActed || {};
  G.customSpells = s.customSpells || [];
  G.rules = s.rules || {};
  updTurn();
  if (!G.isMJ && mapEntry() !== entry) fitMap();             // nouvelle carte : la vue suit le héros
}

/** La session a été supprimée par le MJ : on quitte proprement. */
function handleSessionDeleted() {
  const name = G.sesNm;
  stopAutoSync(); stopRealtimeMedia();
  G.inGame = false; G.ses = ''; G.isMJ = false; G.myChar = null;
  closeAllPopups();
  notif(`⚠ La session '${name}' a été supprimée par le Maître du Jeu.`, 5000);
  show('dashboard');
  refreshDash();
  startDashSync();
}


/* ==========================================================================
   7. SYNCHRONISATION DU TABLEAU DE BORD
   ========================================================================== */

/** Sessions d'un autre MJ où le compte `me` a un personnage : [[code, session], …]. */
const joinedSessions = (db, me) => Object.entries(db.sessions).filter(([, s]) => s.mj !== me && Object.values(s.chars || {}).some((c) => c.owner === me));

/** Empreinte du tableau de bord : mes sessions (id, nom, nb de joueurs), celles rejointes et mes personnages. */
function computeDashHash(db) {
  const me = db.users[G.currentUser];
  if (!me) return '';
  const sessions = me.sessions.map((id) => {
    const s = db.sessions[id];
    return s ? { id, name: s.name, players: Object.keys(s.chars || {}).length } : null;
  });
  return JSON.stringify({ sessions, joined: joinedSessions(db, G.currentUser).map(([id, s]) => [id, s.name]), chars: me.chars });
}

function startDashSync() {
  stopDashSync();
  if (isLocalMode()) return;
  _dashIdleTicks = 0;
  const gen = _dashGen;
  const loop = async () => {
    if (gen !== _dashGen) return;
    if (!document.hidden) await pollDash();
    if (gen === _dashGen) _dashPollTimer = setTimeout(loop, nextDelay(DASH_POLL_MS, _dashIdleTicks, DASH_POLL_MAX_MS));
  };
  _dashPollTimer = setTimeout(loop, 300);
}

function stopDashSync() {
  _dashGen++;
  clearTimeout(_dashPollTimer);
  _dashPollTimer = null;
}

async function pollDash() {
  if (!G.currentUser || localBusy()) return;
  try {
    const db = await fetchRemoteDB(true);
    if (db === null) { _dashIdleTicks++; return; }
    if (localBusy()) { _gistEtag = null; return; }
    if (applyRemoteDeletions(db)) return;
    adoptRemote(db);
    const hash = computeDashHash(db);
    if (hash === _dashHash) { _dashIdleTicks++; return; }
    _dashHash = hash;
    _dashIdleTicks = 0;
    refreshDash();                            // redessine depuis le cache, sans nouveau fetch
  } catch (e) { /* ignoré */ }
}

/** Retour sur l'onglet / retour du réseau : lecture immédiate et rythme normal. */
function wakeSync() {
  if (document.hidden || isLocalMode()) return;
  _idleTicks = 0; _dashIdleTicks = 0;
  if (_sessionPollTimer && G.ses) pollSession();
  else if (_dashPollTimer && G.currentUser) pollDash();
}
document.addEventListener('visibilitychange', wakeSync);
window.addEventListener('online', wakeSync);

/** Onglet fermé pendant les quelques instants où un changement n'est pas encore parti. */
window.addEventListener('beforeunload', (e) => {
  if ((_saveTimer || _savePending) && _failCount === 0) e.preventDefault();
});


/* ==========================================================================
   8. COMPTES
   ========================================================================== */

/** Affiche un message d'erreur dans l'élément #id. */
function showFormError(id, msg) {
  const el = qs(id);
  el.textContent = msg;
  el.style.display = 'block';
}

/** Ouvre une session utilisateur : mémorise le nom et affiche le tableau de bord. */
function openAccount(name) {
  G.currentUser = name;
  localStorage.setItem(STORAGE_KEY_USER, name);
  showDashboard();
  startDashSync();
}

/** Compte portant exactement ce nom (« constructor » et autres noms internes de JavaScript exclus). */
const accountOf = (db, name) => (Object.prototype.hasOwnProperty.call(db.users, name) ? db.users[name] : null);

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const PBKDF2_ROUNDS = 210000;

/** Mot de passe haché (PBKDF2 + sel) : « p2$sel$empreinte ». Illisible même en ayant la base. */
async function hashPass(pass, salt = b64(crypto.getRandomValues(new Uint8Array(16)))) {
  if (!crypto.subtle) return encodePass(pass);                  // page ouverte en http simple : le navigateur refuse le hachage
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: PBKDF2_ROUNDS }, key, 256);
  return `p2$${salt}$${b64(bits)}`;
}

/** Vérifie un mot de passe, haché ou à l'ancien format. */
async function checkPass(user, pass) {
  const stored = String((user && user.pass) || '');
  if (!stored) return false;
  return stored === (stored.startsWith('p2$') ? await hashPass(pass, stored.split('$')[1]) : encodePass(pass));
}

/**
 * Ancien format des mots de passe : simple encodage. Converti à la première connexion réussie.
 * btoa refuse les caractères hors Latin-1 (€, emoji…) : ceux-là passent par l'UTF-8.
 */
function encodePass(pass) {
  try { return btoa(pass); } catch (e) { return 'u8:' + btoa(String.fromCharCode(...new TextEncoder().encode(pass))); }
}

async function doRegister() {
  const name  = qs('reg-name').value.trim();
  const pass  = qs('reg-pass').value;
  const pass2 = qs('reg-pass2').value;

  if (name.length < 2)  return showFormError('reg-err', 'Nom trop court (min 2).');
  if (name.length > 24) return showFormError('reg-err', 'Nom trop long (max 24).');
  if (pass.length < 8)  return showFormError('reg-err', 'Mot de passe trop court (min 8).');
  if (pass !== pass2)   return showFormError('reg-err', 'Les mots de passe ne correspondent pas.');

  const hash = await hashPass(pass);
  const db = await getDB(true);
  if (name in db.users) return showFormError('reg-err', 'Ce nom est déjà pris.');

  db.users[name] = { pass: hash, chars: [], sessions: [] };
  saveDB(db);
  openAccount(name);
  notif(`Compte créé ! Bienvenue ${name} !`);
}

async function doLogin() {
  const name = qs('login-name').value.trim();
  const pass = qs('login-pass').value;

  const db = await getDB(true);
  const user = accountOf(db, name);
  if (!await checkPass(user, pass)) return showFormError('login-err', 'Identifiants incorrects.');
  if (!user.pass.startsWith('p2$')) { user.pass = await hashPass(pass); saveDB(db); }      // ancien format : mis à niveau
  openAccount(name);
}

/** Fenêtre « Changer de mot de passe ». */
async function changePassword() {
  const old = qs('pw-old').value, next = qs('pw-new').value;
  if (next.length < 8) return showFormError('pw-err', 'Mot de passe trop court (min 8).');
  if (!await checkPass(accountOf(await getDB(true), G.currentUser), old)) return showFormError('pw-err', 'Mot de passe actuel incorrect.');
  const hash = await hashPass(next), db = await getDB();
  db.users[G.currentUser].pass = hash;
  saveDB(db);
  qs('pw-old').value = qs('pw-new').value = ''; qs('pw-err').style.display = 'none';
  closeModal('modal-pass');
  notif('Mot de passe changé.');
}

function doLogout() {
  stopDashSync();
  stopAutoSync();
  stopRealtimeMedia();
  Object.assign(G, { currentUser: null, inGame: false, ses: '', isMJ: false, myChar: null });
  localStorage.removeItem(STORAGE_KEY_USER);
  qs('login-pass').value = '';
  show('auth');
}

/** Suppression définitive du compte, de ses sessions et de ses personnages. */
async function doDeleteAccount() {
  const me = G.currentUser;
  const warning = `Supprimer le compte « ${me} » ?\n\n• Le compte\n• Tous vos personnages\n• Toutes les sessions que vous avez créées (MJ)\n\nCette action est irréversible.`;
  if (!(await askYes(warning))) return;
  if ((await askText(`Pour confirmer, retapez votre nom d'utilisateur : ${me}`)) !== me) return;

  stopDashSync();
  stopAutoSync();
  const db = await getDB(true);

  // 1. Sessions dont je suis le MJ
  Object.keys(db.sessions).forEach((id) => {
    if (db.sessions[id].mj === me) delete db.sessions[id];
  });
  // 2. Mes personnages et jetons dans les sessions des autres
  Object.values(db.sessions).forEach((s) => {
    Object.keys(s.chars || {}).forEach((cid) => { if (s.chars[cid].owner === me) delete s.chars[cid]; });
    s.tokens = (s.tokens || []).filter((t) => t.owner !== me);
  });
  // 3. Le compte lui-même
  delete db.users[me];

  saveDB(db);
  localStorage.removeItem(STORAGE_KEY_USER);
  Object.assign(G, { currentUser: null, inGame: false, ses: '', isMJ: false, myChar: null });
  if (!isLocalMode()) await pushToCloud();

  show('auth');
  notif('Compte supprimé définitivement.');
}

/** Reconnexion automatique au chargement de la page. */
document.addEventListener('DOMContentLoaded', async () => {
  const saved = localStorage.getItem(STORAGE_KEY_USER);
  if (!saved) return;
  const db = await getDB(true);
  if (accountOf(db, saved)) openAccount(saved);
});


/* ==========================================================================
   9. SESSIONS ET PERSONNAGES
   ========================================================================== */

/** Code de session unique de 4 caractères (re-tiré en cas de collision). */
function generateSessionCode(db) {
  let code;
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';           // sans 0/O ni 1/I, faciles à confondre
  do { code = Array.from(crypto.getRandomValues(new Uint8Array(4)), (n) => abc[n % 32]).join(''); }
  while (db.sessions[code]);
  return code;
}

/** Crée une session dont l'utilisateur courant est le MJ. */
async function createSession(name) {
  const db = await getDB();
  const title = (name || '').trim() || 'Aventure';
  const code = generateSessionCode(db);

  db.sessions[code] = { name: title, mj: G.currentUser, chars: {}, tiles: [], bg: 'dungeon', tokens: [], created: Date.now() };
  db.users[G.currentUser].sessions.push(code);
  saveDB(db);
  refreshDash();
  notif(`Session '${title}' créée ! Code: ${code}`);
}

/** Supprime une session (réservé au MJ). */
async function deleteSession(code) {
  if (!(await askYes('Supprimer cette session et toutes ses données ?'))) return;
  const db = await getDB();
  delete db.sessions[code];
  db.users[G.currentUser].sessions = db.users[G.currentUser].sessions.filter((id) => id !== code);
  if (G.ses === code) G.ses = '';
  saveDB(db);
  refreshDash();
}

/** Supprime un personnage du compte ET de toutes les sessions. */
async function deleteChar(index) {
  const before = ((_dbCache || readLocalDB() || { users: {} }).users[G.currentUser] || {}).chars || [], want = before[index] && before[index].id;
  if (!want || !(await askYes('Supprimer ce personnage définitivement ?'))) return;
  const db = await getDB();
  const at = db.users[G.currentUser].chars.findIndex((c) => c.id === want);   // la liste a pu changer pendant la question
  if (at < 0) return;
  const [removed] = db.users[G.currentUser].chars.splice(at, 1);
  Object.values(db.sessions).forEach((s) => {
    delete (s.chars || {})[removed.id];
    s.tokens = (s.tokens || []).filter((t) => t.id !== removed.id && t.guard !== removed.id);
  });
  saveDB(db);
  refreshDash();
}

/** Copie une session de la base vers l'état global G (point d'entrée commun MJ / joueur). */
function loadSessionIntoG(code, session, asMJ) {
  G.ses = code;
  G.sesNm = session.name;
  G.isMJ = asMJ;
  G.tiles = session.tiles || [];
  G.bg = session.bg || 'dungeon';
  G.fog = !!session.fog; G.dark = !!session.dark; G.sky = session.sky || ''; G.mapId = session.mapId || '';
  G.tokens = session.tokens || [];
  G.chars = session.chars || {};
  G.initOrd = session.initOrd || [];
  G.turnIdx = session.turnIdx == null ? -1 : session.turnIdx;
  G.hasActed = session.hasActed || {};
  G.customSpells = session.customSpells || [];
  G.rules = session.rules || {};
  _sessionHash = computeSessionHash(session);
}

/**
 * Entre dans une session en tant que MJ.
 * `avecHeros` : le MJ joue aussi son héros. S'il n'en a pas encore dans cette
 * session, la fenêtre de choix du personnage s'ouvre (plus besoin de sortir et de revenir).
 */
async function loadSession(code, avecHeros) {
  const db = await getDB(true);
  const session = db.sessions[code];
  if (!session) return notif('Session introuvable !');

  loadSessionIntoG(code, session, true);
  // Le MJ retrouve le héros qu'il a déjà DANS CETTE session (jamais celui d'une autre partie).
  const mien = Object.values(G.chars).find((c) => c && c.owner === G.currentUser);
  G.myChar = mien ? G.chars[mien.id] || mien : null;
  show('vtt');
  stopDashSync();
  initVTT();
  startAutoSync();
  if (avecHeros && !G.myChar) openModal('modal-pick-char');
  notif(`Session '${session.name}' chargée !`);
}

/** Rejoint une session par son code, en tant que joueur. */
async function joinSession(rawCode) {
  const code = (rawCode || '').trim().toUpperCase();
  if (!code) return notif('Entrez un code de session.');

  const db = await getDB(true);
  const session = db.sessions[code];
  if (!session) return notif('Session introuvable ! Vérifiez le code.');

  loadSessionIntoG(code, session, false);

  // Retrouve mon personnage : d'abord par propriétaire, sinon par id dans mes personnages
  const myChars = db.users[G.currentUser].chars;
  const found = Object.values(G.chars).find((c) => c.owner === G.currentUser)
             || myChars.find((c) => G.chars[c.id]);
  G.myChar = found ? G.chars[found.id] || found : null;

  show('vtt');
  stopDashSync();
  initVTT();
  startAutoSync();

  if (G.myChar) notif(`Bon retour ${G.myChar.name} !`);
  else { openModal('modal-pick-char'); notif('Session rejointe ! Choisissez un personnage.'); }
}

/** Écrit l'état de jeu courant (G) dans la session, puis recopie mon personnage dans mon compte. */
function saveSession() {
  if (!G.ses) return;
  const db = _dbCache || readLocalDB();
  const session = db.sessions[G.ses];
  if (!session) return;

  Object.assign(session, {
    tiles: G.tiles, bg: G.bg, fog: G.fog, dark: G.dark, sky: G.sky, mapId: G.mapId, tokens: G.tokens, chars: G.chars,
    initOrd: G.initOrd, turnIdx: G.turnIdx, hasActed: G.hasActed, customSpells: G.customSpells
  });
  if (G.isMJ) session.rules = G.rules;         // seul le MJ fixe les droits des joueurs

  // Le personnage vit à deux endroits (compte + session) : on garde les deux identiques
  if (G.myChar && db.users[G.currentUser]) {
    const list = db.users[G.currentUser].chars;
    const i = list.findIndex((c) => c.id === G.myChar.id);
    if (i >= 0) list[i] = G.myChar;
  }
  saveDB(db);
}


/* ==========================================================================
   10. IMAGES DES JETONS (correction de l'anomalie n°3)
   ========================================================================== */

/** Cache des images décodées : { urlOuDataURL → { img, loaded, waiters } }. */
const TOK_IMG_CACHE = new Map();      // LRU : l'entrée la plus récemment utilisée est la dernière
const TOK_IMG_MAX = 80;

function getTokImg(src, onLoad) {
  let entry = TOK_IMG_CACHE.get(src);

  if (!entry) {
    entry = { img: new Image(), loaded: false, waiters: [] };
    const e = entry;
    e.img.onload = () => {
      e.loaded = true;
      e.waiters.forEach((cb) => cb(e.img));
      e.waiters = [];
    };
    e.img.onerror = () => { e.waiters = []; };   // image cassée : on abandonne en silence
    e.img.src = src;
    TOK_IMG_CACHE.set(src, entry);
    while (TOK_IMG_CACHE.size > TOK_IMG_MAX) TOK_IMG_CACHE.delete(TOK_IMG_CACHE.keys().next().value);   // évince la plus ancienne
  } else {
    TOK_IMG_CACHE.delete(src); TOK_IMG_CACHE.set(src, entry);   // « récemment utilisée »
  }

  if (entry.loaded) return entry.img;
  if (onLoad) entry.waiters.push(onLoad);
  return null;
}
