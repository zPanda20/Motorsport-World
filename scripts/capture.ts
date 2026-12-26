import assert from 'node:assert/strict';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const url = process.argv[2] ?? 'http://127.0.0.1:5173';
const out = 'captures/';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL ?? 'chrome',
  args: ['--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
// With no URL, serve exactly the build output through Playwright. Also works
// in isolated test environments that disallow loopback sockets.
if (!process.argv[2]) {
  await page.route('**/*', async route => {
    const { origin, pathname } = new URL(route.request().url());
    if (origin !== url || !/^\/(?:assets\/[\w.-]+)?$/.test(pathname)) return route.abort();
    await route.fulfill({ path: 'dist' + (pathname === '/' ? '/index.html' : pathname) });
  });
}
const errors: string[] = [];
const log: string[] = ['Browser ' + browser.version()];
const assets: string[] = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => {
  if (!m.text().startsWith('M1 result ')) console.log(m.type(), m.text());
  log.push(m.type() + ' ' + m.text());
  if (m.type() === 'error') errors.push(m.text());
});
page.on('requestfailed', r => errors.push(r.url() + ' ' + r.failure()?.errorText));
page.on('response', response => {
  const { pathname, origin } = new URL(response.url());
  if (!response.ok() || origin !== new URL(url).origin) errors.push(response.status() + ' ' + response.url());
  // Vite dev also requests ?url modules, which contain JS rather than image bytes.
  if (response.request().resourceType() !== 'script' && /\.(png|glb|webp)$/.test(pathname)) assets.push(response.status() + ' ' + pathname);
});
async function shot(name: string) {
  const png = await page.screenshot({ path: out + name + '.png' });
  if (name === 'failure') return;
  // Sample only the scene, excluding the timing panel and footer.
  const colours = await page.evaluate(async data => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + data;
    await image.decode();
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d')!;
    ctx.drawImage(image, 0, 0, 975, 770, 0, 0, 96, 72);
    const pixels = ctx.getImageData(0, 0, 96, 72).data;
    return new Set(new Uint32Array(pixels.buffer)).size;
  }, png.toString('base64'));
  assert(colours > 30, name + ' is blank');
}
try {
  await page.goto(url, {timeout: 60000});
  const status = page.locator('output');
  const play = page.locator('#play');
  const speed = page.locator('select');
  const focus = page.locator('#focus');
  await status.filter({ hasText: /Lap|failed/ }).waitFor({ timeout: 90000 });
  assert.match(await status.innerText(), /Lap/);
  await shot('start');
  assert.equal(await page.locator('#rows button').count(), 12);
  await play.click();
  await page.waitForTimeout(400);
  await play.click();
  await page.waitForTimeout(200);
  await shot('paused-grid');
  await play.click();
  await focus.filter({ hasText: /[1-9]\d* km\/h/ }).waitFor();
  for (let i = 0; i < 5; i++) await shot('launch-' + i);
  await play.click();
  await page.waitForTimeout(500);
  const paused = await status.innerText();
  for (const car of Array.from({ length: 12 }, (_, i) => i)) {
    await page.locator('#rows button').nth(car).click();
    const number = await page.locator('#rows button').nth(car).locator('span').nth(1).innerText();
    await focus.filter({ hasText: 'Follow · ' + number + ' ' }).waitFor();
    await shot('follow-' + car);
  }
  assert.equal(await status.innerText(), paused);
  console.log('Paused', paused);
  await speed.selectOption('3');
  await play.click();
  await page.waitForTimeout(1800);
  await shot('approach');
  await page.waitForTimeout(1000);
  await shot('corner');
  // Follow Costa into the lap-one fight for sixth at normal speed.
  await page.locator('#rows button').nth(7).click();
  await speed.selectOption('6');
  await status.filter({ hasText: /0:(3[89]|4[0-6])\./ }).waitFor({timeout: 60000});
  await speed.selectOption('1');
  await status.filter({ hasText: /0:4[6-9]\./ }).waitFor({timeout: 30000});
  const frames = await page.evaluate(async () => {
    const canvas = document.querySelector('canvas')!;
    const frames: string[] = [];
    for (let i = 0; i < 8; i++) {
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      frames.push(canvas.toDataURL('image/png').split(',')[1]);
    }
    return frames;
  });
  assert(new Set(frames).size > 1, 'No visible motion');
  for (const [i, frame] of frames.entries())
    await writeFile(out + 'battle-' + i + '.png', Buffer.from(frame, 'base64'));
  await shot('battle');
  await page.locator('#tv').click();
  await focus.filter({ hasText: 'TV' }).waitFor();
  await speed.selectOption('30');
  for (let i = 2; i <= 5; i++) {
    await status.filter({ hasText: 'Lap ' + i }).waitFor({ timeout: 120000 });
    await shot('lap-' + i);
    console.log(await status.innerText(), await focus.innerText());
  }
  await status.filter({ hasText: 'Results' }).waitFor({ timeout: 120000 });
  await shot('results');
  const line = log.find(l => l.startsWith('info M1 result '));
  assert(line, 'Missing classification');
  const result = JSON.parse(line.slice('info M1 result '.length));
  const expected = (await import('../docs/evidence/m1race.json', { with: { type: 'json' } })).default;
  assert.deepEqual(result, expected);
  for (const [ext, count] of [['.png', 4], ['.glb', 4], ['.webp', 12]] as const)
    assert.equal(assets.filter(a => a.endsWith(ext)).length, count, 'Asset count ' + ext);
  assert.deepEqual(errors, []);
  await rm(out + 'failure.png', { force: true });
  console.log('Matched all 12 results and checksum', result.checksum);
} catch (e) {
  await shot('failure');
  throw e;
} finally {
  console.log({ assets, errors });
  await writeFile(out + 'm1-browser.json', JSON.stringify({ log, assets, errors }, null, 2) + '\n');
  await browser.close();
}
