// The alpha's offline copy in a real browser, on the build in dist/ (npm run build:alpha): save it, stop the server,
// and play from the copy. Then bring out a newer version and update.
//   npm run capture:offline [-- --quick] [-- gp1]     --quick lets the races run only for a moment
import assert from 'node:assert/strict';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { extname } from 'node:path';
import { chromium } from 'playwright';
import { data, newWorld } from '../src/universe/api.ts';
import type { World } from '../src/universe/types.ts';
import { toSave } from '../src/storage/careers.ts';

const quick = process.argv.includes('--quick'), only = process.argv.slice(2).find(a => !a.startsWith('--')), port = 5207 + Math.floor(Math.random() * 500), root = '/Motorsport-World/alpha/', base = `http://127.0.0.1:${port}${root}`;
const types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.glb': 'model/gltf-binary', '.webmanifest': 'application/manifest+json' };
const changed = new Map<string, string>();                // files of a newer version
let server: Server;
const asked: string[] = [];
const start = () => new Promise<void>(done => {
  server = createServer((request, response) => {
    let path = decodeURIComponent(new URL(request.url!, base).pathname);
    if (path.endsWith('/')) path += 'index.html';
    asked.push(path);
    const file = 'dist/' + path.slice(root.length), type = types[extname(path)] ?? 'application/octet-stream';
    if (path.startsWith(root) && changed.has(file)) return response.writeHead(200, { 'Content-Type': type }).end(changed.get(file));
    if (!path.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) return response.writeHead(404).end();
    response.writeHead(200, { 'Content-Type': type });
    createReadStream(file).pipe(response);
  }).listen(port, '127.0.0.1', done);
});
const stop = () => new Promise(done => { server.closeAllConnections(); server.close(done); });

/** A world of 2015 in the week of the first race of a series that can be watched. */
const world2015 = newWorld({ seed: 7, name: 'Offline', mode: 'spectator', start: 2015 });
function eve(series: string): [World, string] {
  const world = structuredClone(world2015);
  const event = world.calendar.filter(e => e.seriesId === series).sort((a, b) => a.week - b.week)[0];
  world.date.week = event.week;
  event.status = 'open';
  return [world, event.id];
}

const t0 = Date.now(), say = (text: string) => console.log(((Date.now() - t0) / 1000).toFixed(0).padStart(4) + ' s  ' + text);
await mkdir('captures', { recursive: true });
await start();
const browser = await chromium.launch({ ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: process.env.CHROME_CHANNEL ?? 'chrome' }), args: ['--enable-unsafe-swiftshader', '--no-sandbox'] });
const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
const page = await context.newPage();
page.setDefaultTimeout(90000);
const errors: string[] = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' && !/offline\.json/.test(m.location().url)) errors.push(m.text() + ' ' + m.location().url); });

await page.goto(base);
await page.locator('offline-copy button').click();
await page.locator('offline-copy', { hasText: 'Ready to play without internet' }).waitFor();
say('saved: ' + await page.locator('offline-copy').textContent());

await stop();
await page.reload();
await page.locator('offline-copy', { hasText: 'Ready to play' }).waitFor();
await page.waitForFunction(() => [...document.images].every(i => i.complete && i.naturalWidth));
await page.screenshot({ path: 'captures/offline-start.png' });
await page.fill('[data-start=name]', 'Offline');
await page.click('button[type=submit]');
await page.locator('.bar').waitFor();
await page.click('.time button.main');
await page.locator('.busy').waitFor({ state: 'detached' });
await page.waitForTimeout(500);
say('no server: a new career runs, ' + await page.locator('.bar .state strong').textContent());

// One race outside a career, on the track and in the cars it starts with.
await page.goto(base + '#single');
await page.locator('.stage button', { hasText: 'Watch the race' }).click();
await page.frameLocator('iframe').locator('#play:enabled').click();
await page.waitForTimeout(8000);
await page.screenshot({ path: 'captures/offline-single.png', timeout: 120000 });
say('no server: one race outside a career opens');
await page.goto('about:blank');

// A failure leaves a picture and the errors so far.
process.on('unhandledRejection', async error => { console.error(error, errors); await page.screenshot({ path: 'captures/offline-failed.png' }).catch(() => {}); process.exit(1); });
for (const id of only ? [only] : ['gp1', 'stock', 'gt3-world', 'rallyx-europe', 'voltx']) {
  const [world, eventId] = eve(id);
  await page.goto(base + '#saves');
  await page.locator('[data-import]').setInputFiles({ name: 'save.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(toSave('Eve of ' + id, world))) });
  await page.locator('.bar').waitFor();
  await page.evaluate(to => { location.hash = to; }, 'race/' + eventId);
  await page.locator('.choices button', { hasText: 'Watch' }).click();
  if (id === 'rallyx-europe') await page.locator('.rxe button', { hasText: /watch/i }).first().click();
  const frame = page.frameLocator('iframe');
  await frame.locator('canvas').first().waitFor();
  if (await frame.locator('#play').count()) {              // the game's own viewer waits for its race first
    await frame.locator('#play:enabled').waitFor();
    await frame.locator('#play').click();
  }
  await page.waitForTimeout(quick ? 8000 : 25000);
  await page.screenshot({ path: `captures/offline-${id}.png`, timeout: 120000 });
  say(`no server: ${id} opens (${eventId})`);
  await page.goto('about:blank');
}

// A newer version: one file differs, so only that one is fetched.
const list = JSON.parse(readFileSync('dist/offline.json', 'utf8')) as { version: string; built: string; files: [string, number, string][] };
const { createHash } = await import('node:crypto');
const later = new Date(Date.parse(list.built) + 3600e3).toISOString();
const next = readFileSync('dist/index.html', 'utf8').replace('<body>', '<body data-newer>').replace(list.built, later);
changed.set('dist/index.html', next);
changed.set('dist/offline.json', JSON.stringify({ ...list, version: 'newer', built: later, files: list.files.map(f => f[0] === 'index.html' ? [f[0], next.length, createHash('sha256').update(next).digest('hex').slice(0, 24) + '.html'] : f) }));
await start();
asked.length = 0;
await page.goto(base);
await page.locator('[data-open]').first().click();        // the bar is on every page, not only the first
await page.locator('new-version button', { hasText: 'Update now' }).click();
await page.locator('body[data-newer]').waitFor();
await page.goto(base + '#saves');
await page.locator('alpha-version', { hasText: 'the newest one' }).waitFor();
assert.ok(!await page.locator('new-version').isVisible(), 'the bar goes away');
assert.equal(asked.filter(p => !/offline\.json|sw\.js/.test(p)).join(), root + 'index.html', 'an update fetches only what changed');
assert.ok(await page.locator('[data-open]').count() >= 2, 'careers stay');
say('updated, careers kept');

// A tab that stayed open, on a device without a saved copy: it notices when the player comes back to it.
const newer = new Map(changed), other = await (await browser.newContext()).newPage();
changed.clear();
await other.goto(base);
await other.locator('alpha-version', { hasText: 'the newest one' }).waitFor();
for (const [file, text] of newer) changed.set(file, text);
await other.evaluate(() => { const now = Date.now; Date.now = () => now() + 3600e3; document.dispatchEvent(new Event('visibilitychange')); });
await other.locator('new-version button', { hasText: 'Load it now' }).click();
await other.locator('body[data-newer]').waitFor();
say('an open tab without a copy loads the newer version');
await stop();
await browser.close();
await writeFile('captures/offline.log', errors.join('\n'));
assert.deepEqual(errors, [], 'console errors');
say('no errors');
