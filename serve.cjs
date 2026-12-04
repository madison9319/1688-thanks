// 本機測試用的小伺服器：node serve.cjs → http://localhost:3036
// /api/* 會呼叫 api 資料夾的程式（跟 Vercel 上一樣），環境變數讀 .env
const http = require('http'), fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');
const root = __dirname, port = process.env.PORT || 3036;
try {
  for (const line of fs.readFileSync(path.join(root, '.env'), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
} catch (e) {}
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };
const hidden = ['/serve.cjs', '/.env', '/package.json', '/local-data.json'];

async function runApi(req, res, p) {
  const name = p.slice(5);
  const file = path.join(root, 'api', name + '.js');
  if (!/^[a-z]+$/.test(name) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  const mod = await import(pathToFileURL(file).href + '?t=' + fs.statSync(file).mtimeMs);
  const fn = mod[req.method];
  if (!fn) { res.writeHead(405); return res.end(); }
  const chunks = []; for await (const c of req) chunks.push(c);
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
  const request = new Request('http://' + req.headers.host + req.url, { method: req.method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined });
  const r = await fn(request);
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
}

http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.startsWith('/api/')) return runApi(req, res, p).catch(e => { console.error(e); res.writeHead(500); res.end(String(e)); });
  if (p.endsWith('/')) p += 'index.html';
  if (hidden.includes(p) || p.startsWith('/supabase/') || p.startsWith('/api/')) { res.writeHead(404); return res.end(); }
  const file = path.join(root, path.normalize(p));
  if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  });
}).listen(port, () => console.log('每日感恩祝福卡 http://localhost:' + port));
