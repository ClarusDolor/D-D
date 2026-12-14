/* ==========================================================================
   Dessine toutes les icônes du site (races, classes, monstres, armes, objets…)
   et les range dans une seule image : images/icones.webp

   Utilisation : node tools/generer-icones.mjs [fichier-de-sortie.webp]
   Nécessite Microsoft Edge ou Chrome (variable NAVIGATEUR pour un autre chemin).

   Chaque dessin tient dans un carré de 100 × 100. Les formes sont plates : le
   relief et la matière (métal, bois, cuir, pierre…) sont ajoutés par des filtres SVG.
   L'ordre des cases vient de ICONES, dans js/icones.js.
   ========================================================================== */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const CELL = 192;

/* ---------- Outils de dessin ---------- */
const INK = '#1c1109';
const A = (d, f, m) => `<path class="v"${m ? ` data-m="${m}"` : ''} d="${d}" fill="${f}"/>`;                // forme en relief (m : matière imposée, voir MAT)
const C = (x, y, r, f, ry = r, m) => `<ellipse class="v"${m ? ` data-m="${m}"` : ''} cx="${x}" cy="${y}" rx="${r}" ry="${ry}" fill="${f}"/>`;
const F = (d, f, o = 1) => `<path d="${d}" fill="${f}" opacity="${o}"/>`;                        // aplat sans contour
const D = (x, y, r, f, ry = r) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${ry}" fill="${f}"/>`;
const K = (d, w = 2, c = INK) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const L = (d, w, f) => `<g class="v">${K(d, w + 3.2)}${K(d, w, f)}</g>`;                          // tige en relief
const M = (s) => s + `<g transform="matrix(-1 0 0 1 100 0)">${s}</g>`;                            // symétrie gauche / droite
const T = (s, rot = 0, k = 1, x = 0, y = 0) => `<g transform="translate(${50 + x} ${50 + y}) rotate(${rot}) scale(${k}) translate(-50 -50)">${s}</g>`;

const FER = '#c3cad0', OR = '#e2b23c', BOIS = '#8a5a30', CUIR = '#7d4a27', OS = '#eadfc2', PAP = '#e6d3a2', ROUGE = '#b3261e', VERT = '#5b8a3a', BLEU = '#3f74b5', VIOLET = '#7a4aa8';

/* ---------- Visages ---------- */
const JAW = {
  normal: 'M30 40C30 14 70 14 70 40C70 57 62 70 50 71C38 70 30 57 30 40Z',
  large: 'M27 40C27 13 73 13 73 40C75 60 68 72 50 73C32 72 25 60 27 40Z',
  fin: 'M31 38C31 14 69 14 69 38C68 54 58 72 50 74C42 72 32 54 31 38Z'
};
JAW.rond = 'M28 42C28 15 72 15 72 42C73 60 63 71 50 71C37 71 27 60 28 42Z';
JAW.carre = 'M30 40C30 14 70 14 70 40L68 60L59 72L41 72L32 60Z';
/** Nez : droit (par défaut), gros, long ou crochu. */
const NEZ = {
  gros: (p) => C(50, 54, 6.2, p, 5, 'peau') + M(D(47, 55.5, 1.1, '#00000066')),
  long: () => K('M47 46L43.5 60Q50 64 55 60', 1.8) + F('M50 45L44 60Q50 63 54 60Z', '#000', .14),
  crochu: () => K('M47 45Q42 52 46 60Q49 64 53 59', 2) + F('M50 45Q42 52 46 60L53 60Z', '#000', .16)
};
/** Détails qui distinguent un visage : rides, taches de rousseur, cicatrice, barbe naissante, moustache, peinture. */
const TRAIT = {
  rides: () => M(K('M34 52Q36 55 35 58M38 60Q36 64 38 67', 1.1, '#00000088')) + K('M41 30Q50 27 59 30M43 34Q50 32 57 34', 1.1, '#00000077'),
  rousseur: () => M(D(35, 53, .9, '#9a4a2099') + D(38, 56, .9, '#9a4a2099') + D(41, 53.5, .9, '#9a4a2099') + D(34, 57, .8, '#9a4a2099')),
  cicatrice: () => K('M62 30L66 62', 2.4, '#8c3a30') + K('M61 38L66 36M62 47L68 45M63 55L68 53', 1.3, '#8c3a30'),
  ombre: () => F('M31 52Q33 70 50 72Q67 70 69 52Q64 62 50 62Q36 62 31 52Z', '#2a1a10', .3),
  moustache: (o) => A('M34 64Q40 55 50 59Q60 55 66 64Q58 65 50 62.5Q42 65 34 64Z', o.cheveux, 'poil'),
  bouc: (o) => A('M44 67Q50 64 56 67L50 82Z', o.cheveux, 'poil') + A('M38 62Q44 56 50 59Q56 56 62 62Q56 63 50 61.5Q44 63 38 62Z', o.cheveux, 'poil'),
  peinture: (o) => M(K('M32 51L43 55M33 56L42 60', 2.6, o.peinture || VERT))
};
const EAR = {
  rond: C(28.5, 46, 5, '', 7), elfe: A('M33 40L8 24Q13 48 33 53Z', ''), gobelin: A('M33 38L1 30Q10 58 33 55Z', ''), petit: A('M32 42L18 32Q20 48 32 52Z', '')
};
const HAIR = {
  court: (c) => A('M27 44C20 6 80 6 73 44C71 35 67 31 62 27C53 32 41 31 36 28C32 33 29 37 27 44Z', c, 'poil'),
  meche: (c) => A('M27 46C18 4 82 4 73 46C72 34 66 28 56 22C50 32 36 36 31 35Q28 40 27 46Z', c, 'poil'),
  raie: (c) => A('M27 50C20 4 80 4 73 50C73 36 64 28 50 20C36 28 27 36 27 50Z', c, 'poil'),
  crete: (c) => A('M42 26Q38 4 44 1Q50 6 56 1Q62 4 58 26Q50 22 42 26Z', c, 'poil'),
  boucles: (c) => [[30, 34, 7], [35, 24, 8], [45, 18, 9], [56, 18, 9], [66, 24, 8], [70, 34, 7]].map(([x, y, r]) => C(x, y, r, c, r, 'poil')).join('')
};
const LONG = (c) => A('M24 40C18 4 82 4 76 40L82 80Q72 90 62 82L38 82Q28 90 18 80Z', c, 'poil');
const BARBE = (c) => A('M28 47C31 57 37 56 42 57Q50 52 58 57C63 56 69 57 72 47C77 74 63 94 50 97C37 94 23 74 28 47Z', c, 'poil');
const CAPUCHE = (c) => A('M50 2C16 4 10 42 14 84L32 80C22 52 27 22 50 20C73 22 78 52 68 80L86 84C90 42 84 4 50 2Z', c, 'tissu');
const CHAPEAU = (c, r = OR) => A('M28 24Q40 14 46 -2Q62 -6 72 8Q62 6 62 12Q66 20 72 24Z', c, 'tissu') + A('M6 27Q50 10 94 27Q50 40 6 27Z', c, 'tissu') + K('M29 23Q50 17 71 23', 4, r);
const CORNES = (c) => M(A('M42 22Q24 26 14 2Q30 4 34 12Q38 16 46 18Z', c));
const AUREOLE = `<g class="v">${'<ellipse cx="50" cy="9" rx="20" ry="5.5" fill="none" stroke="#1c1109" stroke-width="7"/><ellipse cx="50" cy="9" rx="20" ry="5.5" fill="none" stroke="#f3cf5b" stroke-width="3.6"/>'}</g>`;
const CROCS = M(F('M42 62L44.5 70L47 62.5Z', '#fff') + K('M42 62L44.5 70L47 62.5', 1));
const DEFENSES = M(A('M38 66Q34 58 37 52Q42 58 45 65Z', OS));
const AILES = (c) => M(A('M34 80Q4 80 -2 26Q10 34 14 42Q12 30 16 24Q24 36 34 60Z', c) + K('M8 44Q16 64 30 72M16 34Q22 54 32 64', 1.6));

function eyes(c, o = {}) {
  const y = o.y || 45, w = o.lueur ? c : '#f4ecd6';
  return M(`${o.lueur ? D(41, y, 7, c + '55', 5.5) : ''}${D(41, y, 5, INK, 3.9)}${D(41, y, 4, w, 2.8)}${o.lueur ? D(41, y, 1.6, '#fff') : (o.fente ? D(41, y, 1.2, INK, 2.6) : D(41.6, y, 2.4, c) + D(41.8, y, 1.2, INK))}`)
    + (o.sourcil === 0 ? '' : M(K(o.fache ? `M34 ${y - 8}L46 ${y - 4}` : `M35 ${y - 6}Q41 ${y - 9} 46 ${y - 6.5}`, 2.8, o.sc || INK)));
}

/** Buste de face : peau, oreilles, cheveux, barbe, coiffe et accessoires. */
function tete(o) {
  const skin = o.peau, jaw = JAW[o.machoire || 'normal'], ear = o.oreilles === 0 ? '' : M(EAR[o.oreilles || 'rond'].replace('fill=""', `data-m="peau" fill="${skin}"`));
  return (o.derriere || '') + (o.long ? LONG(o.cheveux) : '')
    + A('M6 104Q8 80 34 75L66 75Q92 80 94 104Z', o.habit || CUIR, 'tissu') + A('M41 62L41 78Q50 88 59 78L59 62Z', skin, 'peau') + F('M41 66Q50 82 59 66L59 74Q50 86 41 74Z', '#000', .28) + (o.col ? A('M30 76L50 92L70 76L74 82L50 102L26 82Z', o.col, 'tissu') : '')
    + ear + A(jaw, skin, 'peau') + M(D(37, 57, 5.5, '#c2301c22', 4) + D(41, 43, 8, '#00000022', 5)) + (o.nez ? NEZ[o.nez](skin) : F('M50 47L45 57Q50 61 55 57Z', '#000', .12) + K('M47.5 49L46 56Q50 59.5 54 56', 1.6)) + (o.traits || []).filter((t) => !/mous|bouc/.test(t)).map((t) => TRAIT[t](o)).join('') + (o.marque || '')
    + eyes(o.yeux || '#5a3a1a', { fache: o.fache, lueur: o.lueur, fente: o.fente, sc: o.cheveux }) + (o.barbe ? BARBE(o.barbe) : '')
    + K(o.fache ? 'M42 65Q50 61 58 65' : 'M43 63Q50 67 57 63', 2) + (o.traits || []).filter((t) => /mous|bouc/.test(t)).map((t) => TRAIT[t](o)).join('') + (o.bouche || '') + (o.coupe ? HAIR[o.coupe](o.cheveux) : '') + (o.devant || '');
}

/* ---------- Bêtes ---------- */
/** Tête d'animal à poil, de face. */
function bete(o) {
  const f = o.poil, oreille = o.oreilles === 'rond' ? M(C(27, 22, 11, f, 11, 'poil') + D(27, 23, 5.5, o.clair)) : M(A('M22 40L20 4Q38 10 44 24Z', f, 'poil') + F('M26 30L25 12Q34 17 37 25Z', o.clair));
  return (o.derriere || '') + oreille + A('M50 14C72 14 84 30 80 48C86 56 80 64 70 68C66 84 58 92 50 92C42 92 34 84 30 68C20 64 14 56 20 48C16 30 28 14 50 14Z', f, 'poil')
    + (o.marques || '') + A('M50 48C60 48 68 62 66 72C64 84 56 89 50 89C44 89 36 84 34 72C32 62 40 48 50 48Z', o.clair, 'poil')
    + M(D(35, 43, 7, INK, 4.6) + D(35, 43, 5.4, o.yeux || '#f0b429', 3.4) + D(36, 43, 1.7, INK, 3.2) + K('M25 37L44 41', 3)) + A('M41 62Q50 57 59 62Q56 71 50 72Q44 71 41 62Z', '#2a1a14')
    + K('M50 72L50 78Q44 83 38 79M50 78Q56 83 62 79', 2) + M(F('M41 80L43 88L46 81Z', '#fff')) + (o.devant || '');
}
/** Tête de reptile ou de dragon, de face. */
function reptile(o) {
  const c = o.peau, h = o.cornes || OS;
  return (o.derriere || '') + (o.sansCornes ? '' : M(A('M38 24Q18 26 8 -2Q30 2 48 18Z', h) + K('M18 8L24 4M26 16L32 9', 1.4)) + M(A('M28 44L4 36L20 52L8 62L30 62Z', o.piques || c, 'ecaille')))
    + A('M50 12C68 12 78 28 75 44C73 56 66 60 66 74C66 90 58 94 50 94C42 94 34 90 34 74C34 60 27 56 25 44C22 28 32 12 50 12Z', c, 'ecaille')
    + A('M50 14L56 34L54 70Q50 76 46 70L44 34Z', o.crete || c, 'ecaille') + M(A('M24 38Q34 30 46 46Q36 48 28 44Z', o.crete || c, 'ecaille') + D(36, 48, 6, INK, 4.4) + D(36, 48, 5, o.yeux || '#ffc93c', 3.4) + D(36, 48, 1.3, INK, 3.4))
    + M(D(43, 80, 2.6, INK, 3.2)) + K('M36 84Q50 90 64 84', 2) + M(F('M38 85L40 93L43 87Z', '#fff') + K('M38 85L40 93L43 87', .9)) + M(K('M30 58Q33 62 34 70M28 52Q31 55 33 60', 1.3)) + (o.devant || '');
}
const oiseau = (o) => A('M10 104Q14 72 34 68L66 68Q86 72 90 104Z', o.corps || o.plume, 'poil') + M(A('M30 30L16 20L28 42L14 40L28 56L16 60L34 70Z', o.plume, 'poil')) + A('M50 10C72 10 78 30 74 48C70 66 60 76 50 76C40 76 30 66 26 48C22 30 28 10 50 10Z', o.plume, 'poil')
  + M(A('M28 36Q38 30 48 46Q38 54 30 50Z', o.masque || o.plume, 'poil') + D(37, 43, 6, INK) + D(37, 43, 4.8, o.yeux || '#ffc93c') + D(38, 43, 2, INK) + K('M27 34L46 41', 3)) + A('M42 46Q50 40 58 46Q60 66 50 86Q40 66 42 46Z', o.bec) + K('M50 46L50 58M44 60Q50 64 56 60', 1.6);
const crane = (o = {}) => (o.derriere || '') + A('M50 8C78 8 88 30 82 52C80 60 72 62 70 68L68 82Q50 92 32 82L30 68C28 62 20 60 18 52C12 30 22 8 50 8Z', o.os || OS)
  + M(A('M22 46Q30 34 44 44Q46 58 34 60Q22 58 22 46Z', '#24130c') + (o.oeil ? D(34, 49, 6, o.oeil + '88') + D(34, 49, 3.6, o.oeil) + D(34, 49, 1.5, '#fff') : '')) + F('M50 54L44 67L50 64L56 67Z', '#24130c')
  + K('M36 72L36 84M43 73L43 87M50 73L50 88M57 73L57 87M64 72L64 84M31 73Q50 78 69 73', 2) + K('M62 12L58 22L64 28L60 34', 1.4) + (o.devant || '');

/* ---------- Objets ---------- */
const lame = (w, h, f = FER) => A(`M50 ${h}L${50 + w} ${h + w * 1.6}L${50 + w * .85} 70L${50 - w * .85} 70L${50 - w} ${h + w * 1.6}Z`, f) + K(`M50 ${h + w * 2}L50 66`, 1.6, '#68727c');
const epee = (o = {}) => lame(o.w || 6, o.h || 0, o.f) + L('M50 76L50 92', 4.5, o.cuir || CUIR) + (o.garde || A('M28 68Q50 74 72 68L74 75Q50 80 26 75Z', OR)) + C(50, 95, 4.6, o.gem || OR);
const manche = (a = 6, b = 98, f = BOIS, w = 5) => L(`M50 ${a}L50 ${b}`, w, f);
const ANG = 42;
const flacon = (c, o = {}) => A('M42 14L58 14L58 36C78 44 84 60 80 74C76 90 64 94 50 94C36 94 24 90 20 74C16 60 22 44 42 36Z', '#b9cfd2') + A('M25 58Q36 52 50 58Q64 64 75 57Q80 66 77 74C73 86 63 90 50 90C37 90 27 86 23 74Q21 65 25 58Z', c)
  + K('M30 50Q34 42 42 39', 3, '#ffffffcc') + D(40, 72, 3.4, '#ffffff88') + D(58, 79, 2.4, '#ffffff88') + D(62, 68, 1.8, '#ffffff88') + A('M39 4L61 4L59 17L41 17Z', '#b07a45') + (o.devant || '');
const flamme = (c1 = '#e2531b', c2 = '#f9a42c', c3 = '#ffe58a') => A('M52 2C54 22 80 34 80 62C80 84 66 96 50 96C34 96 20 84 20 64C20 48 30 42 32 26C40 32 42 38 42 44C50 34 54 18 52 2Z', c1) + F('M53 34C56 48 70 54 70 70C70 84 60 91 50 91C39 91 31 83 31 71C31 62 37 58 39 50C45 55 46 60 46 62C52 54 55 44 53 34Z', c2) + F('M51 60C53 68 60 70 60 79C60 86 55 90 50 90C44 90 40 86 40 80C40 74 46 72 51 60Z', c3);
const bouclier = (c, d = '', b = OR) => A('M50 2Q70 12 90 12Q92 70 50 98Q8 70 10 12Q30 12 50 2Z', b) + A('M50 12Q67 20 82 20Q82 66 50 88Q18 66 18 20Q33 20 50 12Z', c, 'peint') + d;
/** Écusson de classe : un bouclier peint portant un emblème. */
const ecu = (c, s, k = .58, y = -2) => bouclier(c, T(s, 0, k, 0, y));
const eclair = (c = '#ffd23f') => A('M58 0L18 54L44 54L34 100L84 38L56 38L72 0Z', c);
const goutte = (c) => A('M50 2C58 24 80 44 80 66C80 86 66 97 50 97C34 97 20 86 20 66C20 44 42 24 50 2Z', c) + K('M31 66Q32 82 44 87', 4, '#ffffff99');
const feuille = (c = VERT) => A('M50 2C88 22 90 66 52 88C12 68 12 24 50 2Z', c) + K('M50 14L51 98M51 36L68 26M51 36L33 28M51 54L73 44M51 54L29 46M51 70L67 61M51 70L35 63', 2.4, '#26401c');
const etoile = (n, r1, r2, f, x = 50, y = 50) => A(Array.from({ length: n * 2 }, (_, i) => { const r = i % 2 ? r2 : r1, a = Math.PI * i / n - Math.PI / 2; return (i ? 'L' : 'M') + (x + r * Math.cos(a)).toFixed(1) + ' ' + (y + r * Math.sin(a)).toFixed(1); }).join('') + 'Z', f);
const poly = (pts, f) => A('M' + pts.map((p) => p.join(' ')).join('L') + 'Z', f);
const num = (t, y = 60, s = 26) => `<text x="50" y="${y}" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="${s}" fill="#fff3cf" stroke="${INK}" stroke-width="3" paint-order="stroke">${t}</text>`;
const parchemin = (s = '') => A('M22 12L82 12Q76 20 78 30L78 84L24 84Q20 80 22 72Z', PAP) + A('M14 12Q14 4 22 4L82 4Q90 4 90 12Q90 20 82 20L22 20Q14 20 14 12Z', '#cfb479') + A('M10 88Q10 80 18 80L78 80Q86 80 86 88Q86 96 78 96L18 96Q10 96 10 88Z', '#cfb479') + (s || K('M32 32L68 32M32 42L70 42M32 52L62 52M32 62L68 62', 2.6, '#6b4a24'));
const livre = (c, s = '') => A('M16 10Q14 4 24 4L82 4L82 84L24 84Q16 84 16 92Z', c) + A('M16 90Q16 82 26 82L84 82L84 96L26 96Q16 96 16 90Z', OS) + K('M28 89L82 89', 1.4) + M(F('M72 8L79 8L79 15Z', OR)) + (s || etoile(8, 18, 8, OR, 50, 43));
const piece = (x, y, r, c = OR) => C(x, y, r, c) + `<circle cx="${x}" cy="${y}" r="${r * .7}" fill="none" stroke="#7a5512" stroke-width="1.8"/>`;
const buste = (c, s = '') => A('M30 10Q50 26 70 10L92 24Q88 40 80 44L80 92Q50 100 20 92L20 44Q12 40 8 24Z', c, c === '#98a2ab' ? 'metal' : 'cuir') + s;
const sapin = (c, x = 0) => T(L('M50 80L50 98', 8, BOIS) + A('M50 36L84 84L16 84Z', c) + A('M50 18L78 62L22 62Z', c) + A('M50 0L70 40L30 40Z', c), 0, 1, x);
const barre = (d) => L(d, 9, ROUGE);

const G = {};                    // toutes les icônes, par nom
/* ----- Races ----- */
Object.assign(G, {
  'Humain': tete({ machoire: 'carre', traits: ['ombre', 'bouc'], peau: '#dba878', cheveux: '#5c3a1e', coupe: 'meche', habit: '#8c2f24', col: OS, yeux: '#4d7a3a' }),
  'Elfe des Bois': tete({ traits: ['peinture'], peau: '#c99868', machoire: 'fin', oreilles: 'elfe', cheveux: '#6e3b1c', long: 1, coupe: 'raie', habit: '#4b6b33', yeux: '#4f9a3c', devant: T(feuille(), -40, .2, -19, -24) + T(feuille(), 20, .16, -10, -32) }),
  'Elfe Haut': tete({ peau: '#f0d6b8', machoire: 'fin', oreilles: 'elfe', cheveux: '#ecd27a', long: 1, coupe: 'raie', habit: '#3e62a0', col: OR, yeux: '#3f8fc9', devant: K('M30 31Q50 22 70 31', 3, OR) + C(50, 26, 3.4, '#58c3e8') }),
  'Elfe Noir': tete({ traits: ['peinture'], peinture: '#d9d2ea', peau: '#5d5577', machoire: 'fin', oreilles: 'elfe', cheveux: '#ece9ef', long: 1, coupe: 'raie', habit: '#2c1f3a', col: '#8e3b8f', yeux: '#e25a7c', lueur: 1 }),
  'Nain des Collines': tete({ nez: 'gros', traits: ['rides'], peau: '#d99f74', machoire: 'large', cheveux: '#a2542a', barbe: '#a2542a', coupe: 'court', habit: '#6b5233', devant: M(C(40, 86, 3.6, OR)) }),
  'Nain des Montagnes': tete({ nez: 'gros', peau: '#cf9a78', machoire: 'large', cheveux: '#8d8f92', barbe: '#8d8f92', habit: '#545c66', devant: A('M25 40C22 6 78 6 75 40L66 33L54 32L54 52L46 52L46 32L34 33Z', FER) + M(A('M28 28Q8 24 8 4Q20 14 34 16Z', OS)) }),
  'Halfelin Pied-léger': tete({ machoire: 'rond', traits: ['rousseur'], peau: '#e2b286', cheveux: '#8a5526', coupe: 'boucles', oreilles: 'petit', habit: '#5d7a3a', col: '#d9b45a', yeux: '#6b8f3c', marque: M(D(37, 56, 4, '#d9745a55')) }),
  'Halfelin Robuste': tete({ nez: 'gros', traits: ['moustache'], peau: '#d69c6c', machoire: 'large', cheveux: '#c98a35', coupe: 'boucles', oreilles: 'petit', habit: '#96522a', col: OS, marque: M(D(36, 57, 4.4, '#d9745a66')) }),
  'Semi-Elfe': tete({ traits: ['rousseur'], peau: '#e3bb90', machoire: 'fin', oreilles: 'petit', cheveux: '#7a3a22', long: 1, coupe: 'meche', habit: '#3d7076', yeux: '#4ba08c' }),
  'Semi-Orc': tete({ nez: 'gros', traits: ['cicatrice'], peau: '#8b9c5e', machoire: 'large', oreilles: 'petit', cheveux: '#231811', coupe: 'crete', habit: '#5b3a20', fache: 1, yeux: '#a8662a', bouche: DEFENSES }),
  'Drakéide': reptile({ peau: '#b9692f', crete: '#e0a04a', cornes: '#4a3323', derriere: A('M4 104Q8 78 32 74L68 74Q92 78 96 104Z', '#5f6a75') }),
  'Gnome des Roches': tete({ nez: 'gros', traits: ['rides'], peau: '#d8a684', cheveux: '#e8e2d4', coupe: 'boucles', oreilles: 'petit', habit: '#7a5a2e', barbe: 0, bouche: A('M33 58Q42 53 50 58Q58 53 67 58Q60 68 50 63Q40 68 33 58Z', '#e8e2d4'), devant: K('M28 33L72 33', 4, CUIR) + M(C(40, 33, 7, OR) + D(40, 33, 4.4, '#8fd0de')) }),
  'Gnome des Forêts': tete({ nez: 'long', machoire: 'rond', traits: ['rousseur'], peau: '#d3a07a', cheveux: '#5f8a3c', coupe: 'boucles', oreilles: 'elfe', habit: '#3f5f2c', yeux: '#4f9a3c', devant: A('M26 28Q30 -4 64 -2Q60 8 74 28Q50 20 26 28Z', '#b6392c') + D(44, 16, 3.4, OS) + D(58, 18, 2.8, OS) + D(52, 7, 2.4, OS) }),
  'Tieffelin': tete({ nez: 'crochu', peau: '#b5473f', machoire: 'fin', oreilles: 'elfe', cheveux: '#2a1420', long: 1, coupe: 'raie', habit: '#35202e', yeux: '#ffcf3f', lueur: 1, devant: CORNES('#4d3a34') }),
  'Aasimar Protecteur': tete({ peau: '#f0cfa4', cheveux: '#f2dc8c', long: 1, coupe: 'raie', habit: '#e9e2cf', col: OR, yeux: '#f0b429', lueur: 1, derriere: AILES('#f4efe2'), devant: AUREOLE }),
  'Aasimar Fléau': tete({ machoire: 'carre', traits: ['cicatrice'], peau: '#d9b08c', cheveux: '#e8e4da', coupe: 'court', habit: '#8c7a3a', fache: 1, yeux: '#fff0a0', lueur: 1, derriere: AILES('#ffd35a'), devant: AUREOLE }),
  'Aasimar Déchu': tete({ nez: 'long', peau: '#b7a7ad', cheveux: '#2d2733', long: 1, coupe: 'raie', habit: '#251d2c', yeux: '#a674e8', lueur: 1, derriere: AILES('#3a3244') }),
  'Goliath': tete({ nez: 'gros', peau: '#9d9a94', machoire: 'large', oreilles: 'rond', habit: '#5f4630', fache: 1, yeux: '#4f86a8', marque: K('M34 24L40 36M50 20L50 34M66 24L60 36M32 58L38 66M68 58L62 66', 3, '#5b5b63') }),
  'Kenku': oiseau({ plume: '#353a4a', corps: '#5a3f2a', bec: '#6d6a64', yeux: '#f08a2c', masque: '#23283a' }),
  'Lizardfolk': reptile({ peau: '#5d8a4c', crete: '#8fb05c', sansCornes: 1, derriere: A('M4 104Q8 78 32 74L68 74Q92 78 96 104Z', '#7a5a34') + M(A('M34 26L20 8L44 14Z', '#c65f2f')) + A('M40 18L50 -4L60 18Z', '#c65f2f') }),
  'Tabaxi': bete({ poil: '#d39a48', clair: '#f3e2bd', yeux: '#6cc24a', marques: K('M50 18L50 34M41 18L44 32M59 18L56 32M21 52L32 54M79 52L68 54M24 60L33 60M76 60L67 60', 3.6, '#5f3614'), devant: M(K('M38 70L12 66M38 74L14 78', 1.4, '#fff8e0')) }),
  'Tortle': C(50, 62, 46, '#7a5b2c', 42, 'ecaille') + K('M20 34L30 52M80 34L70 52M8 64L24 64M92 64L76 64', 3) + A('M50 14C70 14 76 30 73 48C70 66 62 80 50 80C38 80 30 66 27 48C24 30 30 14 50 14Z', '#7fa05a', 'ecaille') + M(D(38, 42, 6.4, INK, 5) + D(38, 42, 5, '#f4ecd6', 3.8) + D(39, 42, 2.3, '#5a3a1a') + K('M30 34Q38 30 45 36', 2.6)) + A('M38 54Q50 46 62 54Q58 72 50 76Q42 72 38 54Z', '#c0a862') + K('M40 62Q50 67 60 62', 2),
  'Orc': tete({ nez: 'gros', peau: '#6f8a48', machoire: 'large', oreilles: 'elfe', cheveux: '#1e1712', coupe: 'crete', habit: '#4c3626', fache: 1, yeux: '#e2482c', lueur: 1, bouche: DEFENSES, marque: K('M60 34L68 58', 3, '#b04a38') }),
  'Changelin': tete({ peau: '#cfd3dc', machoire: 'fin', cheveux: '#f1f1f4', coupe: 'meche', habit: '#5d5a86', yeux: '#9fb4ff', lueur: 1, devant: F('M50 15C70 15 70 30 70 40C70 57 62 70 50 71Z', '#7a4a6a', .45) })
});

/* ----- Objets, armes et symboles (avant les classes, qui les réutilisent) ----- */
const EP = epee();
Object.assign(G, {
  'Épée longue': T(EP, ANG), 'épées': T(EP, ANG) + T(EP, -ANG),
  'Dague': T(A('M50 18L58 34L56 66L44 66L42 34Z', FER) + K('M50 28L50 62', 1.6, '#68727c') + L('M50 74L50 88', 5.5, CUIR) + A('M32 64L68 64L66 72L34 72Z', OR) + C(50, 92, 5, ROUGE), ANG, 1.12),
  'Épée courte': T(epee({ h: 20, w: 7 }), ANG, 1.1), 'Épée bâtarde': T(epee({ w: 7.5, h: -6, f: '#d5dce2', gem: BLEU, garde: A('M22 62L32 70L68 70L78 62L76 76L24 76Z', '#8d97a1') }), ANG),
  'Épée à 2 mains': T(epee({ w: 9.5, h: -10, f: '#bfc7ce', gem: ROUGE, garde: A('M18 66L82 66L86 76L14 76Z', '#6d5a3a') }), ANG),
  'Rapière': T(lame(2.8, -6) + L('M50 76L50 92', 4, '#39261c') + `<g class="v">${K('M34 72Q34 92 50 92M28 72Q50 64 72 72', 6.4)}${K('M34 72Q34 92 50 92M28 72Q50 64 72 72', 3, OR)}</g>` + C(50, 73, 9, OR, 5), ANG),
  'Arc long': T(L('M62 4Q14 50 62 96', 5.5, BOIS) + K('M62 4L62 96', 1.8, '#efe4c4') + L('M18 50L88 50', 2.4, '#c79a5a') + A('M6 50L22 43L22 57Z', FER) + M('') + A('M78 50L88 42L98 42L90 50L98 58L88 58Z', ROUGE), 45),
  'Arbalète': T(L('M50 18L50 96', 9, BOIS) + L('M6 40Q50 -4 94 40', 5.5, '#8d97a1') + K('M6 40L50 56L94 40', 1.8, '#efe4c4') + L('M50 12L50 60', 2.4, '#c79a5a') + A('M50 -4L57 14L43 14Z', FER), 40),
  'Hache à 2 mains': T(manche() + M(A('M54 12Q78 -2 96 6Q88 28 96 52Q76 56 54 42Z', FER) + K('M88 12Q82 28 88 46', 1.8, '#68727c')) + C(50, 27, 6, OR), 40),
  'hache': T(manche() + A('M46 14Q70 0 92 6Q84 28 90 54Q66 54 46 42Z', FER) + K('M84 12Q78 28 83 48', 1.8, '#68727c') + A('M46 18L34 22L34 36L46 38Z', FER), 35),
  'Bâton de mage': T(manche(22, 100, '#6b4426') + L('M50 26Q28 22 34 2M50 26Q72 22 66 2', 4.5, '#6b4426') + C(50, 9, 11, '#5bb8e8') + D(46, 5, 3.4, '#ffffffcc'), 30),
  'baguette': T(L('M50 30L50 98', 5, '#5d3a22') + K('M47 80L53 76M47 88L53 84', 2, OR) + etoile(5, 24, 10, '#ffd75a', 50, 18), 40),
  'Masse': T(manche(30) + [0, 60, 120].map((a) => `<g transform="rotate(${a} 50 22)">${A('M44 0L56 0L54 44L46 44Z', '#98a2ab')}</g>`).join('') + C(50, 22, 12, FER), 40),
  'Lance': T(manche(24, 110, BOIS, 4.5) + A('M50 -10L62 14L50 30L38 14Z', FER) + K('M50 -2L50 24', 1.6, '#68727c') + A('M42 32L58 32L60 44L50 40L40 44Z', ROUGE), 40),
  'Faucille': T(A('M44 66C86 60 88 14 44 2C66 18 66 48 40 56Z', FER) + L('M42 64L42 94', 7, BOIS), 15),
  'Arts martiaux': A('M22 92L22 60Q12 48 16 34L24 30Q24 20 34 20Q42 14 50 20Q58 14 66 22Q78 22 78 34L80 56Q78 68 72 72L72 92Z', '#dba878') + K('M34 22L34 44M50 22L50 44M65 24L64 44M24 32Q22 44 34 44L64 44Q78 44 78 38M28 52Q50 48 58 60', 2.4) + A('M18 74L76 74L76 90L18 90Z', OS) + K('M20 82L74 78', 2),
  'Rayon magique': L('M8 92L60 40', 11, '#7c4fe0') + K('M10 90L62 38', 4.5, '#e6d4ff') + etoile(8, 34, 12, '#b98cff', 68, 32) + D(68, 32, 8, '#fff'),
  'Boule de feu': C(60, 60, 34, '#e2531b') + A('M2 2Q44 12 70 30L30 70Q12 44 2 2Z', '#f07c22') + C(62, 62, 25, '#f9a42c') + D(64, 64, 14, '#ffe58a') + D(66, 66, 7, '#fff'),
  'Marteau de guerre': T(manche(20) + A('M20 6L72 4L72 38L20 36Z', '#9aa4ad') + A('M72 10L94 21L72 32Z', '#9aa4ad') + A('M14 2L24 2L24 40L14 40Z', FER) + K('M34 12L34 30M42 12L42 30', 2.4, OR), 35),
  'Fouet': L('M18 92L42 66', 8, CUIR) + `<g class="v">${K('M42 66C70 36 96 60 78 78C60 92 44 66 64 44C76 30 84 22 70 6', 7.6)}${K('M42 66C70 36 96 60 78 78C60 92 44 66 64 44C76 30 84 22 70 6', 3.6, '#a8683a')}</g>`,
  'Trident': T(manche(34, 108, BOIS, 5) + L('M26 10Q24 38 50 38Q76 38 74 10M50 4L50 38', 4.6, OR) + [[26, 2], [50, -6], [74, 2]].map(([x, y]) => A(`M${x} ${y - 6}L${x + 7} ${y + 10}L${x - 7} ${y + 10}Z`, OR)).join(''), 25),
  'Fléau': T(manche(34, 100) + K('M50 34Q52 14 72 18Q84 22 82 38', 4.6) + K('M50 34Q52 14 72 18Q84 22 82 38', 2, FER) + etoile(9, 25, 16, '#8d97a1', 80, 54) + C(80, 54, 13, FER), 20, .92, -8),
  'orbe': A('M26 80L74 80L82 97L18 97Z', OR) + C(50, 46, 40, '#8a4fd0') + D(38, 32, 12, '#ffffff66', 8) + K('M24 56Q40 40 52 56Q64 70 78 50', 4, '#e3b8ff') + D(60, 40, 3, '#fff') + D(44, 64, 2.4, '#fff'),
  'symbole': etoile(12, 48, 32, OR) + C(50, 50, 26, '#f6e7b4') + A('M45 28L55 28L55 43L70 43L70 53L55 53L55 74L45 74L45 53L30 53L30 43L45 43Z', OR),
  'feuille': feuille(), 'luth': T(L('M50 50L50 4', 7, BOIS) + A('M38 -4L62 -4L58 14L42 14Z', '#5d3a22') + A('M50 34C66 34 82 56 80 74C78 92 64 98 50 98C36 98 22 92 20 74C18 56 34 34 50 34Z', '#c98a45') + C(50, 66, 11, '#3a2214') + K('M46 8L46 88M50 8L50 88M54 8L54 88', 1.1, '#f6ecd0') + L('M38 88L62 88', 3, '#3a2214'), 32),
  'crâne': crane(), 'couronne': A('M8 24L30 48L50 10L70 48L92 24L84 82L16 82Z', OR) + A('M14 76L86 76L86 92L14 92Z', OR) + C(50, 84, 5, ROUGE) + M(C(28, 84, 4, BLEU) + C(8, 22, 5, OR)) + C(50, 10, 6, OR),
  'masque': T(A('M14 20Q40 30 62 14Q72 60 44 88Q10 74 14 20Z', '#f0e6cc') + K('M24 42Q30 36 36 42M46 38Q52 32 57 37M28 62Q42 72 54 54', 3.4), -8, .92, -10, -4) + T(A('M38 34Q62 44 88 30Q94 74 66 98Q32 84 38 34Z', '#a3332a') + K('M48 56Q54 62 60 56M70 54Q76 60 81 52M54 80Q64 68 78 76', 3.4), 8, .88, 8, 4),
  'éclair': eclair(), 'vague': A('M2 92Q6 20 56 12Q90 10 92 40Q80 26 66 34Q54 46 70 58Q84 66 98 62L98 92Z', '#2f7fae') + K('M12 82Q18 36 54 26M28 86Q32 58 50 52M50 86Q52 74 66 74', 4, '#9fdcee') + C(86, 22, 4, '#dff5fa') + C(94, 34, 2.6, '#dff5fa'),
  'lune': A('M60 4C20 8 4 40 14 66C26 96 70 100 92 70C60 80 36 58 40 36C42 22 48 12 60 4Z', '#f1dc9a') + etoile(4, 13, 4.5, '#fff3c8', 74, 28) + etoile(4, 8, 3, '#fff3c8', 60, 52),
  'soleil': etoile(12, 50, 30, '#f0a52a') + C(50, 50, 27, '#ffd75a') + M(D(41, 46, 3, INK)) + K('M39 57Q50 67 61 57', 2.8),
  'engrenage': A(Array.from({ length: 32 }, (_, i) => { const r = i % 4 < 2 ? 47 : 35, a = Math.PI * 2 * (i + .5) / 32; return (i ? 'L' : 'M') + (50 + r * Math.cos(a)).toFixed(1) + ' ' + (50 + r * Math.sin(a)).toFixed(1); }).join('') + 'Z', '#b58b3e', 'or') + C(50, 50, 23, '#7c6233', 23, 'or') + C(50, 50, 12, '#2a1a10'),
  'sang': goutte('#b01c1c'), 'flamme': flamme(),
  'étincelles': etoile(4, 46, 12, '#ffdf7a', 42, 56) + etoile(4, 24, 7, '#fff0b8', 80, 22) + etoile(4, 17, 5, '#fff0b8', 84, 78),
  'flocon': [0, 60, 120].map((a) => `<g transform="rotate(${a} 50 50)">${L('M50 4L50 96M36 12L50 26L64 12M36 88L50 74L64 88', 5, '#a9e0f5')}</g>`).join('') + C(50, 50, 8, '#e6f8ff'),
  'cœur': A('M50 92C10 62 2 44 6 26C12 4 40 4 50 24C60 4 88 4 94 26C98 44 90 62 50 92Z', '#4fa548') + K('M18 34Q20 20 32 19', 5, '#ffffff99') + A('M44 34L56 34L56 44L66 44L66 56L56 56L56 66L44 66L44 56L34 56L34 44L44 44Z', '#f5f0dc'),
  'œil': A('M2 50Q50 0 98 50Q50 100 2 50Z', '#f1e8d0') + C(50, 50, 22, VIOLET) + D(50, 50, 8, INK, 17) + D(42, 40, 5, '#fff'),
  'vent': L('M4 34L58 34Q76 34 76 20Q74 8 62 12M4 54L80 54Q98 56 94 72Q86 82 76 74M14 74L50 74Q62 76 58 88Q52 94 46 90', 5.5, '#cfe6ea'),
  'explosion': etoile(11, 49, 28, '#e2531b') + etoile(9, 33, 18, '#ffc23d') + D(50, 50, 11, '#fff5cf'),
  'toile': K('M50 2L50 98M4 26L96 74M4 74L96 26', 4.6) + K('M50 2L50 98M4 26L96 74M4 74L96 26', 2, '#f0eee6') + [14, 28, 42].map((r) => K('M' + [0, 1, 2, 3, 4, 5].map((i) => `${50 + r * Math.sin(i * Math.PI / 3)} ${50 - r * Math.cos(i * Math.PI / 3)}`).join('L') + 'Z', 2, '#f0eee6')).join('')
});

/* ----- Dés ----- */
const deR = (n, c, o = {}) => poly([[50, 2], [92, 26], [92, 74], [50, 98], [8, 74], [8, 26]], c) + poly([[50, 22], [78, 68], [22, 68]], o.c || c) + K('M50 2L50 22M92 26L50 22L8 26M92 26L78 68L92 74M8 26L22 68L8 74M78 68L50 98L22 68', 2) + num(n, 62, 24);
Object.assign(G, {
  'D4': poly([[50, 4], [96, 88], [4, 88]], '#3f8a5a') + K('M50 4L62 88', 2) + num(4, 74, 36), 'D6': poly([[50, 2], [92, 24], [92, 76], [50, 98], [8, 76], [8, 24]], '#b5482e') + F('M50 46L92 24L92 76L50 98Z', '#000', .2) + K('M8 24L50 46L92 24M50 46L50 98', 2.4) + M(D(26, 50, 5, OS, 6) + D(26, 70, 5, OS, 6)) + D(50, 24, 8, OS, 4.6),
  'D8': poly([[50, 2], [94, 50], [50, 98], [6, 50]], '#3f74b5') + K('M6 62L94 62M50 2L6 62M50 2L94 62', 2) + num(8, 54, 34), 'D10': poly([[50, 2], [94, 42], [94, 58], [50, 98], [6, 58], [6, 42]], '#8a4fb0') + K('M50 2L26 56L50 72L74 56ZM26 56L6 52M74 56L94 52M50 72L50 98', 2) + num(10, 56, 26),
  'D12': A('M50 2L80 11L98 36L98 64L80 89L50 98L20 89L2 64L2 36L20 11Z', '#c08428') + K('M50 22L76 41L66 72L34 72L24 41ZM50 22L50 2M76 41L98 36M66 72L80 89M34 72L20 89M24 41L2 36', 2) + num(12, 59, 26),
  'D20': deR(20, '#a3261f', { c: '#c8372c' }), 'D100': T(deR('00', '#33414e', { c: '#4b5f70' }), 0, .74, -14, -10) + T(deR(0, '#a3261f', { c: '#c8372c' }), 0, .6, 22, 20)
});

/* ----- Classes : écussons ----- */
Object.assign(G, {
  'Guerrier': ecu('#8c2f24', G['épées'], .6), 'Paladin': ecu('#e8dfc6', T(EP, 180, .95), .62) + '', 'Mage': ecu('#2f4f8f', livre('#6b3a8a') , .5), 'Ensorceleur': ecu('#6a2f7d', flamme('#b03fd0', '#e57ae8', '#ffe1ff'), .6),
  'Roublard': ecu('#34343c', T(G['Dague'], -ANG + 180), .66), 'Rôdeur': ecu('#466b35', G['Arc long'], .6), 'Clerc': ecu('#b8923a', G['symbole'], .6, -4), 'Druide': ecu('#3a5a2a', feuille('#8fc15a'), .6),
  'Barbare': ecu('#a3522a', G['Hache à 2 mains'], .6), 'Barde': ecu('#a83a66', G['luth'], .6), 'Moine': ecu('#c9772c', G['Arts martiaux'], .55), 'Occultiste': ecu('#3a2a4d', G['œil'], .6, -4),
  'Artificier': ecu('#4f6b74', G['engrenage'], .56, -4), 'Sanguin': ecu('#e0d3bd', goutte('#b01c1c'), .58)
});

/* ----- Monstres et avatars ----- */
/** Mélange deux couleurs #rrggbb (t : part de la seconde). */
const mix = (a, b, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.substr(i, 2), 16) * (1 - t) + parseInt(b.substr(i, 2), 16) * t).toString(16).padStart(2, '0')).join('');
/** Tête de dragon de face : grandes cornes, arcades froncées, long museau, écailles en tuiles dessinées une à une. */
function dragon(c, k, y = '#ffd23f') {
  const id = c.slice(1), fonce = mix(c, '#000000', .45), clair = mix(c, '#fff1d6', .35), corne = '#4a3a30';
  const TETE = 'M50 9C67 9 78 20 77 34C76 44 70 49 67 57L63 82Q59 95 50 95Q41 95 37 82L33 57C30 49 24 44 23 34C22 20 33 9 50 9Z';
  // tuiles : un arc sombre en bas de chaque écaille, un reflet en haut ; rangs décalés
  const tuile = (x, yy) => `<path d="M${x - 3} ${yy}Q${x} ${yy + 3.6} ${x + 3} ${yy}" fill="none" stroke="${fonce}" stroke-width=".7"/><path d="M${x - 1.7} ${yy + .5}Q${x} ${yy + 1.9} ${x + 1.7} ${yy + .5}" fill="none" stroke="${clair}" stroke-width=".55" opacity=".55"/>`;
  const defs = `<defs><pattern id="sc${id}" patternUnits="userSpaceOnUse" width="6" height="4.6">${tuile(3, 0) + tuile(0, 2.3) + tuile(6, 2.3) + tuile(3, 4.6)}</pattern>`
    + `<clipPath id="cl${id}"><path d="${TETE}"/></clipPath><radialGradient id="lu${id}"><stop offset="0" stop-color="${y}"/><stop offset="1" stop-color="${y}" stop-opacity="0"/></radialGradient></defs>`;
  const aile = 'M32 62Q8 62 -6 20L4 28L2 6L14 22L16 2Q28 26 38 46Z';
  return defs
    + M(A(aile, fonce, 'cuir') + K('M36 50L4 28M36 50L14 22M37 48L16 2', 1.2, mix(c, '#000000', .7)))                         // ailes repliées derrière
    + M(A('M37 22Q24 18 18 4Q14 -4 4 -6Q12 0 13 10Q14 26 30 33Z', corne, 'os') + K('M14 6L18 4M15 13L20 10M19 20L24 17M24 26L28 23', 1.1, '#2a1f18'))   // grandes cornes, annelées
    + M(A('M30 44L8 40L19 49L6 56L22 58L12 67L31 64Z', k, 'cuir'))                                                         // collerette de piques
    + A(TETE, c, 'peau')
    + `<g clip-path="url(#cl${id})"><path d="${TETE}" fill="url(#sc${id})" opacity=".85"/>`
    + F('M50 9C67 9 78 20 77 34C76 44 70 49 67 57L63 82Q59 95 50 95Z', '#000', .18) + '</g>'                                // ombre sur la moitié droite
    + A('M50 11L54 28L52.5 58Q50 62 47.5 58L46 28Z', k, 'cuir')                                                            // crête du front
    + `<g clip-path="url(#cl${id})">` + F('M30 88Q50 99 70 88L70 100L30 100Z', clair, .9) + K('M38 92.5Q50 97 62 92.5', .7, fonce) + '</g>'   // plaques claires sous la gueule
    + M(K('M44 63Q47 72 46 80', 1, fonce))                                                                                  // arêtes du museau
    + M(A('M24 33Q35 28 47 39L45 44Q36 37 27 40Z', fonce, 'peau'))                                                         // arcades froncées
    + M(D(37.5, 45.5, 10, `url(#lu${id})`, 7) + D(37.5, 45.5, 5.6, INK, 3.4) + D(37.5, 45.5, 4.7, y, 2.7) + D(38.2, 45.5, 1, INK, 2.7) + D(36.2, 44.5, .9, '#fff'))   // yeux qui luisent, pupille fendue
    + M(A('M41.5 80Q44 76.5 47 79.5Q45.5 82.5 41.5 80Z', fonce, 'peau') + F('M42.5 80Q44.5 78 46 79.6Q45 81.3 42.5 80Z', INK))   // naseaux
    + K('M36 86Q50 93 64 86', 1.8)                                                                                          // gueule
    + M(F('M39 87.2L41.2 97L44 89.3Z', '#f3e6c8') + K('M39 87.2L41.2 97L44 89.3', .7) + F('M45.5 90.3L46.6 94L48 90.8Z', '#f3e6c8'))   // crocs
    + M(K('M30 56Q33 63 35 72M27 49Q31 53 33 59', 1.1, fonce));
}
const spectre = (c) => A('M50 2C78 2 86 30 84 56Q84 80 94 96Q78 90 70 98Q60 86 50 98Q40 86 30 98Q22 90 6 96Q16 80 16 56C14 30 22 2 50 2Z', c);
Object.assign(G, {
  'Gobelin': tete({ nez: 'crochu', peau: '#7da045', oreilles: 'gobelin', machoire: 'fin', habit: '#5b3a20', fache: 1, yeux: '#ffd23f', fente: 1, lueur: 0, bouche: A('M36 60Q50 68 64 60Q60 70 50 70Q40 70 36 60Z', '#3a1410') + F('M40 62L42 67L45 63ZM55 63L58 67L60 62Z', '#fff') }),
  'Squelette': A('M10 104Q14 88 40 86L60 86Q86 88 90 104Z', '#6b5a44') + T(crane({ oeil: '#e8452c' }), 0, .9, 0, -4),
  'Zombi': tete({ peau: '#93a583', cheveux: '#3c3a2e', coupe: 'meche', habit: '#5c5240', yeux: '#e8e6c8', lueur: 1, marque: F('M30 50Q38 50 40 60Q36 68 32 60Z', '#7c2a24') + K('M56 24L64 32M58 32L64 25', 2), bouche: A('M41 60Q50 57 59 61Q58 70 50 69Q42 70 41 60Z', '#2b0f0c') + F('M44 61L46 65L48 61ZM53 61L55 65L57 61Z', OS) }),
  'Araignée géante': M(L('M38 50Q20 22 2 34M36 54Q16 44 0 58M38 60Q18 66 6 86M42 64Q30 80 24 98', 4.4, '#4a3040')) + C(50, 68, 25, '#4a3040', 28) + F('M50 50L57 62L52 70L58 82L50 92L42 82L48 70L43 62Z', '#d0402c') + C(50, 36, 17, '#5d3d50') + M(D(43, 32, 4, '#ff5a3c') + D(43, 32, 1.4, '#fff') + D(36, 37, 2.4, '#ff5a3c') + D(46, 24, 2, '#ff5a3c') + A('M44 48L40 62L49 52Z', OS)),
  'Loup': bete({ poil: '#7d8189', clair: '#d9d6cd' }), 'Ogre': tete({ nez: 'gros', traits: ['rides'], peau: '#c08a5c', machoire: 'large', oreilles: 'petit', cheveux: '#2d1d12', habit: '#6b4a2c', fache: 1, yeux: '#d8b02c', bouche: DEFENSES, devant: A('M44 24L50 6L56 24Z', '#2d1d12') + L('M46 18L54 18', 2, ROUGE) }),
  'Troll': tete({ peau: '#4f7a62', machoire: 'large', oreilles: 'gobelin', cheveux: '#b5532a', coupe: 'crete', habit: '#4a3a2a', fache: 1, yeux: '#ff9a2c', lueur: 1, bouche: A('M50 44Q62 56 54 70Q46 72 46 60Z', '#5f8c72') + DEFENSES }),
  'Géant des Collines': tete({ peau: '#c99a74', machoire: 'large', cheveux: '#6b4a2c', barbe: '#6b4a2c', coupe: 'court', habit: '#8a7a5c', fache: 1, col: '#a89878' }),
  'Basilic': reptile({ peau: '#6f7f3c', crete: '#a8a04a', yeux: '#9dff5a', sansCornes: 1, derriere: M(A('M30 30L6 18L22 42L2 46L24 58L10 72L34 70Z', '#8a5a2c')) + A('M36 18L40 -2L50 10L60 -2L64 18Z', '#8a5a2c') }),
  'Vampire': tete({ peau: '#e6dfd6', machoire: 'fin', oreilles: 'petit', cheveux: '#1a1418', coupe: 'raie', habit: '#1f1a20', fache: 1, yeux: '#e02424', lueur: 1, bouche: CROCS, derriere: A('M2 104L8 44Q30 60 50 60Q70 60 92 44L98 104Z', '#8c1620') }),
  'Liche': A('M4 104Q10 78 50 78Q90 78 96 104Z', '#2c2440') + T(crane({ os: '#cfd6b0', oeil: '#54e08a' }), 0, .74, 0, 6) + CAPUCHE('#3a2f58') + T(G['couronne'], 0, .42, 0, -36),
  'Dragon Rouge': dragon('#b3261e', '#e0632c'), 'Dragon Bleu': dragon('#2f62a8', '#6fb3e0', '#f4ffff'),
  'Aboleth': M(L('M34 70Q10 70 8 96M42 76Q28 84 30 100', 7, '#3f7a74')) + A('M50 4C82 6 98 36 88 60C80 80 64 86 50 86C36 86 20 80 12 60C2 36 18 6 50 4Z', '#4c8f88') + [[18], [36], [54]].map(([y]) => D(50, y, 9, INK, 6.4) + D(50, y, 7.4, '#ff6a4c', 5) + D(50, y, 5, INK, 1.6)).join('') + A('M22 68Q50 60 78 68Q68 82 50 82Q32 82 22 68Z', '#2b1420') + F('M30 68L33 75L37 67ZM44 66L47 73L51 66ZM59 66L62 73L66 67Z', OS),
  'Kobold': reptile({ peau: '#b5603a', crete: '#d98a52', cornes: '#e0cfa8', yeux: '#ffe14a', derriere: A('M14 104Q18 80 36 78L64 78Q82 80 86 104Z', '#5b4a2c') }),
  'Mimique': A('M8 42Q8 10 30 8L70 8Q92 10 92 42Z', BOIS) + F('M12 42L88 42L86 64L14 64Z', '#4a0f14') + A('M6 62L94 62L90 96L10 96Z', BOIS) + M(L('M22 12L18 40M20 64L22 94', 5, OR)) + F('M14 42L20 54L26 42L33 55L40 42L46 54L50 42L54 54L60 42L67 55L74 42L80 54L86 42Z', OS) + F('M14 63L20 54L27 63L34 55L41 63L50 55L59 63L66 55L73 63L80 54L86 63Z', OS) + A('M42 56Q58 52 60 66L64 88Q54 98 46 88Z', '#c9455a') + M(C(36, 25, 8, '#ffd23f') + D(36, 25, 2.4, INK, 6)),
  'Cube gélatineux': poly([[50, 2], [94, 22], [94, 76], [50, 98], [6, 76], [6, 22]], '#7ac58a') + F('M50 44L94 22L94 76L50 98Z', '#1f5a3a', .35) + F('M6 22L50 2L94 22L50 44Z', '#fff', .28) + K('M6 22L50 44L94 22M50 44L50 98', 2.4) + `<g opacity=".8">${T(crane(), 14, .34, -20, 12)}${T(EP, 30, .42, 22, 12)}</g>`,
  'Spectre': spectre('#a9c8d8') + M(D(38, 38, 8, '#16242e', 11) + D(38, 39, 3.4, '#7ef0ff')) + D(50, 64, 7, '#16242e', 10),
  'Minotaure': M(A('M34 26Q-2 34 -6 -4Q14 12 42 10Z', OS) + A('M28 34L2 36Q8 54 30 50Z', '#7a4a2c')) + A('M50 8C72 8 78 26 74 46L68 70C66 90 58 98 50 98C42 98 34 90 32 70L26 46C22 26 28 8 50 8Z', '#7a4a2c') + A('M36 8Q50 -4 64 8L58 30L50 22L42 30Z', '#33201a')
    + A('M50 62C66 62 72 74 70 84C68 96 58 99 50 99C42 99 32 96 30 84C28 74 34 62 50 62Z', '#c69a74') + M(D(37, 44, 6.6, INK, 4.4) + D(37, 44, 5, '#ff5a2c', 3) + D(38, 44, 1.5, INK) + K('M26 34L45 43', 3.4) + D(41, 77, 3.6, INK, 4.6)) + K('M38 92Q50 88 62 92', 2) + `<g class="v">${K('M43 80Q42 93 50 93Q58 93 57 80', 5.6)}${K('M43 80Q42 93 50 93Q58 93 57 80', 2.6, OR)}</g>`,
  'Élémentaire de feu': flamme() + M(F('M30 56L46 62L38 70Z', '#5a0f06') + D(39, 64, 2.4, '#fff')) + F('M36 76L64 76L58 86L50 80L42 86Z', '#5a0f06'),
  'Golem de pierre': A('M4 104L10 78L34 72L66 72L90 78L96 104Z', '#7f7b73') + A('M26 12L72 8L82 40L76 74L50 82L24 74L18 40Z', '#9b968c') + A('M20 34L80 32L78 42L22 44Z', '#7f7b73') + M(D(37, 50, 7, INK, 5) + D(37, 50, 4.6, '#54d6ff', 3)) + K('M38 68L62 68M44 64L44 72M56 64L56 72M62 12L56 24L64 30M26 60L34 64', 2) + F('M22 70Q30 64 36 76L30 78Z', '#6f9a3c'),
  'Harpie': tete({ peau: '#d8b090', machoire: 'fin', oreilles: 'elfe', cheveux: '#7a3a5a', long: 1, coupe: 'raie', habit: '#8a5a6a', fache: 1, yeux: '#ffd23f', lueur: 1, bouche: CROCS, derriere: AILES('#9a5a4a') }),
  'Loup-garou': bete({ poil: '#4a3a34', clair: '#8a7466', yeux: '#ff5a2c', devant: M(F('M36 78L39 91L43 80Z', '#fff') + K('M36 78L39 91L43 80', 1)) + K('M20 30L34 22M22 36L36 29', 2.6, '#a33') }),
  'Hydre': T(reptile({ peau: '#3f7a5a', crete: '#7fb06a' }), -16, .62, -25, 8) + T(reptile({ peau: '#3f7a5a', crete: '#7fb06a' }), 16, .62, 25, 8) + T(reptile({ peau: '#4a8f68', crete: '#9cc67a' }), 0, .74, 0, -6),
  'Démon': tete({ peau: '#8c1f1c', machoire: 'large', oreilles: 'elfe', habit: '#2a1414', fache: 1, yeux: '#ffb52c', lueur: 1, bouche: A('M35 60Q50 66 65 60Q62 72 50 72Q38 72 35 60Z', '#2a0808') + F('M38 62L41 69L44 63ZM47 64L50 70L53 64ZM56 63L59 69L62 62Z', '#fff'), derriere: M(A('M30 82Q0 70 -2 16L12 30L18 10Q30 36 36 60Z', '#4a1210')), devant: CORNES('#2a1a16') }),
  'mage': tete({ peau: '#e0b48c', cheveux: '#e6e6e4', barbe: '#e6e6e4', habit: '#34508f', yeux: '#3f8fc9', devant: CHAPEAU('#34508f') }),
  'ange': tete({ peau: '#f0cfa4', cheveux: '#e0b04a', coupe: 'boucles', habit: '#f2ecdc', yeux: '#3f8fc9', derriere: AILES('#fbf7ec'), devant: AUREOLE }),
  'diable': tete({ peau: '#c0392b', machoire: 'fin', oreilles: 'elfe', cheveux: '#1e1012', coupe: 'raie', habit: '#2a1414', fache: 1, yeux: '#ffd23f', fente: 1, bouche: A('M44 69L56 69L50 84Z', '#1e1012'), devant: CORNES('#3a2622') }),
  'lion': bete({ poil: '#d9a24a', clair: '#f3e0b5', oreilles: 'rond', derriere: etoile(16, 54, 43, '#8f4d1e') }),
  'ours': bete({ poil: '#6e4526', clair: '#b98a5c', yeux: '#4a2a12', oreilles: 'rond' }),
  'aigle': oiseau({ plume: '#f1eadb', corps: '#5d3d22', bec: '#f0b02c' }), 'corbeau': oiseau({ plume: '#2b2d38', bec: '#55524e', yeux: '#e8452c' }), 'chat': bete({ poil: '#3a3640', clair: '#6d6672', yeux: '#8fe05a' }),
  'bandit': tete({ peau: '#c99468', cheveux: '#2d1d12', habit: '#3a3a42', fache: 1, yeux: '#3a2a1a', bouche: A('M28 54Q50 46 72 54Q68 74 50 80Q32 74 28 54Z', '#7c2a24'), devant: CAPUCHE('#3f3f4a') }),
  'chevalier': A('M6 104Q8 82 34 78L66 78Q92 82 94 104Z', '#8d97a1') + A('M24 42C22 2 78 2 76 42L72 74L50 88L28 74Z', FER) + A('M22 38L78 38L74 52L54 54L50 72L46 54L26 52Z', '#8d97a1') + M(F('M30 43L46 45L45 49L31 48Z', INK)) + K('M40 62L42 72M36 60L37 68M60 62L58 72M64 60L63 68', 2) + A('M46 14Q44 -10 70 -6Q88 0 88 20Q72 8 54 14Z', ROUGE)
});

/* ----- Objets de la boutique et de l'interface ----- */
Object.assign(G, {
  'bourse': A('M36 26Q8 46 12 74Q16 96 50 96Q84 96 88 74Q92 46 64 26Z', '#a3703c', 'tissu') + A('M30 8Q40 14 50 8Q60 14 70 8L62 28L38 28Z', '#a3703c', 'tissu') + L('M34 28L66 28', 4, ROUGE) + piece(50, 62, 17),
  'pièce': piece(50, 50, 46) + T(G['couronne'], 0, .42), 'pièces': piece(34, 68, 26) + piece(68, 72, 24, FER) + piece(52, 32, 27),
  'parchemin': parchemin(), 'carte': A('M4 16L34 6L66 18L96 8L96 84L66 94L34 82L4 92Z', PAP) + F('M34 6L66 18L66 94L34 82Z', '#000', .1) + K('M34 8L34 82M66 18L66 93', 1.6, '#8a6a3a') + K('M14 74Q28 58 42 64Q60 70 66 50', 3, '#7a4a22') + `<g stroke-dasharray="6 5">${K('M14 74Q28 58 42 64Q60 70 66 50', 3, '#b3261e')}</g>` + K('M66 30L82 46M82 30L66 46', 6, '#b3261e') + A('M14 44L22 28L30 44Z', '#7d8a5a'),
  'corbeille': A('M20 28L80 28L74 96L26 96Z', '#8a5a30') + K('M36 34L38 92M50 34L50 92M64 34L62 92M24 52L76 52M25 72L75 72', 2) + A('M12 16L88 16L88 28L12 28Z', '#a8743f') + L('M40 14Q50 2 60 14', 4, FER),
  'boutique': A('M14 44L86 44L86 96L14 96Z', '#c79a5f') + A('M56 58L76 58L76 96L56 96Z', BOIS) + A('M22 58L46 58L46 78L22 78Z', '#f5d77a') + [0, 1, 2, 3, 4].map((i) => A(`M${6 + i * 17.6} 12L${23.6 + i * 17.6} 12L${23.6 + i * 17.6} 42Q${14.8 + i * 17.6} 54 ${6 + i * 17.6} 42Z`, i % 2 ? OS : ROUGE)).join(''),
  'plume': parchemin(K('M32 34L56 34M32 46L50 46M32 58L46 58', 2.6, '#6b4a24')) + A('M40 78Q50 30 98 2Q96 46 54 70Z', '#f4f0e4') + K('M36 88Q56 44 92 10', 2.4, '#6b4a24'),
  'maison': A('M18 46L82 46L82 96L18 96Z', '#cdb084') + A('M42 62L60 62L60 96L42 96Z', BOIS) + A('M66 56L76 56L76 70L66 70Z', '#f5d77a') + A('M66 8L78 8L78 34L66 34Z', '#8a8378') + A('M50 6L98 50L88 56L50 24L12 56L2 50Z', '#a3402c'),
  'micro': L('M22 44Q22 76 50 76Q78 76 78 44M50 76L50 92M30 94L70 94', 4.6, OR) + A('M34 24Q34 4 50 4Q66 4 66 24L66 46Q66 64 50 64Q34 64 34 46Z', FER) + K('M36 24L64 24M36 34L64 34M36 44L64 44', 2),
  'muet': A('M6 36L26 36L54 12L54 88L26 64L6 64Z', '#b58b3e') + barre('M66 36L94 64M94 36L66 64'), 'son': A('M6 36L26 36L54 12L54 88L26 64L6 64Z', '#b58b3e') + L('M66 34Q78 50 66 66M78 20Q100 50 78 80', 5, OS),
  'livre': livre('#7a2f24'), 'grimoire': livre('#4a2f7a', T(G['œil'], 0, .42, 0, -7)), 'porte': A('M14 98L14 34Q16 2 50 2Q84 2 86 34L86 98Z', '#8d877c') + A('M24 98L24 38Q26 12 50 12Q74 12 76 38L76 98Z', BOIS) + K('M41 14L41 98M59 14L59 98', 2) + L('M26 40L60 40M26 76L60 76', 4, '#6d757c') + C(66, 60, 4.6, OR),
  'arbre': sapin('#4f7f3f'), 'roche': A('M4 84L14 46L36 20L62 14L86 40L97 80L72 94L24 94Z', '#938c80') + F('M36 20L62 14L56 46L30 52Z', '#fff', .18) + K('M30 52L56 46L86 40M56 46L64 92M30 52L14 80', 2.2),
  'donjon': A('M10 98L10 26L8 26L8 6L24 6L24 14L34 14L34 6L48 6L48 14L54 14L54 6L66 6L66 14L76 14L76 6L92 6L92 26L90 26L90 98Z', '#8d877c') + A('M34 98L34 64Q36 46 50 46Q64 46 66 64L66 98Z', '#2a1a10') + K('M43 52L43 98M50 48L50 98M57 52L57 98M36 72L64 72M36 84L64 84', 2.4, FER) + K('M14 36L28 36M72 40L88 40M16 60L28 60M74 66L88 66M36 28L52 28', 2),
  'chope': `<g class="v">${K('M70 40Q96 38 92 62Q88 80 70 78', 13)}${K('M70 40Q96 38 92 62Q88 80 70 78', 7, BOIS)}</g>` + A('M16 28L74 28L72 96L18 96Z', '#b5793c') + K('M30 32L31 94M45 32L45 94M60 32L59 94', 2) + L('M18 44L72 44M19 82L71 82', 4, FER) + A('M10 26Q8 10 24 12Q30 0 44 6Q60 -2 66 12Q82 12 80 28Q74 36 66 30Q62 44 54 32Q34 36 28 30Q14 38 10 26Z', '#f9f1dc'),
  'blé': [-24, 0, 24].map((a) => T(L('M50 98L50 30', 2.6, '#b08a2e') + [14, 26, 38, 50].map((y) => M(T(C(50, 50, 5, '#e6bd4c', 9), -28, .95, -8, y - 48))).join('') + C(50, 4, 5, '#e6bd4c', 9), a, .92, a * .3)).join(''),
  'pioche': T(manche(10, 100) + A('M2 36Q20 4 50 4Q80 4 98 36Q76 20 50 22Q24 20 2 36Z', '#98a2ab'), 35), 'colombe': A('M4 60Q20 62 30 52Q20 24 40 4Q50 30 64 38Q72 24 86 28L98 34L88 40Q86 68 56 74Q34 80 4 60Z', '#f6f1e4') + D(84, 34, 2.2, INK) + K('M36 50Q50 56 62 46', 2) + A('M60 74L52 96L70 88Z', VERT),
  'bottes': A('M30 4L66 4L64 54Q90 62 94 80L94 92L28 92Q34 50 30 4Z', CUIR) + A('M26 88L96 88L96 97L26 97Z', '#3a2416') + A('M26 2L70 2L70 18L26 18Z', '#a3703c') + K('M42 36L60 34M42 48L60 46', 2.4, OS),
  'outils': T(L('M50 40L50 96', 7, BOIS) + A('M22 12L74 8L80 26L62 34L22 34Z', '#98a2ab'), 40) + T(L('M50 34L50 96', 6, '#98a2ab') + A('M34 0L42 18L58 18L66 0Q78 22 56 38L44 38Q22 22 34 0Z', '#98a2ab'), -40),
  'balance': L('M50 10L50 90M14 24L86 24', 4.4, OR) + M(K('M16 24L4 60M16 24L30 60', 1.8, '#e8d9a8') + A('M0 58L34 58Q30 76 17 76Q4 76 0 58Z', OR)) + A('M28 88L72 88L78 98L22 98Z', OR) + C(50, 12, 6, OR),
  'portrait': A('M8 4L92 4L92 96L8 96Z', OR) + A('M18 14L82 14L82 86L18 86Z', '#4f7076') + A('M24 86Q26 66 50 66Q74 66 76 86Z', '#8c2f24') + C(50, 46, 16, '#dba878', 19) + F('M34 44Q32 24 50 24Q68 24 66 44Q58 34 34 44Z', '#5c3a1e'),
  'cadenas': `<g class="v">${K('M28 48L28 30Q30 8 50 8Q70 8 72 30L72 48', 14)}${K('M28 48L28 30Q30 8 50 8Q70 8 72 30L72 48', 8, FER)}</g>` + A('M14 46L86 46L86 94Q50 102 14 94Z', OR) + D(50, 66, 8, INK) + F('M46 68L54 68L57 86L43 86Z', INK),
  'sablier': A('M22 12L78 12Q78 36 56 50Q78 64 78 88L22 88Q22 64 44 50Q22 36 22 12Z', '#cfe3e4') + F('M30 30L70 30Q64 42 50 49Q36 42 30 30ZM28 86Q30 72 50 64Q70 72 72 86Z', '#e2b23c') + A('M12 2L88 2L88 14L12 14Z', BOIS) + A('M12 86L88 86L88 98L12 98Z', BOIS),
  'nuage': A('M22 80Q2 80 4 60Q6 46 22 46Q22 20 46 18Q66 16 72 36Q96 34 97 58Q96 80 76 80Z', '#cfdde4'), 'danger': A('M50 4L98 92L2 92Z', '#f0b429') + A('M44 32L56 32L53 66L47 66Z', INK) + D(50, 78, 5.4, INK),
  'coche': bouclier('#3f7a3a', L('M30 48L46 64L72 32', 8, OS)), 'croix': bouclier('#8c1f1c', L('M34 32L66 66M66 32L34 66', 8, OS)),
  'cible': C(50, 50, 47, ROUGE) + C(50, 50, 34, OS) + C(50, 50, 21, ROUGE) + D(50, 50, 8, OS) + T(L('M50 50L50 -2', 3.4, BOIS) + A('M42 -10L50 0L58 -10L58 8L50 16L42 8Z', OR), 45),
  'épingle': L('M50 60L50 98', 4, FER) + C(50, 36, 32, ROUGE) + D(40, 26, 7, '#ffffff99'),
  'potion rouge': flacon('#c8281f'), 'potion majeure': flacon('#e0322a', { devant: etoile(4, 18, 6, '#fff0b8', 78, 24) }), 'potion suprême': flacon('#ef4a6a', { devant: T(G['couronne'], 0, .34, 0, 16) }), 'potion verte': flacon('#4f9f3c'), 'potion bleue': flacon('#3f8fd0'), 'potion dorée': flacon('#e8a928'), 'potion violette': flacon('#8a4fd0'),
  'poison': flacon('#6a9a2a', { devant: T(crane(), 0, .36, 0, 18) }),
  'lit': A('M4 30L14 30L14 60L96 60L96 94L88 94L88 84L12 84L12 94L4 94Z', BOIS) + A('M14 44Q30 34 40 46L40 62L14 62Z', OS) + A('M36 50Q70 40 94 54L94 72L36 72Z', '#8c2f24'),
  'repas': C(50, 66, 47, '#d8d0bc', 24) + C(50, 62, 34, '#f1ead8', 15) + A('M22 56Q22 26 52 24Q80 26 78 54Q68 68 46 66Q26 66 22 56Z', '#b5652c') + L('M74 36L90 20', 6, OS) + C(92, 16, 6, OS) + K('M34 46Q44 36 58 38', 3, '#f0b070'),
  'vin': A('M40 2L60 2L60 30Q76 40 76 56L76 96L24 96L24 56Q24 40 40 30Z', '#3f5a3a') + A('M24 58L76 58L76 82L24 82Z', PAP) + T(G['couronne'], 0, .22, 0, 20) + A('M38 0L62 0L62 14L38 14Z', '#7a1f2c'),
  'bain': A('M4 44L96 44Q94 88 72 92L28 92Q6 88 4 44Z', BOIS) + K('M22 48L28 90M40 48L42 92M60 48L58 92M78 48L72 90', 2) + L('M8 66L92 66', 4, FER) + A('M8 44Q12 32 26 36Q36 26 48 34Q60 26 70 36Q86 30 92 44Z', '#bfe3ee') + K('M32 22Q26 14 32 4M52 20Q46 12 52 2M72 22Q66 14 72 4', 3.4, '#dfe9ea'),
  'corde': [40, 30, 20].map((r) => `<g class="v">${K(`M${50 - r} 54A${r} ${r * .9} 0 1 1 ${50 + r} 54A${r} ${r * .9} 0 1 1 ${50 - r} 54`, 11)}${K(`M${50 - r} 54A${r} ${r * .9} 0 1 1 ${50 + r} 54A${r} ${r * .9} 0 1 1 ${50 - r} 54`, 6.6, '#c79a5f')}</g>`).join('') + L('M78 22Q92 12 96 2', 5.6, '#c79a5f'),
  'torche': T(A('M42 42L58 42L54 100L46 100Z', BOIS) + A('M36 34L64 34L60 54L40 54Z', '#4a3a2a') + T(flamme(), 0, .54, 0, -36), 18), 'lanterne': L('M30 20Q50 -6 70 20', 3.6, FER) + A('M24 20L76 20L70 32L30 32Z', '#6d5a3a') + A('M28 32L72 32L72 84L28 84Z', '#ffd873') + T(flamme(), 0, .36, 0, 12) + M(L('M28 32L28 84', 3.4, '#6d5a3a')) + A('M20 82L80 82L80 96L20 96Z', '#6d5a3a'),
  'pain': A('M6 60Q6 28 50 26Q94 28 94 60Q94 84 50 84Q6 84 6 60Z', '#c98a45', 'peau') + K('M28 34L36 52M46 30L54 50M64 32L72 50', 4.6, '#f0cf98'), 'sac': A('M16 40Q14 12 50 10Q86 12 84 40L88 94L12 94Z', '#96602f', 'cuir') + A('M14 34Q50 26 86 34L82 60Q50 70 18 60Z', '#7d4a27') + M(L('M32 34L32 70', 4.6, '#c79a5f')) + A('M30 70L70 70L72 90L28 90Z', '#a8743f', 'cuir') + `<g class="v">${K('M38 10Q40 -2 50 -2Q60 -2 62 10', 4.4)}</g>`,
  'sac sans fond': A('M36 26Q8 46 12 74Q16 96 50 96Q84 96 88 74Q92 46 64 26Z', '#5a3f8a') + A('M26 12Q50 0 74 12L64 30L36 30Z', '#5a3f8a') + D(50, 14, 20, '#150a28', 6) + L('M34 30L66 30', 4, OR) + etoile(4, 16, 5, '#ffe58a', 50, 64) + etoile(4, 8, 3, '#ffe58a', 72, 52) + etoile(4, 8, 3, '#ffe58a', 30, 78),
  'pied-de-biche': T(L('M50 92L50 22Q50 6 66 8L74 16', 7, '#98a2ab') + A('M42 88L58 88L62 100L38 100Z', '#98a2ab'), 30), 'clé': T(`<g class="v">${K('M50 4A18 18 0 1 1 49.9 4', 14)}${K('M50 4A18 18 0 1 1 49.9 4', 8, OR)}</g>` + L('M50 44L50 94', 6, OR) + L('M50 76L66 76M50 90L70 90', 5, OR), 35),
  'tente': A('M50 8L98 92L2 92Z', '#b08a52', 'tissu') + F('M50 8L98 92L62 92Z', '#000', .18) + A('M50 30L68 92L34 92Z', '#3a2416') + L('M50 2L50 14', 3, BOIS), 'cheval': A('M34 98Q42 70 34 60L14 68Q4 62 10 52L36 22L38 4L50 16Q80 24 86 60L90 98Z', '#8a5a34', 'poil') + A('M44 12Q84 10 96 64L96 90Q80 78 76 56Q68 30 44 12Z', '#3a2416', 'poil') + D(38, 34, 3.4, INK) + D(14, 59, 2, INK) + K('M14 66L24 60', 2) + K('M28 60Q34 44 46 46M24 40Q34 46 46 46Q58 50 60 66', 3, '#b3261e'),
  'cristal': poly([[50, 0], [76, 30], [66, 92], [34, 92], [24, 30]], '#58c3e8') + F('M50 0L50 92L34 92L24 30Z', '#fff', .28) + K('M24 30L42 36L58 36L76 30M42 36L40 92M58 36L60 92', 1.8) + T(poly([[50, 10], [70, 34], [62, 92], [38, 92], [30, 34]], '#7a5ce0'), -28, .55, -30, 20) + T(poly([[50, 10], [70, 34], [62, 92], [38, 92], [30, 34]], '#7a5ce0'), 28, .55, 30, 20),
  'anneau': `<g class="v">${'<circle cx="50" cy="64" r="28" fill="none" stroke="#1c1109" stroke-width="14"/><circle cx="50" cy="64" r="28" fill="none" stroke="#e2b23c" stroke-width="9"/>'}</g>` + poly([[34, 14], [66, 14], [76, 26], [50, 46], [24, 26]], '#4fc0e0') + K('M24 26L76 26M42 26L50 44L58 26', 1.6),
  'armure de cuir': buste('#96602f', K('M50 22L50 94M42 36L58 42M58 36L42 42M42 52L58 58M58 52L42 58M42 68L58 74M58 68L42 74', 2.4, '#e6cf9a')), 'cuir clouté': buste('#6b4426', [30, 45, 60, 75].map((y) => M(C(30, y, 3, FER) + C(43, y + 4, 3, FER))).join('')),
  'cotte de mailles': buste('#98a2ab', [34, 44, 54, 64, 74, 84].map((y, i) => K(Array.from({ length: 8 }, (_, j) => `M${23 + j * 7 + (i % 2) * 3} ${y}a3.4 3.4 0 0 0 6.4 0`).join(''), 1.6, '#3d464e')).join('')),
  'plastron': A('M28 8Q50 24 72 8L88 22L80 48L82 82L50 98L18 82L20 48L12 22Z', FER) + K('M50 22L50 94M24 54Q38 62 50 54Q62 62 76 54M30 76L50 84L70 76', 2.2), 'armure complète': G['chevalier'], 'bouclier': bouclier('#8c2f24', K('M50 14L50 86M20 40L80 40', 6, OR) + C(50, 40, 10, OR)),
  'flèches': [-18, 0, 18].map((a) => T(L('M50 14L50 88', 3, '#c79a5a') + A('M50 -4L59 16L41 16Z', FER) + A('M40 78L50 70L60 78L60 98L50 90L40 98Z', ROUGE), a + 35, .95)).join(''),
  'coffre': A('M8 44Q8 12 30 12L70 12Q92 12 92 44Z', BOIS) + A('M6 44L94 44L92 92L8 92Z', BOIS) + M(L('M22 16L18 44M18 44L20 90', 5, OR)) + L('M8 44L92 44', 4, OR) + A('M40 38L60 38L60 60L50 66L40 60Z', OR) + D(50, 49, 3.4, INK),
  'feu de camp': T(L('M50 10L50 90', 10, BOIS), 68, .95, 0, 34) + T(L('M50 10L50 90', 10, BOIS), -68, .95, 0, 34) + T(flamme(), 0, .8, 0, -10),
  'niveau': bouclier('#b8923a', A('M50 16L80 46L64 46L64 72L36 72L36 46L20 46Z', '#fff0b8')), 'chaînes': [[22, 24], [50, 50], [78, 76]].map(([x, y]) => `<g class="v" transform="rotate(45 ${x} ${y})">${[[11, INK], [6, FER]].map(([w, c]) => `<rect x="${x - 20}" y="${y - 11}" width="40" height="22" rx="11" fill="none" stroke="${c}" stroke-width="${w}"/>`).join('')}</g>`).join(''),
  'étoiles': etoile(5, 24, 10, '#ffd75a', 26, 34) + etoile(5, 28, 12, '#ffd75a', 70, 30) + etoile(5, 22, 9, '#ffd75a', 50, 76)
});

/* ---------- Rendu ---------- */
const src = fs.readFileSync(path.join(ROOT, 'js/icones.js'), 'utf8');
const { ICONES, ICO_COLS } = new Function('document', 'window', src.split('/* ---- Affichage')[0] + ';return { ICONES, ICO_COLS };')();
const missing = ICONES.filter((n) => !G[n]), unused = Object.keys(G).filter((n) => !ICONES.includes(n));
if (missing.length) throw new Error('Dessins manquants : ' + missing.join(', '));
if (unused.length) console.log('Dessins non utilisés : ' + unused.join(', '));

/* Matières : la couleur d'une forme décide de sa texture (métal brossé, bois veiné, cuir, pierre, peau, tissu).
   freq : taille du motif ; relief : force du motif ; taches : variation de couleur ; eclat / pointe : reflet. */
const MAT = {
  metal: { freq: '.02 .35', oct: 3, relief: .002, taches: .16, eclat: 1.3, pointe: 34, clair: .84, reflet: '.04 .16 .42 .34 .62 .98 .86 1' },
  or: { freq: '.05', oct: 3, relief: .002, taches: .16, eclat: 1.3, pointe: 30, clair: .84, reflet: '.08 .2 .46 .42 .7 1 .9 1' },
  bois: { freq: '.26 .018', oct: 5, relief: .018, taches: .75, eclat: .25, pointe: 12, clair: 1.12 },
  cuir: { freq: '.42', oct: 3, relief: .010, taches: .4, eclat: .4, pointe: 14, clair: 1.12 },
  pierre: { freq: '.11', oct: 5, relief: .05, taches: .55, eclat: .10, pointe: 8, clair: 1.1 },
  peau: { freq: '.09', oct: 3, relief: .0015, taches: .16, eclat: .24, pointe: 14, clair: 1.04 },
  poil: { freq: '.5 .03', oct: 4, relief: .014, taches: .62, eclat: .3, pointe: 14, clair: 1.12 },
  os: { freq: '.06 .10', oct: 4, relief: .004, taches: .34, eclat: .3, pointe: 18, clair: .98 },
  ecaille: { freq: '.55', oct: 2, relief: .007, taches: .3, eclat: .55, pointe: 22, clair: 1.1 },
  tissu: { freq: '.5', oct: 2, relief: .004, taches: .28, eclat: .12, pointe: 9, clair: 1.1 },
  peint: { freq: '.05', oct: 3, relief: .0008, taches: .18, eclat: .7, pointe: 30, clair: 1.06 }
};
const LISSE = { metal: 1.1, or: 1.1, peint: 1.5, peau: 1.1, os: .8, tissu: .5 };   // adoucit la lumière : pas de marches sur les surfaces lisses
const rgb = (h) => { h = h.slice(1); if (h.length < 6) h = [...h].map((c) => c + c).join(''); return [0, 2, 4].map((i) => parseInt(h.substr(i, 2), 16) / 255); };
const encre = (h) => '#' + rgb(h).map((v) => Math.round((v * .24 + .015) * 255).toString(16).padStart(2, '0')).join('');   // contour : la couleur, assombrie
function matiere(h) {
  const [r, g, b] = rgb(h), x = Math.max(r, g, b), n = Math.min(r, g, b), l = (x + n) / 2, sat = x === n ? 0 : (x - n) / (1 - Math.abs(2 * l - 1) + .001);
  const t = x === n ? 0 : (x === r ? ((g - b) / (x - n) + 6) % 6 : x === g ? (b - r) / (x - n) + 2 : (r - g) / (x - n) + 4) * 60;
  if (h === BOIS) return 'bois';
  if (sat < .16) return l < .86 && b >= r ? 'metal' : l > .72 ? 'os' : 'pierre';
  if (t > 28 && t < 52) return sat > .55 && l > .38 && l < .62 ? 'or' : l > .74 ? (sat > .8 ? 'peint' : 'os') : l > .6 ? 'peint' : 'bois';
  if (t >= 12 && t <= 28) return sat > .62 || l > .5 ? 'peint' : l > .38 ? 'bois' : 'cuir';
  return 'peint';
}
const habille = (svg) => svg
  .replace(/<(path|ellipse) class="v"(?: data-m="(\w+)")?([^>]*?)fill="(#[0-9a-f]{3,6})"/g, (_, e, m, r, f) => `<${e} class="v" filter="url(#${m || /data-m="(\w+)"/.exec(r)?.[1] || matiere(f)})" stroke="${encre(f)}"${r}fill="${f}"`)
  .replace(/<g class="v"([^>]*)>(.*?)<\/g>/g, (m, r, d) => { const c = [...d.matchAll(/stroke="(#[0-9a-f]{3,6})"/g)].pop()?.[1] || FER; return `<g filter="url(#${matiere(c)})"${r}>${d.replaceAll(INK, encre(c))}</g>`; });

const ZONE = 'filterUnits="userSpaceOnUse" x="-60" y="-60" width="220" height="220" color-interpolation-filters="sRGB"';
const STYLE = `<style>path.v,ellipse.v{stroke-width:1.9;stroke-linejoin:round}</style><defs>` + Object.entries(MAT).map(([id, m], i) => `
<filter id="${id}" ${ZONE}>
 <feGaussianBlur in="SourceAlpha" stdDeviation="1.3" result="b1"/><feGaussianBlur in="SourceAlpha" stdDeviation="6.5" result="b2"/>
 <feComposite in="b1" in2="b2" operator="arithmetic" k2=".26" k3=".6" result="h0"/>
 <feTurbulence type="fractalNoise" baseFrequency="${m.freq}" numOctaves="${m.oct}" seed="${i + 3}" result="n"/><feColorMatrix in="n" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  2 0 0 0 -.5" result="na"/>
 <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="1" seed="9"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  2 0 0 0 -.5" result="gr"/><feComposite in="h0" in2="gr" operator="arithmetic" k2="1" k3="${LISSE[id] ? .009 : 0}" result="hg"/>
 <feComposite in="hg" in2="na" operator="arithmetic" k2="1" k3="${m.relief}" result="h"/>
 <feDiffuseLighting in="h" surfaceScale="30" diffuseConstant="${m.clair * 1.22}" lighting-color="#fff3dc" result="d"><feDistantLight azimuth="235" elevation="52"/></feDiffuseLighting>${LISSE[id] ? `<feGaussianBlur in="d" stdDeviation="${LISSE[id]}" result="d"/>` : ''}${m.reflet ? `<feComponentTransfer in="d" result="d">${'RGB'.replace(/./g, (c) => `<feFunc${c} type="table" tableValues="${m.reflet}"/>`)}</feComponentTransfer>` : ''}
 <feColorMatrix in="n" values="2 0 0 0 -.5  2 0 0 0 -.5  2 0 0 0 -.5  0 0 0 0 1" result="ng"/>
 <feComposite in="SourceGraphic" in2="ng" operator="arithmetic" k1="${m.taches}" k2="${1.04 - m.taches / 2}" result="a"/>
 <feComposite in="a" in2="d" operator="arithmetic" k1="1" k2=".13" result="c"/>
 <feSpecularLighting in="h" surfaceScale="24" specularConstant="${m.eclat}" specularExponent="${m.pointe}" lighting-color="#fff6e0" result="s"><feDistantLight azimuth="235" elevation="44"/></feSpecularLighting>${LISSE[id] ? `<feGaussianBlur in="s" stdDeviation="${LISSE[id]}" result="s"/>` : ''}
 <feSpecularLighting in="h0" surfaceScale="26" specularConstant=".42" specularExponent="9" lighting-color="#6f8fd8" result="s2"><feDistantLight azimuth="50" elevation="16"/></feSpecularLighting><feGaussianBlur in="s2" stdDeviation="1" result="s2"/>
 <feComposite in="c" in2="s" operator="arithmetic" k2="1" k3=".6" result="t"/><feComposite in="t" in2="s2" operator="arithmetic" k2="1" k3=".5" result="u"/><feComposite in="u" in2="SourceAlpha" operator="in" result="v"/>
 <feGaussianBlur in="SourceAlpha" stdDeviation="1.7"/><feOffset dx="1" dy="1.9"/><feColorMatrix values="0 0 0 0 .05  0 0 0 0 .025  0 0 0 0 .02  0 0 0 .62 0" result="om"/><feMerge><feMergeNode in="om"/><feMergeNode in="v"/></feMerge></filter>`).join('') + '</defs>';
const svgs = ICONES.map((n) => `<svg xmlns="http://www.w3.org/2000/svg" width="${CELL * 2}" height="${CELL * 2}" viewBox="-8 -8 116 116">${STYLE}<g>${habille(G[n])}</g></svg>`);
const rows = Math.ceil(ICONES.length / ICO_COLS);
const html = `<!DOCTYPE html><meta charset="utf-8"><body><pre id="o"></pre><div id="B"></div><script>
const S=${JSON.stringify(svgs).replace(/<\//g, '<\\/')},N=${ICO_COLS},W=${CELL},c=document.createElement('canvas');c.width=N*W;c.height=${rows}*W;const x=c.getContext('2d');x.imageSmoothingQuality='high';
(async()=>{for(let i=0;i<S.length;i++){const m=new Image();B.innerHTML=S[i];const b=B.querySelector('svg>g').getBBox(),k=Math.max(b.width,b.height,84)+14,vb=[b.x+b.width/2-k/2,b.y+b.height/2-k/2,k,k].join(' ');m.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(S[i].replace('-8 -8 116 116',vb));try{await m.decode()}catch(e){document.getElementById('o').textContent='ERREUR '+i;return}
 // recadrage sur les pixels visibles
 const R=W*2,t=document.createElement('canvas');t.width=t.height=R;const y=t.getContext('2d',{willReadFrequently:true});y.drawImage(m,0,0,R,R);
 const d=y.getImageData(0,0,R,R).data;let l=R,u=R,r=0,q=0;for(let p=0;p<R*R;p++)if(d[p*4+3]>170){const a=p%R,e=p/R|0;if(a<l)l=a;if(a>r)r=a;if(e<u)u=e;if(e>q)q=e}
 const z=Math.max(r-l,q-u)+1,f=(W-8)/z,w=(r-l+1)*f,h=(q-u+1)*f;x.drawImage(t,l,u,r-l+1,q-u+1,(i%N)*W+(W-w)/2,Math.floor(i/N)*W+(W-h)/2,w,h)}

document.getElementById('o').textContent=c.toDataURL('image/webp',.82)})();</script>`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'icones-'));
fs.writeFileSync(path.join(tmp, 'i.html'), html);
const nav = [process.env.NAVIGATEUR, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find((p) => p && fs.existsSync(p));
const dom = execFileSync(nav, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + path.join(tmp, 'profil'), '--virtual-time-budget=600000', '--dump-dom', 'file:///' + path.join(tmp, 'i.html').replace(/\\/g, '/')], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
const m = /<pre id="o">data:image\/webp;base64,([^<]+)</.exec(dom);
if (!m) throw new Error('Rendu impossible : ' + (/<pre id="o">([^<]{0,80})/.exec(dom) || ['', dom.slice(0, 200)])[1] + ' ' + (ICONES[+(/ERREUR (\d+)/.exec(dom) || [])[1]] || ''));
const out = process.argv[2] || path.join(ROOT, 'images/icones.webp');
fs.writeFileSync(out, Buffer.from(m[1], 'base64'));
console.log(`${ICONES.length} icônes, ${ICO_COLS} × ${rows}, ${Math.round(fs.statSync(out).size / 1024)} Ko → ${out}`);
