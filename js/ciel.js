/* ==========================================================================
   CIEL : heure du jour et météo, choisies par le MJ et vues par tous.
   G.sky = 'heure-météo', par exemple 'nuit-pluie'. Vide : plein jour, temps clair.
   ========================================================================== */

/** Couleur posée sur le décor (les torches brillent par-dessus). */
const SKY_HOURS = {
  jour: { name: '☀ Jour' },
  aube: { name: '🌅 Aube', tint: 'rgba(255,190,160,.75)' },
  soir: { name: '🌇 Soir', tint: 'rgba(255,178,128,.75)' },
  nuit: { name: '🌙 Nuit', tint: 'rgba(70,88,150,.95)' }
};
const SKY_WEATHER = { clair: '☀ Clair', pluie: '🌧 Pluie', orage: '⛈ Orage', neige: '❄ Neige', brume: '🌫 Brume' };
const MIST_SIGHT = 4;                                        // portée de vue dans la brume, en cases

/** Grottes et donjons créés au hasard : pas de ciel, mais le réglage revient en sortant. */
const underground = () => { const f = floorOf(G.mapId); return !!f && !/^(foret|village)$/.test(f.style); };
const skyParts = () => { const [h, w] = (underground() ? '' : String(G.sky || '')).split('-'); return [SKY_HOURS[h] ? h : 'jour', SKY_WEATHER[w] ? w : 'clair']; };
/** Portée de vue d'un héros, selon la météo. */
const fogSight = () => (skyParts()[1] === 'brume' ? MIST_SIGHT : FOG_SIGHT);

function setSky(hour, weather) {
  if (!G.isMJ) return;
  if (underground()) return notif('Sous terre, on ne voit pas le ciel.');
  const [h, w] = skyParts(), next = [hour || h, weather || w];
  G.sky = next.join('-') === 'jour-clair' ? '' : next.join('-');
  updSky(); renderAll(); commit();
}

/** Teinte de l'heure, sur tout le décor. */
function drawSky(ctx) {
  const tint = SKY_HOURS[skyParts()[0]].tint;
  if (!tint) return;
  ctx.save();
  ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = tint;
  ctx.fillRect(-G.cam.x, -G.cam.y, _view.w, _view.h);
  ctx.restore();
}

const _skyTiles = {};
/** Motif répétable (gouttes, flocons ou nappes de brume), dessiné une seule fois. */
function skyTile(kind) {
  if (_skyTiles[kind]) return _skyTiles[kind];
  const c = document.createElement('canvas'), x = c.getContext('2d'), N = c.width = c.height = kind === 'brume' ? 512 : 256, R = Math.random;
  const wrap = (px, py, r, draw) => { for (const dx of [0, -N, N]) for (const dy of [0, -N, N]) if (px + dx > -r && px + dx < N + r && py + dy > -r && py + dy < N + r) draw(px + dx, py + dy); };
  for (let i = 0; i < (kind === 'brume' ? 16 : kind === 'neige' ? 34 : 46); i++) {
    const px = R() * N, py = R() * N, r = kind === 'brume' ? 70 + R() * 70 : kind === 'neige' ? 1 + R() * 2 : 12 + R() * 20;
    wrap(px, py, r, (a, b) => {
      const g = kind === 'neige' ? null : kind === 'brume' ? x.createRadialGradient(a, b, 0, a, b, r) : x.createLinearGradient(a, b - r, a, b);
      if (g) { g.addColorStop(0, kind === 'brume' ? 'rgba(214,220,226,.2)' : 'rgba(200,220,245,0)'); g.addColorStop(1, kind === 'brume' ? 'rgba(214,220,226,0)' : 'rgba(205,224,248,.6)'); }
      x.fillStyle = g || 'rgba(255,255,255,.85)';
      if (kind === 'pluie') return x.fillRect(a, b - r, 1.2, r);
      x.beginPath(); x.arc(a, b, r, 0, Math.PI * 2); x.fill();
    });
  }
  return (_skyTiles[kind] = `url(${c.toDataURL()})`);
}

let _skyShown = null;
/** Met à jour la météo à l'écran et les boutons du MJ. */
function updSky() {
  const [h, w] = skyParts();
  document.querySelectorAll('[data-hour]').forEach((b) => b.classList.toggle('on', b.dataset.hour === h));
  document.querySelectorAll('[data-sky]').forEach((b) => b.classList.toggle('on', b.dataset.sky === w));
  if (_skyShown === w) return;
  _skyShown = w;
  const kind = w === 'orage' ? 'pluie' : w, el = qs('sky');
  el.className = w;
  el.innerHTML = w === 'clair' ? '' : '<i></i><i></i>';
  el.querySelectorAll('i').forEach((i) => { i.style.backgroundImage = skyTile(kind); });
}

function buildSky() {
  qs('sky-hours').innerHTML = Object.entries(SKY_HOURS).map(([k, v]) => `<button class="bgb" data-hour="${k}" onclick="setSky('${k}')">${v.name}</button>`).join('');
  qs('sky-weather').innerHTML = Object.entries(SKY_WEATHER).map(([k, v]) => `<button class="bgb" data-sky="${k}" onclick="setSky('', '${k}')">${v}</button>`).join('');
  _skyShown = null; updSky();
}
