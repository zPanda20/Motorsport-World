// The playlist (#playlist) in a real browser, on the build in dist/ (npm run build:alpha): starts races of each kind,
// draws on one, and reads back the saved notes. The microphone is the browser's fake one;
// with --share there is none, because a fake one comes with a fake picture of the tab.
//   npm run capture:playlist [-- 5 9 2 1] [--share] [--end]    numbers in the list; --share shares the tab; --end waits for the finish of the last
import assert from 'node:assert/strict';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { chromium } from 'playwright';

const named = process.argv.slice(2).filter(a => /^\d+$/.test(a)).map(Number), share = process.argv.includes('--share'), end = process.argv.includes('--end');
const port = 7600 + Math.floor(Math.random() * 300), root = '/Motorsport-World/alpha/', base = `http://127.0.0.1:${port}${root}`;
const types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const server = createServer((request, response) => {
  let path = decodeURIComponent(new URL(request.url!, base).pathname);
  if (path.endsWith('/')) path += 'index.html';
  const file = 'dist/' + path.slice(root.length);
  if (!path.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) return response.writeHead(404).end();
  response.writeHead(200, { 'Content-Type': types[extname(path)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(response);
}).listen(port, '127.0.0.1');
await mkdir('captures', { recursive: true });
const browser = await chromium.launch({ ...(process.env.CHROMIUM && { executablePath: process.env.CHROMIUM }),
  args: ['--enable-unsafe-swiftshader', '--no-sandbox', ...(share ? [] : ['--use-fake-device-for-media-stream']), '--use-fake-ui-for-media-stream', '--auto-select-tab-capture-source-by-title=playlist', '--auto-accept-this-tab-capture'] });
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 760 }, acceptDownloads: true }), page = await context.newPage();
  page.setDefaultTimeout(45000);
  // Google's listening doesn't work in a test browser: this one hears the same words every three seconds.
  await page.addInitScript(`window.webkitSpeechRecognition = class { start() { this.timer = setInterval(() => {
    const said = final => this.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: 'this wall is too close' }], { isFinal: final })] });
    said(false); setTimeout(() => said(true), 500); }, 3000); } abort() { clearInterval(this.timer); } }`);
  const errors: string[] = [], t0 = Date.now(), since = () => ((Date.now() - t0) / 1000).toFixed(0) + ' s';
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  await page.goto(base + '#playlist');
  await page.locator('.playlist-page tbody tr').first().waitFor();
  if (!share) await page.locator('[data-tick=share]').uncheck();
  await page.screenshot({ path: 'captures/playlist.png' });
  const clock = page.locator('.playlist > header output');
  for (const [i, n] of (named.length ? named : [5, 9, 2, 1]).entries()) {
    await page.locator(`.playlist-page tbody [data-race="${n - 1}"]`).click();
    await page.locator('.playlist .poster').waitFor({ state: 'hidden' });
    const first = await clock.textContent();
    await page.waitForFunction(was => document.querySelector('.playlist > header output')!.textContent !== was, first);
    await page.waitForTimeout(3000);
    await page.keyboard.press('d');
    await page.locator('.playlist .sheet').waitFor();
    const still = await clock.textContent(), box = (await page.locator('.playlist .stage').boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5);
    await page.mouse.down();
    for (let a = 0; a <= 12; a++) await page.mouse.move(box.x + box.width * (0.5 + 0.1 * Math.cos(a / 2)), box.y + box.height * (0.5 + 0.15 * Math.sin(a / 2)));
    await page.mouse.up();
    await page.waitForTimeout(1500);
    assert.equal(await clock.textContent(), still, 'the race goes on under the drawing');
    await page.screenshot({ path: `captures/playlist-${n}.png` });
    await page.keyboard.press('d');
    await page.locator('.playlist .sheet').waitFor({ state: 'hidden' });
    await page.waitForFunction(was => document.querySelector('.playlist > header output')!.textContent !== was, still);
    console.log(n, await page.locator('.playlist > header p').first().textContent(), '·', await clock.textContent(), '·', await page.locator('.mic').textContent(), since());
    if (end && i === named.length - 1) {
      const frame = page.frames().at(-1)!;
      await frame.evaluate(() => { const b = [...document.querySelectorAll<HTMLButtonElement>('[data-speed]')].at(-1)!; b.click(); document.querySelector<HTMLButtonElement>('#skip')?.click(); });
      const before = await page.locator('.playlist > header b').textContent();
      await page.locator('[data-do=stay]').waitFor();
      await page.screenshot({ path: 'captures/playlist-end.png' });
      await page.waitForFunction(was => document.querySelector('.playlist > header b')!.textContent !== was, before);
      console.log('after the finish:', await page.locator('.playlist > header b').textContent(), since());
    }
    await page.locator('[data-do=list]').click();
    await page.locator('.playlist').waitFor({ state: 'detached' });
  }
  const files: string[] = [];
  page.on('download', async d => { const to = 'captures/' + d.suggestedFilename(); await d.saveAs(to); files.push(to); });
  await page.locator('[data-save]').click();
  await page.waitForTimeout(4000);
  console.log(...errors);
  console.log(await page.locator('.files [role=status]').textContent(), files.join(', '));
  assert.equal(files.length, share ? 1 : 2);
  if (!share) assert.match((await page.locator('.files [role=status]').textContent())!, /[1-9]\d* spoken lines, [1-9]/);
  assert.deepEqual(errors, []);
} finally { await browser.close(); server.close(); }
