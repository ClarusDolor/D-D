/* ==========================================================================
   HISTOIRE AUTOMATIQUE
   Pour jouer à deux ou trois sans vrai MJ : celui qui crée la session joue aussi
   son héros, et le site raconte. Une histoire tirée au hasard emmène le groupe
   sur la carte du monde (js/monde.js) : un indice à trouver, un chef à vaincre,
   puis le retour au village. Chaque étape ajoute un chapitre, lu par toute la table.
   Rangée dans la session : session.story = { title, chef, start, clue, lair, step,
   chapters: [{ t, txt }], boss, gold, xp, done }.
   L'appareil du MJ suit la partie et fait avancer l'histoire (lui seul écrit).
   ========================================================================== */

/**
 * Histoires possibles. {village}, {indice}, {repaire} : noms des lieux ; {chef} : le monstre à vaincre.
 * Les textes : début, arrivée à l'indice, indice trouvé, arrivée au repaire, chef vaincu, fin.
 */
const STORY_PLOTS = [
  { title: 'La Cloche de {village}',
    txt: ['Depuis trois nuits, la cloche de {village} sonne toute seule, à minuit. Le prêtre a vu des traces de pas qui partent vers {indice}. Personne n\'ose y aller. Sauf vous.',
      'Vous arrivez à {indice}. L\'air est lourd. Quelque chose vous observe entre les ombres.',
      'Parmi les restes des créatures, un parchemin roulé : « Quand la cloche aura sonné sept fois, {chef} viendra chercher le village. » Une carte griffonnée montre {repaire}.',
      'Voici {repaire}. Les murs sont couverts du même symbole que sur le parchemin. Au fond, une voix grave compte jusqu\'à sept.',
      '{chef} s\'effondre. Au même instant, très loin, la cloche de {village} se tait.',
      'Les habitants de {village} vous attendent sur la place. Ce soir, la cloche reste muette, et l\'auberge offre la tournée.'] },
  { title: 'Le Convoi Disparu',
    txt: ['Un convoi de marchands devait arriver à {village} il y a quatre jours. On n\'en a retrouvé qu\'une roue cassée sur la route de {indice}. Le bourgmestre promet une belle récompense.',
      'Vous arrivez à {indice}. Des caisses éventrées traînent un peu partout. Des grognements viennent de plus loin.',
      'Les bandits de ce lieu ne travaillaient pas pour eux-mêmes. Sur l\'un d\'eux, une lettre signée {chef}, avec un rendez-vous : {repaire}.',
      'Voici {repaire}. Les marchandises du convoi y sont entassées. Et quelqu\'un les garde.',
      '{chef} est vaincu. Les marchands, enfermés dans une cage, crient de joie en vous voyant.',
      'Le convoi entre enfin dans {village}. Le bourgmestre tient parole, et les marchands vous promettent des prix d\'ami.'] },
  { title: 'La Fièvre Grise',
    txt: ['Une fièvre étrange frappe {village}. La guérisseuse a besoin d\'une fleur qui ne pousse que près de {indice}. Elle a peur que ce ne soit pas une simple maladie.',
      'Vous arrivez à {indice}. Les fleurs sont là, mais toutes fanées, couvertes d\'une poussière grise.',
      'La poussière vient d\'une poudre maudite. Les créatures en portaient des sacs entiers. Ils venaient de {repaire}, où {chef} la prépare.',
      'Voici {repaire}. Une fumée grise sort d\'un grand chaudron. L\'odeur est terrible.',
      '{chef} tombe, et le chaudron se renverse. La fumée grise s\'éteint d\'un coup. Au fond, quelques fleurs encore fraîches.',
      'De retour à {village}, la guérisseuse prépare son remède. Au matin, les malades se lèvent. Vous êtes invités à toutes les tables.'] },
  { title: 'L\'Héritier Perdu',
    txt: ['Le fils du seigneur de {village} est parti chasser vers {indice}. Il n\'est jamais revenu. Son père, désespéré, vous supplie de le retrouver.',
      'Vous arrivez à {indice}. Une flèche brisée, aux couleurs du seigneur, est plantée dans un tronc.',
      'Un des monstres portait le cor de chasse du jeune homme. Plus loin, des traces de lutte mènent vers {repaire}. On murmure que {chef} y garde ses prisonniers.',
      'Voici {repaire}. On entend quelqu\'un appeler à l\'aide, tout au fond.',
      '{chef} est vaincu. Le jeune héritier, affamé mais vivant, sort de sa cellule en titubant.',
      'Toute la ville de {village} fête le retour de l\'héritier. Le seigneur vous fait chevaliers d\'honneur pour une nuit.'] },
  { title: 'Les Pierres qui Chantent',
    txt: ['Des pierres anciennes, près de {village}, se sont mises à chanter. Un vieux savant pense que leur chant vient de {indice}, et qu\'il annonce un malheur.',
      'Vous arrivez à {indice}. Le chant est plus fort ici. Il fait vibrer vos dents.',
      'Au milieu des créatures, une pierre gravée : le chant appelle {chef}, endormi depuis cent ans à {repaire}. Il faut l\'arrêter avant son réveil complet.',
      'Voici {repaire}. Le sol tremble. {chef} ouvre les yeux.',
      '{chef} retombe en poussière. Le chant s\'arrête net. Le silence semble presque étrange.',
      'À {village}, les pierres se sont tues. Le vieux savant note toute votre aventure dans un grand livre. Vous voilà dans l\'histoire.'] }
];
const CHEF_NAMES = ['Morgrim', 'Skarn', 'Vexilia', 'Ombrelame', 'Krazh', 'Sélène la Grise', 'Torvak', 'Maëlgor', 'Brisecol', 'Nyx'];
/** Objectif affiché pour chaque étape. */
const STORY_GOALS = ['Allez à {indice}.', 'Venez à bout des monstres de {indice}.', 'Allez à {repaire}.', 'Vainquez {chef}.', 'Retournez à {village}.'];
const STORY_SEEN = 'dnd_story_seen_';                         // + code de session : nombre de chapitres déjà lus sur cet appareil

const storyOf = () => { const s = worldSession(); return s && isPlain(s.story) ? s.story : null; };
const storyFill = (st, txt) => {
  const w = worldOf(), name = (id) => (placeOf(w, id) || {}).name || '???';
  return txt.replace(/\{village\}/g, name(st.start)).replace(/\{indice\}/g, name(st.clue)).replace(/\{repaire\}/g, name(st.lair)).replace(/\{chef\}/g, st.chef);
};
const storyPlot = (st) => STORY_PLOTS.find((p) => p.title === st.plot) || STORY_PLOTS[0];


/* ==========================================================================
   1. FENÊTRE
   ========================================================================== */

function openStory() {
  openModal('modal-story');
  renderStory();
}

function renderStory() {
  if (!qs('modal-story').classList.contains('on')) return;
  const st = storyOf(), mj = G.isMJ, out = [];
  if (!st) {
    out.push(mj ? `<p>Pas de vrai MJ ? Le site invente une histoire et la raconte au fil du jeu. Vous pouvez être MJ et jouer votre héros en même temps.</p>
      <p class="hint">Ce qui se passe : une carte du monde est créée si besoin, les monstres jouent tout seuls, et chaque étape de l'histoire s'affiche pour toute la table.</p>
      ${G.myChar ? '' : '<button class="btn-sm wide" onclick="closeModal(\'modal-story\'); openModal(\'modal-pick-char\')">🧙 Choisir mon héros d\'abord</button>'}
      <button class="btn-main" onclick="startStory()">📖 Commencer une histoire</button>`
      : '<p class="hint">Aucune histoire en cours. Le MJ peut en lancer une avec le bouton « Histoire automatique ».</p>');
  } else {
    out.push(`<h4 class="lp-h">${esc(st.title)}</h4>`);
    if (!st.done) out.push(`<div class="wm-trip"><b>Objectif :</b> ${esc(storyFill(st, STORY_GOALS[st.step] || ''))}</div>`);
    else out.push('<div class="wm-trip"><b>Histoire terminée.</b></div>');
    out.push(st.chapters.slice().reverse().map((c, i) => `<div class="rule-block${i ? ' story-old' : ''}"><h4>${esc(c.t)}</h4><p>${esc(c.txt)}</p></div>`).join(''));
    if (mj) out.push(st.done ? '<button class="btn-main" onclick="startStory()">📖 Nouvelle histoire</button>'
      : '<button class="btn-sm wide" onclick="storyHelp()" title="Si le groupe est bloqué">Passer cette étape</button>', '<button class="btn-sm wide danger" onclick="stopStory()">Arrêter l\'histoire</button>');
  }
  const html = out.join('');
  if (qs('story-box')._html !== html) qs('story-box').innerHTML = qs('story-box')._html = html;
}

/** Nouveau chapitre arrivé (ici ou chez le MJ) : on l'affiche une fois sur chaque appareil. */
function storyNews() {
  const st = storyOf(), key = STORY_SEEN + G.ses;
  if (!st || !G.inGame) return;
  let seen = 0;
  try { seen = +localStorage.getItem(key) || 0; } catch (e) { /* stockage refusé */ }
  if (st.chapters.length <= seen) return renderStory();
  try { localStorage.setItem(key, st.chapters.length); } catch (e) { /* idem */ }
  if (!anyModalOpen() || qs('modal-story').classList.contains('on')) openStory();
  else notif('📖 Nouveau chapitre : bouton « Histoire ».', 6000);
}


/* ==========================================================================
   2. DÉROULEMENT (appareil du MJ)
   ========================================================================== */

function startStory() {
  if (!G.isMJ) return;
  const old = storyOf();
  if (old && !old.done && !confirm('Remplacer l\'histoire en cours ?')) return;
  let w = worldOf();
  if (!w || w.places.length < 3) { makeWorld(); w = worldOf(); }
  if (!w || w.places.length < 3) return;
  const home = placeOf(w, w.here) || w.places.find((p) => p.style === 'village') || w.places[0];
  const lairs = w.places.filter((p) => p !== home && p.style !== 'village' && p.style !== 'carte' && GEN_STYLES[p.style]).sort((a, b) => placeDist(home, a) - placeDist(home, b));
  if (lairs.length < 2) return notif('Il faut au moins deux lieux sauvages sur la carte du monde.');
  const clue = lairs[0], lair = lairs[lairs.length - 1], plot = pickOne(STORY_PLOTS), party = genParty(), lvl = genLevel(party);
  const st = worldSession().story = { plot: plot.title, title: '', chef: '', start: home.id, clue: clue.id, lair: lair.id, step: 0, chapters: [], boss: '', bossMon: '',
    gold: (20 + rollDie(20)) * 5 * lvl, xp: fightXp(party) * 2, done: false };
  const mon = chefMonster(lair.style, party);
  st.bossMon = mon.name;
  st.chef = `${pickOne(CHEF_NAMES)} (${mon.name})`;
  st.title = storyFill(st, plot.title);
  if (!clue.mapId) clue.size = 'petite';                     // l'indice : un lieu court, avant le vrai repaire
  if (w.here !== home.id || !home.mapId || G.mapId !== home.mapId) goTo(home.id);
  if (!_auto) toggleAuto();
  storyChapter(st, 0);
  log(`📖 Une nouvelle histoire commence : ${st.title}`, 'sy');
  saveDB(accountDB());
  closeModal('modal-world');
  storyNews();
}

/** Monstre du chef : le plus fort de son repaire qui reste à la mesure du groupe. */
function chefMonster(style, party) {
  const budget = fightXp(party) * 0.6, worth = (m) => XP_BY_CR[m.cr] || 10;
  const list = (GEN_STYLES[style].mons || []).map((n) => MONSTERS_PRESET.find((m) => m.name === n)).filter((m) => m && !m.boss);
  const ok = list.filter((m) => worth(m) <= budget).sort((a, b) => worth(b) - worth(a));
  return ok[0] || list.sort((a, b) => worth(a) - worth(b))[0] || MONSTERS_PRESET.find((m) => !m.boss);
}

/** Ajoute le chapitre n° `i` des textes de l'histoire. */
function storyChapter(st, i) {
  const titles = ['Le début', 'En chemin', 'Un indice', 'Le repaire', 'La victoire', 'Le retour'];
  st.chapters.push({ t: titles[i] || 'Chapitre', txt: storyFill(st, storyPlot(st).txt[i] || '') });
  const s = worldSession();
  if (s) s.journal = [...(s.journal || []), { id: 'j' + Date.now() + Math.random().toString(36).slice(2, 6), by: '📖 Le conteur', at: Date.now(), txt: `${st.title} — ${st.chapters[st.chapters.length - 1].txt}` }].slice(-JOURNAL_MAX);
}

/** Le groupe est arrivé à `id` (et la carte du lieu est affichée). */
const storyAt = (id) => { const w = worldOf(), p = placeOf(w, id); return !!p && w.here === id && !w.trip && !!p.mapId && G.mapId === p.mapId; };
const foesLeft = () => G.tokens.some((t) => t.type === 'monster' && t.hp > 0);

/** Regarde où en est la partie et fait avancer l'histoire. Appelé souvent, ne fait rien la plupart du temps. */
function storyTick() {
  const st = storyOf();
  if (!G.isMJ || !G.inGame || !st || st.done) return;
  const before = st.step;
  if (st.step === 0 && storyAt(st.clue)) { storyChapter(st, 1); st.step = 1; }
  if (st.step === 1 && storyAt(st.clue) && !foesLeft()) { storyChapter(st, 2); st.step = 2; }
  if (st.step === 2 && storyAt(st.lair)) { storyChapter(st, 3); st.step = 3; placeChef(st); }
  if (st.step === 3 && storyAt(st.lair) && st.boss && !G.tokens.some((t) => t.id === st.boss && t.hp > 0)) { storyChapter(st, 4); st.step = 4; }
  if (st.step === 4 && storyAt(st.start)) { storyChapter(st, 5); storyEnd(st); }
  if (st.step === before) return;
  log(`📖 ${st.chapters[st.chapters.length - 1].t} : ${storyFill(st, STORY_GOALS[st.step] || 'fin de l\'histoire.')}`, 'sy');
  commit();
  storyNews();
}

/** Pose le chef dans le coin le plus éloigné de l'entrée. */
function placeChef(st) {
  const m = MONSTERS_PRESET.find((k) => k.name === st.bossMon) || chefMonster('donjon', genParty());
  const busy = new Set(G.tokens.map((t) => t.gridY * WORLD.w + t.gridX)), no = solidCells(), door = G.tiles[0] || { gx: 0, gy: 0 };
  const spot = G.tiles.filter((t) => !t.c && !no.has(t.gy * WORLD.w + t.gx) && !busy.has(t.gy * WORLD.w + t.gx) && !/^(door|chest|stairs|trap|tent|water|lava)/.test(t.type))
    .sort((a, b) => Math.hypot(b.gx - door.gx, b.gy - door.gy) - Math.hypot(a.gx - door.gx, a.gy - door.gy))[0];
  const at = spot ? [spot.gx, spot.gy] : freeCell(2, 8);
  const tok = addMonster({ ...m, name: st.chef, hp: m.hp * 2, attackBonus: m.attackBonus + 1 }, at);
  tok.color = '#5a0000';
  st.boss = tok.id;
}

/** Fin : récompense partagée entre les héros présents. */
function storyEnd(st) {
  st.done = true; st.step = 5;
  const heroes = G.tokens.map((t) => G.chars[t.id]).filter(Boolean);
  if (!heroes.length) return;
  const gold = Math.floor(st.gold / heroes.length), xp = Math.floor(st.xp / heroes.length);
  heroes.forEach((ch) => { ch.gold = (+ch.gold || 0) + gold; giveXp(ch, xp); });
  syncCharsToAccounts();
  log(`🏆 Histoire terminée ! ${gold} po et ${xp} XP pour chaque héros.`, 'gld');
}

/** « Passer cette étape » : si le groupe est bloqué (carte refaite, chef introuvable…). */
function storyHelp() {
  const st = storyOf();
  if (!G.isMJ || !st || st.done || !confirm('Passer cette étape de l\'histoire ?')) return;
  storyChapter(st, st.step + 1);
  st.step++;
  if (st.step === 5) storyEnd(st);
  log(`📖 Le MJ fait avancer l'histoire : ${storyFill(st, STORY_GOALS[st.step] || 'fin de l\'histoire.')}`, 'sy');
  commit();
  storyNews();
}

function stopStory() {
  const s = worldSession();
  if (!G.isMJ || !s || !confirm('Arrêter l\'histoire ? Les cartes et le journal restent.')) return;
  delete s.story;
  saveDB(accountDB());
  renderStory();
}

setInterval(() => { try { storyTick(); } catch (e) { console.warn('Histoire :', e); } }, 2000);
