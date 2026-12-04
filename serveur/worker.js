/* ==========================================================================
   Serveur relais (Cloudflare Worker) : garde le jeton GitHub hors du site.
   Installation : voir LISEZ-MOI.txt

   Réglages (Settings > Variables and Secrets) :
     JETON    jeton GitHub avec la seule autorisation « gist »  (type Secret)
     GIST_ID  identifiant du gist
     SITE     adresse du site, par exemple https://mon-site.github.io
   ========================================================================== */

const FICHIER = 'db.json';
const TAILLE_MAX = 9e6;

export default {
  async fetch(req, env) {
    const site = (env.SITE || '').replace(/\/+$/, '');
    const cors = {
      'Access-Control-Allow-Origin': site, 'Vary': 'Origin',
      'Access-Control-Allow-Methods': 'GET, PATCH, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, If-None-Match',
      'Access-Control-Expose-Headers': 'ETag, Retry-After', 'Access-Control-Max-Age': '86400', 'Cache-Control': 'no-store'
    };
    const reply = (status, body, extra) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', ...extra } });
    const no = (status, error) => reply(status, { error });

    if (!site || !env.JETON || !env.GIST_ID) return no(500, 'Serveur non configuré');
    if (req.headers.get('Origin') !== site) return no(403, 'Site non autorisé');
    if (req.method === 'OPTIONS') return reply(204);

    const github = (options = {}) => fetch('https://api.github.com/gists/' + env.GIST_ID, {
      ...options, headers: { 'Accept': 'application/vnd.github+json', 'User-Agent': 'relais-jdr', 'Authorization': 'Bearer ' + env.JETON, ...options.headers }
    });
    /** Contenu du fichier de la base, même au-delà de 1 Mo. */
    const read = async (res) => {
      const files = (await res.json()).files || {}, name = files[FICHIER] ? FICHIER : Object.keys(files)[0], f = files[name];
      if (!f) throw new Error('gist vide');
      if (!f.truncated) return { name, content: f.content };
      const raw = await fetch(f.raw_url);
      if (!raw.ok) throw new Error('lecture incomplète');
      return { name, content: await raw.text() };
    };
    /** Erreur de GitHub, sans rien révéler. Un quota dépassé garde son délai d'attente. */
    const failed = (res) => {
      const wait = res.headers.get('retry-after') || (res.headers.get('x-ratelimit-remaining') === '0' ? Math.max(1, Math.ceil(res.headers.get('x-ratelimit-reset') - Date.now() / 1000)) : '');
      return wait ? reply(429, { error: 'Trop de demandes' }, { 'Retry-After': String(wait) }) : no(502, 'GitHub a répondu ' + res.status);
    };

    try {
      if (req.method === 'GET') {
        const seen = req.headers.get('If-None-Match'), res = await github({ headers: seen ? { 'If-None-Match': seen } : {} });
        if (res.status === 304) return reply(304);
        if (!res.ok) return failed(res);
        const f = await read(res);
        return reply(200, { files: { [f.name]: { content: f.content, truncated: false } } }, { ETag: res.headers.get('ETag') || '' });
      }
      if (req.method !== 'PATCH') return no(405, 'Méthode refusée');

      const text = await req.text();
      if (text.length > TAILLE_MAX) return no(413, 'Base trop grosse');
      let content, next;
      try { content = Object.values(JSON.parse(text).files)[0].content; next = JSON.parse(content); } catch (e) { return no(400, 'Contenu illisible'); }
      const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
      if (!isObj(next) || !isObj(next.users) || !isObj(next.sessions)) return no(400, 'Base incomplète');

      // Protection contre l'effacement : on refuse de perdre d'un coup plus de la moitié des comptes ou des parties
      const now = await github();
      if (!now.ok) return failed(now);
      const f = await read(now), old = f.content.trim() ? JSON.parse(f.content) : {};
      for (const k of ['users', 'sessions']) {
        const before = Object.keys(old[k] || {}), lost = before.filter((id) => !(id in next[k])).length;
        if (lost > 2 && lost > before.length / 2) return no(409, 'Effacement massif refusé');
      }
      const res = await github({ method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ files: { [f.name]: { content } } }) });
      return res.ok ? reply(200, {}, { ETag: res.headers.get('ETag') || '' }) : failed(res);
    } catch (e) { return no(502, 'Base injoignable'); }
  }
};