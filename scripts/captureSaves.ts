// A long career's save in a real browser, on the build in dist/ (npm run build:alpha): import, open, skip an event and
// a season, reload, export, and import the export again. Prints how long each takes.
//   npm run capture:saves -- career.json     a world or a save, for example the last one of `npm run playtest -- --out career.json`
import assert from 'node:assert/strict';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { chromium } from 'playwright';
import type { Save, World } from '../src/universe/types.ts';
import { toSave } from '../src/storage/careers.ts';

const port = 5800 + Math.floor(Math.random() * 500), root = '/Motorsport-World/alpha/', base = `http://127.0.0.1:${port}${root}`;
const types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const server = createServer((request, response) => {
  let path = decodeURIComponent(new URL(request.url!, base).pathname);
  if (path.endsWith('/')) path += 'index.html';
  const file = 'dist/' + path.slice(root.length);
  if (!path.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) return response.writeHead(404).end();
  response.writeHead(200, { 'Content-Type': types[extname(path)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(response);
}).listen(port, '127.0.0.1');


const given = JSON.parse(readFileSync(process.argv[2], 'utf8')) as Save | World;
const save = 'format' in given ? given : toSave('A long career', given);
await mkdir('captures', { recursive: true });
const browser = await chromium.launch({ ...(process.env.CHROMIUM && { executablePath: process.env.CHROMIUM }), args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, acceptDownloads: true });
page.setDefaultTimeout(120000);
const errors: string[] = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
const time = async <T>(what: string, work: () => Promise<T>) => { const t = performance.now(), out = await work(); console.log(((performance.now() - t) / 1000).toFixed(2).padStart(7) + ' s  ' + what); return out; };
const date = () => page.locator('.bar .state strong').textContent();
const idle = async () => { await page.locator('.busy').waitFor({ state: 'detached' }); };
const importing = async (buffer: Buffer) => { await page.locator('[data-import]').setInputFiles({ name: 'save.json', mimeType: 'application/json', buffer }); await page.locator('.bar').waitFor(); };

await page.goto(base);
const file = Buffer.from(JSON.stringify(save));
await time(`import ${(file.length / 1e6).toFixed(1)} MB`, () => importing(file));
console.log('           ' + await date());
for (const to of ['calendar', 'standings', 'people', 'teams', 'news', 'season', 'crown', 'home']) await time('open ' + to, () => page.evaluate(async id => { location.hash = id; await new Promise(r => setTimeout(r)); document.body.offsetHeight; }, to));
for (let i = 0; i < 3; i++) await time('next event', async () => { await page.locator('.time button.main').click(); await page.waitForTimeout(20); await idle(); });
console.log('           ' + await date());
await page.evaluate(() => { location.hash = 'home'; });
const season = page.locator('main button', { hasText: /season/i }).first();
if (await season.count()) { const label = await season.textContent(); await time('"' + label + '"', async () => { await season.click(); await page.waitForTimeout(20); await idle(); }); }
const last = await date();
console.log('           ' + last);
await page.waitForTimeout(6000);                          // the save is written behind the page
await page.reload();
await time('list of careers', () => page.locator('[data-open]').first().waitFor());
await page.screenshot({ path: 'captures/saves-list.png' });
await time('open the career', async () => { await page.locator('[data-open]').first().click(); await page.locator('.bar').waitFor(); });
assert.equal(await date(), last, 'the career goes on where it was left');
await page.evaluate(() => { location.hash = 'saves'; });
const download = await time('export', async () => { const wait = page.waitForEvent('download'); await page.locator('[data-export]').first().click(); return wait; });
const out = readFileSync((await download.path())!);
console.log('           ' + download.suggestedFilename() + ' ' + (out.length / 1e6).toFixed(1) + ' MB');
await time('import the export', async () => { await importing(out); });
await page.evaluate(() => { location.hash = 'home'; });
assert.equal(await date(), last);
await page.evaluate(() => { location.hash = 'saves'; });
await page.waitForFunction(() => document.querySelectorAll('[data-open]').length === 2);
for (let i = 0; i < 2; i++) await page.locator('[data-remove]').first().click();
await page.waitForFunction(() => document.querySelectorAll('[data-open]').length === 1);
await browser.close();
server.close();
assert.deepEqual(errors, []);
console.log('no errors');
