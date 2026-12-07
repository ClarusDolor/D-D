/* ==========================================================================
   VILLAGES ET QUÊTES AU HASARD
   Les quêtes acceptées se retrouvent dans les cartes créées ensuite : le monstre
   demandé ou l'objet perdu attend les héros au bout d'un donjon (voir questGoals).
   ========================================================================== */

const FOLK_NAMES = ['Aldric', 'Maude', 'Perrin', 'Ysolde', 'Gontran', 'Brune', 'Théodran', 'Hersende', 'Colas', 'Mirabelle', 'Osric', 'Sibylle', 'Tancrède', 'Aveline', 'Berthe', 'Lubin', 'Odile', 'Garin', 'Fanchon', 'Roland'];
const VILLAGE_NAMES = ['Vallombre', 'Pont-aux-Corbeaux', 'Brumeval', 'Trois-Chênes', 'Hautecombe', 'La Meule', 'Roncefort', 'Sombrebois', 'Clairfontaine', 'Vieux-Gué'];

/** Métiers du village. shop : service du PNJ · room : meubles de sa maison. */
const FOLK_JOBS = [
  { role: 'Tient l\'auberge', say: 'Auberge', shop: 'inn', talk: 'Entrez, le feu est allumé et la soupe est chaude.', room: ['bench', 'table', 'chair', 'chair', 'barrel', 'barrel'] },
  { role: 'Vend du matériel', say: 'Marchandises', shop: 'adv', talk: 'Corde, torches, rations : tout ce qu\'on regrette de ne pas avoir emporté.', room: ['shelf', 'shelf', 'crate', 'crate', 'table'] },
  { role: 'Travaille à la forge', say: 'Forge', shop: 'armu', talk: 'Une bonne lame ne se marchande pas. Enfin, presque pas.', room: ['fire', 'table', 'crate', 'barrel'] },
  { role: 'Soigne les malades', say: 'Soins', shop: 'heal', talk: 'Asseyez-vous. Montrez-moi cette blessure.', room: ['bed', 'bed', 'shelf', 'rug'] },
  { role: 'Prépare des potions', say: 'Potions', shop: 'potion', talk: 'Ne touchez à rien. Surtout pas à la fiole verte.', room: ['shelf', 'shelf', 'table', 'barrel'] },
  { role: 'Étudie la magie', say: 'Magie', shop: 'magic', talk: 'Vous sentez ? L\'air picote. C\'est bon signe. En général.', room: ['shelf', 'shelf', 'rug', 'table', 'chair'] }
];
const FOLK_LIVES = ['Cultive la terre', 'Garde les moutons', 'Pêche à l\'étang', 'Coupe du bois', 'Surveille la route', 'Tisse la laine'];
const FOLK_TALK = ['Des voyageurs ! Ça faisait longtemps.', 'Si vous cherchez du travail, vous tombez bien.', 'Parlez moins fort, les murs écoutent.', 'Le temps se gâte. Et pas seulement dans le ciel.'];
const FOLK_LORE = ['Je suis né ici, et mes parents aussi. La route, je la regarde passer.', 'J\'ai été soldat, autrefois. Je préfère les poules.', 'Je suis arrivé un soir d\'orage et je ne suis jamais reparti.', 'On raconte des choses sur ma famille. La moitié est fausse.'];

/** Où se cachent les monstres, pour les textes de quête. */
const LAIRS = { donjon: 'dans le vieux donjon', crypte: 'dans la crypte', grotte: 'dans la grotte', glace: 'dans la grotte de glace', volcan: 'au pied du volcan', foret: 'dans la forêt' };
const KILL_QUESTS = [
  ['Les bêtes disparaissent', 'Chaque nuit, une bête de moins dans l\'enclos. On a vu ce monstre {lieu} : {cible}. Débarrassez-nous-en.', 'Les bêtes dorment tranquilles. Nous aussi.'],
  ['La route coupée', 'Plus aucun marchand ne passe. Le coupable se cache {lieu}. Monstre à vaincre : {cible}.', 'Deux chariots sont passés ce matin. Merci.'],
  ['Une vieille vengeance', 'J\'ai perdu quelqu\'un {lieu}. Le monstre y est encore : {cible}. Je veux que ça s\'arrête.', 'C\'est fini, alors. Merci.'],
  ['Des cris dans la nuit', 'Ça vient de là-bas, {lieu}. Les anciens savent ce que c\'est : {cible}. Allez-y avant qu\'il ne vienne ici.', 'Plus un bruit depuis hier. On a presque du mal à dormir.']
];
const ITEM_QUESTS = [
  ['Le souvenir perdu', 'Médaillon d\'argent', 'On me l\'a volé, et le voleur a été vu près d\'un souterrain. Retrouvez mon médaillon.', 'Il est encore plus beau que dans mon souvenir.'],
  ['La page manquante', 'Grimoire aux pages cousues', 'Ce livre ne doit pas rester sous terre. Rapportez-le, et ne le lisez pas.', 'Vous ne l\'avez pas lu, n\'est-ce pas ?'],
  ['La cloche muette', 'Battant de bronze', 'Notre cloche ne sonne plus. Son battant a fini au fond d\'un repaire.', 'Écoutez ! Elle sonne de nouveau.'],
  ['L\'héritage', 'Sceau de famille', 'Sans ce sceau, la maison de mes parents sera vendue. Il a disparu avec des pillards.', 'La maison est sauvée. Vous y aurez toujours un lit.']
];

/** Quête adaptée à un groupe : `xp` est le budget d'un combat moyen. */
function randomQuest(xp, lvl) {
  const reward = { gold: (10 + rollDie(10)) * 2 * lvl, xp: Math.round(FIGHT_XP[Math.min(20, lvl) - 1] / 2), items: Math.random() < 0.3 ? ['Potion de soins (2d4+2)'] : [] };
  const worth = (m) => XP_BY_CR[m.cr] || 10, all = Object.entries(GEN_STYLES).filter(([k]) => LAIRS[k]).flatMap(([k, s]) => s.mons.map((n) => [k, MONSTERS_PRESET.find((m) => m.name === n)]));
  const can = all.filter(([, m]) => m && !m.boss && worth(m) <= xp * 1.5);
  if (!can.length || Math.random() < 0.35) {                 // aucun monstre à sa mesure : un objet à rapporter
    const [title, target, text, end] = pickOne(ITEM_QUESTS);
    return { title, text, end, mode: 'item', target, ...reward };
  }
  const top = Math.max(...can.map(([, m]) => worth(m)));
  const [place, m] = pickOne(can.filter(([, k]) => worth(k) >= top / 3)), [title, text, end] = pickOne(KILL_QUESTS);
  return { title, text: text.replace('{lieu}', LAIRS[place]).replace('{cible}', m.name), end, mode: 'kill', target: m.name, ...reward };
}

/** Ce que la nouvelle carte doit contenir pour les quêtes en cours : { foes: [noms], items: [objets] }. */
function questGoals(style) {
  const st = GEN_STYLES[style], live = allNpcs().map((t) => t.npc).filter((n) => n.quest && Object.values(n.who).includes('on')).map((n) => n.quest);
  const foes = live.filter((q) => q.mode === 'kill').map((q) => MONSTERS_PRESET.find((m) => sameName(m.name, q.target))).filter((m) => m && (st.mons.includes(m.name) || !Object.values(GEN_STYLES).some((s) => (s.mons || []).includes(m.name))));
  const items = live.filter((q) => q.mode === 'item' && ITEM_QUESTS.some(([, it]) => it === q.target) && !Object.values(G.chars).some((ch) => questItem(ch, q) >= 0)).map((q) => q.target);
  return { foes: [...new Set(foes.map((m) => m.name))].slice(0, 2), items: [...new Set(items)].slice(0, 2) };
}

/** Village : { tiles, folk: [{ job, x, y }], name }. L'entrée est sur la route, à gauche. */
function buildVillage(W, H) {
  const R = (n) => Math.floor(Math.random() * n), type = new Array(W * H).fill('grass'), extra = {}, cx = W >> 1, cy = H >> 1, plaza = cy * W + cx, folk = [];
  const road = (i) => { if (type[i] === 'grass') type[i] = 'road'; };
  const cost = (i) => (type[i] === 'road' ? 1 : type[i] === 'grass' ? 3 + cellRand(i % W, Math.floor(i / W), 3) : 400);
  for (let y = cy - 2; y <= cy + 2; y++) for (let x = cx - 3; x <= cx + 3; x++) if (Math.hypot((x - cx) / 3.4, (y - cy) / 2.5) <= 1) type[y * W + x] = 'road';
  const gates = [(cy + R(5) - 2) * W + 1, (cy + R(5) - 2) * W + W - 2];
  gates.forEach((g) => cheapPath(W, H, g, plaza, cost).forEach(road));
  type[plaza] = 'statue';

  const jobs = [...FOLK_JOBS], homes = Math.round(W * H / 110);
  for (let n = 0, tries = 0; n < homes && tries < 900; tries++) {
    const job = jobs[0], w = job ? 6 + R(3) : 5 + R(2), h = job ? 5 + R(2) : 5, x = 1 + R(W - w - 2), y = 1 + R(H - h - 2), cells = [], ring = [];
    for (let b = y - 1; b <= y + h; b++) for (let a = x - 1; a <= x + w; a++) (a < x || b < y || a === x + w || b === y + h ? ring : cells).push(b * W + a);
    if (Math.hypot(x + w / 2 - cx, y + h / 2 - cy) > (W / 2) * (0.45 + tries / 900) || cells.some((i) => type[i] !== 'grass') || ring.some((i) => !/^(grass|road)$/.test(type[i]))) continue;
    const down = y + h / 2 < cy, dx = x + 1 + R(w - 2), door = (down ? y + h - 1 : y) * W + dx, out = door + (down ? W : -W), old = [...type];
    if (out < W || out >= W * (H - 1)) continue;
    cells.forEach((i) => { const a = i % W, b = Math.floor(i / W); type[i] = a === x || b === y || a === x + w - 1 || b === y + h - 1 ? 'wall' : 'wood'; });
    const way = cheapPath(W, H, out, plaza + W, cost);
    if (!way.length || way.some((i) => !/^(grass|road)$/.test(type[i]))) { old.forEach((t, i) => { type[i] = t; }); continue; }
    way.forEach(road);
    type[door] = 'door';
    // meubles le long des murs, sans gêner la porte ; l'habitant au milieu
    const inner = cells.filter((i) => type[i] === 'wood'), host = inner[Math.floor(inner.length / 2)], entry = door + (down ? -W : W);
    const edge = inner.filter((i) => i !== host && i !== entry && cellsAround(i, W, H).some((j) => type[j] === 'wall') && !cellsAround(i, W, H).includes(entry));
    (job ? job.room : ['bed', 'table', 'chair', 'shelf'].slice(0, 2 + R(3))).forEach((t) => {
      if (edge.length < 2) return;
      const i = edge.splice(R(edge.length), 1)[0], side = [i - W, i + 1, i + W, i - 1].findIndex((j) => type[j] === 'wall');
      type[i] = t;
      if (/^(bed|shelf)$/.test(t) && side > 0) extra[i] = { r: side };
    });
    folk.push({ job, x: host % W, y: Math.floor(host / W) });
    jobs.shift(); n++;
  }
  type.forEach((t, i) => {                                                        // arbres : denses au bord, rares dans le village
    const x = i % W, y = Math.floor(i / W), rim = Math.min(x, y, W - 1 - x, H - 1 - y);
    if (t === 'grass' && (rim < 1 || Math.random() < (rim < 3 ? 0.35 : 0.035)) && !cellsAround(i, W, H).some((j) => type[j] === 'door')) type[i] = 'forest';
  });
  [[-2, -1], [2, -1], [-2, 1], [2, 1]].forEach(([a, b]) => { if (R(2)) type[plaza + b * W + a] = pickOne(['barrel', 'crate', 'log']); });
  const tiles = type.map((t, i) => ({ gx: i % W, gy: Math.floor(i / W), type: t, ...extra[i] }));
  tiles.unshift(...tiles.splice(gates[0], 1));
  return { tiles, folk, name: pickOne(VILLAGE_NAMES.filter((n) => !savedMaps().some((m) => m.name === n)).concat(savedMaps().length > 9 ? VILLAGE_NAMES : [])) };
}

/** Pose les habitants : métiers, rumeurs, et au moins une quête. */
function addFolk(folk, xp, lvl) {
  const names = [...FOLK_NAMES].sort(() => Math.random() - 0.5), titles = new Set();
  folk.forEach(({ job, x, y }, n) => {
    let quest = !job || n >= folk.length - 2 || Math.random() < 0.2 ? randomQuest(xp, lvl) : null;
    if (quest && titles.has(quest.title)) quest = null;
    if (quest) titles.add(quest.title);
    G.tokens.push({
      id: 'n' + Date.now() + Math.random(), type: 'npc', name: names[n % names.length], avatar: pickOne(Object.keys(RACES)), isImg: false, color: '#c9a84c', maxHP: 10, hp: 10, ac: 10, dex: 10, gridX: x, gridY: y,
      npc: { who: {}, role: job ? job.role : pickOne(FOLK_LIVES), say: job ? job.say : '', talk: job ? job.talk : pickOne(FOLK_TALK), lore: pickOne(FOLK_LORE), topics: `Quelles sont les nouvelles ? | ${pickOne(RUMORS)}`, shop: job ? job.shop : '', far: true, hid: false, quest }
    });
  });
}

/** Bouton « Inventer une quête » de la fenêtre d'un PNJ. */
function npcInvent() {
  const party = genParty(), q = randomQuest(fightXp(party), genLevel(party)), set = (k, v) => { qs('npc-' + k).value = v; };
  set('qtitle', q.title); set('qtext', q.text); set('qmode', q.mode); npcMode(); set('qtarget', q.target); set('qgold', q.gold); set('qxp', q.xp); set('qend', q.end);
  _npcItems = [...q.items]; npcShowItems();
}
