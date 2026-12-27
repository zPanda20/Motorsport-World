import assert from 'node:assert/strict';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const strategy = process.argv.includes('--strategy');
const address = process.argv.slice(2).find(arg => arg !== '--strategy');
const url = address ?? 'http://127.0.0.1:5173';
const out = 'captures/';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL ?? 'chrome',
  args: ['--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
// With no URL, serve exactly the build output through Playwright. Also works
// in isolated test environments that disallow loopback sockets.
if (!address) {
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
  if (!/^M[12] result /.test(m.text())) console.log(m.type(), m.text());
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
  await page.goto(new URL(strategy ? '?m2' : '?m1', url).href, {timeout: 60000});
  const status = page.locator('output');
  const play = page.locator('#play');
  const speed = page.locator('nav select');
  const focus = page.locator('#focus');
  await status.filter({ hasText: /Lap|failed/ }).waitFor({ timeout: 90000 });
  assert.match(await status.innerText(), /Lap/);
  await shot('start');
  assert.equal(await page.locator('#rows button').count(), 12);
  // Freeze on the first displayed crossing of a checkpoint. Reading pixels on
  // a software renderer can take seconds, even while playback keeps moving.
  async function pauseAt(target: number | string) {
    await play.click();
    await page.waitForFunction(goal => {
      const text = document.querySelector('output')!.textContent!;
      if (text.includes('failed') || text.includes('Results')) throw Error('Missed checkpoint ' + goal + ': ' + text);
      const match = text.match(/(\d+):(\d+\.\d+)/);
      if (typeof goal === 'number' ? !match || +match[1] * 60 + +match[2] < goal : !text.includes(goal)) return false;
      document.querySelector<HTMLButtonElement>('#play')!.click();
      return true;
    }, target, { timeout: 120000 });
    assert.equal(await play.innerText(), 'Resume');
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())));
  }
  if (strategy) {
    const { checkStrategy } = await import('./checkStrategy.ts');
    await checkStrategy(page, log, shot, pauseAt);
  } else {
    await pauseAt(0.4);
    await shot('paused-grid');
    for (const [i, t] of [3.2, 3.6, 4, 4.4, 4.8].entries()) {
      await pauseAt(t);
      await shot('launch-' + i);
    }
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
    await pauseAt(9);
    await shot('approach');
    await pauseAt(12);
    await shot('corner');
    // Riva picks up a tow on the long straight.
    const riva = page.locator('#rows button').filter({ hasText: '#63' });
    await riva.click();
    await speed.selectOption('6');
    await pauseAt(36);
    await speed.selectOption('1');
    // The seed-27 tow briefly drops out at 40.30–40.42 and 241.37–241.48.
    // Allow a full 0.5 s renderer step inside each sustained tow window.
    await pauseAt(41);
    assert.match(await focus.innerText(), /#63 .* · Tow/);
    await shot('tow');
    const frames = await page.evaluate(async () => {
      const canvas = document.querySelector('canvas')!;
      const toggle = document.querySelector<HTMLButtonElement>('#play')!;
      toggle.click();
      const frames: string[] = [];
      for (let i = 0; i < 8; i++) {
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
        frames.push(canvas.toDataURL('image/png').split(',')[1]);
      }
      toggle.click();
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
      await pauseAt('Lap ' + i);
      await shot('lap-' + i);
      console.log(await status.innerText(), await focus.innerText());
      if (i === 3) {
        // Check the pass in the viewer as well as in the streamed race events.
        await riva.click();
        await speed.selectOption('6');
        await pauseAt(235);
        await speed.selectOption('1');
        await pauseAt(242);
        assert.match(await focus.innerText(), /#63 .* · Tow/);
        assert.equal(await riva.locator('span').first().innerText(), '5');
        await shot('lap3-tow');
        await pauseAt(246);
        await shot('lap3-alongside');
        await pauseAt(249);
        assert.equal(await riva.locator('span').first().innerText(), '4');
        await shot('lap3-pass');
        await page.locator('#tv').click();
        await speed.selectOption('30');
      }
    }
    await play.click();
    await status.filter({ hasText: 'Results' }).waitFor({ timeout: 120000 });
    await shot('results');
    const line = log.find(l => l.startsWith('info M1 result '));
    assert(line, 'Missing classification');
    const result = JSON.parse(line.slice('info M1 result '.length));
    const expected = (await import('../docs/evidence/m1race.json', { with: { type: 'json' } })).default;
    assert.deepEqual(result, expected);
    console.log('Matched all 12 results and checksum', result.checksum);
  }
  for (const [ext, count] of [['.png', 4], ['.glb', 4], ['.webp', 12]] as const)
    assert.equal(assets.filter(a => a.endsWith(ext)).length, count, 'Asset count ' + ext);
  assert.deepEqual(errors, []);
  await rm(out + 'failure.png', { force: true });
} catch (e) {
  await shot('failure');
  throw e;
} finally {
  console.log({ assets, errors });
  await writeFile(out + (strategy ? 'm2-browser.json' : 'm1-browser.json'), JSON.stringify({ log, assets, errors }, null, 2) + '\n');
  await browser.close();
}
