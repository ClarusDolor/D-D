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
  { icon: '⚔️', name: 'Guerrier', pips: 5, stat: 'FOR 18', desc: "Il porte l'armure lourde, encaisse les coups et en rend deux. Parfait pour une première partie." },
  { icon: '🧙', name: 'Mage',     pips: 6, stat: 'INT 20', desc: "Fragile au début, redoutable ensuite. Il a un sort pour chaque problème, à condition de l'avoir préparé le matin." },
  { icon: '🗡️', name: 'Roublard', pips: 5, stat: 'DEX 18', desc: "Il crochète les serrures, repère les pièges et frappe dans le dos. Surveillez quand même votre bourse." },
  { icon: '✝️', name: 'Clerc',    pips: 5, stat: 'SAG 18', desc: "Il soigne le groupe, repousse les morts-vivants et se bat très bien à la masse. Tout le monde veut être son ami." },
  { icon: '🏹', name: 'Rôdeur',   pips: 5, stat: 'DEX 17', desc: "Il suit une piste vieille de trois jours et tire de loin. En forêt, c'est lui qu'on écoute." },
  { icon: '🌿', name: 'Druide',   pips: 5, stat: 'SAG 16', desc: "Il parle aux animaux, appelle la foudre et se change en ours quand la discussion tourne mal." }
];

// Bestiaire : `cr` = facteur de puissance, `stats` = ligne de caractéristiques
const BESTIAIRE = [
  { icon: '🐉', name: 'Dragon Rouge Ancien', type: 'Dragon — Chaotique Mauvais',    cr: 24, stats: ['PV 546', 'CA 22', 'FOR 30'],
    desc: "Il connaît le nombre exact de pièces de son trésor. Si vous en prenez une, il le saura, et il vole plus vite que vous." },
  { icon: '🧙‍♂️', name: 'Liche',               type: 'Mort-Vivant — Neutre Mauvais', cr: 21, stats: ['PV 135', 'CA 17', 'INT 20'],
    desc: "Un mage qui a refusé de mourir. Le tuer ne suffit pas : il revient tant que son phylactère n'est pas détruit." },
  { icon: '🕷️', name: 'Araignée Géante',     type: 'Bête — Sans Alignement',       cr: 1,  stats: ['PV 26', 'CA 14', 'DEX 16'],
    desc: "Elle attend au plafond. Regardez en haut avant d'entrer, et gardez une torche pour les toiles." }
];

// Dés disponibles (images D4 à D100 de js/icones.js)
const DES = [4, 6, 8, 10, 12, 20, 100].map((faces) => ({ faces }));

// Grimoire (le premier sort est celui affiché au chargement)
const SORTS = [
  { name: 'Boule de Feu', school: 'Évocation · Niveau 3',
    desc: "Une explosion de 6 mètres de rayon : 8d6 dégâts de feu, la moitié si le jet de Dextérité est réussi. Vérifiez où sont vos amis avant de lancer.",
    components: 'V, S, M (une petite bille de guano de chauve-souris et du soufre)' },
  { name: "Invocation d'Élémentaire", school: 'Invocation · Niveau 5',
    desc: "Un élémentaire se bat pour vous pendant une heure au plus. Si vous perdez votre concentration, il reste, mais il n'obéit plus.",
    components: 'V, S, M (une pierre, de l\'eau courante, du soufre ou du sable fumant)' },
  { name: 'Main de Bigby', school: 'Évocation · Niveau 5',
    desc: "Une main géante apparaît et vous la dirigez avec une action bonus : elle frappe, attrape, pousse ou vous protège.",
    components: 'V, S, M (coquille d\'œuf et gant de soie)' },
  { name: 'Portail Dimensionnel', school: 'Invocation · Niveau 4',
    desc: "Vous vous téléportez jusqu'à 150 mètres, avec un compagnon s'il est d'accord. Très utile quand la porte est fermée, ou gardée.",
    components: 'V' },
  { name: 'Mot de Mort', school: 'Enchantement · Niveau 9',
    desc: "Si la cible a 100 points de vie ou moins, elle meurt. Il n'y a pas de jet de sauvegarde.",
    components: 'V' },
  { name: 'Vœu', school: 'Invocation · Niveau 9',
    desc: "Demandez ce que vous voulez. Le maître du jeu écoutera chaque mot, alors choisissez-les bien.",
    components: 'V' },
  { name: 'Déguisement Illusoire', school: 'Illusion · Niveau 1',
    desc: "Vous changez de visage et de vêtements pendant une heure. Ça trompe les yeux, pas les mains : évitez les accolades.",
    components: 'V, S' },
  { name: "Armure d'Agathys", school: 'Abjuration · Niveau 1',
    desc: "Une couche de givre vous donne 5 points de vie temporaires. Tant qu'elle tient, celui qui vous frappe au corps à corps prend 5 dégâts de froid.",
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

/** Génère 12 particules flottantes (or ou braise) dans #particles. */
function createParticles(count = 12) {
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
  die: DES[5],      // dé sélectionné (D20 par défaut)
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
  if (diceState.rolling) return;       // le dé lancé garde son nombre de faces
  diceState.die = die;
  diceState.last = 0;
  document.querySelectorAll('.dice-btn').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');

  lancerDes($('dice-3d'), [{ f: die.faces, v: die.faces }]);
  $('dice-result').textContent = '—';
  $('dice-result').classList.remove('critical');
  $('dice-label').textContent = '';
}

/** Lance le dé sélectionné (le résultat s'affiche quand il s'arrête). */
function rollDie() {
  if (diceState.rolling) return;
  diceState.rolling = true;

  const n = diceState.die.faces, result = randInt(1, n);
  $('dice-result').textContent = '…';
  $('dice-result').classList.remove('critical');
  $('dice-label').textContent = '';
  lancerDes($('dice-3d'), [{ f: n, v: result }], () => {
    diceState.last = result;
    diceState.rolling = false;
    showDiceResult(result, n);
  });
}

/** Affiche le résultat, son libellé (critique / échec) et met à jour l'historique. */
function showDiceResult(result, faces) {
  const resultEl = $('dice-result');
  resultEl.textContent = result;
  resultEl.classList.toggle('critical', result === faces);

  if (result === faces)      $('dice-label').textContent = faces === 20 ? '20 naturel : coup critique !' : 'Le maximum !';
  else if (result === 1)     $('dice-label').textContent = faces === 20 ? '1 naturel. Aïe.' : 'Le minimum.';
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
  const still = () => diceState.rolling || lancerDes($('dice-3d'), [{ f: diceState.die.faces, v: diceState.last || diceState.die.faces }]);
  still();
  if (document.fonts) document.fonts.ready.then(still);        // chiffres dans la bonne police
  window.addEventListener('resize', still);
  fillSpell(SORTS[0]);                       // Boule de Feu au départ

  $('dice-roll').addEventListener('click', rollDie);
  $('dice-display').addEventListener('click', rollDie);
  $('spell-btn').addEventListener('click', drawRandomSpell);

  initReveal();                              // en dernier : les cartes générées doivent exister
});
