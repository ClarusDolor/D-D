/* ==========================================================================
   LA TAVERNE DES HÉROS — Salon vocal (voice.js)

   Le son circule directement entre navigateurs (WebRTC), sans serveur audio.
   Pour se trouver, les participants s'échangent leurs coordonnées réseau par la
   base partagée :  session.voice[idParticipant] = { user, name, mj, sig }
   où sig[idDestinataire] = { n, o: offre } ou { n, a: réponse }.
   Chacun n'écrit que sa propre entrée. Pour chaque paire, l'identifiant le plus
   petit fait l'offre. La mise en relation prend une dizaine de secondes (rythme
   de lecture du cloud), le son est ensuite immédiat.

   db.js appelle voiceSync() à chaque lecture ou écriture de la session.

   Sommaire :
     1. État et micro
     2. Rejoindre, couper, quitter
     3. Mise en relation des participants
     4. Affichage
   ========================================================================== */


/* ==========================================================================
   1. ÉTAT ET MICRO
   ========================================================================== */

const RTC_CONFIG = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] };
const ICE_WAIT_MS = 2500;          // attente maximale des coordonnées réseau avant d'envoyer l'offre
const PEER_TIMEOUT_MS = 45000;     // au-delà, un participant muet est considéré comme parti
const PLAYER_VOLUME = 0.7;         // le MJ, prioritaire, est entendu à 100 %

const voice = { id: null, stream: null, ctx: null, raf: 0, watch: 0, muted: false, micLost: false, starting: false, sig: {}, peers: new Map() };

const MIC_ERRORS = {
  NotAllowedError: 'Accès au micro refusé. Autorisez-le via l\'icône à gauche de l\'adresse du site, puis réessayez.',
  NotFoundError: 'Aucun micro détecté. Branchez-en un puis réessayez.',
  NotReadableError: 'Micro déjà utilisé par une autre application, ou bloqué par le système.',
  InsecureError: 'Le navigateur bloque le micro sur cette adresse : ouvrez le site en https.'
};

async function openMic() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw { name: 'InsecureError' };
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  stream.getAudioTracks()[0].onended = onMicLost;
  return stream;
}

const micErrorText = (e) => MIC_ERRORS[e && e.name] || 'Micro indisponible.';

/** Micro débranché en cours de partie : on reste connecté (écoute) et on attend un autre micro. */
function onMicLost() {
  if (!G.voiceEnabled) return;
  voice.micLost = true;
  notif('🎙 Micro déconnecté. Il sera repris dès qu\'un micro sera disponible.', 5000);
  updVoiceUI();
  recoverMic();
}

async function recoverMic() {
  if (!G.voiceEnabled || !voice.micLost) return;
  let stream;
  try { stream = await openMic(); } catch (e) { return; }
  if (!G.voiceEnabled || !voice.micLost) return stream.getTracks().forEach((t) => t.stop());
  voice.micLost = false;
  voice.stream = stream;
  const track = stream.getAudioTracks()[0];
  track.enabled = !voice.muted;
  voice.peers.forEach((p) => p.pc && p.pc.getSenders().forEach((s) => s.replaceTrack(track)));
  startLevelMeter();
  notif('🎙 Micro repris.');
  updVoiceUI();
}
if (navigator.mediaDevices) navigator.mediaDevices.addEventListener('devicechange', recoverMic);


/* ==========================================================================
   2. REJOINDRE, COUPER, QUITTER
   ========================================================================== */

function voiceToggle() {
  if (G.voiceEnabled) return voiceStop();
  if (isLocalMode()) return notif('Le vocal nécessite le mode en ligne : il n\'y a personne à joindre en mode local.', 5000);
  qs('vm-role').textContent = G.isMJ ? '★ En tant que MJ, votre voix est prioritaire.' : 'Vous rejoindrez le salon en tant que joueur.';
  openModal('modal-voice');
}

async function voiceStart() {
  closeModal('modal-voice');
  if (voice.starting || G.voiceEnabled) return;
  voice.starting = true;
  const session = G.ses;
  qs('voice-status').textContent = '⏳ Autorisez le micro…';
  try {
    const stream = await openMic();
    if (!G.inGame || G.ses !== session) return stream.getTracks().forEach((t) => t.stop());   // table quittée entre-temps
    voice.stream = stream;
  } catch (e) {
    notif('❌ ' + micErrorText(e), 7000);
    qs('voice-status').textContent = '❌ ' + micErrorText(e).split('.')[0];
    return;
  } finally { voice.starting = false; }

  voice.muted = false; voice.micLost = false;
  G.voiceEnabled = true;
  startLevelMeter();
  announce(true);
  voice.watch = setInterval(checkPeers, 5000);
  updVoiceUI();
}

function voiceMute() {
  if (!voice.stream) return;
  voice.muted = !voice.muted;
  voice.stream.getAudioTracks().forEach((t) => { t.enabled = !voice.muted; });
  updVoiceUI();
}

function voiceStop() {
  if (G.voiceEnabled) editVoice((entries) => { delete entries[voice.id]; });
  G.voiceEnabled = false;
  clearInterval(voice.watch);
  cancelAnimationFrame(voice.raf);
  voice.peers.forEach(closePeer);
  voice.peers.clear();
  if (voice.stream) voice.stream.getTracks().forEach((t) => { t.onended = null; t.stop(); });
  if (voice.ctx) voice.ctx.close().catch(() => {});
  Object.assign(voice, { stream: null, ctx: null, muted: false, micLost: false, sig: {} });
  updVoiceUI();
}


/* ==========================================================================
   3. MISE EN RELATION DES PARTICIPANTS
   ========================================================================== */

/** Modifie la liste partagée des participants puis l'enregistre. */
function editVoice(change) {
  const db = accountDB(), session = db.sessions[G.ses];
  if (!session) return;
  session.voice = session.voice || {};
  change(session.voice);
  saveDB(db);
}

function publish() {
  editVoice((entries) => { entries[voice.id] = { user: G.currentUser, name: voiceName(), mj: G.isMJ, sig: { ...voice.sig } }; });
}

/** S'annonce avec un nouvel identifiant. `first` : retire aussi une ancienne entrée du même compte (onglet fermé). */
function announce(first) {
  voice.peers.forEach(closePeer);
  voice.peers.clear();
  voice.id = 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  voice.sig = {};
  if (first) editVoice((entries) => Object.keys(entries).forEach((id) => { if (entries[id].user === G.currentUser) delete entries[id]; }));
  publish();
}

/** Compare la liste partagée aux connexions ouvertes. */
function voiceSync(entries) {
  if (!G.voiceEnabled) return;
  if (!entries[voice.id]) return announce();               // un autre participant nous croyait parti : on revient

  voice.peers.forEach((p, id) => { if (!entries[id]) { closePeer(p); voice.peers.delete(id); delete voice.sig[id]; } });

  Object.keys(entries).forEach((id) => {
    if (id === voice.id) return;
    const entry = entries[id], sig = (entry.sig || {})[voice.id];
    let p = voice.peers.get(id);
    if (!p) { p = { id, pc: null, n: 0, heard: false, since: Date.now(), state: 'wait' }; voice.peers.set(id, p); }
    p.name = entry.name; p.mj = !!entry.mj;

    if (voice.id < id) {
      if (!p.pc) sendOffer(p);
      else if (sig && sig.a && sig.n === p.n && !p.heard) {
        p.heard = true;
        p.pc.setRemoteDescription({ type: 'answer', sdp: sig.a }).catch((e) => console.warn('Vocal : réponse refusée', e));
      }
    } else if (sig && sig.o && sig.n !== p.n) sendAnswer(p, sig);
  });
  updVoiceUI();
}

function newConnection(p, n) {
  closePeer(p);
  Object.assign(p, { n, since: Date.now(), state: 'wait' });
  const pc = p.pc = new RTCPeerConnection(RTC_CONFIG);
  pc.ontrack = (e) => playPeer(p, e.streams[0] || new MediaStream([e.track]));
  pc.onconnectionstatechange = () => {
    if (p.pc !== pc) return;
    if (pc.connectionState === 'connected') p.state = 'on';
    else if (pc.connectionState === 'failed') {            // réseau coupé ou participant parti : nouvelle tentative
      Object.assign(p, { state: 'wait', since: Date.now(), heard: false });
      if (voice.id < p.id) sendOffer(p);
    }
    updVoiceUI();
  };
  return pc;
}

/** Attend les coordonnées réseau, puis renvoie la description complète à transmettre. */
async function localSdp(pc, description) {
  await pc.setLocalDescription(description);
  if (pc.iceGatheringState !== 'complete') {
    await new Promise((done) => {
      setTimeout(done, ICE_WAIT_MS);
      pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') done(); });
    });
  }
  return pc.localDescription.sdp;
}

async function sendOffer(p) {
  const pc = newConnection(p, Date.now());
  p.heard = false;
  try {
    voice.stream.getTracks().forEach((t) => pc.addTrack(t, voice.stream));
    const sdp = await localSdp(pc, await pc.createOffer());
    if (p.pc !== pc || !G.voiceEnabled) return;
    voice.sig[p.id] = { n: p.n, o: sdp };
    publish();
  } catch (e) { console.warn('Vocal : offre impossible', e); }
}

async function sendAnswer(p, sig) {
  const pc = newConnection(p, sig.n);
  p.heard = true;
  try {
    await pc.setRemoteDescription({ type: 'offer', sdp: sig.o });
    voice.stream.getTracks().forEach((t) => pc.addTrack(t, voice.stream));
    const sdp = await localSdp(pc, await pc.createAnswer());
    if (p.pc !== pc || !G.voiceEnabled) return;
    voice.sig[p.id] = { n: sig.n, a: sdp };
    publish();
  } catch (e) { console.warn('Vocal : réponse impossible', e); }
}

/** Participants injoignables : silencieux → parti (entrée retirée) ; sinon le réseau bloque la liaison. */
function checkPeers() {
  const late = [...voice.peers.values()].filter((p) => p.state === 'wait' && Date.now() - p.since > PEER_TIMEOUT_MS);
  if (!late.length) return;
  const gone = late.filter((p) => !p.heard);
  late.forEach((p) => { p.state = 'fail'; });
  if (gone.length) editVoice((entries) => gone.forEach((p) => { closePeer(p); voice.peers.delete(p.id); delete voice.sig[p.id]; delete entries[p.id]; }));
  updVoiceUI();
}

function closePeer(p) {
  if (p.pc) p.pc.close();
  if (p.audio) p.audio.srcObject = null;
  p.pc = null; p.audio = null;
}

function playPeer(p, stream) {
  p.audio = p.audio || new Audio();
  p.audio.srcObject = stream;
  p.audio.volume = p.mj ? 1 : PLAYER_VOLUME;
  p.audio.play().catch(() => {
    notif('🔊 Cliquez n\'importe où pour activer le son du vocal.', 5000);
    document.addEventListener('pointerdown', () => p.audio && p.audio.play().catch(() => {}), { once: true });
  });
}


/* ==========================================================================
   4. AFFICHAGE
   ========================================================================== */

const voiceName = () => (G.myChar ? G.myChar.name : G.currentUser || '');

/** Barre de niveau du micro et pastilles « parle en ce moment » (environ 15 mesures par seconde). */
function startLevelMeter() {
  cancelAnimationFrame(voice.raf);
  if (voice.ctx) voice.ctx.close().catch(() => {});
  voice.ctx = new (window.AudioContext || window.webkitAudioContext)();
  const analyser = voice.ctx.createAnalyser();
  analyser.fftSize = 256;
  voice.ctx.createMediaStreamSource(voice.stream).connect(analyser);
  const buf = new Uint8Array(analyser.fftSize);
  let last = 0;
  const loop = (now) => {
    voice.raf = requestAnimationFrame(loop);
    if (now - last < 66) return;
    last = now;
    analyser.getByteTimeDomainData(buf);
    const rms = Math.sqrt(buf.reduce((s, v) => s + ((v - 128) / 128) ** 2, 0) / buf.length);
    const level = voice.muted || voice.micLost ? 0 : Math.min(1, rms * 5);
    qs('voice-level').style.width = Math.round(level * 100) + '%';
    document.querySelectorAll('#voice-users .vu').forEach((el) => {
      const p = voice.peers.get(el.dataset.id), src = p && p.pc && p.pc.getReceivers().map((r) => r.getSynchronizationSources()[0]).find(Boolean);
      el.classList.toggle('talk', (p ? (src && src.audioLevel) || 0 : level) > 0.04);
    });
  };
  voice.raf = requestAnimationFrame(loop);
}

const PEER_LABEL = { wait: 'connexion…', on: '', fail: 'injoignable (réseau)' };

function updVoiceUI() {
  const on = G.voiceEnabled, btn = qs('voice-btn'), mute = qs('voice-mute');
  btn.textContent = on ? '🔴 Quitter le vocal' : '🎙 Rejoindre le vocal';
  btn.classList.toggle('danger', on);
  mute.style.display = qs('voice-meter').style.display = on ? '' : 'none';
  mute.textContent = voice.muted ? '🎙 Réactiver' : '🔇 Couper';
  mute.classList.toggle('danger', voice.muted);
  qs('voice-status').textContent = !on ? '' : voice.micLost ? '⚠ Micro déconnecté' : voice.muted ? 'Micro coupé' : voice.peers.size ? '' : 'En attente des autres joueurs…';
  const user = (id, name, mj, note, cls) => `<span class="vu ${cls}" data-id="${esc(id)}"><i class="dot"></i>${esc(name)}${mj ? ' ★' : ''}${note ? ` <small>${note}</small>` : ''}</span>`;
  qs('voice-users').innerHTML = !on ? '' : user('me', voiceName(), G.isMJ, '(vous)', 'on')
    + [...voice.peers.values()].map((p) => user(p.id, p.name, p.mj, PEER_LABEL[p.state], p.state)).join('');
}
