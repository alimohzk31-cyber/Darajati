import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import net from 'node:net';
const root = path.resolve('.test-production', Date.now().toString());
fs.mkdirSync(root, { recursive: true });
const socket = net.createServer(); socket.listen(0, '127.0.0.1'); await once(socket, 'listening');
const port = socket.address().port; await new Promise(r => socket.close(r));
const base = `http://127.0.0.1:${port}`;
let server;
async function start() {
  server = spawn(process.execPath, ['build/server.mjs', '--production'], {
    env: { ...process.env, NODE_ENV: 'production', PORT: String(port), ADMIN_PIN: 'production-test-only-123456',
      APP_URL: base, RAILWAY_ENVIRONMENT_ID: 'test', RAILWAY_VOLUME_MOUNT_PATH: root,
      DATABASE_PATH: path.join(root, 'darajati.db'), UPLOADS_DIR: path.join(root, 'uploads') },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = ''; server.stdout.on('data', d => output += d); server.stderr.on('data', d => output += d);
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw new Error(output);
    try { if ((await fetch(base + '/api/health')).ok) return; } catch {}
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error('Server startup timed out: ' + output);
}
async function stop() { if (server && server.exitCode === null) { const done = once(server, 'exit'); server.kill(); await done; } }
async function json(url, options = {}) {
  const res = await fetch(base + url, options);
  const body = await res.json(); assert.ok(res.ok, `${url}: ${res.status} ${JSON.stringify(body)}`);
  return { res, body };
}
try {
  await start();
  assert.match(await (await fetch(base)).text(), /<html/);
  for (const route of ['/api/categories', '/api/sliders', '/api/listings', '/api/search?q=Honda', '/manifest.webmanifest', '/sw.js', '/src/assets/images/cat_motorcycle_1795186795635.jpg']) assert.equal((await fetch(base + route)).status, 200, route);
  assert.equal((await fetch(base + '/api/unknown')).status, 404);
  assert.equal((await fetch(base + '/api/admin/overview')).status, 401);
  const form = new FormData(); form.append('images', new Blob([fs.readFileSync('src/assets/images/cat_motorcycle_1795186795635.jpg')], { type: 'image/jpeg' }), 'bike.jpg');
  const upload = await json('/api/upload/images', { method: 'POST', body: form });
  const ownerCookie = upload.res.headers.getSetCookie().map(x => x.split(';')[0]).join('; ');
  const categories = (await json('/api/categories')).body;
  const created = (await json('/api/listings', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: ownerCookie }, body: JSON.stringify({ title: 'Production test bicycle', category_id: categories[0].id, governorate: 'Baghdad', model_year: 2025, condition: 'used', price_iqd: 100000, phone: '07701234567', description: 'Production persistence test listing', images: [{ url: upload.body.urls[0], isCover: true }] }) })).body;
  const id = created.listing.id;
  assert.equal((await fetch(base + `/api/listings/${id}`)).status, 403);
  const login = await json('/api/admin/verify-pin', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'Darajati-Client', Origin: base, 'X-Forwarded-Proto': 'https' }, body: JSON.stringify({ pin: 'production-test-only-123456' }) });
  assert.match(login.res.headers.get('set-cookie'), /Secure/);
  const cookie = login.res.headers.getSetCookie().map(x => x.split(';')[0]).join('; ');
  const headers = { Cookie: cookie, 'Content-Type': 'application/json', 'X-CSRF-Token': login.body.csrfToken, Origin: base };
  await json(`/api/admin/listings/${id}`, { method: 'PATCH', headers, body: JSON.stringify({ status: 'approved' }) });
  assert.equal((await fetch(base + upload.body.urls[0])).status, 200);
  await stop(); await start();
  assert.equal((await json(`/api/listings/${id}`)).body.listing?.id ?? (await json(`/api/listings/${id}`)).body.id, id);
  assert.equal((await fetch(base + upload.body.urls[0])).status, 200);
  await json('/api/admin/overview', { headers: { Cookie: cookie } });
  console.log('PASS: production UI, assets, API, auth/CSRF, upload, moderation, private access, SQLite/media/session persistence across restart. Original data untouched.');
} finally { await stop(); }
