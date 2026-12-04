/* ==========================================================================
   LA TAVERNE DES HÉROS — Script de la page vitrine
   Sommaire :
     1. Données (classes, monstres, sorts)
     2. Utilitaires
     3. Particules du hero
     4. Rendu des cartes (classes, bestiaire)
     5. Apparition au scroll
     6. Lanceur de dés
     7. Grimoire des sorts
     8. Initialisation
   ========================================================================== */


/* ==========================================================================
   1. DONNÉES
   ========================================================================== */

// Classes : `pips` = nombre de pastilles actives (sur 8), `stat` = étiquette
const CLASSES_LANDING = [
  { icon: '⚔️', name: 'Guerrier', pips: 5, stat: 'FOR 18', desc: "Maître du combat, forgé dans l'acier et la sueur. Nul n'égale sa bravoure au cœur de la mêlée." },
  { icon: '🧙', name: 'Mage',     pips: 6, stat: 'INT 20', desc: "Tisseur d'arcanes, lecteur des secrets cosmiques. Ses sorts peuvent ravager des armées ou illuminer les ténèbres." },
  { icon: '🗡️', name: 'Roublard', pips: 5, stat: 'DEX 18', desc: "Fantôme des rues, lame dans l'ombre. Son coup sournois frappe là où ça fait le plus mal." },
  { icon: '✝️', name: 'Clerc',    pips: 5, stat: 'SAG 18', desc: "Canal de la volonté divine. Guérisseur et destructeur d'obscurité, il porte la lumière dans les endroits les plus sombres." },
  { icon: '🏹', name: 'Rôdeur',   pips: 5, stat: 'DEX 17', desc: "Gardien des terres sauvages, pisteur hors pair. Sa flèche ne manque jamais sa cible dans la nuit profonde." },
  { icon: '🌿', name: 'Druide',   pips: 5, stat: 'SAG 16', desc: "Enfant de la forêt primordiale. Il parle aux bêtes, chevauche la tempête et se métamorphose à volonté." }
];

// Bestiaire : `cr` = facteur de puissance, `stats` = ligne de caractéristiques
const BESTIAIRE = [
  { icon: '🐉', name: 'Dragon Rouge Ancien', type: 'Dragon — Chaotique Mauvais',    cr: 24, stats: ['PV 546', 'CA 22', 'FOR 30'],
    desc: "Terreur ailée dont le souffle embrase des villages entiers. Sa cupidité est sans limites, son intelligence redoutable." },
  { icon: '🧙‍♂️', name: 'Liche',               type: 'Mort-Vivant — Neutre Mauvais', cr: 21, stats: ['PV 135', 'CA 17', 'INT 20'],
    desc: "Mage ayant renoncé à sa mortalité pour le pouvoir éternel. Son phylactère est la clef de son immortalité maudite." },
  { icon: '🕷️', name: 'Araignée Géante',     type: 'Bête — Sans Alignement',       cr: 1,  stats: ['PV 26', 'CA 14', 'DEX 16'],
    desc: "Tisseuse de mortels filets dans les cavernes obscures. Son venin paralyse avant qu'elle ne s'empare de sa proie." }
];

// Dés disponibles (images D4 à D100 de js/icones.js)
const DES = [4, 6, 8, 10, 12, 20, 100].map((faces) => ({ faces }));

// Grimoire (le premier sort est celui affiché au chargement)
const SORTS = [
  { name: 'Boule de Feu', school: 'Évocation · Niveau 3',
    desc: "Une traînée lumineuse jaillit de votre doigt pour exploser en un grondement sourd. Chaque créature dans la sphère doit réussir un jet de sauvegarde de Dextérité ou subir 8d6 dégâts de feu.",
    components: 'V, S, M (une petite bille de guano de chauve-souris et du soufre)' },
  { name: "Invocation d'Élémentaire", school: 'Invocation · Niveau 5',
    desc: "Vous convoquez un élémentaire depuis les plans primaires. Il obéit à vos ordres et combat à vos côtés pendant 1 heure, ou jusqu'à ce que vous perdiez connaissance.",
    components: 'V, S, M (une pierre, de l\'eau courante, du soufre ou du sable fumant)' },
  { name: 'Main de Bigby', school: 'Évocation · Niveau 5',
    desc: "Une gigantesque main luisante jaillit dans l'espace. Vous pouvez l'utiliser pour frapper, agripper, bloquer ou repousser vos ennemis en dépensant une action bonus.",
    components: 'V, S, M (coquille d\'œuf et gant de soie)' },
  { name: 'Portail Dimensionnel', school: 'Invocation · Niveau 4',
    desc: "Vous vous téléportez vers un endroit que vous pouvez voir, entendre ou imaginer. Vous pouvez emmener un objet ou une créature consentante de taille Moyenne ou inférieure.",
    components: 'V' },
  { name: 'Mot de Mort', school: 'Enchantement · Niveau 9',
    desc: "Vous proférez une parole de pure destruction. Si la cible possède 50 points de vie ou moins, elle meurt immédiatement. Sans jet de sauvegarde. Sans résistance.",
    components: 'V' },
  { name: 'Vœu', school: 'Invocation · Niveau 9',
    desc: "Le sort le plus puissant qu'un mortel puisse maîtriser. Il plie la réalité à votre volonté. Une mauvaise formulation peut vous condamner pour l'éternité.",
    components: 'V' },
  { name: 'Déguisement Illusoire', school: 'Illusion · Niveau 1',
    desc: "Vous revêtez une apparence illusoire. La magie modifie votre voix, votre odeur, vos traits — mais pas votre taille. Dupez ceux qui ne vous touchent pas.",
    components: 'V, S' },
  { name: "Armure d'Agathys", school: 'Abjuration · Niveau 1',
    desc: "Une magie protectrice vous entoure d'une glace fantôme. Quiconque vous frappe subit des dégâts de froid. Une armure qui punit l'audace de l'ennemi.",
    components: 'V, S, M (un gobelet d\'eau)' }
];


/* ==========================================================================
   2. UTILITAIRES
   ========================================================================== */

/** Raccourci pour document.getElementById. */
const $ = (id) => document.getElementById(id);

/** Entier aléatoire dans [min, max] (bornes incluses). */
const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

/** Flottant aléatoire dans [min, max[. */
const randFloat = (min, max) => Math.random() * (max - min) + min;


/* ==========================================================================
   3. PARTICULES DU HERO
   ========================================================================== */

/** Génère 30 particules flottantes (or ou braise) dans #particles. */
function createParticles(count = 30) {
  const container = $('particles');
  for (let i = 0; i < count; i++) {
    const p = document.createElement('span');
    const size = randInt(1, 4);

    p.className = 'particle';
    p.style.left   = randFloat(0, 100) + '%';
    p.style.top    = randFloat(40, 80) + '%';
    p.style.width  = p.style.height = size + 'px';
    p.style.opacity = randFloat(0, 0.5);
    p.style.background = Math.random() < 0.5 ? '#c9a84c' : '#ff6b35';
    p.style.setProperty('--drift', randInt(-30, 30) + 'px');
    p.style.animationDelay    = randFloat(0, 5) + 's';
    p.style.animationDuration = randFloat(3, 7) + 's';

    container.appendChild(p);
  }
}


/* ==========================================================================
   4. RENDU DES CARTES
   ========================================================================== */

/** Construit la grille des 6 classes. */
function renderClasses() {
  $('classes-grid').innerHTML = CLASSES_LANDING.map((c) => {
    // 8 pastilles, les `c.pips` premières sont actives
    const pips = Array.from({ length: 8 }, (_, i) =>
      `<span class="stat-pip${i < c.pips ? ' on' : ''}"></span>`).join('');

    return `
      <article class="card reveal">
        <div class="card-icon">${ico(c.name, c.icon)}</div>
        <h3>${c.name}</h3>
        <p>${c.desc}</p>
        <div class="stat-pips">${pips}</div>
        <span class="stat-label">${c.stat}</span>
      </article>`;
  }).join('');
}

/** Construit la grille des 3 monstres du bestiaire. */
function renderBestiary() {
  $('bestiary-grid').innerHTML = BESTIAIRE.map((m) => `
    <article class="card reveal">
      <div class="card-icon">${m.icon}</div>
      <h3>${m.name}</h3>
      <p class="monster-type">${m.type}</p>
      <span class="cr-badge">FP ${m.cr}</span>
      <div class="monster-stats">${m.stats.map((s) => `<span>${s}</span>`).join('')}</div>
      <p>${m.desc}</p>
    </article>`).join('');
}


/* ==========================================================================
   5. APPARITION AU SCROLL
   ========================================================================== */

/** Ajoute la classe `visible` aux éléments `.reveal` dès qu'ils entrent à 10 % dans l'écran. */
function initReveal() {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target); // une seule fois suffit
      }
    });
  }, { threshold: 0.1 });

  document.querySelectorAll('.reveal').forEach((el) => observer.observe(el));
}


/* ==========================================================================
   6. LANCEUR DE DÉS
   ========================================================================== */

const diceState = {
  die: DES[0],      // dé sélectionné (D4 par défaut)
  history: [],      // 8 derniers résultats, le plus récent en premier
  rolling: false    // évite de relancer pendant l'animation
};

/** Crée les boutons D4 … D100. */
function renderDiceSelector() {
  const box = $('dice-selector');
  DES.forEach((d) => {
    const btn = document.createElement('button');
    btn.className = 'dice-btn' + (d === diceState.die ? ' active' : '');
    btn.textContent = 'D' + d.faces;
    btn.addEventListener('click', () => selectDie(d, btn));
    box.appendChild(btn);
  });
}

/** Change de dé : remet le résultat et le libellé à zéro. */
function selectDie(die, btn) {
  diceState.die = die;
  document.querySelectorAll('.dice-btn').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');

  $('dice-display').innerHTML = ico('D' + die.faces);
  $('dice-result').textContent = '—';
  $('dice-result').classList.remove('critical');
  $('dice-label').textContent = '';
}

/** Lance le dé sélectionné (animation, puis résultat après 600 ms). */
function rollDie() {
  if (diceState.rolling) return;
  diceState.rolling = true;

  const display = $('dice-display');
  display.classList.remove('rolling');
  void display.offsetWidth;            // reflow : permet de rejouer l'animation
  display.classList.add('rolling');

  setTimeout(() => {
    const n = diceState.die.faces;
    const result = randInt(1, n);
    showDiceResult(result, n);
    diceState.rolling = false;
  }, 600);
}

/** Affiche le résultat, son libellé (critique / échec) et met à jour l'historique. */
function showDiceResult(result, faces) {
  const resultEl = $('dice-result');
  resultEl.textContent = result;
  resultEl.classList.toggle('critical', result === faces);

  if (result === faces)      $('dice-label').textContent = '✨ Coup Critique ! Le destin vous sourit ! ✨';
  else if (result === 1)     $('dice-label').textContent = '💀 Échec Critique... Les dieux s\'amusent de vous.';
  else                       $('dice-label').textContent = `Résultat sur D${faces}`;

  diceState.history.unshift(result);
  diceState.history = diceState.history.slice(0, 8);
  $('dice-history').innerHTML = diceState.history.map((r) => `<span>${r}</span>`).join('');
}


/* ==========================================================================
   7. GRIMOIRE DES SORTS
   ========================================================================== */

/** Remplit la carte avec un sort donné. */
function fillSpell(spell) {
  $('spell-name').textContent = spell.name;
  $('spell-school').textContent = spell.school;
  $('spell-desc').textContent = spell.desc;
  $('spell-components').textContent = `✦ ${spell.components} ✦`;
}

/** Tire un sort au hasard avec un fondu (opacité 0 → 300 ms → remplacement → opacité 1). */
function drawRandomSpell() {
  const body = $('spell-card-body');
  body.style.opacity = 0;
  setTimeout(() => {
    const others = SORTS.filter((s) => s.name !== $('spell-name').textContent);   // jamais deux fois le même de suite
    fillSpell(others[randInt(0, others.length - 1)]);
    body.style.opacity = 1;
  }, 300);
}


/* ==========================================================================
   8. INITIALISATION
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  createParticles();
  renderClasses();
  renderBestiary();
  renderDiceSelector();
  $('dice-display').innerHTML = ico('D' + diceState.die.faces);
  fillSpell(SORTS[0]);                       // Boule de Feu au départ

  $('dice-roll').addEventListener('click', rollDie);
  $('dice-display').addEventListener('click', rollDie);
  $('spell-btn').addEventListener('click', drawRandomSpell);

  initReveal();                              // en dernier : les cartes générées doivent exister
});
