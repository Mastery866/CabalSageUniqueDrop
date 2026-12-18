// Unique drop tracker server. No dependencies. Needs Node 18 or newer.
//   node server.js            then open http://localhost:3000
//   PORT=8080 ADMIN_TOKEN=secret node server.js
// Everyone who opens the site sees the same drops, prices and settings. They are saved in the data/ folder.
// If ADMIN_TOKEN is set, changes need it (enter it in the Setup tab); reading stays open.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const C = require('./core.js');

const ROOT = __dirname, DATA = path.join(ROOT, 'data');
const PORT = +process.env.PORT || 3000, TOKEN = process.env.ADMIN_TOKEN || '';
const STATIC = { '/': 'index.html', '/index.html': 'index.html', '/core.js': 'core.js', '/store.js': 'store.js', '/app.js': 'app.js' };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8' };

function readJson(name, fallback) {
  try { return JSON.parse(fs.readFileSync(path.join(DATA, name), 'utf8')); } catch (e) { return fallback; }
}
function writeJson(name, value) {
  const file = path.join(DATA, name), tmp = file + '.tmp';
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(tmp, JSON.stringify(value, null, 1));
  fs.renameSync(tmp, file);
}

const d0 = readJson('drops.json', { sample: false, drops: [] });
const state = {
  rev: 1, sample: !!d0.sample,
  drops: C.sortDrops((d0.drops || []).map(C.cleanDrop)),
  prices: C.normPrices((readJson('prices.json', {}) || {}).prices),
  config: C.normConfig(readJson('config.json', {}))
};
const saveDrops = () => writeJson('drops.json', { sample: state.sample, drops: state.drops.map(C.cleanDrop) });

function send(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' });
  res.end(body);
}
function body(req) {
  return new Promise((resolve, reject) => {
    let n = 0; const chunks = [];
    req.on('data', c => { n += c.length; if (n > 5e6) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { reject(new Error('bad json')); } });
    req.on('error', reject);
  });
}
function allowed(req) { return !TOKEN || req.headers['x-admin-token'] === TOKEN; }

async function api(req, res, url) {
  if (url === '/api/me' && req.method === 'GET') return send(res, 200, { locked: !!TOKEN, canWrite: allowed(req) });
  if (url === '/api/state' && req.method === 'GET') {
    return send(res, 200, { rev: state.rev, sample: state.sample, drops: state.drops.map(C.cleanDrop), prices: state.prices, config: state.config });
  }
  if (req.method !== 'POST' && req.method !== 'PUT') return send(res, 404, { error: 'not found' });
  if (!allowed(req)) return send(res, 401, { error: 'admin token needed' });
  let b;
  try { b = await body(req); } catch (e) { return send(res, 400, { error: e.message }); }
  const clean = list => (Array.isArray(list) ? list : []).filter(d => d && d.player && d.item && d.map && /^\d{4}-\d\d-\d\d$/.test(d.date || '')).map(C.cleanDrop);

  if (url === '/api/drops' && req.method === 'POST') {
    const list = clean(b.drops);
    if (b.mode === 'clear') { state.drops = []; state.sample = false; state.rev++; saveDrops(); return send(res, 200, { total: 0 }); }
    if (b.mode === 'replace') { state.drops = C.sortDrops(list); state.sample = false; state.rev++; saveDrops(); return send(res, 200, { total: state.drops.length }); }
    if (b.mode === 'add') {
      const r = C.mergeDrops(state.sample ? [] : state.drops, list);
      state.drops = r.list; state.sample = false; state.rev++; saveDrops();
      return send(res, 200, { added: r.added, total: state.drops.length });
    }
    return send(res, 400, { error: 'mode must be add, replace or clear' });
  }
  if (url === '/api/prices' && req.method === 'PUT') {
    state.prices = C.normPrices(b.prices); state.rev++; writeJson('prices.json', { prices: state.prices });
    return send(res, 200, { ok: true });
  }
  if (url === '/api/config' && req.method === 'PUT') {
    state.config = C.normConfig(b.config); state.rev++; writeJson('config.json', state.config);
    return send(res, 200, { ok: true });
  }
  return send(res, 404, { error: 'not found' });
}

const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url.startsWith('/api/')) return api(req, res, url).catch(() => send(res, 500, { error: 'server error' }));
  const file = STATIC[url] || (/^\/data\/(drops|prices|config)\.json$/.test(url) ? url.slice(1) : null);
  if (!file || req.method !== 'GET') { res.writeHead(404); return res.end('Not found'); }
  fs.readFile(path.join(ROOT, file), (err, buf) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
});

if (require.main === module) {
  server.listen(PORT, () => console.log('Unique drop tracker on http://localhost:' + PORT + (TOKEN ? ' (changes need the admin token)' : ' (anyone can change data; set ADMIN_TOKEN to lock it)')));
}
module.exports = { server, state };
