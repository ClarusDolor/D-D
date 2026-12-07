/* ==========================================================================
   LA TAVERNE DES HÉROS — Personnages du MJ (pnj.js)

   Un PNJ est un jeton de type « npc ». Tout ce que le MJ écrit est dans `t.npc` :
     role, say (texte de la bulle), talk (ce qu'il dit), lore (son histoire),
     topics (une ligne « question | réponse » par sujet), shop (service),
     far (vu à travers le brouillard), hid (caché aux joueurs),
     quest { title, text, mode, target, gold, xp, items, end } ou null,
     who { idPersonnage: 'on' | 'ok' | 'done' } : où en est chaque héros.
   ========================================================================== */

const NPC_NEAR = 2;                          // distance pour lui parler, en cases

/** Comment une quête réussit. */
const QUEST_MODES = {
  mj: 'Quand le MJ la valide',
  item: 'En rapportant un objet',
  kill: 'En battant un monstre',
  now: 'Tout de suite (cadeau, message)'
};
const QUEST_STATES = { on: 'En cours', ok: 'Réussie, récompense à prendre', done: 'Terminée' };

const npcOf = (id) => { const t = tokById(id); return t && t.type === 'npc' ? t : null; };
const myTok = () => (G.myChar ? tokById(G.myChar.id) : null);
const npcNear = (t, me = myTok()) => !!me && me.hp > 0 && t.hp > 0 && tokDist(me, t) <= NPC_NEAR && !sightBlocked(me, t);
const sameName = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
/** Objet du sac demandé par une quête : « corde » accepte « Corde (15 m) ». */
const questItem = (ch, q) => (ch.inventory || []).findIndex((x) => x.toLowerCase().includes(q.target.toLowerCase()));
const rewardText = (q) => [q.gold && `${q.gold} po`, q.xp && `${q.xp} XP`, ...q.items].filter(Boolean).join(', ');

/** PNJ de la carte affichée et des autres cartes enregistrées : une quête continue ailleurs. */
const allNpcs = () => [...G.tokens, ...savedMaps().filter((m) => m.id !== G.mapId).flatMap((m) => m.mons || [])].filter((t) => t.type === 'npc');

/** Quêtes acceptées par un héros, pour sa fiche. */
const questsOf = (ch) => allNpcs().filter((t) => t.npc.quest && /^(on|ok)$/.test(t.npc.who[ch.id]));

function questList(ch) {
  const list = questsOf(ch);
  return list.length ? `<div class="lp-h">Quêtes</div>${list.map((t) => `<div class="sp-item"><span>${ico('parchemin')} <span class="sp-txt">${esc(t.npc.quest.title)}<small>${
    t.npc.who[ch.id] === 'ok' ? `Réussie ! Retournez voir ${esc(t.name)}.` : esc(t.npc.quest.text || 'Donnée par ' + t.name)}</small></span></span></div>`).join('')}` : '';
}

/** Un monstre vient d'être battu : les quêtes qui le demandaient sont réussies. */
function npcKill(m) {
  allNpcs().forEach((t) => {
    const q = t.npc.quest;
    if (!q || q.mode !== 'kill' || !(sameName(q.target, m.name) || sameName(q.target, m.name.replace(/ \d+$/, '')))) return;
    Object.keys(t.npc.who).filter((id) => t.npc.who[id] === 'on').forEach((id) => {
      t.npc.who[id] = 'ok';
      log(`🏆 Quête réussie : « ${q.title} ». Retournez voir ${t.name}.`, 'gld');
    });
  });
}


/* ---- Bulle au-dessus du PNJ ---- */

/** Signe, texte et couleur de la bulle, pour celui qui regarde. Null : pas de bulle. */
function npcMark(t) {
  const n = t.npc, q = n.quest, st = G.myChar && n.who[G.myChar.id];
  if (t.hp <= 0) return null;
  if (G.isMJ && n.hid) return { sym: '', txt: 'Caché', color: '#b9b2a6' };
  if (q && st === 'ok') return { sym: '?', txt: 'Récompense', color: '#a5e08c' };
  if (q && st === 'on') return { sym: '?', txt: 'En cours', color: '#d5ccb8' };
  if (q && st !== 'done') return { sym: '!', txt: n.say || 'Quête', color: '#ffd35c' };
  return { sym: n.say ? '' : '…', txt: n.say, color: '#f1e2bd' };
}

/** La bulle garde une taille lisible quand la carte est dézoomée : on la repère de loin. */
function drawNpcBubbles(ctx, cs) {
  G.tokens.forEach((t) => {
    const m = t.type === 'npc' && !fogHides(t) && npcMark(t);
    if (!m) return;
    const at = _slide.get(t.id) || { x: t.gridX, y: t.gridY }, cx = (at.x + 0.5) * cs, tip = (at.y + 0.5) * cs - cs * 0.54, near = t.id === _talkId;
    const f = Math.round(Math.max(14, Math.min(26, cs * 0.28))), txt = [m.sym, cs >= 26 || near || !m.sym ? m.txt : ''].filter(Boolean).join(' ');
    ctx.save();
    ctx.font = `700 ${f}px Cinzel, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = Math.max(f * 1.5, ctx.measureText(txt).width + f), h = f * 1.5, y = tip - f * 0.45 - h;
    ctx.shadowColor = near ? '#ffe9a0' : 'rgba(0,0,0,.7)'; ctx.shadowBlur = near ? 16 : 7;
    ctx.fillStyle = m.color; ctx.strokeStyle = '#3a2210'; ctx.lineWidth = Math.max(1.5, f * 0.1); ctx.lineJoin = 'round';
    const r = f * 0.45, x = cx - w / 2, b = y + h, p = f * 0.35;
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, b, r); ctx.arcTo(x + w, b, x, b, r);
    ctx.lineTo(cx + p, b); ctx.lineTo(cx, tip); ctx.lineTo(cx - p, b);
    ctx.arcTo(x, b, x, y, r); ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0; ctx.stroke();
    ctx.fillStyle = '#2a1606'; ctx.fillText(txt, cx, y + h / 2 + f * 0.06);
    ctx.restore();
  });
}

let _talkId = null;
/** Bouton « Parler à… » quand mon héros est près d'un PNJ. Appelé à chaque dessin de la carte. */
function updTalkBtn() {
  const me = !G.isMJ && !G.initOrd.length && myTok();
  const near = me ? G.tokens.filter((t) => t.type === 'npc' && !fogHides(t) && npcNear(t, me)).sort((a, b) => tokDist(me, a) - tokDist(me, b))[0] : null;
  const key = near ? near.id : null, b = qs('npc-btn'), txt = near ? `Parler à ${near.name}` : '';
  if (key !== _talkId) { _talkId = key; renderAll(); }
  if (b.textContent !== txt) { b.textContent = txt; b.style.display = txt ? '' : 'none'; }
}


/* ---- Dialogue (joueurs) ---- */

let _npcId = null, _topic = -1;              // PNJ ouvert, et sujet choisi (-2 : son histoire)

const npcTopics = (t) => String(t.npc.topics || '').split('\n').map((l) => l.split('|').map((s) => s.trim())).filter(([q, a]) => q && a);

function talkTo(id) {
  const t = npcOf(id);
  if (!t) return;
  if (!G.myChar) return notif('Choisissez d\'abord un personnage.');
  if (t.hp <= 0) return notif(`☠ ${t.name} ne répond plus.`);
  if (!npcNear(t)) return notif(`Approchez-vous de ${t.name} pour lui parler.`);
  _npcId = id; _topic = -1;
  renderTalk();
  openModal('modal-npc');
}

function renderTalk() {
  const t = npcOf(_npcId), ch = G.myChar;
  if (!t || !ch) return closeModal('modal-npc');
  const n = t.npc, q = n.quest, st = n.who[ch.id], topics = npcTopics(t), has = q && q.mode === 'item' && questItem(ch, q) >= 0;
  const said = _topic === -2 ? n.lore : topics[_topic] ? topics[_topic][1] : st === 'done' && q && q.end ? q.end : n.talk || 'Bonjour, voyageur.';
  const btn = (i, txt) => `<button class="btn-sm${_topic === i ? ' on' : ''}" onclick="_topic=${i};renderTalk()">${esc(txt)}</button>`;
  const service = n.shop === 'heal' ? '<button class="btn-sm wide" onclick="npcHeal()">💚 Se faire soigner</button>' : SHOPS[n.shop] ? `<button class="btn-sm wide" onclick="npcShop()">${esc(SHOPS[n.shop].title)}</button>` : '';
  const goal = !q ? '' : q.mode === 'item' ? `Objet à rapporter : ${q.target}` : q.mode === 'kill' ? `Monstre à vaincre : ${q.target}` : '';
  qs('modal-npc-title').textContent = t.name;
  qs('npc-box').innerHTML = `<div class="cs-head"><div class="cs-av">${avHTML(t.avatar, t.isImg)}</div><div class="cs-sub">${esc(n.role || '')}</div></div>
    <p class="npc-say">${esc(said)}</p>
    <div class="npc-topics">${_topic !== -1 ? btn(-1, '← Revenir') : ''}${n.lore ? btn(-2, 'Parlez-moi de vous') : ''}${topics.map(([x], i) => btn(i, x)).join('')}</div>
    ${q && st !== 'done' ? `<div class="rule-block npc-quest"><h4>${ico('parchemin')} ${esc(q.title)}</h4><p class="npc-txt">${esc(q.text)}</p>
      ${goal ? `<p><b>${esc(goal)}</b></p>` : ''}${rewardText(q) ? `<p>Récompense : <b>${esc(rewardText(q))}</b></p>` : ''}
      ${!st ? '<button class="btn-main" onclick="npcAccept()">Accepter</button>'
        : st === 'ok' || has ? `<button class="btn-main" onclick="npcReward()">${has && st !== 'ok' ? `Donner : ${esc(q.target)}` : 'Terminer la quête'}</button>`
        : '<p class="hint">Quête en cours. Revenez quand ce sera fait.</p>'}</div>` : ''}
    ${service}`;
}

/** PNJ du dialogue, si mon héros est toujours à côté. */
function talking() {
  const t = npcOf(_npcId);
  if (t && G.myChar && npcNear(t)) return t;
  closeModal('modal-npc');
  return void notif('Approchez-vous pour lui parler.');
}

function npcAccept() {
  const t = talking(), ch = G.myChar;
  if (!t || !t.npc.quest || t.npc.who[ch.id]) return;
  t.npc.who[ch.id] = t.npc.quest.mode === 'now' ? 'ok' : 'on';
  log(`📜 ${ch.name} accepte la quête « ${t.npc.quest.title} »`, 'gld');
  commit(); showChar(); renderTalk();
}

function npcReward() {
  const t = talking(), ch = G.myChar, q = t && t.npc.quest, st = q && t.npc.who[ch.id];
  if (!q || !/^(on|ok)$/.test(st)) return;
  const i = q.mode === 'item' ? questItem(ch, q) : -1;
  if (st !== 'ok' && i < 0) return renderTalk();
  if (st !== 'ok') ch.inventory.splice(i, 1);                                  // validée par le MJ : on garde l'objet
  t.npc.who[ch.id] = 'done';
  ch.gold += q.gold;
  ch.inventory = [...(ch.inventory || []), ...q.items];
  log(`🏆 ${ch.name} termine « ${q.title} »${rewardText(q) ? ' : ' + rewardText(q) : ''}`, 'gld');
  if (q.xp) giveXp(ch, q.xp);
  _topic = -1;
  persist(); showChar(); renderGoldTab(); renderTalk();
}

function npcShop() {
  const t = talking();
  if (!t) return;
  closeModal('modal-npc'); openShop(t.npc.shop);
}

function npcHeal() {
  const t = talking(), me = myTok();
  if (!t) return;
  if (G.initOrd.length) return notif('⚠ Pas pendant un combat.');
  if (me.hp >= me.maxHP) return notif('Vous êtes déjà en pleine forme.');
  applyHp(me, me.maxHP - me.hp, `💚 ${t.name} soigne`);
  persist(); showChar();
}


/* ---- Création et gestion (MJ) ---- */

let _npcEdit = null, _npcAv = null, _npcItems = [];      // PNJ modifié (null : nouveau), son image, objets en récompense

function npcEdit(id) {
  if (!G.isMJ) return;
  const t = npcOf(id), n = t ? t.npc : { far: true }, q = n.quest || {}, v = (x) => esc(x || '');
  _npcEdit = t ? t.id : null;
  _npcAv = t ? { avatar: t.avatar, isImg: !!t.isImg } : { avatar: '🧙', isImg: false };
  _npcItems = [...(q.items || [])];
  const opts = (list, cur) => list.map(([k, txt]) => `<option value="${k}"${k === (cur || list[0][0]) ? ' selected' : ''}>${esc(txt)}</option>`).join('');
  const area = (key, label, val, rows, hint) => `<label class="span2">${label} <textarea class="inp" id="npc-${key}" rows="${rows}" maxlength="1500" placeholder="${esc(hint)}">${v(val)}</textarea></label>`;
  qs('modal-npc-edit-title').textContent = t ? `Modifier ${t.name}` : 'Créer un PNJ';
  qs('npc-form').innerHTML = `<div class="cm-prev" id="npc-prev"></div>
    <div class="form-grid">
      <div class="span2 cm-pick" id="npc-pick"></div>
      <label class="span2">Ou votre propre image <input class="inp" type="file" accept="image/*" onchange="readImageFile(this.files[0], 96, (url) => npcPick(url, true))"></label>
      <label>Nom * <input class="inp" id="npc-name" maxlength="40" value="${t ? v(t.name) : ''}" placeholder="ex : Vieux Bram"></label>
      <label>Rôle <input class="inp" id="npc-role" maxlength="60" value="${v(n.role)}" placeholder="ex : Forgeron du village"></label>
      <label class="span2">Texte de sa bulle <input class="inp" id="npc-say" maxlength="24" value="${v(n.say)}" placeholder="ex : À l'aide ! (vide : automatique)"></label>
      ${area('talk', 'Ce qu\'il dit', n.talk, 3, 'Approchez, j\'ai besoin de bras solides…')}
      ${area('lore', 'Son histoire', n.lore, 4, 'Ce qu\'il raconte si on lui demande qui il est.')}
      ${area('topics', 'Questions des joueurs', n.topics, 3, 'Une par ligne : Où est la mine ? | Au nord, après le pont.')}
      <label class="span2">Service <select class="inp" id="npc-shop">${opts([['', 'Aucun'], ['heal', '💚 Soigne les héros'], ...Object.keys(SHOPS).map((k) => [k, SHOPS[k].title])], n.shop)}</select></label>
      <label class="right-row span2"><input type="checkbox" id="npc-far" ${n.far ? 'checked' : ''}><span>Visible de loin, même dans le brouillard</span></label>
      <label class="right-row span2"><input type="checkbox" id="npc-hid" ${n.hid ? 'checked' : ''}><span>Caché aux joueurs pour l'instant</span></label>
    </div>
    <h4 class="lp-h">Quête (facultative)</h4>
    <button type="button" class="btn-sm wide" onclick="npcInvent()">🎲 Inventer une quête</button>
    <div class="form-grid">
      <label class="span2">Titre <input class="inp" id="npc-qtitle" maxlength="60" value="${v(q.title)}" placeholder="Laissez vide s'il n'a pas de quête"></label>
      ${area('qtext', 'Ce qu\'il faut faire', q.text, 3, 'Des gobelins ont volé mon marteau…')}
      <label>Elle réussit <select class="inp" id="npc-qmode" onchange="npcMode()">${opts(Object.entries(QUEST_MODES), q.mode)}</select></label>
      <label id="npc-qtarget-wrap"><span></span> <input class="inp" id="npc-qtarget" maxlength="60" list="npc-targets" value="${v(q.target)}"></label>
      <datalist id="npc-targets"></datalist>
      <label>Or <input class="inp" id="npc-qgold" type="number" min="0" value="${q.gold || 0}"></label>
      <label>Expérience <input class="inp" id="npc-qxp" type="number" min="0" value="${q.xp || 0}"></label>
      <div class="span2"><div id="npc-items"></div>
        <div class="give-row"><input class="inp sm chest-new" id="npc-new" list="npc-goods" maxlength="60" aria-label="Objet en récompense" placeholder="Objet en récompense" onkeydown="if (event.key === 'Enter') npcAddItem()"><button class="btn-sm" onclick="npcAddItem()">Ajouter</button></div>
        <datalist id="npc-goods">${goodsOptions()}</datalist></div>
      ${area('qend', 'Ce qu\'il dit une fois la quête terminée', q.end, 2, 'Merci, je n\'oublierai pas.')}
    </div>
    <div id="npc-who"></div>`;
  npcPick(_npcAv.avatar, _npcAv.isImg); npcMode(); npcShowItems(); renderWho();
  qs('npc-del').style.display = t ? '' : 'none';
  openModal('modal-npc-edit');
}

const goodsOptions = () => Object.values(SHOPS).slice(1).flatMap((s) => s.items).map((it) => `<option value="${esc(it.name)}">`).join('');

function npcPick(avatar, isImg) {
  _npcAv = { avatar, isImg: !!isImg };
  qs('npc-prev').innerHTML = avHTML(avatar, isImg);
  qs('npc-pick').innerHTML = AVATARS.map((a) => `<button class="av-opt${a === avatar ? ' on' : ''}" title="${esc(emojiIcon(a) || a)}" aria-label="${esc(emojiIcon(a) || a)}" onclick="npcPick(${jsArg(a)})">${ico('', a)}</button>`).join('');
}

/** La cible de la quête : un objet, un monstre, ou rien. */
function npcMode() {
  const m = qs('npc-qmode').value, w = qs('npc-qtarget-wrap');
  w.style.visibility = m === 'item' || m === 'kill' ? '' : 'hidden';
  w.firstChild.textContent = m === 'kill' ? 'Monstre à vaincre' : 'Objet à rapporter';
  qs('npc-targets').innerHTML = m === 'kill' ? MONSTERS_PRESET.map((x) => `<option value="${esc(x.name)}">`).join('') : goodsOptions();
}

function npcShowItems() {
  qs('npc-items').innerHTML = _npcItems.map((x, i) => `<div class="inv-item"><span>${ico(itemIcon(x))} ${esc(x)}</span><button class="btn-sm danger" aria-label="Retirer" onclick="_npcItems.splice(${i},1);npcShowItems()">✕</button></div>`).join('');
}

function npcAddItem() {
  const name = qs('npc-new').value.trim();
  if (!name) return;
  _npcItems.push(name);
  qs('npc-new').value = '';
  npcShowItems();
}

function saveNpc() {
  const val = (k) => qs('npc-' + k).value.trim(), num = (k) => Math.max(0, Math.floor(+val(k)) || 0), name = val('name'), mode = val('qmode');
  if (!G.isMJ) return;
  if (!name) { qs('npc-name').focus(); return notif('Donnez un nom !'); }
  if (val('qtitle') && (mode === 'item' || mode === 'kill') && !val('qtarget')) { qs('npc-qtarget').focus(); return notif(mode === 'item' ? 'Quel objet faut-il rapporter ?' : 'Quel monstre faut-il vaincre ?'); }
  if (!val('qtitle') && (val('qtext') || _npcItems.length || num('qgold') || num('qxp'))) { qs('npc-qtitle').focus(); return notif('Donnez un titre à la quête.'); }
  npcAddItem();                                                                // objet écrit mais pas encore ajouté
  let t = npcOf(_npcEdit);
  if (_npcEdit && !t) { closeModal('modal-npc-edit'); return notif('Ce PNJ n\'est plus sur la carte.'); }
  const fresh = !t;
  if (fresh) {
    const [x, y] = viewCell();
    t = { id: 'n' + Date.now() + Math.random(), type: 'npc', color: '#c9a84c', maxHP: 10, hp: 10, ac: 10, dex: 10, gridX: x, gridY: y, npc: { who: {} } };
    G.tokens.push(t);
  }
  Object.assign(t, { name, ..._npcAv });
  t.npc = {
    who: t.npc.who, role: val('role'), say: val('say'), talk: val('talk'), lore: val('lore'), topics: val('topics'), shop: val('shop'),
    far: qs('npc-far').checked, hid: qs('npc-hid').checked,
    quest: val('qtitle') ? { title: val('qtitle'), text: val('qtext'), mode, target: val('qtarget'), gold: num('qgold'), xp: num('qxp'), items: [..._npcItems], end: val('qend') } : null
  };
  closeModal('modal-npc-edit');
  commit();
  notif(fresh ? `${name} est sur la carte. Glissez son jeton pour le placer.` : `${name} est à jour.`);
}

async function deleteNpc() {
  const t = npcOf(_npcEdit);
  if (!t || !G.isMJ || !(await askYes(`Supprimer ${t.name} et sa quête ?`)) || npcOf(_npcEdit) !== t) return;
  remember(); rememberGone((k) => k === t);
  removeTokens((k) => k === t);
  closeModal('modal-npc-edit'); commit();
}

/** Où en est chaque héros : le MJ valide, annule ou propose à nouveau. */
function renderWho() {
  const t = npcOf(_npcEdit), q = t && t.npc.quest, el = qs('npc-who');
  if (!el) return;
  const btn = (id, st, txt) => `<button class="btn-sm" onclick="setQuest(${jsArg(id)},'${st}')">${txt}</button>`;
  el.innerHTML = !q ? '' : `<h4 class="lp-h">Où en sont les héros</h4>${Object.values(G.chars).map((c) => {
    const st = t.npc.who[c.id];
    return `<div class="inv-item"><span><b>${esc(c.name)}</b> · ${QUEST_STATES[st] || 'Pas commencée'}</span><span class="inv-btns">${
      !st ? btn(c.id, 'on', 'Donner') : st === 'on' ? btn(c.id, 'ok', 'Valider') + btn(c.id, '', 'Annuler') : btn(c.id, '', 'Recommencer')}</span></div>`;
  }).join('') || '<div class="empty">Aucun héros dans la session.</div>'}`;
}

function setQuest(id, st) {
  const t = npcOf(_npcEdit), ch = G.chars[id];
  if (!t || !ch || !G.isMJ || !t.npc.quest) return;
  if (st) t.npc.who[id] = st; else delete t.npc.who[id];
  if (st === 'on') log(`📜 ${ch.name} reçoit la quête « ${t.npc.quest.title} »`, 'gld');
  if (st === 'ok') log(`🏆 ${ch.name} a réussi « ${t.npc.quest.title} ». Retournez voir ${t.name}.`, 'gld');
  commit(); renderWho();
}

/** Un changement est arrivé d'un autre joueur : la fenêtre ouverte se met à jour. */
function refreshNpc() {
  if (qs('modal-npc').classList.contains('on')) renderTalk();
  if (qs('modal-npc-edit').classList.contains('on')) renderWho();
}
