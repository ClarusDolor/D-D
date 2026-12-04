/* ==========================================================================
   LA TAVERNE DES HÉROS — Icônes illustrées (icones.js)

   Toutes les images viennent d'une seule planche : images/icones.webp
   (dessinée par tools/generer-icones.mjs). La base de données continue de
   stocker des emojis : ils sont remplacés à l'affichage seulement, donc les
   anciens personnages et sessions profitent des images sans être modifiés.
   ========================================================================== */

const ICO_COLS = 14;

/** Ordre des images dans la planche. Après un changement, relancer le générateur. */
const ICONES = [
  // Races
  'Humain', 'Elfe des Bois', 'Elfe Haut', 'Elfe Noir', 'Nain des Collines', 'Nain des Montagnes', 'Halfelin Pied-léger', 'Halfelin Robuste',
  'Semi-Elfe', 'Semi-Orc', 'Drakéide', 'Gnome des Roches', 'Gnome des Forêts', 'Tieffelin', 'Aasimar Protecteur', 'Aasimar Fléau', 'Aasimar Déchu',
  'Goliath', 'Kenku', 'Lizardfolk', 'Tabaxi', 'Tortle', 'Orc', 'Changelin',
  // Classes
  'Guerrier', 'Paladin', 'Mage', 'Ensorceleur', 'Roublard', 'Rôdeur', 'Clerc', 'Druide', 'Barbare', 'Barde', 'Moine', 'Occultiste', 'Artificier', 'Sanguin',
  // Monstres
  'Gobelin', 'Squelette', 'Araignée géante', 'Zombi', 'Loup', 'Ogre', 'Troll', 'Géant des Collines', 'Basilic', 'Vampire', 'Liche', 'Dragon Rouge', 'Aboleth',
  'Kobold', 'Mimique', 'Cube gélatineux', 'Spectre', 'Minotaure', 'Élémentaire de feu', 'Golem de pierre', 'Harpie', 'Loup-garou', 'Hydre', 'Démon', 'Dragon Bleu',
  // Autres portraits
  'mage', 'ange', 'diable', 'lion', 'ours', 'aigle', 'corbeau', 'chat', 'bandit', 'chevalier',
  // Armes
  'Épée longue', 'Dague', 'Arc long', 'Arbalète', 'Hache à 2 mains', 'Bâton de mage', 'Masse', 'Lance', 'Épée bâtarde', 'Faucille', 'Arts martiaux',
  'Rayon magique', 'Rapière', 'Boule de feu', 'Marteau de guerre', 'Épée courte', 'Fouet', 'Trident', 'Fléau', 'Épée à 2 mains', 'épées', 'hache', 'baguette',
  // Dés
  'D4', 'D6', 'D8', 'D10', 'D12', 'D20', 'D100',
  // Magie et symboles
  'orbe', 'symbole', 'feuille', 'luth', 'crâne', 'couronne', 'masque', 'éclair', 'vague', 'lune', 'soleil', 'engrenage', 'sang', 'flamme', 'étincelles',
  'flocon', 'cœur', 'œil', 'vent', 'explosion', 'toile', 'étoiles', 'chaînes',
  // Objets et interface
  'bourse', 'pièce', 'pièces', 'parchemin', 'carte', 'corbeille', 'boutique', 'plume', 'maison', 'micro', 'muet', 'son', 'livre', 'grimoire', 'porte', 'arbre',
  'roche', 'donjon', 'chope', 'blé', 'pioche', 'colombe', 'bottes', 'outils', 'balance', 'portrait', 'cadenas', 'sablier', 'nuage', 'danger', 'coche', 'croix',
  'cible', 'épingle', 'coffre', 'feu de camp', 'niveau',
  // Boutique
  'potion rouge', 'potion majeure', 'potion suprême', 'potion verte', 'potion bleue', 'potion dorée', 'potion violette', 'poison', 'lit', 'repas', 'vin', 'bain',
  'corde', 'torche', 'lanterne', 'pain', 'sac', 'sac sans fond', 'pied-de-biche', 'clé', 'tente', 'cheval', 'cristal', 'anneau', 'armure de cuir', 'cuir clouté',
  'cotte de mailles', 'plastron', 'armure complète', 'bouclier', 'flèches'
];

/** Emoji → image. Les emojis absents de la liste restent affichés tels quels. */
const EMOJI_ICO = {
  '⚔': 'épées', '🗡': 'Dague', '🏹': 'Arc long', '🛡': 'bouclier', '🔮': 'orbe', '✝': 'symbole', '🌿': 'feuille', '🎵': 'luth', '💀': 'Squelette', '👑': 'couronne',
  '🐉': 'Dragon Rouge', '🦅': 'aigle', '🐺': 'Loup', '🧝': 'Elfe Haut', '🧟': 'Zombi', '🦁': 'lion', '🐻': 'ours', '😈': 'diable', '😇': 'ange', '🧌': 'Troll', '🧛': 'Vampire',
  '🎭': 'masque', '⚡': 'éclair', '🌊': 'vague', '〰': 'vague', '🔱': 'Trident', '🌙': 'lune', '☀': 'soleil', '🧙': 'mage', '🧙‍♂': 'Liche', '👺': 'Gobelin', '🕷': 'Araignée géante', '👹': 'Ogre',
  '🗿': 'Géant des Collines', '🦎': 'Basilic', '🐙': 'Aboleth', '🦖': 'Kobold', '🧰': 'Mimique', '🧊': 'Cube gélatineux', '👻': 'Spectre', '🐂': 'Minotaure', '🌋': 'Élémentaire de feu',
  '🧱': 'Golem de pierre', '🦇': 'Harpie', '🐕': 'Loup-garou', '🐍': 'Hydre', '👿': 'Démon', '🐲': 'Dragon Bleu', '🐗': 'Orc', '🐱': 'Tabaxi', '🐦': 'Kenku', '🐢': 'Tortle',
  '🐈': 'chat', '🐦‍⬛': 'corbeau', '🥷': 'bandit', '💂': 'chevalier', '🧑': 'Humain', '🧔': 'Nain des Collines',
  '🪓': 'hache', '🥋': 'Arts martiaux', '⚙': 'engrenage', '🩸': 'sang', '🎯': 'cible', '🪄': 'baguette', '🔨': 'Masse', '🏴': 'Lance', '🌟': 'Rapière', '🔥': 'flamme', '⚒': 'Marteau de guerre',
  '📿': 'Fouet', '✨': 'étincelles', '🎲': 'D20', '💯': 'D100', '🪙': 'pièce', '💰': 'bourse', '📜': 'parchemin', '🗺': 'carte', '🗑': 'corbeille', '🏪': 'boutique', '📝': 'plume',
  '🏠': 'maison', '🎙': 'micro', '🔇': 'muet', '🔊': 'son', '📋': 'livre', '💾': 'livre', '🤖': 'Drakéide', '🚪': 'porte', '🌲': 'arbre', '🪨': 'roche', '🏚': 'donjon', '🍺': 'chope', '🌾': 'blé',
  '⛏': 'pioche', '💚': 'cœur', '🕊': 'colombe', '👣': 'bottes', '🛠': 'outils', '⚖': 'balance', '📷': 'portrait', '🔒': 'cadenas', '🧪': 'potion rouge', '⏳': 'sablier', '☁': 'nuage',
  '⚠': 'danger', '✅': 'coche', '❌': 'croix', '💥': 'explosion', '🌑': 'œil', '🌫': 'vent', '❄': 'flocon', '🕸': 'toile', '💫': 'étoiles', '⛓': 'chaînes', '☠': 'poison', '📌': 'épingle',
  '💢': 'explosion', '🏘': 'maison', '⛄': 'flocon', '⚰': 'crâne', '⛵': 'vague', '🟫': 'lit', '🏜': 'soleil', '🪑': 'repas', '🛢': 'chope', '📦': 'sac', '🏛': 'donjon', '☕': 'feu de camp', '🏆': 'couronne',
  '🎁': 'coffre', '🏕': 'feu de camp', '⬆': 'niveau', '👁': 'œil', '💪': 'Arts martiaux', '🔺': 'D4', '🔷': 'D8', '🎰': 'D100'
};

/** Objets vendus dont le nom n'est pas déjà celui d'une image. Premier mot reconnu = image. */
const OBJET_ICO = [
  [/suite|chambre/i, 'lit'], [/repas|banquet/i, 'repas'], [/bière/i, 'chope'], [/vin /i, 'vin'], [/bain/i, 'bain'], [/rumeur/i, 'parchemin'], [/garde du corps/i, 'chevalier'],
  [/corde/i, 'corde'], [/torche/i, 'torche'], [/lanterne/i, 'lanterne'], [/huile/i, 'potion dorée'], [/ration/i, 'pain'], [/sac sans fond/i, 'sac sans fond'], [/sac/i, 'sac'],
  [/pied-de-biche/i, 'pied-de-biche'], [/voleur/i, 'clé'], [/herboriste/i, 'feuille'], [/tente/i, 'tente'], [/livre/i, 'livre'], [/cheval/i, 'cheval'], [/baguette/i, 'baguette'],
  [/parchemin/i, 'parchemin'], [/cristal/i, 'cristal'], [/bâton/i, 'Bâton de mage'], [/anneau/i, 'anneau'], [/clouté/i, 'cuir clouté'], [/armure de cuir/i, 'armure de cuir'],
  [/mailles/i, 'cotte de mailles'], [/plastron/i, 'plastron'], [/armure complète/i, 'armure complète'], [/bouclier/i, 'bouclier'], [/flèche/i, 'flèches'],
  [/suprême/i, 'potion suprême'], [/soins sup/i, 'potion majeure'], [/soins|santé/i, 'potion rouge'], [/antidote/i, 'potion verte'], [/force/i, 'potion dorée'],
  [/invisib/i, 'potion violette'], [/poison/i, 'poison'], [/potion|élixir/i, 'potion bleue']
];

/** Sorts : une image selon le thème du nom. */
const SORT_ICO = [
  [/boule de feu/i, 'Boule de feu'], [/feu|flamme|ardent/i, 'flamme'], [/froid|givre|grêle|agathys/i, 'flocon'], [/éclair|foudre/i, 'éclair'],
  [/soin|guérison|imposer|vie$|transfusion|chirurgie/i, 'cœur'], [/sang|saignée|blessure/i, 'sang'], [/bouclier|armure|gardien|sanctif/i, 'bouclier'],
  [/mort|maléfice|vol de vie|désint/i, 'crâne'], [/druid|épine|enchev|trace|lacet/i, 'feuille'], [/invisib|illusion|regard|charme|vanne|marque|ennemi/i, 'œil'],
  [/sommeil/i, 'lune'], [/brouillard|vent/i, 'vent'], [/lumière|sacré|divin|purif|foi/i, 'symbole'], [/ki$|frappe|main/i, 'Arts martiaux'], [/inspiration/i, 'luth'],
  [/acide/i, 'poison'], [/projectile|rayon/i, 'Rayon magique'], [/métamagie|vœu/i, 'étoiles']
];

/* ---- Affichage ---- */

const _icoPos = new Map(ICONES.map((n, i) => [n, i]));
const ICO_ROWS = Math.ceil(ICONES.length / ICO_COLS);
const _icoEsc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Image d'un avatar : emoji, ou directement un nom d'image (« Tieffelin »). */
const emojiIcon = (e) => {
  const k = String(e || '').replace(/\uFE0F/g, '');
  return _icoPos.has(k) ? k : Object.prototype.hasOwnProperty.call(EMOJI_ICO, k) ? EMOJI_ICO[k] : null;
};
const _find = (list, name) => (list.find(([re]) => re.test(name)) || [])[1];
const itemIcon = (name) => (_icoPos.has(name) ? name : _find(OBJET_ICO, name) || 'sac');
const spellIcon = (name) => _find(SORT_ICO, name) || 'étincelles';

/** Position CSS d'une image dans la planche. */
function icoStyle(name) {
  const i = _icoPos.get(name);
  return `background-position:${(i % ICO_COLS) / (ICO_COLS - 1) * 100}% ${Math.floor(i / ICO_COLS) / (ICO_ROWS - 1) * 100}%`;
}

/** HTML d'une image. `name` inconnu : on essaie l'emoji, puis l'emoji est affiché en texte. */
function ico(name, emoji) {
  const n = _icoPos.has(name) ? name : emojiIcon(emoji);
  return n ? `<i class="ic" aria-hidden="true" style="${icoStyle(n)}">${_icoEsc(emoji || '')}</i>` : _icoEsc(emoji);
}

let _sheet = null;
/** Dessine l'image d'un emoji sur le canvas, centrée. Renvoie false si elle n'existe pas (ou pas encore). */
function drawIcon(ctx, emoji, cx, cy, size, onLoad) {
  const n = emojiIcon(emoji);
  if (!n) return false;
  if (!_sheet) { _sheet = new Image(); _sheet.onload = onLoad; _sheet.src = 'images/icones.webp'; }
  if (!_sheet.naturalWidth) return false;
  const i = _icoPos.get(n), c = _sheet.naturalWidth / ICO_COLS;
  ctx.drawImage(_sheet, (i % ICO_COLS) * c, Math.floor(i / ICO_COLS) * c, c, c, cx - size / 2, cy - size / 2, size, size);
  return true;
}

/* Remplace les emojis écrits dans les textes (boutons, titres, journal…).
   L'emoji reste dans la page, invisible, pour le copier-coller. */
const _EMO_RE = /\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic})*/gu;
const _EMO_SKIP = /^(SCRIPT|STYLE|TEXTAREA|OPTION|SELECT|TITLE)$/;

function iconifyText(node) {
  const p = node.parentElement, text = node.nodeValue;
  if (!(p instanceof HTMLElement) || _EMO_SKIP.test(p.tagName) || p.classList.contains('ic')) return;
  _EMO_RE.lastIndex = 0;
  if (!_EMO_RE.test(text)) return;
  _EMO_RE.lastIndex = 0;                                  // sinon matchAll saute le premier emoji
  const frag = document.createDocumentFragment();
  let last = 0;
  for (const m of text.matchAll(_EMO_RE)) {
    const n = emojiIcon(m[0]);
    if (!n) continue;
    frag.append(text.slice(last, m.index));
    const i = document.createElement('i');
    i.className = 'ic'; i.style.cssText = icoStyle(n); i.setAttribute('aria-hidden', 'true'); i.textContent = m[0];
    frag.append(i);
    last = m.index + m[0].length;
  }
  if (!last) return;
  frag.append(text.slice(last));
  node.replaceWith(frag);
}

function iconify(root) {
  if (root.nodeType === 3) return iconifyText(root);
  if (root.nodeType !== 1) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), list = [];
  while (w.nextNode()) list.push(w.currentNode);
  list.forEach(iconifyText);
}

document.querySelectorAll('[data-ico]').forEach((el) => el.insertAdjacentHTML('afterbegin', ico(el.dataset.ico)));
iconify(document.body);
new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach(iconify))).observe(document.body, { childList: true, subtree: true });
