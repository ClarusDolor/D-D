/* ==========================================================================
   PIÈGES
   Tuile « trap », invisible pour les joueurs. `c` = { trap: clé de TRAPS, seen }.
   Un héros qui passe à côté peut le repérer (SAG). Repéré, il bloque le passage
   et se désamorce (DEX). Sinon il se déclenche quand on marche dessus.
   ========================================================================== */

/** dc : difficulté pour repérer, éviter et désamorcer · dice : dégâts (+1 dé tous les 4 niveaux) · cond : état · kind : type de danger. */
const TRAPS = {
  fosse:   { name: 'Fosse',               dc: 12, dice: [1, 6], txt: 'Le sol se dérobe.' },
  dards:   { name: 'Dards empoisonnés',   dc: 13, dice: [1, 4], cond: '☠', kind: 'poison', txt: 'Des dards partent du mur.' },
  lames:   { name: 'Lames tournantes',    dc: 14, dice: [2, 6], txt: 'Des lames sortent du sol.' },
  flammes: { name: 'Jet de flammes',      dc: 13, dice: [2, 4], cond: '🔥', kind: 'feu', txt: 'Le feu jaillit des dalles.' },
  filet:   { name: 'Filet',               dc: 12, cond: '⛓', txt: 'Un filet tombe du plafond.' }
};

const trapOf = (d) => TRAPS[d.c && d.c.trap] || Object.values(TRAPS)[cellRand(d.gx, d.gy, Object.keys(TRAPS).length)];
const trapSeen = (d) => !!(d.c && d.c.seen);
const _searched = new Set();                                 // pièges déjà cherchés par mon héros : un seul essai chacun

/** Signale le piège à tous. */
function showTrap(d) {
  d.c = { trap: Object.keys(TRAPS).find((k) => TRAPS[k] === trapOf(d)), seen: true };
}

/** Mon héros s'arrête : il peut repérer les pièges à deux cases. Renvoie vrai si quelque chose a changé. */
function spotTraps(t) {
  const ch = G.chars[t.id];
  if (!ch) return false;
  const found = G.tiles.filter((d) => d.type === 'trap' && !trapSeen(d) && tokDist(t, { gridX: d.gx, gridY: d.gy }) <= 2 && !sightBlocked(t, { gridX: d.gx, gridY: d.gy })).filter((d) => {
    const key = [G.ses, G.mapId, ch.id, d.gx, d.gy].join();
    if (_searched.has(key)) return false;
    _searched.add(key);
    return rollDie(20) + statModifier(ch.stats.sag) + (ch.profBonus || 2) >= trapOf(d).dc;
  });
  found.forEach((d) => { showTrap(d); log(`👁 ${t.name} repère un piège : ${trapOf(d).name}`, 'hl'); });
  if (found.length) notif('👁 Vous repérez un piège ! Touchez-le pour le désamorcer.', 5000);
  return found.length > 0;
}

/** Premier piège caché sur le trajet d'un déplacement. */
function trapOnWay(x0, y0, x1, y1) {
  if (!G.tiles.some((d) => d.type === 'trap')) return null;
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 1; i <= n; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / n), y = Math.round(y0 + ((y1 - y0) * i) / n);
    const d = G.tiles.find((k) => k.type === 'trap' && k.gx === x && k.gy === y && !trapSeen(k));
    if (d && !G.tokens.some((k) => k.gridX === x && k.gridY === y)) return d;
  }
  return null;
}

/** Le piège se déclenche sur ce héros, puis disparaît. */
function springTrap(t, d) {
  const p = trapOf(d), ch = G.chars[t.id], safe = rollSave(t, 'dex', p.dc, p.kind);
  clearProp(d);
  log(`⚠ ${t.name} déclenche un piège : ${p.name}. ${p.txt}${safe ? ' Esquivé à moitié !' : ''}`, 'atk');
  notif(`⚠ ${p.name} ! ${p.txt}`, 5000);
  if (p.dice) {
    const hurt = rollDice(p.dice[0] + Math.floor(((ch && ch.level) || 1) / 4), p.dice[1]).sum;
    applyHp(t, -Math.max(1, Math.floor(hurt / ((safe ? 2 : 1) * (resists(t, p.kind) ? 2 : 1)))), '⚠ Piège :');
  }
  if (p.cond && !safe && t.hp > 0 && (p.cond !== '🔥' || G.initOrd.length)) addCond(t, p.cond);
  persist(); showChar(); refreshList(); updTurn();
}

/** Bonus de désamorçage : DEX, plus la maîtrise pour un Roublard ou avec des outils de voleur. */
function disarmBonus(ch) {
  return statModifier(ch.stats.dex) + (ch.cls === 'Roublard' || (ch.inventory || []).includes('Outils de voleur') ? ch.profBonus || 2 : 0);
}

/** Fenêtre d'un piège : réglages pour le MJ, désamorçage pour un joueur. */
function openTrap() {
  const d = cellTile(), ch = G.myChar;
  if (!d || d.type !== 'trap') return closeModal('modal-cell');
  const p = trapOf(d);
  document.querySelector('#modal-cell h3').textContent = `⚠ ${p.name}`;
  if (G.isMJ) {
    qs('cell-box').innerHTML = `<div class="chest-modes gen-row">${Object.entries(TRAPS).map(([k, v]) => `<button class="btn-sm${v === p ? ' on' : ''}" aria-pressed="${v === p}" onclick="trapEdit((c) => { c.trap = '${k}'; })">${v.name}</button>`).join('')}</div>
      <p class="hint">${p.txt} ${p.dice ? `${p.dice[0]}d${p.dice[1]} dégâts. ` : ''}Difficulté ${p.dc}.</p>
      <label class="gen-check"><input type="checkbox"${trapSeen(d) ? ' checked' : ''} onchange="trapEdit((c) => { c.seen = this.checked; })"> Visible par les joueurs</label>
      <button class="btn-main" onclick="trapRemove()">Retirer le piège</button>`;
  } else if (ch) {
    const b = disarmBonus(ch), odds = Math.max(5, Math.min(100, (21 - (p.dc - b)) * 5));
    qs('cell-box').innerHTML = `<p class="hint">Dextérité contre difficulté ${p.dc}. Raté de beaucoup, il se déclenche. ${ch.cls !== 'Roublard' && !(ch.inventory || []).includes('Outils de voleur') ? 'Des outils de voleur aideraient.' : ''}</p>
      <button class="btn-main" onclick="disarmTrap()">Désamorcer (${odds} %)</button>`;
  }
  openModal('modal-cell');
}

function trapEdit(fn) {
  const d = cellTile();
  if (!d || d.type !== 'trap' || !G.isMJ) return closeModal('modal-cell');
  const seen = trapSeen(d);
  showTrap(d); d.c.seen = seen;
  fn(d.c);
  commit(); openTrap();
}

function trapRemove() {
  const d = cellTile();
  closeModal('modal-cell');
  if (!d || d.type !== 'trap' || !G.isMJ) return;
  clearProp(d); commit();
}

function disarmTrap() {
  const d = cellTile(), ch = G.myChar, t = myTok();
  closeModal('modal-cell');
  if (!d || d.type !== 'trap' || !t || t.hp <= 0 || tokDist(t, { gridX: d.gx, gridY: d.gy }) > 1) return;
  if (G.initOrd.length) {                                    // en combat, c'est l'action du tour
    if (currentTurnId() !== t.id || hasPlayed(t.id)) return notif('⚠ Il faut votre action, à votre tour.');
    G.hasActed[t.id] = 9; updTurn();
  }
  const p = trapOf(d), b = disarmBonus(ch), roll = rollDie(20), total = roll + b;
  showDice(total, [roll], `Désamorcer : d20${formatModifier(b)} contre ${p.dc}`, roll === 20 ? 'crit' : roll === 1 ? 'fum' : '', 20);
  if (total >= p.dc) { clearProp(d); log(`🔧 ${t.name} désamorce : ${p.name} (${total})`, 'hl'); return commit(); }
  log(`🔧 ${t.name} rate le désamorçage (${total} contre ${p.dc})`, 'atk');
  if (total <= p.dc - 5) return springTrap(t, d);
  notif('Raté, mais le piège ne bouge pas.'); commit();
}

/** Le MJ voit tous les pièges ; les joueurs, ceux qu'ils ont repérés. */
function drawTraps(ctx, cs) {
  G.tiles.forEach((d) => {
    if (d.type !== 'trap' || !(G.isMJ || trapSeen(d)) || !visibleCell(d.gx, d.gy, cs)) return;
    const x = d.gx * cs, y = d.gy * cs, s = cs * 0.2;
    ctx.save();
    ctx.globalAlpha = trapSeen(d) ? 1 : 0.6;
    ctx.fillStyle = 'rgba(20,8,4,.6)'; ctx.fillRect(x + cs * 0.1, y + cs * 0.1, cs * 0.8, cs * 0.8);
    ctx.strokeStyle = '#d0492c'; ctx.lineWidth = Math.max(1, cs * 0.04); ctx.strokeRect(x + cs * 0.1, y + cs * 0.1, cs * 0.8, cs * 0.8);
    ctx.fillStyle = '#e8dcc4'; ctx.strokeStyle = '#1c1109'; ctx.lineWidth = Math.max(0.5, cs * 0.02);
    for (let i = 0; i < 9; i++) {
      const cx = x + cs * (0.28 + (i % 3) * 0.22), cy = y + cs * (0.34 + Math.floor(i / 3) * 0.22);
      ctx.beginPath(); ctx.moveTo(cx - s * 0.35, cy); ctx.lineTo(cx, cy - s); ctx.lineTo(cx + s * 0.35, cy); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  });
}
