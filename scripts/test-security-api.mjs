import 'dotenv/config';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { setup, restore, apiFor, makeFixtures, cleanup, base } from './test-admin-inline.mjs';
import { request } from 'playwright';
const results = { phase: process.argv[2] || 'after', checks: [] };
let child, client, fixture, api;
const check = (name, actual, expected) => { results.checks.push({ name, actual, expected, pass: actual === expected }); console.log(JSON.stringify(results.checks.at(-1))); if (actual !== expected)
    process.exitCode = 1; };
try {
    await setup();
    if (!process.argv.includes('--existing')) {
        try {
            await fetch(base + '/api/health', { signal: AbortSignal.timeout(1000) });
            throw Error('QA_PORT_IN_USE');
        }
        catch (e) {
            if (e.message === 'QA_PORT_IN_USE')
                throw e;
        }
        child = spawn(process.execPath, ['--require', './.test-production/local-dns-fallback.cjs', 'scripts/run-qa-server.mjs'], { windowsHide: true, env: process.env, stdio: ['ignore', 'ignore', 'ignore'] });
        let ready = false;
        for (let i = 0; i < 80; i++) {
            if (child.exitCode !== null)
                throw Error('QA_START_FAILED');
            try {
                if ((await fetch(base + '/api/health')).ok) {
                    ready = true;
                    break;
                }
            }
            catch { }
            await new Promise(r => setTimeout(r, 250));
        }
        if (!ready)
            throw Error('QA_TIMEOUT');
    }
    client = await request.newContext();
    api = await apiFor(client);
    fixture = await makeFixtures(api, 1);
    const headers = { Origin: base, 'X-Requested-With': 'Darajati-Client' };
    let r = await fetch(base);
    check('frame-protection', r.headers.get('x-frame-options'), 'DENY');
    r = await fetch(base + '/api/reports', { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: '{' });
    check('malformed-json', r.status, 400);
    const fake = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0]);
    const form = new FormData();
    form.append('images', new Blob([fake], { type: 'image/png' }), 'fake.png');
    r = await fetch(base + '/api/upload/images', { method: 'POST', headers, body: form });
    check('corrupt-image-rejected', r.status, 400);
    if (r.ok) {
        const b = await r.json();
        for (const u of b.urls || [])
            fixture.keys.add(u.slice(1));
    }
    const fakeVideo = Buffer.alloc(512);
    fakeVideo.writeUInt32BE(512, 0);
    fakeVideo.write('ftyp', 4);
    fakeVideo.write('isom', 8);
    const vf = new FormData();
    vf.append('video', new Blob([fakeVideo], { type: 'video/mp4' }), 'fake.mp4');
    r = await fetch(base + '/api/upload/video', { method: 'POST', headers, body: vf });
    check('corrupt-video-rejected', r.status, 400);
    if (r.ok) {
        const v = await r.json();
        if (v.url)
            fixture.keys.add(v.url.slice(1));
    }
    const row = fixture.items[0];
    r = await client.patch(base + '/api/listings/' + row.id, { headers: { ...headers, 'X-CSRF-Token': api.csrf }, data: { price_iqd: 2000000000, engine_cc: 999999 } });
    check('public-patch-number-bounds', r.status(), 400);
    r = await fetch(base + '/api/admin/overview');
    check('anonymous-admin-denied', r.status, 401);
    r = await fetch(base + '/api/listings/' + row.id, { method: 'PATCH', headers: { ...headers, 'Content-Type': 'application/json', 'X-Owner-Token': 'wrong-token' }, body: JSON.stringify({ price_iqd: 1 }) });
    check('foreign-owner-edit-denied', r.status, 403);
    r = await fetch(base + '/api/listings/' + row.id, { method: 'DELETE', headers: { ...headers, 'X-Owner-Token': 'wrong-token' } });
    check('foreign-owner-delete-denied', r.status, 403);
}
catch (e) {
    results.error = e.code || e.message;
    console.log('AUDIT_ERROR:' + results.error);
    process.exitCode = 1;
}
finally {
    if (fixture)
        try {
            await cleanup(api, fixture);
        }
        catch {
            results.cleanupError = true;
        }
    if (client)
        await client.dispose();
    if (child) {
        child.kill();
        await new Promise(r => child.once('exit', r));
    }
    await restore();
    fs.writeFileSync('.test-production/security-audit/' + results.phase + '.json', JSON.stringify(results, null, 2));
}
