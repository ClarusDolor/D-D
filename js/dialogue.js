/* ==========================================================================
   QUESTIONS AU JOUEUR, dessinées dans la page
   Remplacent confirm() et prompt(), que certains navigateurs et certaines
   pages intégrées (aperçus, cadres) bloquent sans rien dire.
   askYes(texte)          → Promise<boolean>
   askText(texte, défaut) → Promise<string|null> (null : annulé)
   ========================================================================== */

let _ask = null;                                             // question affichée : { done }

function askBox(msg, def) {
  if (window.__autoYes) return Promise.resolve(def === undefined ? true : String(window.__autoText ?? def));   // tests automatiques
  if (_ask) _ask.done(null);                                 // une seule question à la fois
  let el = document.getElementById('modal-ask');
  if (!el) {
    el = document.createElement('div');
    el.className = 'modal'; el.id = 'modal-ask';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'ask-msg');
    el.innerHTML = '<div class="modal-box"><p id="ask-msg"></p><input class="inp" id="ask-inp" type="text" maxlength="1000">'
      + '<div class="ask-btns"><button class="btn-sm wide" id="ask-no">Annuler</button><button class="btn-main" id="ask-ok">OK</button></div></div>';
    document.body.append(el);
    el.querySelector('#ask-ok').onclick = () => _ask && _ask.done(_ask.text ? el.querySelector('#ask-inp').value : true);
    el.querySelector('#ask-no').onclick = () => _ask && _ask.done(null);
    el.addEventListener('click', (e) => { if (e.target === el && _ask) _ask.done(null); });
  }
  const back = document.activeElement, inp = el.querySelector('#ask-inp'), text = def !== undefined;
  el.querySelector('#ask-msg').textContent = msg;
  inp.style.display = text ? '' : 'none'; inp.value = text ? String(def) : '';
  el.querySelector('#ask-ok').textContent = text ? 'OK' : 'Oui';
  el.classList.add('on');
  (text ? inp : el.querySelector('#ask-ok')).focus({ preventScroll: true });
  if (text) inp.select();
  return new Promise((res) => {
    _ask = {
      text,
      done(v) {
        _ask = null; el.classList.remove('on');
        if (back && back.isConnected) back.focus({ preventScroll: true });
        res(text ? v : v === true);
      }
    };
  });
}

const askYes = (msg) => askBox(msg);
const askText = (msg, def = '') => askBox(msg, def);

document.addEventListener('keydown', (e) => {
  if (!_ask) return;
  if (!document.getElementById('modal-ask').classList.contains('on')) return _ask.done(null);      // fermée par ailleurs (Échap global, changement d'écran)
  if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); _ask.done(null); }
  else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') { e.preventDefault(); e.stopImmediatePropagation(); document.getElementById('ask-ok').click(); }
}, true);
