// Kódofon – server hry. Spuštění: node server.js (Node.js 18+, žádné balíčky).
// Na hostingu (třeba Render) stačí jako start příkaz "node server.js"; port se vezme z proměnné PORT.
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const PORT = +process.env.PORT || 8080, ROOT = __dirname;
const PAGE = ['index.html', 'web/index.html', 'dist/index.html'].map(f => path.join(ROOT, f)).find(f => fs.existsSync(f));
const MAX_PEERS = 400, MAX_BODY = 1e6, MAX_PRESENCE = 4200, MAX_DOC = 300e3, ROOM_TTL = 6 * 3600e3;
const peers = new Map();   // peer -> { res, token, presence, j }
const db = new Map();      // path -> document
const touched = new Map(); // room code -> last write time
const TYPES = { '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' };
let html = null;
function page() {
  if (!html) html = fs.readFileSync(PAGE, 'utf8').replace('<head>', '<head><script>window.__kodofonLocal={base:""}</script>');
  return html;
}
function send(res, code, body, type = 'application/json') { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' }); res.end(body); }
function sse(res, event, data) { res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); }
function broadcast(event, data, except) { const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`; for (const [id, p] of peers) if (id !== except) p.res.write(msg); }
function readJSON(req) {
  return new Promise((ok, bad) => {
    let b = '';
    req.on('data', c => { b += c; if (b.length > MAX_BODY) { bad(new Error('too large')); req.destroy(); } });
    req.on('end', () => { try { ok(JSON.parse(b || '{}')); } catch (e) { bad(e); } });
  });
}
function merge(a, b) { for (const k in b) { const v = b[k]; if (v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k])) merge(a[k], v); else a[k] = v; } return a; }
const roomOf = p => (p.match(/^g\/([A-Z]{4})(\/|$)/) || [])[1];

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) return send(res, 200, page(), 'text/html; charset=utf-8');
    if (req.method === 'GET' && url.pathname === '/healthz') return send(res, 200, '{"ok":true}');
    if (req.method === 'GET' && url.pathname.startsWith('/vendor/')) {
      const f = path.join(ROOT, path.normalize(url.pathname));
      if (f.startsWith(path.join(ROOT, 'vendor') + path.sep) && fs.existsSync(f) && fs.statSync(f).isFile()) return send(res, 200, fs.readFileSync(f), TYPES[path.extname(f)] || 'application/octet-stream');
      return send(res, 404, '{}');
    }
    if (req.method === 'GET' && url.pathname === '/k/events') {
      const peer = String(url.searchParams.get('peer') || '');
      if (!/^[a-z0-9]{8,40}$/.test(peer)) return send(res, 400, '{}');
      if (!peers.has(peer) && peers.size >= MAX_PEERS) return send(res, 503, '{"error":"full"}');
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache, no-transform', connection: 'keep-alive', 'x-accel-buffering': 'no' });
      res.write('retry: 3000\n\n');
      const old = peers.get(peer), token = crypto.randomBytes(12).toString('hex');
      if (old) { try { old.res.end(); } catch { } }
      peers.set(peer, { res, token, presence: old ? old.presence : {}, j: old ? old.j : '{}' });
      sse(res, 'hello', { token });
      sse(res, 'peers', [...peers].map(([id, p]) => ({ peer: id, presence: p.presence, j: p.j })));
      if (!old) broadcast('peer', { peer, presence: {}, j: '{}' }, peer);
      const ka = setInterval(() => res.write(':ka\n\n'), 20000);
      req.on('close', () => { clearInterval(ka); if (peers.get(peer)?.res === res) { peers.delete(peer); broadcast('left', { peer }); } });
      return;
    }
    if (req.method === 'POST' && url.pathname === '/k/presence') {
      const { peer, token, presence } = await readJSON(req);
      const p = peers.get(peer);
      if (!p || p.token !== token) return send(res, 403, '{"ok":false}');
      if (!presence || typeof presence !== 'object' || Array.isArray(presence)) return send(res, 400, '{}');
      const j = JSON.stringify(presence);
      if (j.length > MAX_PRESENCE) return send(res, 413, '{"ok":false}');
      if (j !== p.j) { p.presence = presence; p.j = j; broadcast('peer', { peer, presence, j }); }
      return send(res, 200, '{"ok":true}');
    }
    if (req.method === 'POST' && url.pathname === '/k/db') {
      const { op, path: p, data } = await readJSON(req);
      if (typeof p !== 'string' || !/^[A-Za-z0-9_\-.~:@+]+(\/[A-Za-z0-9_\-.~:@+]+)*$/.test(p) || p.length > 300) return send(res, 400, '{}');
      if (op === 'get') return send(res, 200, JSON.stringify({ data: db.has(p) ? db.get(p) : null }));
      if (op === 'list') { const pre = p + '/', docs = []; for (const [k, v] of db) if (k.startsWith(pre) && !k.slice(pre.length).includes('/')) docs.push({ path: k, data: v }); return send(res, 200, JSON.stringify({ docs })); }
      if (op === 'set' || op === 'update') {
        if (!data || typeof data !== 'object' || Array.isArray(data) || JSON.stringify(data).length > MAX_DOC) return send(res, 413, '{"ok":false}');
        if (op === 'update') { if (!db.has(p)) return send(res, 200, '{"ok":false}'); db.set(p, merge(db.get(p), data)); } else db.set(p, data);
        const r = roomOf(p); if (r) touched.set(r, Date.now());
        broadcast('db', { path: p }); return send(res, 200, '{"ok":true}');
      }
      if (op === 'delete') { db.delete(p); broadcast('db', { path: p }); return send(res, 200, '{"ok":true}'); }
      return send(res, 400, '{}');
    }
    send(res, 404, '{}');
  } catch (e) { if (!res.headersSent) send(res, 500, JSON.stringify({ error: String(e.message || e) })); }
}).listen(PORT, () => {
  console.log(`Kódofon běží na portu ${PORT}: http://localhost:${PORT}`);
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) if (a.family === 'IPv4' && !a.internal) console.log(`Kamarádi ve stejné síti: http://${a.address}:${PORT}`);
});
// stare mistnosti uklizime, at server nezabira pamet
setInterval(() => {
  const now = Date.now();
  for (const [r, t] of touched) if (now - t > ROOM_TTL) { touched.delete(r); for (const k of [...db.keys()]) if (roomOf(k) === r) db.delete(k); }
}, 30 * 60e3).unref();
