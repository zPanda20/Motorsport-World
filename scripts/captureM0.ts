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
  console.log(m.type(), m.text());
  log.push(m.type() + ' ' + m.text());
  if (m.type() === 'error') errors.push(m.text());
});
page.on('requestfailed', r => errors.push(r.url() + ' ' + r.failure()?.errorText));
page.on('response', response => {
  const { pathname, origin } = new URL(response.url());
  if (!response.ok() || origin !== new URL(url).origin) errors.push(response.status() + ' ' + response.url());
  if (/\.(png|glb|webp)$/.test(pathname)) assets.push(response.status() + ' ' + pathname);
});
const shot = (name: string) => page.screenshot({ path: out + name + '.png' });
try {
  await page.goto(url + '?m0');
  await page.locator('output').filter({ hasText: /Hockenheimring|failed/ }).waitFor({ timeout: 60000 });
  assert.match(await page.locator('output').innerText(), /Hockenheimring/);
  await shot('grid');
  for (const [button, name] of [['Left', 'left'], ['Right', 'right'], ['Rear ¾', 'rear']]) {
    await page.getByRole('button', { name: button }).click();
    await shot(name);
  }
  await page.locator('select').selectOption({ label: 'Nordkurve' });
  await shot('nordkurve');
  // No continuous render loop. Each pointer move requests one new orbit pose.
  await page.mouse.move(500, 360);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) {
    await page.mouse.move(500 + i * 13, 360 + i * 3);
    await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
    await shot('orbit-' + i);
  }
  await page.mouse.up();
  await shot('hold');
  await page.locator('select').selectOption({ label: 'Starting grid' });
  await page.mouse.move(550, 360);
  await page.mouse.down();
  await page.mouse.move(560, 480);
  await page.mouse.up();
  await shot('roof');
  assert(log.some(line => line.includes('Nordkurve') && line.includes('tyre gaps')));
  for (const ext of ['.png', '.glb', '.webp']) assert(assets.some(a => a.endsWith(ext)), 'Missing ' + ext);
  assert.deepEqual(errors, []);
  await rm(out + 'failure.png', { force: true });
} catch (e) {
  await shot('failure');
  throw e;
} finally {
  console.log({ assets, errors });
  await writeFile(out + 'browser.json', JSON.stringify({ log, assets, errors }, null, 2) + '\n');
  await browser.close();
}
