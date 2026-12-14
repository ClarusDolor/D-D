/* ==========================================================================
   LA TAVERNE DES HÉROS — Données statiques du jeu (data.js)

   Ce fichier ne contient AUCUNE logique de jeu : seulement des constantes
   et deux petits utilitaires purs. Il est chargé en premier par auth.html.

   Sommaire :
     1. Caractéristiques et création de personnage (règles communes)
     2. Choix proposés à la création (avatars, couleurs, alignements…)
     3. Races
     4. Classes
     5. Armes
     6. Sorts par classe
     7. Monstres prédéfinis
     8. Boutiques
     9. Utilitaires purs

   Convention de nommage (à respecter dans les autres fichiers) :
     - Clés de caractéristiques en minuscules : for, dex, con, int, sag, cha
     - Portées toujours exprimées en CASES de la grille
     - Dégâts décrits par un nombre de dés + un nombre de faces (ex. 2d8)
   ========================================================================== */


/* ==========================================================================
   1. CARACTÉRISTIQUES ET CRÉATION DE PERSONNAGE
   ========================================================================== */

/** Clés des 6 caractéristiques, dans l'ordre d'affichage. Sert à boucler sur les stats. */
const STAT_KEYS = ['for', 'dex', 'con', 'int', 'sag', 'cha'];

/** Libellés affichés à l'écran pour chaque caractéristique. */
const STAT_LABELS = { for: 'FOR', dex: 'DEX', con: 'CON', int: 'INT', sag: 'SAG', cha: 'CHA' };

/** Valeur maximale d'une caractéristique après bonus raciaux (plafond des règles 5e). */
const STAT_CAP = 20;

/** Paramètres du système « point buy » (répartition de points à la création). */
const POINT_BUY = {
  totalPoints: 27,   // budget de points à dépenser
  minStat: 8,        // valeur de départ et minimum d'une stat
  maxStat: 15,       // maximum avant bonus raciaux
  // Coût cumulé pour atteindre une valeur (ex. passer à 14 coûte 7 points au total)
  cost: { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 }
};

/** Tableau standard prêt à l'emploi (bouton « Standard »), à appliquer dans l'ordre de STAT_KEYS. */
const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8];


/* ==========================================================================
   2. CHOIX PROPOSÉS À LA CRÉATION
   ========================================================================== */

/** Avatars proposés : emojis ou noms d'images (voir js/icones.js). Les portraits des races s'ajoutent à la suite. */
const AVATAR_CHOICES = [
  '🧙', '🗡️', '⚔️', '🏹', '🛡️', '🔮', '✝️', '🌿', '🎵', '💀',
  '👑', '🐉', '🦅', '🐺', '🧝', '🧟', '🦁', '🐻', '😈', '😇',
  '🧌', '🧛', '🎭', '⚡', '🌊', '🔱', '🌙', '☀️',
  'chevalier', 'bandit', 'corbeau', 'chat', '🔥', '❄️', '👻', '🐲'
];

/** Couleurs possibles du jeton sur la carte (la première est la couleur par défaut). */
const TOKEN_COLORS = [
  '#c9a84c', '#e74c3c', '#3498db', '#2ecc71', '#9b59b6',
  '#1abc9c', '#e91e63', '#ff9800', '#00bcd4', '#ff5722'
];

/** Alignements moraux proposés à l'étape « Histoire ». */
const ALIGNMENTS = [
  'Loyal Bon', 'Neutre Bon', 'Chaotique Bon',
  'Loyal Neutre', 'Vrai Neutre', 'Chaotique Neutre',
  'Loyal Mauvais', 'Neutre Mauvais', 'Chaotique Mauvais'
];

/** Backgrounds (origines) proposés à l'étape « Histoire ». */
const BACKGROUNDS = [
  'Soldat', 'Criminel', 'Noble', 'Marin', 'Savant', 'Acolyte',
  'Artisan', 'Hors-la-loi', 'Ermite', 'Charlatan', 'Héros du peuple', 'Garde'
];


/* ==========================================================================
   3. RACES (24)
   Champs :
     bonus : points ajoutés aux caractéristiques à la création
     icon  : emoji affiché dans les listes
     skin  : couleur de la bordure de la carte (rgba, alpha forcé à 1 à l'affichage)
     desc  : texte informatif. Seules quelques capacités sont appliquées par game.js
             (CA naturelle, Chanceux des Halfelins, Acharnement des Orcs).
   ========================================================================== */
const RACES = {
  'Humain':               { bonus: { for: 1, dex: 1, con: 1, int: 1, sag: 1, cha: 1 }, icon: '🧑', skin: 'rgba(200,160,100,.2)', desc: 'Polyvalents et ambitieux. +1 à toutes les caractéristiques. Compétence et langue supplémentaires.' },
  'Elfe des Bois':        { bonus: { dex: 2, sag: 1 },          icon: '🌿', skin: 'rgba(50,120,40,.25)',   desc: '+2 DEX +1 SAG. Vitesse 10m, Camouflage naturel, Transe, Résistance charme.' },
  'Elfe Haut':            { bonus: { dex: 2, int: 1 },          icon: '🧝', skin: 'rgba(180,210,255,.2)',  desc: '+2 DEX +1 INT. Sort mineur gratuit, Maîtrise épée longue/arc long, Transe.' },
  'Elfe Noir':            { bonus: { dex: 2, cha: 1 },          icon: '🌑', skin: 'rgba(80,30,120,.25)',   desc: '+2 DEX +1 CHA. Vision 36m, Résistance magie, Sorts innés (Danse des Feux, Ténèbres).' },
  'Nain des Collines':    { bonus: { con: 2, sag: 1 },          icon: '⛏️', skin: 'rgba(120,80,40,.25)',   desc: '+2 CON +1 SAG. +1 PV/niveau, Vision 18m, Résistance poison, Sens de la pierre.' },
  'Nain des Montagnes':   { bonus: { for: 2, con: 2 },          icon: '🪨', skin: 'rgba(90,70,50,.25)',    desc: '+2 FOR +2 CON. Maîtrise armures légères/intermédiaires, Vision 18m, Résistance poison.' },
  'Halfelin Pied-léger':  { bonus: { dex: 2, cha: 1 },          icon: '🍄', skin: 'rgba(180,130,80,.2)',   desc: '+2 DEX +1 CHA. Chanceux (relancer 1 naturel), Vaillance, Discrétion améliorée.' },
  'Halfelin Robuste':     { bonus: { dex: 2, con: 1 },          icon: '🌻', skin: 'rgba(220,180,100,.2)',  desc: '+2 DEX +1 CON. Chanceux, Vaillance, Résistance poison.' },
  'Semi-Elfe':            { bonus: { cha: 2, dex: 1, sag: 1 },  icon: '🌙', skin: 'rgba(150,180,220,.2)',  desc: '+2 CHA, +1 à 2 stats au choix. Vision 18m, Résistance charme, 2 compétences bonus.' },
  'Semi-Orc':             { bonus: { for: 2, con: 1 },          icon: '💪', skin: 'rgba(100,130,60,.25)',  desc: '+2 FOR +1 CON. Acharnement (survit 0PV 1×), Attaque sauvage, Vision 18m.' },
  'Drakéide':             { bonus: { for: 2, cha: 1 },          icon: '🐉', skin: 'rgba(200,80,30,.2)',    desc: '+2 FOR +1 CHA. Souffle élémentaire (2d6→4d6), Résistance à votre élément.' },
  'Gnome des Roches':     { bonus: { int: 2, con: 1 },          icon: '⚙️', skin: 'rgba(160,140,80,.2)',   desc: '+2 INT +1 CON. Avantage contre magie, Connaissance des automates, Vision 18m.' },
  'Gnome des Forêts':     { bonus: { int: 2, dex: 1 },          icon: '🔬', skin: 'rgba(80,150,60,.2)',    desc: '+2 INT +1 DEX. Illusion mineure naturelle, Communication animale (TP/P).' },
  'Tieffelin':            { bonus: { cha: 2, int: 1 },          icon: '😈', skin: 'rgba(150,30,30,.25)',   desc: '+2 CHA +1 INT. Vision 18m, Résistance feu, Sorts innés (Mains de flammes, Ténèbres).' },
  'Aasimar Protecteur':   { bonus: { cha: 2, sag: 1 },          icon: '😇', skin: 'rgba(255,220,100,.15)', desc: '+2 CHA +1 SAG. Guérison des mains, Résistance nécro/radieux, Ailes célestes (niv.3).' },
  'Aasimar Fléau':        { bonus: { cha: 2, for: 1 },          icon: '⚡', skin: 'rgba(200,200,80,.15)',  desc: '+2 CHA +1 FOR. Guérison des mains, Forme de vengeance (ailes + dégâts nécro).' },
  'Aasimar Déchu':        { bonus: { cha: 2, int: 1 },          icon: '🌫️', skin: 'rgba(80,60,100,.25)',   desc: '+2 CHA +1 INT. Descente des ténèbres (zone ténèbres, résistance 1er coup).' },
  'Goliath':              { bonus: { for: 2, con: 1 },          icon: '🗿', skin: 'rgba(130,120,110,.2)',  desc: '+2 FOR +1 CON. Maîtrise Athlétisme, Endurance pierreuse (réduit dégâts 1×/repos).' },
  'Kenku':                { bonus: { dex: 2, cha: 1 },          icon: '🐦', skin: 'rgba(50,50,60,.3)',     desc: '+2 DEX +1 CHA. Mimic parfait (sons/voix), Maîtrise Discrétion et Tromperie.' },
  'Lizardfolk':           { bonus: { con: 2, sag: 1 },          icon: '🦎', skin: 'rgba(50,100,50,.25)',   desc: '+2 CON +1 SAG. Armure naturelle (CA 13+DEX), Morsure (1d6+FOR), Apnée 15min.' },
  'Tabaxi':               { bonus: { dex: 2, cha: 1 },          icon: '🐱', skin: 'rgba(180,150,80,.2)',   desc: '+2 DEX +1 CHA. Griffes (1d4+FOR), Chute féline, Sprint félin (vitesse ×2).' },
  'Tortle':               { bonus: { for: 2, sag: 1 },          icon: '🐢', skin: 'rgba(60,100,60,.25)',   desc: '+2 FOR +1 SAG. Carapace naturelle (CA 17 fixe), Retraite dans la carapace.' },
  'Orc':                  { bonus: { for: 2, con: 1 },          icon: '🪖', skin: 'rgba(80,110,40,.25)',   desc: '+2 FOR +1 CON. Acharnement, Assaut agressif (mouvement bonus), Vision 18m.' },
  'Changelin':            { bonus: { cha: 2, dex: 1 },          icon: '🎭', skin: 'rgba(150,150,200,.2)',  desc: '+2 CHA +1 DEX. Transformation (apparence à volonté), Psychologie instinctive.' }
};


/* ==========================================================================
   4. CLASSES (14)
   Champs :
     icon        : emoji affiché dans les listes
     hitDie      : faces du dé de vie (PV max au niveau 1 = hitDie + mod CON)
     spellcaster : true si la classe lance des sorts (donne mana, sorts, emplacements)
     spellStat   : caractéristique qui gouverne les sorts (null si non lanceur)
     startGold   : or de départ, en pièces d'or (po)
     desc        : texte informatif affiché lors du choix
   ========================================================================== */
const CLASSES = {
  'Guerrier':    { icon: '⚔️', hitDie: 10, spellcaster: false, spellStat: null,  startGold: 150, desc: "Maître polyvalent du combat. Deuxième Souffle, Fougue d'Action. 2 attaques à niv.5. Archétypes: Champion, Maître de Bataille, Chevalier Eldritch." },
  'Paladin':     { icon: '🛡️', hitDie: 10, spellcaster: true,  spellStat: 'cha', startGold: 125, desc: 'Guerrier divin lié par un serment. Imposition des mains (soin), Châtiment divin, Aura de Protection. Serments: Dévotion, Anciens, Vengeurs.' },
  'Mage':        { icon: '🧙', hitDie: 6,  spellcaster: true,  spellStat: 'int', startGold: 75,  desc: 'Maître des arcanes. Grimoire, Récupération arcanique. Écoles: Évocation, Nécromancie, Illusion, Abjuration, Transmutation.' },
  'Ensorceleur': { icon: '🔮', hitDie: 6,  spellcaster: true,  spellStat: 'cha', startGold: 75,  desc: 'Magie spontanée. Points de Sorcellerie, Métamagie. Origines: Draconic, Magie Sauvage, Tempête Divine.' },
  'Roublard':    { icon: '🗡️', hitDie: 8,  spellcaster: false, spellStat: null,  startGold: 100, desc: 'Furtif et précis. Attaque sournoise, Roublardise, Esquive instinctive. Archétypes: Escroc, Assassin.' },
  'Rôdeur':      { icon: '🏹', hitDie: 8,  spellcaster: true,  spellStat: 'sag', startGold: 125, desc: 'Chasseur des terres sauvages. Ennemi juré, Exploration naturelle. SAG gouverne ses sorts. Compagnon animal.' },
  'Clerc':       { icon: '✝️', hitDie: 8,  spellcaster: true,  spellStat: 'sag', startGold: 125, desc: 'Canal divin. SAG gouverne ses sorts. Renvoi des morts-vivants. Domaines: Vie, Lumière, Guerre, Tempête.' },
  'Druide':      { icon: '🌿', hitDie: 8,  spellcaster: true,  spellStat: 'sag', startGold: 75,  desc: 'Gardien naturel. Forme sauvage (transformation en animal). SAG gouverne ses sorts. Cercles: Lune, Terre.' },
  'Barbare':     { icon: '🪓', hitDie: 12, spellcaster: false, spellStat: null,  startGold: 100, desc: 'Furie primitive. Rage (+dégâts, résistance physique). Défense sans armure (CA=10+DEX+CON). Chemins: Berserker, Totem.' },
  'Barde':       { icon: '🎵', hitDie: 8,  spellcaster: true,  spellStat: 'cha', startGold: 125, desc: 'Magie et art fusionnés. Inspiration bardique, Expertise. CHA gouverne ses sorts. Collèges: Valeur, Savoir, Éloquence.' },
  'Moine':       { icon: '🥋', hitDie: 8,  spellcaster: false, spellStat: null,  startGold: 25,  desc: 'Corps comme arme. Points de Ki, Défense sans armure (CA=10+DEX+SAG). Voies: Ombre, Soleil Ouvert.' },
  'Occultiste':  { icon: '💀', hitDie: 8,  spellcaster: true,  spellStat: 'cha', startGold: 75,  desc: 'Pacte surnaturel. Maléfice, Invocations occultes. Slots rechargés repos court. Patrons: Fiélon, Fée, Grand Ancien.' },
  'Artificier':  { icon: '⚙️', hitDie: 8,  spellcaster: true,  spellStat: 'int', startGold: 150, desc: "Inventeur d'artéfacts. Infusions magiques, Armure gardienne. INT gouverne ses sorts." },
  'Sanguin':     { icon: '🩸', hitDie: 8,  spellcaster: true,  spellStat: 'sag', startGold: 75,  desc: 'Médecin de guerre. Dons de Sang (PV→soins), Chirurgie mystique. Vocations: Vie, Ombre, Guerre.' }
};


/* ==========================================================================
   5. ARMES (20)
   Champs :
     name   : nom affiché
     icon   : emoji
     damage : { dice: nombre de dés, faces: faces de chaque dé }  → 1d8 = {1, 8}
     range  : portée en cases (1 = mêlée)
     stat   : caractéristique utilisée pour l'attaque et les dégâts
   ========================================================================== */
const WEAPONS = [
  { name: 'Épée longue',      icon: '⚔️', damage: { dice: 1, faces: 8 },  range: 1, stat: 'for' },
  { name: 'Dague',            icon: '🗡️', damage: { dice: 1, faces: 4 },  range: 1, stat: 'dex' },
  { name: 'Arc long',         icon: '🏹', damage: { dice: 1, faces: 8 },  range: 7, stat: 'dex' },
  { name: 'Arbalète',         icon: '🎯', damage: { dice: 1, faces: 10 }, range: 5, stat: 'dex' },
  { name: 'Hache à 2 mains',  icon: '🪓', damage: { dice: 1, faces: 12 }, range: 1, stat: 'for' },
  { name: 'Bâton de mage',    icon: '🪄', damage: { dice: 1, faces: 6 },  range: 7, stat: 'int' },
  { name: 'Masse',            icon: '🔨', damage: { dice: 1, faces: 6 },  range: 1, stat: 'for' },
  { name: 'Lance',            icon: '🏴', damage: { dice: 1, faces: 6 },  range: 2, stat: 'for' },
  { name: 'Épée bâtarde',     icon: '⚡', damage: { dice: 1, faces: 10 }, range: 1, stat: 'for' },
  { name: 'Faucille',         icon: '🌙', damage: { dice: 1, faces: 4 },  range: 1, stat: 'dex' },
  { name: 'Arts martiaux',    icon: '🥋', damage: { dice: 1, faces: 6 },  range: 1, stat: 'dex' },
  { name: 'Rayon magique',    icon: '🔮', damage: { dice: 1, faces: 10 }, range: 9, stat: 'int' },
  { name: 'Rapière',          icon: '🌟', damage: { dice: 1, faces: 8 },  range: 1, stat: 'dex' },
  { name: 'Boule de feu',     icon: '🔥', damage: { dice: 2, faces: 6 },  range: 9, stat: 'int' },   // 2d6 à chaque tour (le vrai sort, 8d6, reste dans les sorts)
  { name: 'Marteau de guerre',icon: '⚒️', damage: { dice: 1, faces: 8 },  range: 1, stat: 'for' },
  { name: 'Épée courte',      icon: '🗡', damage: { dice: 1, faces: 6 },  range: 1, stat: 'dex' },
  { name: 'Fouet',            icon: '📿', damage: { dice: 1, faces: 4 },  range: 2, stat: 'dex' },
  { name: 'Trident',          icon: '🔱', damage: { dice: 1, faces: 8 },  range: 2, stat: 'for' },
  { name: 'Fléau',            icon: '🔨', damage: { dice: 1, faces: 8 },  range: 1, stat: 'for' },
  { name: 'Épée à 2 mains',   icon: '⚔️', damage: { dice: 2, faces: 6 },  range: 1, stat: 'for' }
];


/**
 * Protections que l'on peut porter (mêmes noms que dans SHOPS). Une par emplacement (slot).
 * ac : CA de base · dex : on ajoute le modificateur de DEX · plus : bonus ajouté au total.
 */
const ARMORS = {
  'Armure de cuir':        { slot: 'armor', ac: 11, dex: true },
  'Armure de cuir clouté': { slot: 'armor', ac: 12, dex: true },
  'Cotte de mailles':      { slot: 'armor', ac: 16 },
  'Plastron':              { slot: 'armor', ac: 17 },
  'Armure complète':       { slot: 'armor', ac: 18 },
  'Bouclier':              { slot: 'shield', plus: 2 },
  'Anneau de protection':  { slot: 'ring', plus: 1 }
};


/* ==========================================================================
   6. SORTS PAR CLASSE
   Listes de NOMS attribuées au personnage à la création (classes lanceuses).
   ========================================================================== */
const SPELLS = {
  'Mage':        ['Prestidigitation', 'Rayon de givre', 'Projectile magique', 'Bouclier', 'Armure de mage', 'Sommeil', 'Rayon ardent', 'Invisibilité', 'Boule de Feu', 'Cône de Froid', 'Désintégration', 'Vœu'],
  'Clerc':       ['Flamme sacrée', 'Lumière', 'Soins', 'Blessure', 'Mot de guérison', 'Sanctification', 'Renvoi morts-vivants', 'Gardiens spirituels', 'Soins en Masse'],
  'Druide':      ['Druidisme', 'Enchevêtrement', 'Nappe de Brouillard', 'Appel Éclair', 'Tempête de Grêle', 'Mur d\'Épines'],
  'Paladin':     ['Châtiment Divin', 'Imposer les mains', 'Purification', 'Bouclier de Foi', 'Aura de Vie'],
  'Rôdeur':      ['Favori ennemi', 'Passage sans trace', 'Lacet', 'Flèche de foudre', 'Marque du chasseur'],
  'Barde':       ['Inspiration bardique', 'Mot de charme', 'Vanne cinglante', 'Soins', 'Sommeil', 'Illusion mineure'],
  'Ensorceleur': ['Boule de foudre', 'Métamagie', 'Vague de feu', 'Éclairs en chaîne'],
  'Occultiste':  ['Maléfice', 'Contact de froid', 'Vol de vie', 'Armure d\'Agathys', 'Regard terrifiant'],
  'Artificier':  ['Armure Gardienne', 'Éclair Fulgoro', 'Canon de Feu', 'Filet d\'acide'],
  'Sanguin':     ['Don de Sang', 'Saignée', 'Transfusion', 'Chirurgie Mystique'],
  'Moine':       ['Frappe du Ki', 'Pas du vent', 'Main vibrante', 'Frappe paralysante'] // non utilisée : le Moine n'est pas lanceur
};


/** Portée d'un sort sans `range`, en cases. */
const SPELL_RANGE = 12;

/**
 * Effets des sorts. cost : mana · dice : dés lancés sur une cible · heal : soin au lieu de dégâts ·
 * range : portée (1 = au contact) · area : rayon de la zone, les alliés sont épargnés ·
 * save : caractéristique qui résiste (moitié des dégâts) · atk : jet d'attaque contre la CA ·
 * hex : état posé sur la cible si elle ne résiste pas · cure : retire les mauvais états ·
 * cond : état posé sur le lanceur. Un sort absent de la liste coûte 1 mana et reste raconté à la table.
 */
const SPELL_FX = {
  // Tours de magie (gratuits)
  'Prestidigitation': { cost: 0 }, 'Lumière': { cost: 0 }, 'Druidisme': { cost: 0 }, 'Illusion mineure': { cost: 0 }, 'Passage sans trace': { cost: 0 },
  'Rayon de givre': { cost: 0, dice: '1d8', atk: true }, 'Flamme sacrée': { cost: 0, dice: '1d8', save: 'dex' },
  'Vanne cinglante': { cost: 0, dice: '1d4', save: 'sag' }, 'Contact de froid': { cost: 0, dice: '1d8', atk: true },
  // Dégâts
  'Projectile magique': { cost: 1, dice: '3d4+3' }, 'Rayon ardent': { cost: 2, dice: '6d6', atk: true },
  'Boule de Feu': { cost: 3, dice: '8d6', area: 2, save: 'dex' }, 'Cône de Froid': { cost: 5, dice: '8d8', area: 2, range: 6, save: 'con' },
  'Désintégration': { cost: 6, dice: '10d6+40', save: 'dex' }, 'Blessure': { cost: 1, dice: '3d10', range: 1, atk: true },
  'Gardiens spirituels': { cost: 3, dice: '3d8', area: 2, range: 3, save: 'sag' }, 'Appel Éclair': { cost: 3, dice: '3d10', area: 1, save: 'dex' },
  'Tempête de Grêle': { cost: 4, dice: '4d8', area: 2, save: 'dex' }, 'Mur d\'Épines': { cost: 6, dice: '7d8', area: 2, save: 'dex' },
  'Châtiment Divin': { cost: 1, dice: '2d8', range: 1, atk: true }, 'Flèche de foudre': { cost: 3, dice: '4d8', save: 'dex' },
  'Marque du chasseur': { cost: 1, dice: '1d6' }, 'Boule de foudre': { cost: 3, dice: '8d6', area: 1, save: 'dex' },
  'Vague de feu': { cost: 1, dice: '3d6', area: 1, range: 3, save: 'dex' }, 'Éclairs en chaîne': { cost: 6, dice: '10d8', area: 2, save: 'dex' },
  'Maléfice': { cost: 1, dice: '1d6' }, 'Vol de vie': { cost: 2, dice: '3d6', range: 1, atk: true }, 'Éclair Fulgoro': { cost: 1, dice: '2d8', atk: true },
  'Canon de Feu': { cost: 1, dice: '2d8', atk: true }, 'Filet d\'acide': { cost: 1, dice: '2d6', area: 1, save: 'dex' }, 'Saignée': { cost: 1, dice: '2d6', save: 'con' },
  // États posés sur l'ennemi
  'Sommeil': { cost: 1, hex: '🌙', area: 1, save: 'sag' }, 'Enchevêtrement': { cost: 1, hex: '⛓', area: 1, save: 'for' }, 'Lacet': { cost: 1, hex: '⛓', save: 'dex' },
  'Mot de charme': { cost: 1, hex: '💫', save: 'sag' }, 'Regard terrifiant': { cost: 2, hex: '👁', save: 'sag' }, 'Renvoi morts-vivants': { cost: 1, hex: '👁', area: 2, range: 6, save: 'sag' },
  // Soins
  'Soins': { cost: 1, dice: '1d8+3', heal: true, range: 1 }, 'Mot de guérison': { cost: 1, dice: '1d4+3', heal: true }, 'Soins en Masse': { cost: 5, dice: '3d8+3', heal: true, area: 3 },
  'Imposer les mains': { cost: 1, dice: '1d8+2', heal: true, range: 1 }, 'Aura de Vie': { cost: 4, dice: '2d8', heal: true, area: 3, range: 3 }, 'Don de Sang': { cost: 1, dice: '1d8+2', heal: true, range: 1 },
  'Transfusion': { cost: 2, dice: '2d8+3', heal: true, range: 1 }, 'Chirurgie Mystique': { cost: 3, dice: '3d8+3', heal: true, range: 1 }, 'Purification': { cost: 1, cure: true, range: 1 },
  // Protection
  'Bouclier': { cost: 1, cond: '🛡' }, 'Armure de mage': { cost: 1, cond: '🛡' }, 'Bouclier de Foi': { cost: 1, cond: '🛡' }, 'Armure d\'Agathys': { cost: 1, cond: '🛡' },
  'Armure Gardienne': { cost: 1, cond: '🛡' }, 'Sanctification': { cost: 1, cond: '🛡' },
  'Invisibilité': { cost: 2, cond: '🌫' }, 'Métamagie': { cost: 2 }, 'Vœu': { cost: 9 }
};

/** Sort lancé par chaque parchemin, sans dépenser de mana. */
const SCROLLS = { 'Parchemin Sort niv.1': 'Projectile magique', 'Parchemin Sort niv.2': 'Rayon ardent', 'Parchemin Sort niv.3': 'Boule de Feu' };


/* ==========================================================================
   7. MONSTRES PRÉDÉFINIS (27)
   Champs :
     name, avatar : nom et emoji du jeton
     hp, ac       : points de vie max et classe d'armure
     diceCount, diceFaces : dégâts d'une attaque (ex. 2d8)
     range        : portée d'attaque en cases
     dex          : DEX du monstre (initiative et bonus de dégâts)
     attackBonus  : bonus au jet d'attaque
     cr           : facteur de puissance (texte, ex. '1/4')
     boss, bossDesc : true + description pour les boss (fiche détaillée)
   ========================================================================== */
const MONSTERS_PRESET = [
  { name: 'Gobelin',          avatar: '👺', hp: 7,   ac: 12, diceCount: 1, diceFaces: 6,  range: 1, dex: 14, attackBonus: 4, cr: '1/4' },
  { name: 'Squelette',        avatar: '💀', hp: 13,  ac: 13, diceCount: 1, diceFaces: 6,  range: 1, dex: 14, attackBonus: 4, cr: '1/4' },
  { name: 'Araignée géante',  avatar: '🕷️', hp: 14,  ac: 12, diceCount: 1, diceFaces: 4,  range: 1, dex: 16, attackBonus: 4, cr: '1' },
  { name: 'Zombi',            avatar: '🧟', hp: 22,  ac: 8,  diceCount: 1, diceFaces: 6,  range: 1, dex: 6,  attackBonus: 3, cr: '1/4' },
  { name: 'Loup',             avatar: '🐺', hp: 11,  ac: 13, diceCount: 2, diceFaces: 4,  range: 1, dex: 15, attackBonus: 5, cr: '1/4' },
  { name: 'Ogre',             avatar: '👹', hp: 59,  ac: 11, diceCount: 2, diceFaces: 8,  range: 1, dex: 8,  attackBonus: 6, cr: '2' },
  { name: 'Troll',            avatar: '🧌', hp: 84,  ac: 15, diceCount: 2, diceFaces: 10, range: 1, dex: 10, attackBonus: 7, cr: '5' },
  { name: 'Géant des Collines', avatar: '🗿', hp: 105, ac: 13, diceCount: 3, diceFaces: 8, range: 1, dex: 8,  attackBonus: 8, cr: '5' },
  { name: 'Basilic',          avatar: '🦎', hp: 52,  ac: 15, diceCount: 2, diceFaces: 6,  range: 1, dex: 8,  attackBonus: 5, cr: '3' },
  { name: 'Kobold',           avatar: '🦖', hp: 5,   ac: 12, diceCount: 1, diceFaces: 4,  range: 1, dex: 15, attackBonus: 4, cr: '1/8' },
  { name: 'Bandit',           avatar: 'bandit', hp: 11, ac: 12, diceCount: 1, diceFaces: 6, range: 5, dex: 12, attackBonus: 3, cr: '1/8' },
  { name: 'Orc',              avatar: '🐗', hp: 15,  ac: 13, diceCount: 1, diceFaces: 12, range: 1, dex: 12, attackBonus: 5, cr: '1/2' },
  { name: 'Harpie',           avatar: '🦇', hp: 38,  ac: 11, diceCount: 2, diceFaces: 4,  range: 1, dex: 13, attackBonus: 3, cr: '1' },
  { name: 'Spectre',          avatar: '👻', hp: 22,  ac: 12, diceCount: 3, diceFaces: 6,  range: 1, dex: 14, attackBonus: 4, cr: '1' },
  { name: 'Mimique',          avatar: '🧰', hp: 58,  ac: 12, diceCount: 2, diceFaces: 8,  range: 1, dex: 12, attackBonus: 5, cr: '2' },
  { name: 'Cube gélatineux',  avatar: '🧊', hp: 84,  ac: 6,  diceCount: 3, diceFaces: 6,  range: 1, dex: 3,  attackBonus: 4, cr: '2' },
  { name: 'Minotaure',        avatar: '🐂', hp: 76,  ac: 14, diceCount: 2, diceFaces: 12, range: 1, dex: 11, attackBonus: 6, cr: '3' },
  { name: 'Loup-garou',       avatar: '🐕', hp: 58,  ac: 12, diceCount: 2, diceFaces: 8,  range: 1, dex: 13, attackBonus: 4, cr: '3' },
  { name: 'Élémentaire de feu', avatar: '🌋', hp: 102, ac: 13, diceCount: 2, diceFaces: 6, range: 1, dex: 17, attackBonus: 6, cr: '5' },
  { name: 'Golem de pierre',  avatar: '🧱', hp: 178, ac: 17, diceCount: 3, diceFaces: 8,  range: 1, dex: 9,  attackBonus: 10, cr: '10' },

  // ----- Boss -----
  { name: 'Vampire',     avatar: '🧛',   hp: 144, ac: 16, diceCount: 2, diceFaces: 8,  range: 1, dex: 18, attackBonus: 9,  cr: '13', boss: true,
    bossDesc: 'Seigneur des non-morts millénaire. Régénération 20 PV/tour, charme des regards, forme de brume. Faiblesse : lumière du soleil, eau vive, pieu au cœur.' },
  { name: 'Liche',       avatar: '🧙‍♂️', hp: 135, ac: 17, diceCount: 3, diceFaces: 8,  range: 8, dex: 16, attackBonus: 10, cr: '21', boss: true,
    bossDesc: 'Mage immortel ayant sacrifié son âme. Phylactère indestructible. Immunité froid/foudre/nécro/poison. 3 actions légendaires par round.' },
  { name: 'Dragon Rouge', avatar: '🐉',  hp: 256, ac: 22, diceCount: 3, diceFaces: 10, range: 2, dex: 10, attackBonus: 14, cr: '24', boss: true,
    bossDesc: 'Tyran du feu absolu. Souffle dévastateur (18d6 feu, DEX DD24), griffes et morsure légendaires. Présence terrifiante automatique. Résistance totale au feu.' },
  { name: 'Aboleth',     avatar: '🐙',   hp: 135, ac: 17, diceCount: 3, diceFaces: 6,  range: 9, dex: 9,  attackBonus: 9,  cr: '10', boss: true,
    bossDesc: 'Entité ancienne aux origines antédiluviennes. Asservissement psychique, régénération aquatique. Souvenirs de milliards d\'années.' },
  { name: 'Hydre',       avatar: '🐍',   hp: 172, ac: 15, diceCount: 3, diceFaces: 10, range: 2, dex: 12, attackBonus: 8,  cr: '8', boss: true,
    bossDesc: 'Serpent à plusieurs têtes. Une attaque par tête. Une tête tranchée en fait repousser deux, sauf si la plaie est brûlée.' },
  { name: 'Démon',       avatar: '👿',   hp: 189, ac: 18, diceCount: 3, diceFaces: 8,  range: 2, dex: 15, attackBonus: 11, cr: '14', boss: true,
    bossDesc: 'Seigneur des abysses. Aura de flammes, vol, résistance au froid, à la foudre et au feu. Faiblesse : armes bénies.' },
  { name: 'Dragon Bleu', avatar: '🐲',   hp: 225, ac: 19, diceCount: 2, diceFaces: 10, range: 2, dex: 10, attackBonus: 12, cr: '16', boss: true,
    bossDesc: 'Maître des tempêtes du désert. Souffle de foudre en ligne (12d10, DEX DD19), vol, fouissement. Immunité à la foudre.' }
];

/**
 * Pouvoirs des boss, lancés par le MJ (clic droit sur le jeton). Mêmes champs que SPELL_FX, plus dc (difficulté
 * pour résister) et kind (feu, poison… : certaines races résistent). En combat, le pouvoir revient sur 5 ou 6 au d6.
 */
const BOSS_POWERS = {
  'Dragon Rouge': { name: 'Souffle de feu', dice: '18d6', area: 2, range: 6, save: 'dex', dc: 24, kind: 'feu' },
  'Dragon Bleu':  { name: 'Souffle de foudre', dice: '12d10', area: 1, range: 9, save: 'dex', dc: 19 },
  'Vampire':      { name: 'Regard envoûtant', hex: '💫', range: 6, save: 'sag', dc: 17, kind: 'charme' },
  'Liche':        { name: 'Vague nécrotique', dice: '8d8', area: 2, range: 8, save: 'con', dc: 18 },
  'Aboleth':      { name: 'Asservissement', dice: '3d6', hex: '💫', range: 6, save: 'sag', dc: 14, kind: 'charme' },
  'Hydre':        { name: 'Morsures multiples', dice: '5d10', range: 2, save: 'dex', dc: 15 },
  'Démon':        { name: 'Tempête de flammes', dice: '8d6', area: 2, range: 5, save: 'dex', dc: 17, hex: '🔥', kind: 'feu' }
};

/**
 * Capacités de race et de classe, utilisées depuis la fiche du personnage.
 * cls / race : qui la possède (race : début du nom) · lvl : niveau minimum · per : repos qui la rend (court ou long) ·
 * uses : utilisations (1 par défaut) · fx : sort lancé sur la carte, coûte l'action (champs de SPELL_FX ; plus : ajoute le
 * niveau au résultat ; tiers : dés aux niveaux 6 et 11).
 * Sinon, effet immédiat : heal (dés, + niveau) · cond (état) · act (une attaque de plus) · move (déplacement doublé) · mana.
 */
const ABILITIES = [
  { name: 'Deuxième souffle', icon: 'cœur', cls: 'Guerrier', per: 'court', heal: '1d10', txt: 'Récupère 1d10 + niveau PV.' },
  { name: 'Fougue d\'action', icon: 'éclair', cls: 'Guerrier', lvl: 2, per: 'court', act: 9, txt: 'Une action de plus ce tour.' },
  { name: 'Rage', icon: 'hache', cls: 'Barbare', per: 'long', uses: 2, cond: '💢', txt: '+2 aux dégâts, coups reçus réduits de moitié.' },
  { name: 'Rafale de coups', icon: 'Arts martiaux', cls: 'Moine', lvl: 2, per: 'court', uses: 2, act: 1, txt: 'Une attaque de plus ce tour.' },
  { name: 'Ruse', icon: 'bottes', cls: 'Roublard', lvl: 2, per: 'court', uses: 3, move: true, txt: 'Double le déplacement de ce tour.' },
  { name: 'Forme sauvage', icon: 'ours', cls: 'Druide', lvl: 2, per: 'court', uses: 2, heal: '2d8', cond: '🛡', txt: 'Peau d\'ours : 2d8 + niveau PV et Protégé.' },
  { name: 'Récupération arcanique', icon: 'grimoire', cls: 'Mage', per: 'long', mana: true, txt: 'Rend de la mana et un emplacement de sort.' },
  { name: 'Points de sorcellerie', icon: 'étoiles', cls: 'Ensorceleur', lvl: 2, per: 'long', mana: true, txt: 'Rend de la mana et un emplacement de sort.' },
  { name: 'Souffle élémentaire', icon: 'flamme', race: 'Drakéide', per: 'court', fx: { dice: '2d6', tiers: ['3d6', '4d6'], area: 1, range: 3, save: 'dex' }, txt: 'Zone de 2d6, jusqu\'à 4d6 aux niveaux 6 et 11.' },
  { name: 'Guérison des mains', icon: 'symbole', race: 'Aasimar', per: 'long', fx: { dice: '1d4', plus: true, heal: true, range: 1 }, txt: 'Soigne 1d4 + niveau au contact.' },
  { name: 'Descente des ténèbres', icon: 'œil', race: 'Aasimar Déchu', per: 'long', fx: { hex: '👁', area: 2, range: 2, save: 'cha' }, txt: 'Effraie les ennemis proches.' },
  { name: 'Mains de flammes', icon: 'flamme', race: 'Tieffelin', per: 'long', fx: { dice: '3d6', area: 1, range: 2, save: 'dex' }, txt: 'Zone de 3d6 devant vous.' },
  { name: 'Endurance pierreuse', icon: 'roche', race: 'Goliath', per: 'court', heal: '1d12', txt: 'Efface une partie des dégâts : 1d12 + niveau PV.' },
  { name: 'Assaut agressif', icon: 'bottes', race: 'Orc', per: 'court', move: true, txt: 'Double le déplacement de ce tour.' },
  { name: 'Sprint félin', icon: 'bottes', race: 'Tabaxi', per: 'court', move: true, txt: 'Double le déplacement de ce tour.' },
  { name: 'Retraite dans la carapace', icon: 'bouclier', race: 'Tortle', per: 'court', cond: '🛡', txt: 'Protégé : +2 à la CA.' },
  { name: 'Imitation', icon: 'œil', race: 'Kenku', per: 'court', fx: { hex: '👁', range: 6, save: 'sag' }, txt: 'Imite un cri ou une voix : une cible est Effrayée (jet de SAG).' },
  { name: 'Changement d\'apparence', icon: 'masque', race: 'Changelin', per: 'long', cond: '🌫', txt: 'Prend un autre visage : Invisible pour les ennemis jusqu\'à sa prochaine attaque.' },
  { name: 'Compagnon animal', icon: 'Loup', cls: 'Rôdeur', lvl: 3, per: 'long', pet: true, txt: 'Appelle un loup qui suit le héros et mord la même cible.' }
];

/** Compagnon du Rôdeur (même fonctionnement que le garde du corps). */
const PET = { name: 'Loup', avatar: 'Loup', hp: 11, ac: 13, dex: 15, atk: 4, dice: 2, faces: 4, dmg: 2, range: 1 };

/** Compétences maîtrisées grâce à la race (début du nom de la race). Ajoutent le bonus de maîtrise au jet. */
const RACE_SKILLS = {
  'Humain': ['Perception'],
  'Semi-Elfe': ['Persuasion', 'Perspicacité'],
  'Halfelin Pied-léger': ['Discrétion'],
  'Goliath': ['Athlétisme'],
  'Kenku': ['Discrétion', 'Tromperie'],
  'Changelin': ['Perspicacité', 'Tromperie']
};

/** Charge : nombre d'objets portés sans être ralenti. Au-delà : 2 cases de moins par tour. */
const CARRY = { base: 20, 'Sac à dos': 35, 'Sac sans fond': Infinity };

/**
 * États affichés au-dessus des jetons. `key` est enregistré dans la session.
 * lock : ne peut ni agir ni bouger · root : ne peut pas bouger · weak : désavantage à l'attaque ·
 * open : avantage pour ceux qui l'attaquent · good : état favorable ·
 * save : caractéristique du jet (DD 12) qui peut y mettre fin, à la fin de chaque tour.
 */
const CONDITIONS = [
  { key: '☠', name: 'Empoisonné', weak: true, save: 'con', txt: 'Désavantage à l\'attaque.' },
  { key: '🔥', name: 'En feu', save: 'dex', txt: '1d6 dégâts au début de son tour.' },
  { key: '❄', name: 'Gelé', lock: true, open: true, save: 'con', txt: 'Ne peut ni agir ni bouger. Avantage contre lui.' },
  { key: '💫', name: 'Étourdi', lock: true, open: true, save: 'con', txt: 'Ne peut ni agir ni bouger. Avantage contre lui.' },
  { key: '🌙', name: 'Endormi', lock: true, open: true, save: 'sag', txt: 'Ne peut ni agir ni bouger. Avantage contre lui. Une blessure le réveille.' },
  { key: '⛓', name: 'Entravé', root: true, weak: true, open: true, save: 'for', txt: 'Ne peut pas bouger. Désavantage à l\'attaque, avantage contre lui.' },
  { key: '👁', name: 'Effrayé', weak: true, save: 'sag', txt: 'Désavantage à l\'attaque.' },
  { key: '🛡', name: 'Protégé', good: true, txt: '+2 à la CA.' },
  { key: '🌫', name: 'Invisible', good: true, txt: 'Avantage à l\'attaque, désavantage contre lui. Prend fin quand il attaque.' },
  { key: '💪', name: 'Force de géant', good: true, txt: '+3 aux dégâts des armes.' },
  { key: '💢', name: 'En rage', good: true, txt: '+2 aux dégâts des armes, coups reçus réduits de moitié.' }
];

/** Expérience rapportée par un monstre selon son CR, puis total nécessaire pour atteindre les niveaux 1 à 20. */
const XP_BY_CR = {
  '0': 10, '1/8': 25, '1/4': 50, '1/2': 100, '1': 200, '2': 450, '3': 700, '4': 1100, '5': 1800, '6': 2300, '7': 2900, '8': 3900, '9': 5000, '10': 5900,
  '11': 7200, '12': 8400, '13': 10000, '14': 11500, '15': 13000, '16': 15000, '17': 18000, '18': 20000, '19': 22000, '20': 25000, '21': 33000, '22': 41000,
  '23': 50000, '24': 62000, '25': 75000, '26': 90000, '27': 105000, '28': 120000, '29': 135000, '30': 155000
};
const XP_LEVELS = [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000];


/* ==========================================================================
   8. BOUTIQUES
   Chaque boutique : { title, items: [{ name, price }] }.
   `price` est un texte « N po|pa|pc » (or / argent / cuivre) lu par la boutique.
   ========================================================================== */
const SHOPS = {
  inn: { title: '🍺 Auberge & Taverne', items: [
    { name: 'Chambre partagée (nuit)', price: '2 pa' },  { name: 'Chambre privée (nuit)', price: '5 pa' },
    { name: 'Suite luxueuse (nuit)',   price: '2 po' },  { name: 'Repas simple',          price: '3 pc' },
    { name: 'Repas copieux',           price: '5 pa' },  { name: 'Banquet pour 4',        price: '10 po' },
    { name: 'Chope de bière',          price: '4 pc' },  { name: 'Vin fin (bouteille)',   price: '10 po' },
    { name: 'Bain chaud',              price: '3 pc' },  { name: 'Soins de base',         price: '5 pa' },
    { name: 'Rumeur locale',           price: '2 pa' },  { name: 'Garde du corps (jour)', price: '5 po' }
  ]},
  adv: { title: '⚔ Équipement Aventurier', items: [
    { name: 'Corde de chanvre (18m)', price: '1 po' },  { name: 'Torche',            price: '1 pc' },
    { name: 'Lanterne de poche',      price: '5 po' },  { name: 'Huile (flasque)',   price: '1 pa' },
    { name: 'Rations (1 jour)',       price: '5 pa' },  { name: 'Sac à dos',         price: '2 po' },
    { name: 'Pied-de-biche',          price: '2 po' },  { name: 'Outils de voleur',  price: '25 po' },
    { name: 'Kit d\'herboriste',      price: '5 po' },  { name: 'Tente (2 pers.)',   price: '2 po' },
    { name: 'Livre vierge',           price: '25 po' }, { name: 'Cheval de selle',   price: '75 po' }
  ]},
  magic: { title: '🔮 Objets Magiques', items: [
    { name: 'Baguette magique (10 charges)', price: '500 po' },  { name: 'Parchemin Sort niv.1', price: '50 po' },
    { name: 'Parchemin Sort niv.2',          price: '150 po' },  { name: 'Parchemin Sort niv.3', price: '300 po' },
    { name: 'Cristal de focalisation',       price: '200 po' },  { name: 'Bâton de mage (+1)',   price: '1000 po' },
    { name: 'Anneau de protection',          price: '2000 po' }, { name: 'Sac sans fond',        price: '400 po' }
  ]},
  armu: { title: '🛡 Armurier', items: [
    { name: 'Armure de cuir',      price: '10 po' },  { name: 'Armure de cuir clouté', price: '45 po' },
    { name: 'Cotte de mailles',    price: '75 po' },  { name: 'Plastron',              price: '400 po' },
    { name: 'Armure complète',     price: '1500 po' },{ name: 'Bouclier',              price: '10 po' },
    { name: 'Épée longue',         price: '15 po' },  { name: 'Hache à 2 mains',       price: '30 po' },
    { name: 'Arc long + 20 flèches', price: '55 po' },{ name: 'Dague',                 price: '2 po' },
    { name: 'Rapière',             price: '25 po' }
  ]},
  potion: { title: '🧪 Alchimiste', items: [
    { name: 'Potion de soins (2d4+2)',          price: '50 po' },   { name: 'Potion soins sup. (4d4+4)',       price: '300 po' },
    { name: 'Potion soins suprême (10d4+20)',   price: '2000 po' }, { name: 'Antidote',                        price: '50 po' },
    { name: 'Potion de force de géant',         price: '500 po' },  { name: 'Potion d\'invisibilité',          price: '1000 po' },
    { name: 'Élixir de santé',                  price: '120 po' },  { name: 'Poison basique',                  price: '100 po' }
  ]}
};

/**
 * Ce que font les services de l'auberge (dès l'achat) et les outils (bouton dans l'inventaire).
 * label : texte du bouton · txt : explication · keep : l'objet n'est pas consommé ·
 * sleep : repos complet · heal : dés de soin · cure : états retirés · cond : états gagnés · group : toute la table (4 héros) ·
 * check + bonus : jet de caractéristique aidé par l'outil · daily : une fois par repos long · fx : effet lancé sur une case.
 */
const ITEM_USES = {
  'Chambre partagée (nuit)': { label: 'Dormir', sleep: true, txt: 'PV, mana et capacités au maximum.' },
  'Chambre privée (nuit)':   { label: 'Dormir', sleep: true, cond: ['🛡'], txt: 'Repos complet, et +2 à la CA au prochain combat.' },
  'Suite luxueuse (nuit)':   { label: 'Dormir', sleep: true, cond: ['🛡', '💪'], txt: 'Repos complet, +2 à la CA et +3 aux dégâts au prochain combat.' },
  'Repas simple':            { label: 'Manger', heal: '1d4', txt: 'Rend 1d4 PV.' },
  'Repas copieux':           { label: 'Manger', heal: '2d6', txt: 'Rend 2d6 PV.' },
  'Banquet pour 4':          { label: 'Manger', heal: '4d6', group: true, txt: 'Rend 4d6 PV à vous et à trois compagnons.' },
  'Chope de bière':          { label: 'Boire', heal: '1d4', cure: ['👁'], txt: 'Rend 1d4 PV et chasse la peur.' },
  'Vin fin (bouteille)':     { label: 'Boire', heal: '2d4', cure: ['👁'], group: true, txt: 'Rend 2d4 PV et chasse la peur, pour quatre.' },
  'Bain chaud':              { label: 'Se laver', cure: ['❄', '🔥', '💫'], txt: 'Retire Gelé, En feu et Étourdi.' },
  'Soins de base':           { label: 'Se soigner', heal: '2d8', cure: ['☠'], txt: 'Rend 2d8 PV et soigne le poison.' },
  'Rumeur locale':           { label: 'Écouter', rumor: true, txt: 'Le tavernier vous glisse un secret.' },
  'Garde du corps (jour)':   { label: 'Engager', guard: true, txt: 'Vous suit et frappe vos ennemis, jusqu\'à votre prochaine nuit.' },
  'Corde de chanvre (18m)':  { label: 'Grimper', keep: true, check: 'for', bonus: 5, txt: 'Jet de Force +5 pour grimper ou descendre.' },
  'Pied-de-biche':           { label: 'Forcer', keep: true, check: 'for', bonus: 5, txt: 'Jet de Force +5 pour forcer une porte ou un coffre.' },
  'Outils de voleur':        { label: 'Crocheter', keep: true, check: 'dex', bonus: 5, txt: 'Jet de Dextérité +5 pour une serrure ou un piège.' },
  'Kit d\'herboriste':       { label: 'Soigner', keep: true, daily: true, heal: '2d4', cure: ['☠'], txt: 'Rend 2d4 PV et soigne le poison, une fois par repos long.' },
  'Huile (flasque)':         { label: 'Lancer', keep: true, fx: { dice: '1d6', save: 'dex', hex: '🔥', range: 4 }, txt: 'Enflamme une cible à 4 cases : 1d6, puis le feu brûle.' },
  'Rations (1 jour)':        { label: 'Manger', heal: '1d4', txt: 'Rend 1d4 PV. Il en faut une pour dormir sous la tente.' },
  'Tente (2 pers.)':         { label: 'Planter', plant: true, txt: 'Se pose sur la carte. Touchez-la pour dormir à deux (une ration) ou la replier.' },
  'Cheval de selle':         { label: 'Monter', keep: true, mount: true, txt: '+4 cases de déplacement en combat.' },
  'Livre vierge':            { label: 'Écrire', keep: true, write: true, txt: 'Ajoute une page à vos notes.' }
};

const GUARD = { avatar: 'chevalier', hp: 22, ac: 16, dex: 12, atk: 5, dice: 1, faces: 8, dmg: 3, range: 2 };

const RUMORS = [
  'Le vieux puits du village souffle de l\'air chaud la nuit. Personne n\'ose y descendre.',
  'Un marchand paie double pour des écailles de dragon, et ne dit pas pourquoi.',
  'Le garde de la porte nord s\'endort toujours après la troisième cloche.',
  'On a vu de la lumière dans la crypte. Elle est scellée depuis cent ans.',
  'Le meunier n\'a plus d\'ombre depuis la dernière pleine lune.',
  'Un coffre est enterré sous l\'arbre mort, mais celui qui creuse entend pleurer.',
  'Des gobelins achètent leur pain ici, déguisés en enfants.',
  'La dame du manoir ne vieillit pas. Mon grand-père l\'a connue pareille.',
  'Un navire est rentré au port sans équipage, la table encore servie.',
  'Le loup blanc de la forêt ne chasse que les menteurs.',
  'Celui qui dort trois nuits dans la caverne en ressort avec une autre voix.',
  'Le prêtre cache une clé dans la statue, sous la main gauche.'
];


/* ==========================================================================
   9. UTILITAIRES PURS (sans effet de bord, utilisables partout)
   ========================================================================== */

/**
 * Modificateur d'une caractéristique : ⌊(valeur − 10) ÷ 2⌋.
 * Ex. 8 → −1, 10 → 0, 15 → +2, 20 → +5.
 */
function statModifier(value) {
  return Math.floor((value - 10) / 2);
}

/** Formate un modificateur avec son signe : 3 → "+3", −1 → "-1", 0 → "+0". */
function formatModifier(mod) {
  return (mod >= 0 ? '+' : '') + mod;
}

/** Texte de portée d'une arme : « mêlée », « 2 cases » ou « N cases ». */
function describeRange(range) {
  return range > 1 ? `${range} cases` : 'mêlée';
}

/** Texte de dégâts d'une arme : { dice: 1, faces: 8 } → "1d8". */
function describeDamage(damage) {
  return `${damage.dice}d${damage.faces}`;
}
